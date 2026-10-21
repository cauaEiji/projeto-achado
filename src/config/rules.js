import 'dotenv/config';
import { parseBoolean } from '../lib/env.js';
export const rules = Object.freeze({
  minDiscountPercent: Number(process.env.MIN_DISCOUNT_PERCENT ?? 20),
  searchIntervalMinutes: Number(process.env.SEARCH_INTERVAL_MINUTES ?? 15),
  maxDailyPublications: Number(process.env.MAX_DAILY_PUBLICATIONS ?? 12),
  maxDailyCouponPublications: Number(process.env.MAX_DAILY_COUPON_PUBLICATIONS ?? 6),
  minPriceHistorySamples: Number(process.env.MIN_PRICE_HISTORY_SAMPLES ?? 3),
  priceHistoryLookbackDays: Number(process.env.PRICE_HISTORY_LOOKBACK_DAYS ?? 30),
  publicationCooldownDays: Number(process.env.PUBLICATION_COOLDOWN_DAYS ?? 7),
  healthMaxScanAgeMinutes: Number(process.env.HEALTH_MAX_SCAN_AGE_MINUTES ?? 60),
  // Desligado por padrão: o scanner só coleta e mostra no log o que publicaria. Valor inválido impede a inicialização.
  publishEnabled: parseBoolean('PUBLISH_ENABLED', process.env.PUBLISH_ENABLED, false)
});

// Falha na inicialização em vez de rodar com uma regra inválida (ex.: "20%" vira NaN e nada seria publicado).
for (const [name, value] of Object.entries(rules)) {
  if (typeof value === 'number' && !(Number.isFinite(value) && value > 0)) throw new Error(`Regra inválida: ${name}=${value}`);
}
if (rules.minDiscountPercent >= 100) throw new Error('MIN_DISCOUNT_PERCENT deve ser menor que 100');
if (rules.searchIntervalMinutes !== 15) throw new Error('Este MVP suporta agendamento de 15 minutos');
// Menor ou igual ao intervalo, o health ficaria em 503 entre uma varredura e outra.
if (rules.healthMaxScanAgeMinutes <= rules.searchIntervalMinutes) throw new Error('HEALTH_MAX_SCAN_AGE_MINUTES deve ser maior que SEARCH_INTERVAL_MINUTES');

// Combinações de variáveis que só fazem sentido juntas; chamada pelo servidor na inicialização.
export function assertRuntimeConfig(env = process.env) {
  if (rules.publishEnabled && !(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID)) {
    throw new Error('PUBLISH_ENABLED=true exige TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID');
  }
  if (Boolean(env.SHOPEE_APP_ID) !== Boolean(env.SHOPEE_APP_SECRET)) {
    throw new Error('Defina SHOPEE_APP_ID e SHOPEE_APP_SECRET juntos');
  }
  if (Boolean(env.AWIN_API_TOKEN) !== Boolean(env.AWIN_PUBLISHER_ID)) {
    throw new Error('Defina AWIN_API_TOKEN e AWIN_PUBLISHER_ID juntos');
  }
}
