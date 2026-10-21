import test from 'node:test';
import assert from 'node:assert/strict';
import { createAwinSource, extractOgImage, normalizePromotion, withClickRef } from '../src/sources/awin.source.js';

const promotion = (id, extra = {}) => ({
  promotionId: id,
  type: 'voucher',
  title: 'R$ 200 OFF no Switch 2',
  url: 'https://www.kabum.com.br/produto/777177/switch-2',
  urlTracking: 'https://www.awin1.com/cread.php?awinmid=17729&awinaffid=1&ued=x',
  startDate: '2026-10-21T03:00:00+00:00',
  endDate: '2026-10-22T13:00:00+00:00',
  voucher: { code: 'NINTENDAO' },
  ...extra
});

test('normaliza promoção com link de afiliado e descarta incompletas', () => {
  assert.deepEqual(normalizePromotion(promotion(42)), {
    source: 'awin',
    externalId: '42',
    title: 'R$ 200 OFF no Switch 2',
    code: 'NINTENDAO',
    url: 'https://www.awin1.com/cread.php?awinmid=17729&awinaffid=1&clickref=telegram&ued=x',
    landingUrl: 'https://www.kabum.com.br/produto/777177/switch-2',
    startsAt: new Date('2026-10-21T03:00:00Z'),
    endsAt: new Date('2026-10-22T13:00:00Z')
  });
  assert.equal(normalizePromotion(promotion(1, { voucher: null })).code, null);
  assert.equal(normalizePromotion(promotion(1, { urlTracking: '' })), null);
});

test('clickref entra antes do destino sem recodificá-lo e substitui um já existente', () => {
  const ued = 'https%3A%2F%2Fwww.kabum.com.br%2Fproduto%2F1%3Fa%3D1%26b%3D2';
  assert.equal(withClickRef(`https://www.awin1.com/cread.php?awinmid=17729&awinaffid=1&ued=${ued}`, 'telegram'),
    `https://www.awin1.com/cread.php?awinmid=17729&awinaffid=1&clickref=telegram&ued=${ued}`);
  assert.equal(withClickRef('https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&p=https%3A%2F%2Floja.com', 'telegram'),
    'https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&clickref=telegram&p=https%3A%2F%2Floja.com');
  assert.equal(withClickRef('https://www.awin1.com/cread.php?awinmid=1&clickref=&awinaffid=2', 'telegram'),
    'https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&clickref=telegram');
  assert.equal(withClickRef('https://www.awin1.com/awclick.php', 'telegram'), 'https://www.awin1.com/awclick.php?clickref=telegram');
});

test('lê og:image em qualquer ordem de atributos e usa a foto grande da KaBuM', () => {
  assert.equal(extractOgImage('<meta property="og:image" content="https://images.kabum.com.br/produtos/fotos/1/x_123_m.jpg"/>'),
    'https://images.kabum.com.br/produtos/fotos/1/x_123_gg.jpg');
  assert.equal(extractOgImage('<meta content="https://cdn.loja.com/a.jpg?w=1&amp;h=2" name="og:image">'), 'https://cdn.loja.com/a.jpg?w=1&h=2');
  assert.equal(extractOgImage('<meta property="og:title" content="x">'), null);
  assert.equal(extractOgImage('<meta property="og:image" content="http://inseguro/a.jpg">'), null);
});

test('envia o token no header, filtra anunciantes e pagina até o total', async () => {
  const calls = [];
  const http = {
    async post(url, body, { headers }) {
      calls.push({ url, body, headers });
      const ids = body.pagination.page === 1 ? Array.from({ length: 200 }, (_, i) => i + 1) : [201];
      return { data: { data: ids.map((id) => promotion(id)), pagination: { total: 201 } } };
    }
  };
  const coupons = await createAwinSource({ token: 't0k3n', publisherId: 99, advertiserIds: [17729], http }).fetchCoupons();
  assert.equal(coupons.length, 201);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.awin.com/publisher/99/promotions');
  assert.equal(calls[0].headers.Authorization, 'Bearer t0k3n');
  assert.deepEqual(calls[0].body.filters, { membership: 'joined', status: 'active', type: 'all', advertiserIds: [17729] });
});

test('erros não expõem o token', async () => {
  const http = { async post() { const err = new Error('boom'); err.config = { headers: { Authorization: 'Bearer segredo' } }; err.response = { status: 401 }; throw err; } };
  await assert.rejects(createAwinSource({ token: 'segredo', publisherId: 1, http }).fetchCoupons(),
    (err) => err.message === 'Awin falhou (401)' && !JSON.stringify(err).includes('segredo'));
});

test('falha ao buscar a imagem vira null (cupom sai só com texto)', async () => {
  const fail = { async get() { throw new Error('403'); } };
  assert.equal(await createAwinSource({ token: 't', publisherId: 1, http: fail }).fetchImage('https://www.kabum.com.br/produto/1'), null);
  const ok = { async get() { return { data: '<meta property="og:image" content="https://img/x.jpg">' }; } };
  const source = createAwinSource({ token: 't', publisherId: 1, http: ok });
  assert.equal(await source.fetchImage('https://www.kabum.com.br/produto/1'), 'https://img/x.jpg');
  assert.equal(await source.fetchImage(null), null);
});
