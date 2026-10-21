import test from 'node:test';
import assert from 'node:assert/strict';
// Carrega o .env antes de qualquer cenário: ele só é lido uma vez e não pode sobrescrever o ambiente de um teste.
import 'dotenv/config';

// rules.js valida as variáveis ao ser importado: cada teste importa uma cópia nova com o ambiente desejado.
// Valor undefined remove a variável.
async function loadRules(env) {
  const saved = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return (await import(`../src/config/rules.js?${Math.random()}`)).rules;
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

test('limite do health padrão é 60 minutos e aceita outro valor', async () => {
  assert.equal((await loadRules({})).healthMaxScanAgeMinutes, 60);
  assert.equal((await loadRules({ HEALTH_MAX_SCAN_AGE_MINUTES: '90' })).healthMaxScanAgeMinutes, 90);
});

test('PUBLISH_ENABLED aceita true/false em qualquer caixa e fica desligado sem valor', async () => {
  assert.equal((await loadRules({ PUBLISH_ENABLED: 'True' })).publishEnabled, true);
  assert.equal((await loadRules({ PUBLISH_ENABLED: ' TRUE ' })).publishEnabled, true);
  assert.equal((await loadRules({ PUBLISH_ENABLED: 'False' })).publishEnabled, false);
  assert.equal((await loadRules({ PUBLISH_ENABLED: '' })).publishEnabled, false);
  assert.equal((await loadRules({ PUBLISH_ENABLED: undefined })).publishEnabled, false);
});

test('PUBLISH_ENABLED inválido impede a inicialização', async () => {
  await assert.rejects(loadRules({ PUBLISH_ENABLED: 'sim' }), /PUBLISH_ENABLED deve ser true ou false \(recebido: sim\)/);
  await assert.rejects(loadRules({ PUBLISH_ENABLED: '1' }), /PUBLISH_ENABLED deve ser true ou false/);
});

test('rejeita limite do health inválido ou não maior que o intervalo de varredura', async () => {
  await assert.rejects(loadRules({ HEALTH_MAX_SCAN_AGE_MINUTES: '1h' }), /Regra inválida: healthMaxScanAgeMinutes/);
  await assert.rejects(loadRules({ HEALTH_MAX_SCAN_AGE_MINUTES: '15' }), /deve ser maior que SEARCH_INTERVAL_MINUTES/);
});
