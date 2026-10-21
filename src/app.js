import express from 'express';

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`sem resposta em ${ms}ms`)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// checkDatabase e getScanStatus são injetados para o app poder ser testado sem banco.
// scanMaxAgeMs: sem varredura com sucesso nesse intervalo, /health responde 503 (null = não verifica o scanner).
// Antes do primeiro sucesso, o intervalo conta a partir de startedAt.
export function createApp({ checkDatabase, getScanStatus, healthTimeoutMs = 2000, scanMaxAgeMs = null, startedAt = new Date(), now = () => new Date() }) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', async (_req, res) => {
    try {
      await withTimeout(checkDatabase(), healthTimeoutMs);
    } catch (err) {
      // Detalhes só no log: a rota é pública.
      console.error(`[health] banco indisponível: ${err.message}`);
      res.status(503).json({ status: 'error', database: 'unavailable' });
      return;
    }
    const scanner = getScanStatus();
    if (scanMaxAgeMs !== null && now() - (scanner.lastSuccessAt ?? startedAt) > scanMaxAgeMs) {
      console.error(`[health] nenhuma varredura com sucesso nos últimos ${scanMaxAgeMs / 60000} min`);
      res.status(503).json({ status: 'error', database: 'ok', scanner });
      return;
    }
    res.json({ status: 'ok', database: 'ok', scanner });
  });
  return app;
}
