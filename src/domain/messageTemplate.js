import { describeProduct } from './descriptions.js';
import { TIMEZONE } from '../lib/time.js';

// Gera { imageUrl, caption } a partir de um objeto genérico, sem nada específico de loja:
// oferta: { title, price, priceType, priceIsMinimum, referencePrice, coupon, affiliateUrl, imageUrl, description, store, priceUpdatedAt }
// cupom:  { title, coupon, endsAt, affiliateUrl, imageUrl, description, store }
// Cada loja só precisa converter os próprios dados para esse formato. Texto puro: o Telegram envia sem parse_mode.

// Limite da legenda de foto no Telegram; acima disso a foto não sai.
export const DEFAULT_CAPTION_LIMIT = 1024;
export const TITLE_MAX = 120;
export const DEFAULT_OPENERS = Object.freeze(['💥 😱']);
export const AFFILIATE_NOTICE = '#publi Link de afiliado: posso receber comissão pela compra.';
const HOUR_MS = 60 * 60 * 1000;
// Abaixo disso, melhor omitir a descrição do que mostrar um pedaço sem sentido.
const MIN_DESCRIPTION = 40;

export class MessageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MessageError';
    this.code = code;
  }
}

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// R$ 2.069 sem centavos; R$ 2.069,90 com centavos.
export function formatPrice(price) {
  const cents = Math.round(price * 100);
  return `R$ ${cents % 100 === 0 ? integer.format(cents / 100) : decimal.format(cents / 100)}`;
}

const PRICE_LABELS = { pix: 'no pix', avista: 'à vista', 'à vista': 'à vista' };
// "no pix" só para preço de pix; sem tipo, "à vista"; outro texto vindo do dado é usado como está.
export function priceLabel(priceType) {
  const type = priceType?.trim();
  if (!type) return 'à vista';
  return PRICE_LABELS[type.toLowerCase()] ?? type;
}

// Corta no fim de uma palavra e marca com "…".
export function shortenTitle(title, max = TITLE_MAX) {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const space = clean.lastIndexOf(' ', max - 1);
  const words = space > 0 ? clean.slice(0, space) : clean.slice(0, max - 1);
  return `${words.replace(/[\s,;:.\-–|/+]+$/, '')}…`;
}

const parts = (format, date) => Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
const dayTime = new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// dd/mm hh:mm no horário de Brasília (com o ano quando withYear).
export function formatDateTime(date, { withYear = false } = {}) {
  const p = parts(dayTime, date);
  return `${p.day}/${p.month}${withYear ? `/${p.year}` : ''} ${p.hour}:${p.minute}`;
}

// Mantém as frases inteiras que couberem; se nenhuma couber, corta na última palavra.
function fitDescription(description, available) {
  if (description.length <= available) return description;
  let end = 0;
  for (const found of description.matchAll(/[.!?…](?=\s|$)/g)) {
    if (found.index + 1 > available) break;
    end = found.index + 1;
  }
  if (end > 0) return description.slice(0, end).trimEnd();
  if (available < MIN_DESCRIPTION) return null;
  const space = description.lastIndexOf(' ', available - 1);
  return space > 0 ? `${description.slice(0, space).replace(/[\s,;:.\-–]+$/, '')}…` : null;
}

// Só a descrição é cortada para caber no limite; título, preço, link e avisos nunca.
function compose(head, description, footer, captionLimit) {
  const base = `${head}\n\n${footer}`;
  if (base.length > captionLimit) throw new MessageError('CAPTION_TOO_LONG', `mensagem passa de ${captionLimit} caracteres mesmo sem descrição`);
  const fitted = description ? fitDescription(description, captionLimit - base.length - 2) : null;
  return fitted ? `${head}\n\n${fitted}\n\n${footer}` : base;
}

const pickOpener = (openers, random) => openers[Math.min(Math.floor(random() * openers.length), openers.length - 1)];

function requireTitle(item) {
  const title = item.title?.trim();
  if (!title) throw new MessageError('MISSING_TITLE', 'item sem título: mensagem não gerada');
  return title;
}

