const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function formatOfferMessage({ title, price, referencePrice, discountPercent, url }) {
  return [
    `🔥 ${title}`,
    '',
    `De ${brl.format(referencePrice)} por ${brl.format(price)} (-${Math.round(discountPercent)}%)`,
    'Desconto calculado sobre o preço acompanhado nos últimos dias.',
    '',
    `🛒 ${url}`,
    '',
    '#publi Link de afiliado: posso receber comissão pela compra.'
  ].join('\n');
}
