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
