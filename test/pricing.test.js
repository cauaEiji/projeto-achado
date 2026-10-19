import test from 'node:test';
import assert from 'node:assert/strict';
import { referencePrice, discountPercent, shouldRecordObservation } from '../src/domain/pricing.js';

const now = new Date('2026-10-19T15:00:00Z');
const at = (iso, price) => ({ observedAt: new Date(iso), price: String(price) });

test('exige o mínimo de dias distintos antes de hoje', () => {
  const history = [at('2026-10-17T12:00:00Z', 100), at('2026-10-18T12:00:00Z', 100), at('2026-10-19T12:00:00Z', 100)];
  assert.equal(referencePrice(history, { now, minSamples: 3 }), null);
});

test('usa a mediana do último preço de cada dia e ignora hoje', () => {
  const history = [
    at('2026-10-16T12:00:00Z', 90), at('2026-10-16T20:00:00Z', 100),
    at('2026-10-17T12:00:00Z', 120), at('2026-10-18T12:00:00Z', 110),
    at('2026-10-19T12:00:00Z', 50)
  ];
  assert.equal(referencePrice(history, { now, minSamples: 3 }), 110);
});

test('separa os dias pelo horário de Brasília', () => {
  // 02:00Z do dia 18 ainda é dia 17 em Brasília: os dois registros contam como um único dia.
  const history = [at('2026-10-17T20:00:00Z', 100), at('2026-10-18T02:00:00Z', 100), at('2026-10-15T12:00:00Z', 100)];
  assert.equal(referencePrice(history, { now, minSamples: 3 }), null);
});

test('calcula o desconto com duas casas', () => {
  assert.equal(discountPercent(150, 99.9), 33.4);
});

test('grava a primeira observação, mudanças de preço e uma por dia', () => {
  assert.equal(shouldRecordObservation(undefined, 10, now), true);
  assert.equal(shouldRecordObservation(at('2026-10-19T12:00:00Z', 10), 10, now), false);
  assert.equal(shouldRecordObservation(at('2026-10-19T12:00:00Z', 10), 9.9, now), true);
  assert.equal(shouldRecordObservation(at('2026-10-18T12:00:00Z', 10), 10, now), true);
});