// O link precisa ser o de afiliado, já com o rastreio do canal; a loja que o gerou é responsável por isso.
function requireAffiliateUrl(item, title) {
  const url = item.affiliateUrl?.trim();
  if (!url) throw new MessageError('MISSING_AFFILIATE_URL', `"${title}" sem link de afiliado: mensagem não gerada`);
  if (!/^https:\/\/\S+$/.test(url)) throw new MessageError('INVALID_AFFILIATE_URL', `"${title}" com link de afiliado inválido: mensagem não gerada`);
  return url;
}

// Descrição escrita à mão tem prioridade; sem ela, usa `describe` (padrão: templates por categoria).
function descriptionFor(item, describe, random) {
  const manual = item.description?.trim();
  if (manual) return manual.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  return describe?.(item, { random })?.trim() || null;
}

export function buildOfferMessage(product, {
  now = new Date(), maxPriceAgeMs = HOUR_MS, captionLimit = DEFAULT_CAPTION_LIMIT, openers = DEFAULT_OPENERS,
  disclaimer = null, describe = describeProduct, random = Math.random
} = {}) {
  const title = requireTitle(product);
  const url = requireAffiliateUrl(product, title);
  const price = Number(product.price);
  if (!(Number.isFinite(price) && price > 0)) throw new MessageError('INVALID_PRICE', `"${title}" sem preço válido: mensagem não gerada`);
  // Nunca exibir preço que não foi confirmado na loja recentemente.
  const updatedAt = product.priceUpdatedAt ? new Date(product.priceUpdatedAt) : null;
  if (!updatedAt || Number.isNaN(updatedAt.getTime())) throw new MessageError('MISSING_PRICE_DATE', `"${title}" sem data de atualização do preço: mensagem não gerada`);
  const ageMs = now - updatedAt;
  if (ageMs > maxPriceAgeMs) {
    throw new MessageError('STALE_PRICE', `preço de "${title}" atualizado há ${Math.round(ageMs / 60000)} min (limite ${Math.round(maxPriceAgeMs / 60000)} min): mensagem não gerada`);
  }

  const reference = Number(product.referencePrice);
  const coupon = product.coupon?.trim();
  const head = [
    `${pickOpener(openers, random)} ${shortenTitle(title)}`,
    '',
    `💸: ${product.priceIsMinimum ? 'a partir de ' : ''}${formatPrice(price)} ${priceLabel(product.priceType)}`,
    ...(reference > price ? [`📉: ${Math.round((1 - price / reference) * 100)}% abaixo do preço dos últimos dias (${formatPrice(reference)})`] : []),
    ...(coupon ? [`💰: cupom: ${coupon}`] : []),
    `👉: ${url}`
  ].join('\n');
  const footer = [`🕒 Preço verificado em ${formatDateTime(updatedAt)}.${disclaimer ? ` ${disclaimer}` : ''}`, AFFILIATE_NOTICE].join('\n');
  return { imageUrl: product.imageUrl || null, caption: compose(head, descriptionFor(product, describe, random), footer, captionLimit) };
}

// Cupom não tem preço: só código, validade e link. Sem descrição automática (o título do cupom não é um produto).
export function buildCouponMessage(coupon, { captionLimit = DEFAULT_CAPTION_LIMIT, openers = DEFAULT_OPENERS, random = Math.random } = {}) {
  const title = requireTitle(coupon);
  const url = requireAffiliateUrl(coupon, title);
  const code = coupon.coupon?.trim();
  const head = [
    `${pickOpener(openers, random)} ${shortenTitle(title)}`,
    '',
    ...(code ? [`💰: cupom: ${code}`] : []),
    ...(coupon.endsAt ? [`⏰: válido até ${formatDateTime(new Date(coupon.endsAt), { withYear: true })}`] : []),
    `👉: ${url}`
  ].join('\n');
  return { imageUrl: coupon.imageUrl || null, caption: compose(head, descriptionFor(coupon, null, random), AFFILIATE_NOTICE, captionLimit) };
}
