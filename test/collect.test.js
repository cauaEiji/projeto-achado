import test from 'node:test';
import assert from 'node:assert/strict';
import { collectFromSources, runOutcome } from '../src/lib/collect.js';

const ok = (name, items) => ({ name, fetch: async () => items });
const broken = (name) => ({ name, fetch: async () => { throw new Error('401'); } });

test('junta os itens e conta as fontes que responderam e as que falharam', async () => {
  const logs = [];
  const result = await collectFromSources([ok('shopee', [1, 2]), broken('awin'), ok('outra', [])], (s) => s.fetch(), (m) => logs.push(m));
  assert.deepEqual(result, { items: [1, 2], responded: 2, failed: 1 });
  assert.deepEqual(logs, ['fonte awin falhou: 401']);
});

test('fonte que responde sem itens conta como resposta', async () => {
  assert.deepEqual(await collectFromSources([ok('awin', [])], (s) => s.fetch(), () => {}), { items: [], responded: 1, failed: 0 });
});

test('sucesso só com ao menos uma fonte respondendo; pulada por lock não conta', () => {
  assert.equal(runOutcome({ responded: 1, failed: 1 }), 'success');
  assert.equal(runOutcome({ responded: 0, failed: 2 }), 'failure');
  assert.equal(runOutcome({ responded: 0, failed: 0 }), 'idle');
  assert.equal(runOutcome(null), 'skipped');
});
