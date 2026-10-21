import { Op, QueryTypes } from 'sequelize';
import { rules } from '../config/rules.js';
import { sequelize } from '../config/database.js';
import { Product, PriceHistory, Publication } from '../models/index.js';
import { enabledSources, enabledCouponSources } from '../sources/index.js';
import { publishCoupons } from './publishCoupons.job.js';
import { referencePrice, discountPercent, shouldRecordObservation } from '../domain/pricing.js';
import { buildOfferMessage, MessageError } from '../domain/messageTemplate.js';
import { messageConfig } from '../config/message.js';
import { sendTelegramMessage } from '../services/telegram.service.js';
import { TIMEZONE } from '../lib/time.js';
import { collectFromSources, runOutcome } from '../lib/collect.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const log = (message) => console.log(`[scanner] ${message}`);
const offerKey = ({ source, externalId }) => `${source}:${externalId}`;

// Chave arbitrária e fixa do advisory lock que garante uma única varredura por vez entre todas as instâncias.
const SCAN_LOCK_KEY = 7310452901;

let currentScan = null;
let stopRequested = false;
const status = { lastSuccessAt: null, lastFailureAt: null, failedSources: 0 };

export function searchOffers({ sources = enabledSources(), couponSources = enabledCouponSources(), now = new Date(), send = sendTelegramMessage } = {}) {
  if (stopRequested) return Promise.resolve([]);
  if (currentScan) { log('execução anterior ainda em andamento; pulando'); return Promise.resolve([]); }
  currentScan = withScanLock(async () => {
    if (sources.length === 0 && couponSources.length === 0) {
      log('nenhuma fonte configurada (defina SHOPEE_APP_ID/SHOPEE_APP_SECRET ou AWIN_API_TOKEN/AWIN_PUBLISHER_ID)');
      return { selected: [], responded: 0, failed: 0 };
    }
    const offers = await scan({ sources, now, send });
    const coupons = await publishCoupons({ sources: couponSources, now, send, shouldStop: () => stopRequested });
    return { selected: offers.selected, responded: offers.responded + coupons.responded, failed: offers.failed + coupons.failed };
  })
    .then((run) => { recordRun(run); return run?.selected ?? []; })
    .catch((err) => { status.lastFailureAt = new Date(); throw err; })
    .finally(() => { currentScan = null; });
  return currentScan;
}

export const getScanStatus = () => ({ ...status, running: currentScan !== null });

// Varredura pulada por lock não altera o status; todas as fontes falhando conta como falha.
function recordRun(run) {
  const outcome = runOutcome(run);
  if (outcome === 'skipped') return;
  status.failedSources = run.failed;
  if (outcome === 'success') status.lastSuccessAt = new Date();
  if (outcome === 'failure') status.lastFailureAt = new Date();
}

// Encerramento: não inicia novas varreduras nem novas publicações e espera a atual terminar.
export function stopScanning() {
  stopRequested = true;
  return currentScan ? currentScan.then(() => {}, () => {}) : Promise.resolve();
}

// O lock vive numa transação própria e é liberado sozinho no commit ou se a conexão cair.
// As consultas da varredura não usam essa transação: rodam em outras conexões do pool.
function withScanLock(fn) {
  return sequelize.transaction(async (transaction) => {
    const [{ locked }] = await sequelize.query('SELECT pg_try_advisory_xact_lock(:key) AS locked',
      { replacements: { key: SCAN_LOCK_KEY }, type: QueryTypes.SELECT, transaction });
    if (!locked) { log('outra instância já está varrendo; pulando'); return null; }
    return fn();
  });
}

async function scan({ sources, now, send }) {
  if (sources.length === 0) return { selected: [], responded: 0, failed: 0 };
  const { items, responded, failed } = await collectFromSources(sources, (source) => source.fetchOffers(), log);
  const result = (selected) => ({ selected, responded, failed });
  const offers = dedupe(items);
  log(`${offers.length} ofertas coletadas`);
  if (offers.length === 0) return result([]);

  const products = await upsertProducts(offers, now);
  const history = await loadHistory([...products.values()].map((p) => p.id), now);
  const observations = [];
  const candidates = [];
  for (const offer of offers) {
    const product = products.get(offerKey(offer));
    const past = history.get(product.id) ?? [];
    if (shouldRecordObservation(past.at(-1), offer.price, now)) observations.push({ productId: product.id, price: offer.price, observedAt: now });
    const reference = referencePrice(past, { now, minSamples: rules.minPriceHistorySamples });
    if (reference === null) continue;
    const discount = discountPercent(reference, offer.price);
    if (discount >= rules.minDiscountPercent) candidates.push({ product, offer, reference, discount });
  }
  await PriceHistory.bulkCreate(observations);
  log(`${observations.length} preços gravados, ${candidates.length} com desconto >= ${rules.minDiscountPercent}%`);

  const selected = await selectForPublication(candidates, now);
  for (const candidate of selected) {
    if (stopRequested) { log('encerramento solicitado; publicações restantes ficam para a próxima varredura'); break; }
    if (rules.publishEnabled) await publish(candidate, send, now);
    else log(`[simulação] publicaria: ${candidate.offer.title} | -${candidate.discount}% | ${candidate.offer.price}`);
  }
  return result(selected);
}

