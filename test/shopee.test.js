import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildAuthorization, buildOffersQuery, createShopeeSource, normalizeNode } from '../src/sources/shopee.source.js';

test('assina com SHA256(appId + timestamp + payload + secret)', () => {
  const expected = crypto.createHash('sha256').update('123' + '1700000000' + '{"query":"x"}' + 's3cr3t').digest('hex');
  assert.equal(buildAuthorization({ appId: '123', secret: 's3cr3t', payload: '{"query":"x"}', timestamp: 1700000000 }),
    `SHA256 Credential=123, Timestamp=1700000000, Signature=${expected}`);
});

test('escapa a palavra-chave na consulta', () => {
  assert.match(buildOffersQuery({ keyword: 'fone "pro"', page: 1, limit: 10 }), /keyword: "fone \\"pro\\""/);
});

test('normaliza item e descarta incompletos', () => {
  assert.deepEqual(normalizeNode({ itemId: 42, productName: 'Fone', offerLink: 'https://s.shopee.com.br/x', imageUrl: '', priceMin: '19.90', priceMax: '19.90' }),
    { source: 'shopee', externalId: '42', title: 'Fone', url: 'https://s.shopee.com.br/x', imageUrl: null, price: 19.9, priceIsMinimum: false });
  assert.equal(normalizeNode({ itemId: 1, productName: 'X', offerLink: 'u', priceMin: '10', priceMax: '15' }).priceIsMinimum, true);
  assert.equal(normalizeNode({ itemId: 1, productName: 'X', offerLink: 'u', priceMin: '10' }).priceIsMinimum, false);
  assert.equal(normalizeNode({ itemId: 1, productName: 'X', offerLink: 'u', priceMin: '0' }), null);
  assert.equal(normalizeNode({ itemId: 1, productName: 'X', priceMin: '10' }), null);
});

test('assina o mesmo corpo que envia e pagina até hasNextPage = false', async () => {
  const calls = [];
  const http = {
    async post(url, body, { headers }) {
      calls.push({ body, headers });
      const page = calls.length;
      return { data: { data: { productOfferV2: {
        nodes: [{ itemId: page, productName: `P${page}`, offerLink: 'l', priceMin: '10' }],
        pageInfo: { hasNextPage: page < 2 }
      } } } };
    }
  };
  const source = createShopeeSource({ appId: 'a', secret: 's', keywords: ['k'], pagesPerKeyword: 5, delayMs: 0, http });
  const offers = await source.fetchOffers();
  assert.equal(offers.length, 2);
  const [, timestamp] = calls[0].headers.Authorization.match(/Timestamp=(\d+)/);
  assert.equal(calls[0].headers.Authorization, buildAuthorization({ appId: 'a', secret: 's', payload: calls[0].body, timestamp }));
});

test('erros não expõem headers nem segredo', async () => {
  const http = { async post() { const err = new Error('boom'); err.config = { headers: { Authorization: 'segredo' } }; err.response = { status: 401 }; throw err; } };
  const source = createShopeeSource({ appId: 'a', secret: 's', keywords: ['k'], delayMs: 0, http });
  await assert.rejects(source.fetchOffers(), (err) => err.message === 'Shopee falhou (401)' && !JSON.stringify(err).includes('segredo'));
  const graphqlError = { async post() { return { data: { errors: [{ message: 'Invalid Signature', extensions: { code: 10020 } }] } }; } };
  await assert.rejects(createShopeeSource({ appId: 'a', secret: 's', keywords: ['k'], delayMs: 0, http: graphqlError }).fetchOffers(), /10020/);
});
