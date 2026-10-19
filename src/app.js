import express from 'express';

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`sem resposta em ${ms}ms`)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// checkDatabase e getScanStatus são injetados para o app poder ser testado sem banco.
export function createApp({ checkDatabase, getScanStatus, healthTimeoutMs = 2000 }) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', async (_req, res) => {
    try {
      await withTimeout(checkDatabase(), healthTimeoutMs);
      res.json({ status: 'ok', database: 'ok', scanner: getScanStatus() });
    } catch (err) {
      // Detalhes só no log: a rota é pública.
      console.error(`[health] banco indisponível: ${err.message}`);
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });
  return app;
}
