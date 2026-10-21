import test from 'node:test';
import assert from 'node:assert/strict';

// rules.js valida as variáveis ao ser importado: cada teste importa uma cópia nova com o ambiente desejado.
async function loadRules(env) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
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

test('rejeita limite do health inválido ou não maior que o intervalo de varredura', async () => {
  await assert.rejects(loadRules({ HEALTH_MAX_SCAN_AGE_MINUTES: '1h' }), /Regra inválida: healthMaxScanAgeMinutes/);
  await assert.rejects(loadRules({ HEALTH_MAX_SCAN_AGE_MINUTES: '15' }), /deve ser maior que SEARCH_INTERVAL_MINUTES/);
});
