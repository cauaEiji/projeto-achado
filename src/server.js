import 'dotenv/config';
import cron from 'node-cron';
import { createApp } from './app.js';
import { sequelize } from './config/database.js';
import { rules, assertRuntimeConfig } from './config/rules.js';
import { searchOffers, getScanStatus, stopScanning } from './jobs/searchOffers.job.js';
import { TIMEZONE } from './lib/time.js';

// Deve ser menor que o tempo que a plataforma espera antes de matar o processo (stop_grace_period no compose).
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS ?? 25000);

assertRuntimeConfig();
await sequelize.authenticate();

const schedulerEnabled = process.env.ENABLE_SCHEDULER === 'true';
const app = createApp({
  checkDatabase: () => sequelize.query('SELECT 1'),
  getScanStatus,
  // Sem o scheduler não há varreduras periódicas: o scanner não entra no health.
  scanMaxAgeMs: schedulerEnabled ? rules.healthMaxScanAgeMinutes * 60 * 1000 : null
});
const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => console.log(`API em http://localhost:${port}`));

let task = null;
if (schedulerEnabled) {
  task = cron.schedule(`*/${rules.searchIntervalMinutes} * * * *`, () => {
    searchOffers().catch((err) => console.error('[scanner] falhou:', err.stack ?? err));
  }, { timezone: TIMEZONE });
  console.log(`Scanner habilitado: a cada ${rules.searchIntervalMinutes} minutos`);
}

let shuttingDown = false;
async function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${reason}: encerrando`);
  setTimeout(() => { console.error('encerramento passou do limite; forçando saída'); process.exit(1); }, SHUTDOWN_TIMEOUT_MS).unref();
  task?.stop();
  await new Promise((resolve) => server.close(resolve));
  await stopScanning();
  await sequelize.close();
  console.log('encerrado');
  process.exit(process.exitCode ?? 0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// Estado desconhecido: registra, encerra com erro e deixa a plataforma reiniciar o processo.
process.on('unhandledRejection', (err) => { console.error('rejeição não tratada:', err?.stack ?? err); process.exitCode = 1; shutdown('erro inesperado'); });
process.on('uncaughtException', (err) => { console.error('exceção não tratada:', err.stack ?? err); process.exitCode = 1; shutdown('erro inesperado'); });
