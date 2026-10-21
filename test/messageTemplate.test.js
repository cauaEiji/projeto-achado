import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfferMessage, buildCouponMessage, formatPrice, priceLabel, shortenTitle, MessageError, AFFILIATE_NOTICE
} from '../src/domain/messageTemplate.js';
import { loadMessageConfig, DEFAULT_DISCLAIMER } from '../src/config/message.js';

const now = new Date('2026-10-21T15:00:00Z'); // 12:00 em Brasília
const minutesAgo = (minutes) => new Date(now - minutes * 60 * 1000);
const product = (extra = {}) => ({
  title: 'Placa de Vídeo PNY RTX 5050 STD 8GB GDDR6 SingleFan NVIDIA GeForce',
  price: 2069,
  priceType: 'pix',
  coupon: 'ZAFADINHO10',
  affiliateUrl: 'https://tidd.ly/4yxwRQ3',
  imageUrl: 'https://img.example/rtx5050.jpg',
  description: 'Placa de vídeo excelente! Tem todas as novas tecnologias da NVIDIA.',
  store: 'loja',
  priceUpdatedAt: minutesAgo(5),
  ...extra
});
const build = (item, options = {}) => buildOfferMessage(item, { now, random: () => 0, disclaimer: DEFAULT_DISCLAIMER, ...options });
const refuses = (fn, code) => assert.throws(fn, (err) => err instanceof MessageError && err.code === code);

test('mensagem completa segue o modelo, com foto separada', () => {
  assert.deepEqual(build(product()), {
    imageUrl: 'https://img.example/rtx5050.jpg',
    caption: [
      '💥 😱 Placa de Vídeo PNY RTX 5050 STD 8GB GDDR6 SingleFan NVIDIA GeForce',
      '',
      '💸: R$ 2.069 no pix',
      '💰: cupom: ZAFADINHO10',
      '👉: https://tidd.ly/4yxwRQ3',
      '',
      'Placa de vídeo excelente! Tem todas as novas tecnologias da NVIDIA.',
      '',
      '🕒 Preço verificado em 21/10 11:55. Preço e estoque sujeitos a alteração.',
      AFFILIATE_NOTICE
    ].join('\n')
  });
});

test('sem cupom, a linha do cupom some sem deixar linha vazia', () => {
  const { caption } = build(product({ coupon: null }));
  assert.doesNotMatch(caption, /cupom|undefined|null/);
  assert.match(caption, /💸: R\$ 2\.069 no pix\n👉: https:\/\/tidd\.ly\/4yxwRQ3\n\n/);
  assert.equal(build(product({ coupon: '   ' })).caption, caption);
});

test('sem descrição, o bloco some sem deixar linha vazia', () => {
  const { caption } = build(product({ description: null }), { describe: () => null });
  assert.match(caption, /👉: https:\/\/tidd\.ly\/4yxwRQ3\n\n🕒 Preço verificado/);
  assert.doesNotMatch(caption, /\n\n\n|undefined|null/);
});

test('descrição escrita à mão tem prioridade; sem ela, usa a função substituível', () => {
  let called = false;
  const describe = () => { called = true; return 'Texto gerado por outra fonte.'; };
  assert.match(build(product(), { describe }).caption, /excelente/);
  assert.equal(called, false);
  assert.match(build(product({ description: '' }), { describe }).caption, /\n\nTexto gerado por outra fonte\.\n\n/);
});

test('sem descrição à mão, usa a descrição automática por categoria', () => {
  assert.match(build(product({ description: null })).caption, /\n\nPlaca de vídeo RTX 5050 de 8GB GDDR6\. Confira as especificações completas no link\.\n\n/);
});

test('título muito longo é encurtado sem cortar palavra', () => {
  const words = Array.from({ length: 60 }, (_, i) => `palavra${i}`).join(' ');
  const title = shortenTitle(words);
  assert.ok(title.length <= 120);
  assert.ok(title.endsWith('…'));
  const kept = title.slice(0, -1);
  assert.ok(words.startsWith(kept) && words[kept.length] === ' ');
  assert.equal(build(product({ title: words })).caption.split('\n')[0], `💥 😱 ${title}`);
  assert.equal(shortenTitle('  Fone   Bluetooth  '), 'Fone Bluetooth');
});

test('preço em pt-BR com e sem centavos', () => {
  assert.equal(formatPrice(2069), 'R$ 2.069');
  assert.equal(formatPrice(2069.9), 'R$ 2.069,90');
  assert.equal(formatPrice(99.99), 'R$ 99,99');
  assert.equal(formatPrice(1234567), 'R$ 1.234.567');
  assert.equal(formatPrice(19.999), 'R$ 20');
  assert.match(build(product({ price: 2069.9 })).caption, /💸: R\$ 2\.069,90 no pix/);
});

test('"no pix" só para preço de pix; sem tipo, à vista; outro texto vem do dado', () => {
  assert.equal(priceLabel('pix'), 'no pix');
  assert.equal(priceLabel('PIX'), 'no pix');
  assert.equal(priceLabel(null), 'à vista');
  assert.equal(priceLabel('no boleto'), 'no boleto');
  assert.match(build(product({ priceType: undefined })).caption, /💸: R\$ 2\.069 à vista/);
});

test('preço de variação mínima sai como "a partir de" e o desconto mostra o preço de referência', () => {
  const { caption } = build(product({ priceType: null, price: 79.9, priceIsMinimum: true, referencePrice: 129.9 }));
  assert.match(caption, /💸: a partir de R\$ 79,90 à vista\n📉: 38% abaixo do preço dos últimos dias \(R\$ 129,90\)\n/);
  assert.doesNotMatch(build(product({ referencePrice: 1000 })).caption, /📉/);
});

