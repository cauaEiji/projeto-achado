import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBoolean } from '../src/lib/env.js';

test('aceita true/false em qualquer caixa e com espaços', () => {
  assert.equal(parseBoolean('X', 'true', false), true);
  assert.equal(parseBoolean('X', 'FALSE', true), false);
  assert.equal(parseBoolean('X', ' True ', false), true);
});

test('ausente ou vazio usa o padrão', () => {
  assert.equal(parseBoolean('X', undefined, true), true);
  assert.equal(parseBoolean('X', '', false), false);
  assert.equal(parseBoolean('X', '   ', true), true);
});

test('outro valor é erro com o nome da variável', () => {
  for (const value of ['sim', '1', 'yes', 'on', 'verdadeiro']) {
    assert.throws(() => parseBoolean('PUBLISH_ENABLED', value, false), new RegExp(`PUBLISH_ENABLED deve ser true ou false \\(recebido: ${value}\\)`));
  }
});
