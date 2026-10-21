const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
// Título curto para a mensagem caber na legenda da foto (limite de 1024 caracteres do Telegram).
const TITLE_MAX = 200;
const shorten = (title) => (title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title);

export function formatOfferMessage({ title, price, referencePrice, discountPercent, url }) {
  return [
    `🔥 ${shorten(title)}`,
    '',
    `De ${brl.format(referencePrice)} por ${brl.format(price)} (-${Math.round(discountPercent)}%)`,
    'Desconto calculado sobre o preço acompanhado nos últimos dias.',
    '',
    `🛒 ${url}`,
    '',
    '#publi Link de afiliado: posso receber comissão pela compra.'
  ].join('\n');
}

const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export function formatCouponMessage({ title, code, endsAt, url }) {
  return [
    `🔥 ${shorten(title)}`,
    '',
    ...(code ? [`🎟️ Cupom: ${code}`] : []),
    ...(endsAt ? [`⏰ Válido até ${dateTime.format(endsAt)}`] : []),
    ...(code || endsAt ? [''] : []),
    `🛒 ${url}`,
    '',
    '#publi Link de afiliado: posso receber comissão pela compra.'
  ].join('\n');
}
