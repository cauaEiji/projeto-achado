import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOfferMessage } from '../src/domain/message.js';

test('mostra preços em reais, desconto e aviso de afiliado', () => {
  const text = formatOfferMessage({ title: 'Fone', price: 79.9, referencePrice: 129.9, discountPercent: 38.49, url: 'https://s.shopee.com.br/x' });
  assert.match(text, /De R\$\s129,90 por R\$\s79,90 \(-38%\)/);
  assert.match(text, /https:\/\/s\.shopee\.com\.br\/x/);
  assert.match(text, /Link de afiliado/);
});

test('encurta títulos longos para caber na legenda da foto', () => {
  const text = formatOfferMessage({ title: 'a'.repeat(500), price: 10, referencePrice: 20, discountPercent: 50, url: 'https://s.shopee.com.br/x' });
  assert.match(text, /^🔥 a{199}…\n/);
  assert.ok(text.length <= 1024);
});
