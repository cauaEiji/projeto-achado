import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

async function getHealth(options) {
  const server = createApp({ getScanStatus: () => ({ running: false }), ...options }).listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    return { status: res.status, body: await res.json() };
  } finally { server.close(); }
}

test('responde 200 quando o banco responde', async () => {
  const { status, body } = await getHealth({ checkDatabase: async () => {} });
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok', database: 'ok', scanner: { running: false } });
});

test('responde 503 sem expor o erro quando o banco falha', async () => {
  const { status, body } = await getHealth({ checkDatabase: async () => { throw new Error('senha errada para usuário x'); } });
  assert.equal(status, 503);
  assert.deepEqual(body, { status: 'error', database: 'unavailable' });
});

test('responde 503 quando o banco trava', async () => {
  const { status } = await getHealth({ checkDatabase: () => new Promise(() => {}), healthTimeoutMs: 50 });
  assert.equal(status, 503);
});

const HOUR_MS = 60 * 60 * 1000;
const now = new Date('2026-10-21T15:00:00Z');
const scanHealth = (scanner, extra = {}) => getHealth({
  checkDatabase: async () => {}, getScanStatus: () => scanner, scanMaxAgeMs: HOUR_MS, now: () => now, ...extra
});

test('responde 503 quando o último sucesso passou do limite', async () => {
  const lastSuccessAt = new Date(now - HOUR_MS - 1);
  const { status, body } = await scanHealth({ lastSuccessAt, running: false });
  assert.equal(status, 503);
  assert.deepEqual(body, { status: 'error', database: 'ok', scanner: { lastSuccessAt: lastSuccessAt.toISOString(), running: false } });
  assert.equal((await scanHealth({ lastSuccessAt: new Date(now - HOUR_MS), running: false })).status, 200);
});

test('sem nenhum sucesso, conta o limite a partir da inicialização', async () => {
  assert.equal((await scanHealth({ lastSuccessAt: null }, { startedAt: new Date(now - 10 * 60 * 1000) })).status, 200);
  assert.equal((await scanHealth({ lastSuccessAt: null }, { startedAt: new Date(now - 2 * HOUR_MS) })).status, 503);
});

test('sem limite (scheduler desligado) ignora o scanner', async () => {
  const { status } = await scanHealth({ lastSuccessAt: null }, { scanMaxAgeMs: null, startedAt: new Date(0) });
  assert.equal(status, 200);
});
