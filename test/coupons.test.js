import test from 'node:test';
import assert from 'node:assert/strict';
import { selectCoupons } from '../src/domain/coupons.js';
import { formatCouponMessage } from '../src/domain/message.js';

const now = new Date('2026-10-21T15:00:00Z');
const hours = (h) => new Date(now.getTime() + h * 60 * 60 * 1000);
const coupon = (id, extra = {}) => ({ source: 'awin', externalId: String(id), title: `C${id}`, startsAt: hours(-1), endsAt: hours(24), ...extra });

test('ignora já publicados, não iniciados e que vencem em menos de 1h', () => {
  const selected = selectCoupons([
    coupon(1),
    coupon(2),
    coupon(3, { startsAt: hours(2) }),
    coupon(4, { endsAt: hours(0.5) }),
    coupon(5, { endsAt: hours(-1) })
  ], { now, publishedKeys: new Set(['awin:2']), limit: 10 });
  assert.deepEqual(selected.map((c) => c.externalId), ['1']);
});

test('prioriza os que vencem primeiro, sem data por último, e respeita o limite', () => {
  const coupons = [coupon(1, { endsAt: null, startsAt: null }), coupon(2, { endsAt: hours(48) }), coupon(3, { endsAt: hours(2) }), coupon(3)];
  assert.deepEqual(selectCoupons(coupons, { now, publishedKeys: new Set(), limit: 10 }).map((c) => c.externalId), ['3', '2', '1']);
  assert.equal(selectCoupons(coupons, { now, publishedKeys: new Set(), limit: 1 }).length, 1);
  assert.deepEqual(selectCoupons(coupons, { now, publishedKeys: new Set(), limit: 0 }), []);
});

test('mensagem do cupom mostra código, validade no horário de Brasília e aviso de afiliado', () => {
  const text = formatCouponMessage({ title: 'R$ 200 OFF no Switch 2', code: 'NINTENDAO', endsAt: new Date('2026-10-22T13:00:00Z'), url: 'https://www.awin1.com/x' });
  assert.match(text, /🎟️ Cupom: NINTENDAO/);
  assert.match(text, /Válido até 22\/10\/2026,? 10:00/);
  assert.match(text, /🛒 https:\/\/www\.awin1\.com\/x/);
  assert.match(text, /Link de afiliado/);
  const semCodigo = formatCouponMessage({ title: 'Ofertas da semana', code: null, endsAt: null, url: 'https://www.awin1.com/y' });
  assert.doesNotMatch(semCodigo, /Cupom:|Válido/);
  assert.doesNotMatch(semCodigo, /\n\n\n/);
});