test('produto sem link de afiliado não gera mensagem', () => {
  refuses(() => build(product({ affiliateUrl: null })), 'MISSING_AFFILIATE_URL');
  refuses(() => build(product({ affiliateUrl: '  ' })), 'MISSING_AFFILIATE_URL');
  refuses(() => build(product({ affiliateUrl: 'http://tidd.ly/x' })), 'INVALID_AFFILIATE_URL');
  assert.throws(() => build(product({ affiliateUrl: undefined })), /sem link de afiliado: mensagem não gerada/);
});

test('preço desatualizado ou sem data não gera mensagem', () => {
  const hour = 60 * 60 * 1000;
  refuses(() => build(product({ priceUpdatedAt: minutesAgo(61) }), { maxPriceAgeMs: hour }), 'STALE_PRICE');
  assert.doesNotThrow(() => build(product({ priceUpdatedAt: minutesAgo(60) }), { maxPriceAgeMs: hour }));
  refuses(() => build(product({ priceUpdatedAt: null })), 'MISSING_PRICE_DATE');
  refuses(() => build(product({ priceUpdatedAt: 'ontem' })), 'MISSING_PRICE_DATE');
  refuses(() => build(product({ price: 0 })), 'INVALID_PRICE');
});

test('respeita o limite da legenda cortando só a descrição', () => {
  const description = Array.from({ length: 40 }, (_, i) => `Frase número ${i} sobre o produto.`).join(' ');
  const { caption } = build(product({ description }));
  assert.ok(caption.length <= 1024);
  assert.match(caption, /sobre o produto\.\n\n🕒 Preço verificado/);
  assert.ok(caption.endsWith(AFFILIATE_NOTICE));
  const semFrases = build(product({ description: 'palavra '.repeat(300) }), { captionLimit: 400 }).caption;
  assert.ok(semFrases.length <= 400);
  assert.match(semFrases, /palavra…\n\n🕒/);
  refuses(() => build(product(), { captionLimit: 100 }), 'CAPTION_TOO_LONG');
});

test('aviso de preço é opcional; o aviso de afiliado está sempre presente', () => {
  const { caption } = build(product(), { disclaimer: null });
  assert.match(caption, /🕒 Preço verificado em 21\/10 11:55\.\n#publi/);
  assert.doesNotMatch(caption, /sujeitos a alteração/);
});

test('emojis de abertura alternam entre as combinações configuradas', () => {
  const openers = ['💥 😱', '🔥 🤑', '🚨 😍'];
  assert.match(build(product(), { openers, random: () => 0 }).caption, /^💥 😱 /);
  assert.match(build(product(), { openers, random: () => 0.5 }).caption, /^🔥 🤑 /);
  assert.match(build(product(), { openers, random: () => 0.99 }).caption, /^🚨 😍 /);
});

test('cupom: código, validade em Brasília e link, sem linhas vazias sobrando', () => {
  const coupon = { title: 'R$ 200 OFF no Switch 2', coupon: 'NINTENDAO', endsAt: new Date('2026-10-22T13:00:00Z'), affiliateUrl: 'https://www.awin1.com/x', imageUrl: null };
  assert.deepEqual(buildCouponMessage(coupon, { random: () => 0 }), {
    imageUrl: null,
    caption: '💥 😱 R$ 200 OFF no Switch 2\n\n💰: cupom: NINTENDAO\n⏰: válido até 22/10/2026 10:00\n👉: https://www.awin1.com/x\n\n' + AFFILIATE_NOTICE
  });
  const semCodigo = buildCouponMessage({ title: 'Ofertas da semana', affiliateUrl: 'https://www.awin1.com/y' }, { random: () => 0 }).caption;
  assert.equal(semCodigo, `💥 😱 Ofertas da semana\n\n👉: https://www.awin1.com/y\n\n${AFFILIATE_NOTICE}`);
  refuses(() => buildCouponMessage({ title: 'Sem link' }), 'MISSING_AFFILIATE_URL');
});

test('configuração: padrões, aviso desligável e valores inválidos rejeitados', () => {
  assert.deepEqual(loadMessageConfig({}), { openers: ['💥 😱'], maxPriceAgeMs: 60 * 60 * 1000, disclaimer: DEFAULT_DISCLAIMER });
  assert.deepEqual(loadMessageConfig({ MESSAGE_OPENERS: '💥 😱| 🔥 🤑 |', MESSAGE_DISCLAIMER_ENABLED: 'FALSE', MAX_PRICE_AGE_MINUTES: '30' }),
    { openers: ['💥 😱', '🔥 🤑'], maxPriceAgeMs: 30 * 60 * 1000, disclaimer: null });
  assert.equal(loadMessageConfig({ MESSAGE_DISCLAIMER_TEXT: 'Confira o preço na loja.' }).disclaimer, 'Confira o preço na loja.');
  assert.throws(() => loadMessageConfig({ MESSAGE_DISCLAIMER_ENABLED: 'sim' }), /MESSAGE_DISCLAIMER_ENABLED deve ser true ou false/);
  assert.throws(() => loadMessageConfig({ MAX_PRICE_AGE_MINUTES: '1h' }), /MAX_PRICE_AGE_MINUTES/);
  assert.throws(() => loadMessageConfig({ MESSAGE_OPENERS: ' | ' }), /MESSAGE_OPENERS/);
});