// O mesmo item pode aparecer em mais de uma palavra-chave; fica a última ocorrência.
const dedupe = (offers) => [...new Map(offers.map((offer) => [offerKey(offer), offer])).values()];

async function upsertProducts(offers, now) {
  const rows = await Product.bulkCreate(offers.map((offer) => ({
    source: offer.source, externalId: offer.externalId, title: offer.title, url: offer.url,
    imageUrl: offer.imageUrl, lastPrice: offer.price, lastSeenAt: now, isActive: true
  })), {
    conflictAttributes: ['source', 'externalId'],
    updateOnDuplicate: ['title', 'url', 'imageUrl', 'lastPrice', 'lastSeenAt', 'isActive', 'updatedAt'],
    returning: true
  });
  return new Map(rows.map((row) => [offerKey(row), row]));
}

async function loadHistory(productIds, now) {
  const rows = await PriceHistory.findAll({
    attributes: ['productId', 'price', 'observedAt'],
    where: { productId: productIds, observedAt: { [Op.gte]: new Date(now - rules.priceHistoryLookbackDays * DAY_MS) } },
    order: [['observedAt', 'ASC']],
    raw: true
  });
  const byProduct = new Map();
  for (const row of rows) {
    if (!byProduct.has(row.productId)) byProduct.set(row.productId, []);
    byProduct.get(row.productId).push(row);
  }
  return byProduct;
}

async function selectForPublication(candidates, now) {
  if (candidates.length === 0) return [];
  const [{ count }] = await sequelize.query(`
    SELECT count(*)::int AS count FROM publications
    WHERE status = 'sent'
      AND published_at >= (date_trunc('day', :now::timestamptz AT TIME ZONE :tz) AT TIME ZONE :tz)`,
  { replacements: { now, tz: TIMEZONE }, type: QueryTypes.SELECT });
  const remaining = rules.maxDailyPublications - count;
  if (remaining <= 0) { log(`limite diário de ${rules.maxDailyPublications} publicações atingido`); return []; }

  const recent = await Publication.findAll({
    attributes: ['productId'],
    where: {
      status: 'sent',
      productId: candidates.map((c) => c.product.id),
      publishedAt: { [Op.gte]: new Date(now - rules.publicationCooldownDays * DAY_MS) }
    },
    raw: true
  });
  const recentlyPublished = new Set(recent.map((row) => String(row.productId)));
  return candidates
    .filter((c) => !recentlyPublished.has(String(c.product.id)))
    .sort((a, b) => b.discount - a.discount)
    .slice(0, remaining);
}

// observedAt: quando o preço foi lido da loja (início da varredura).
async function publish({ product, offer, reference, discount }, send, observedAt) {
  let content;
  try {
    content = buildOfferMessage({
      title: offer.title, price: offer.price, priceIsMinimum: offer.priceIsMinimum, referencePrice: reference,
      affiliateUrl: offer.url, imageUrl: offer.imageUrl, store: offer.source, priceUpdatedAt: observedAt
    }, { ...messageConfig, now: new Date() });
  } catch (err) {
    if (!(err instanceof MessageError)) throw err;
    log(`mensagem não gerada (${err.code}): ${err.message}`);
    return;
  }
  const publication = await Publication.create({ productId: product.id, price: offer.price, discountPercent: discount });
  let message;
  try {
    message = await send(content.caption, { photoUrl: content.imageUrl });
  } catch (err) {
    await publication.update({ status: 'failed' });
    log(`falha ao publicar ${offer.title}: ${err.message}`);
    return;
  }
  try {
    await publication.update({ status: 'sent', telegramMessageId: message.message_id, publishedAt: new Date() });
    log(`publicado: ${offer.title} (-${discount}%)`);
  } catch (err) {
    log(`ATENÇÃO: mensagem ${message.message_id} enviada, mas não registrada (publication ${publication.id}): ${err.message}`);
  }
}
