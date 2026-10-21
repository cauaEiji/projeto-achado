// Mostra no terminal as mensagens geradas para itens de exemplo. Não envia nada nem acessa o banco.
import { buildOfferMessage, buildCouponMessage, MessageError, DEFAULT_CAPTION_LIMIT } from '../src/domain/messageTemplate.js';
import { messageConfig } from '../src/config/message.js';

const now = new Date();
const minutesAgo = (minutes) => new Date(now - minutes * 60 * 1000);
const staleMinutes = messageConfig.maxPriceAgeMs / 60000 + 30;

const examples = [
  ['Oferta completa (pix + cupom + descrição automática)', buildOfferMessage, {
    title: 'Placa de Vídeo PNY RTX 5050 STD 8GB GDDR6 SingleFan NVIDIA GeForce', price: 2069, priceType: 'pix', coupon: 'ZAFADINHO10',
    affiliateUrl: 'https://www.awin1.com/cread.php?awinmid=17729&awinaffid=000000&clickref=telegram&ued=https%3A%2F%2Fwww.exemplo.com.br%2Fproduto%2F1',
    imageUrl: 'https://img.exemplo.com/rtx5050.jpg', store: 'exemplo', priceUpdatedAt: minutesAgo(5)
  }],
  ['Oferta da varredura (variação mínima + desconto, sem cupom)', buildOfferMessage, {
    title: 'SSD Kingston NV3 1TB M.2 NVMe PCIe 4.0 Leitura 6000MB/s', price: 399.9, priceIsMinimum: true, referencePrice: 549.9,
    affiliateUrl: 'https://s.shopee.com.br/exemplo', imageUrl: 'https://img.exemplo.com/ssd.jpg', store: 'shopee', priceUpdatedAt: minutesAgo(10)
  }],
  ['Oferta com descrição escrita à mão', buildOfferMessage, {
    title: 'Monitor Gamer LG UltraGear 27" QHD IPS 165Hz', price: 1499.99,
    description: 'Monitor que eu uso no dia a dia.\n\nA descrição escrita à mão tem prioridade sobre a automática.',
    affiliateUrl: 'https://s.shopee.com.br/exemplo2', imageUrl: null, store: 'shopee', priceUpdatedAt: minutesAgo(1)
  }],
  ['Cupom', buildCouponMessage, {
    title: 'R$ 200 OFF em consoles', coupon: 'EXEMPLO200', endsAt: new Date(now.getTime() + 26 * 60 * 60 * 1000),
    affiliateUrl: 'https://www.awin1.com/cread.php?awinmid=17729&awinaffid=000000&clickref=telegram', imageUrl: null, store: 'awin'
  }],
  [`Recusada: preço de ${staleMinutes} min atrás`, buildOfferMessage, {
    title: 'Headset Gamer Sem Fio', price: 299, affiliateUrl: 'https://s.shopee.com.br/x', priceUpdatedAt: minutesAgo(staleMinutes)
  }],
  ['Recusada: sem link de afiliado', buildOfferMessage, { title: 'Teclado Mecânico RGB', price: 199, priceUpdatedAt: now }]
];

for (const [label, build, item] of examples) {
  console.log(`\n===== ${label} =====`);
  try {
    const { imageUrl, caption } = build(item, { ...messageConfig, now });
    console.log(`[imagem] ${imageUrl ?? '(sem imagem: sai só o texto)'}\n`);
    console.log(caption);
    console.log(`\n(${caption.length}/${DEFAULT_CAPTION_LIMIT} caracteres)`);
  } catch (err) {
    if (!(err instanceof MessageError)) throw err;
    console.log(`[não gerada: ${err.code}] ${err.message}`);
  }
}
