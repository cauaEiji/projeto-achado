import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { rules } from '../config/rules.js';
import { sequelize } from '../config/database.js';
import { CouponPublication } from '../models/index.js';
import { couponKey, selectCoupons } from '../domain/coupons.js';
import { buildCouponMessage, MessageError } from '../domain/messageTemplate.js';
import { messageConfig } from '../config/message.js';
import { TIMEZONE } from '../lib/time.js';
import { collectFromSources } from '../lib/collect.js';

const log = (message) => console.log(`[cupons] ${message}`);

// Roda dentro da varredura (mesmo advisory lock). Cada cupom é publicado uma única vez.
export async function publishCoupons({ sources, now, send, shouldStop = () => false }) {
  if (sources.length === 0) return { selected: [], responded: 0, failed: 0 };
  const bySource = new Map(sources.map((source) => [source.name, source]));
  const { items: coupons, responded, failed } = await collectFromSources(sources, (source) => source.fetchCoupons(), log);
  const result = (selected) => ({ selected, responded, failed });
  log(`${coupons.length} cupons ativos coletados`);
  if (coupons.length === 0) return result([]);

  const known = await CouponPublication.findAll({
    attributes: ['source', 'externalId'],
    where: { source: [...bySource.keys()], externalId: coupons.map((c) => c.externalId) },
    raw: true
  });
  const selected = selectCoupons(coupons, {
    now,
    publishedKeys: new Set(known.map(couponKey)),
    limit: rules.maxDailyCouponPublications - await sentToday(now)
  });
  if (selected.length === 0) { log('nada novo para publicar (ou limite diário atingido)'); return result([]); }

  for (const coupon of selected) {
    if (shouldStop()) { log('encerramento solicitado; cupons restantes ficam para a próxima varredura'); break; }
    const imageUrl = await bySource.get(coupon.source).fetchImage(coupon.landingUrl);
    if (rules.publishEnabled) await publish({ ...coupon, imageUrl }, send);
    else log(`[simulação] publicaria: ${coupon.title} | cupom ${coupon.code ?? '-'} | foto ${imageUrl ? 'sim' : 'não'}`);
  }
  return result(selected);
}

async function sentToday(now) {
  const [{ count }] = await sequelize.query(`
    SELECT count(*)::int AS count FROM coupon_publications
    WHERE status = 'sent'
      AND published_at >= (date_trunc('day', :now::timestamptz AT TIME ZONE :tz) AT TIME ZONE :tz)`,
  { replacements: { now, tz: TIMEZONE }, type: QueryTypes.SELECT });
  return count;
}

async function publish(coupon, send) {
  let content;
  try {
    content = buildCouponMessage({
      title: coupon.title, coupon: coupon.code, endsAt: coupon.endsAt, affiliateUrl: coupon.url, imageUrl: coupon.imageUrl, store: coupon.source
    }, messageConfig);
  } catch (err) {
    if (!(err instanceof MessageError)) throw err;
    log(`mensagem não gerada (${err.code}): ${err.message}`);
    return;
  }
  let publication;
  try {
    publication = await CouponPublication.create({
      source: coupon.source, externalId: coupon.externalId, title: coupon.title, code: coupon.code,
      url: coupon.url, imageUrl: coupon.imageUrl, endsAt: coupon.endsAt
    });
  } catch (err) {
    // Outra instância registrou o mesmo cupom entre a seleção e aqui.
    if (err instanceof UniqueConstraintError) return;
    throw err;
  }
  let message;
  try {
    message = await send(content.caption, { photoUrl: content.imageUrl });
  } catch (err) {
    await publication.update({ status: 'failed' });
    log(`falha ao publicar ${coupon.title}: ${err.message}`);
    return;
  }
  try {
    await publication.update({ status: 'sent', telegramMessageId: message.message_id, publishedAt: new Date() });
    log(`publicado: ${coupon.title}`);
  } catch (err) {
    log(`ATENÇÃO: mensagem ${message.message_id} enviada, mas não registrada (cupom ${publication.id}): ${err.message}`);
  }
}
