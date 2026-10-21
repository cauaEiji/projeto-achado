import 'dotenv/config';
import { DEFAULT_OPENERS } from '../domain/messageTemplate.js';
import { parseBoolean } from '../lib/env.js';

export const DEFAULT_DISCLAIMER = 'Preço e estoque sujeitos a alteração.';

// Opções do template de mensagens; falha na inicialização se alguma for inválida.
export function loadMessageConfig(env = process.env) {
  const openers = env.MESSAGE_OPENERS ? env.MESSAGE_OPENERS.split('|').map((opener) => opener.trim()).filter(Boolean) : [...DEFAULT_OPENERS];
  if (openers.length === 0) throw new Error('MESSAGE_OPENERS sem nenhuma combinação de emojis');
  const maxPriceAgeMinutes = Number(env.MAX_PRICE_AGE_MINUTES ?? 60);
  if (!(Number.isFinite(maxPriceAgeMinutes) && maxPriceAgeMinutes > 0)) throw new Error(`Configuração inválida: MAX_PRICE_AGE_MINUTES=${env.MAX_PRICE_AGE_MINUTES}`);
  const disclaimerEnabled = parseBoolean('MESSAGE_DISCLAIMER_ENABLED', env.MESSAGE_DISCLAIMER_ENABLED, true);
  return Object.freeze({
    openers: Object.freeze(openers),
    maxPriceAgeMs: maxPriceAgeMinutes * 60 * 1000,
    disclaimer: disclaimerEnabled ? (env.MESSAGE_DISCLAIMER_TEXT?.trim() || DEFAULT_DISCLAIMER) : null
  });
}

export const messageConfig = loadMessageConfig();
