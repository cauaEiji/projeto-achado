import { dayKey } from '../lib/time.js';

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// Preço de referência: mediana do último preço observado em cada dia ANTERIOR a hoje.
// Só confia no que o próprio bot observou; o preço "riscado" da loja é ignorado.
export function referencePrice(history, { now, minSamples }) {
  const today = dayKey(now);
  const lastPriceByDay = new Map();
  for (const { price, observedAt } of [...history].sort((a, b) => a.observedAt - b.observedAt)) {
    const day = dayKey(observedAt);
    if (day !== today) lastPriceByDay.set(day, Number(price));
  }
  return lastPriceByDay.size >= minSamples ? median([...lastPriceByDay.values()]) : null;
}

export const discountPercent = (reference, price) => Math.round(((reference - price) / reference) * 10000) / 100;

// Grava no máximo uma observação por dia enquanto o preço não muda; mudanças sempre são gravadas.
export function shouldRecordObservation(last, price, now) {
  return !last || Number(last.price) !== price || dayKey(last.observedAt) !== dayKey(now);
}
