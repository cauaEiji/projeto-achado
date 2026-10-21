// Busca em todas as fontes em paralelo. Uma fonte que falha não derruba as outras, mas entra na contagem.
export async function collectFromSources(sources, fetch, log) {
  const results = await Promise.all(sources.map(async (source) => {
    try { return await fetch(source); } catch (err) { log(`fonte ${source.name} falhou: ${err.message}`); return null; }
  }));
  const ok = results.filter((items) => items !== null);
  return { items: ok.flat(), responded: ok.length, failed: results.length - ok.length };
}

// Resultado de uma varredura para o monitoramento. null = pulada por lock (outra instância varrendo).
// Sucesso exige ao menos uma fonte respondendo; sem fontes configuradas não é sucesso nem falha.
export function runOutcome(run) {
  if (run === null) return 'skipped';
  if (run.responded > 0) return 'success';
  return run.failed > 0 ? 'failure' : 'idle';
}
