// Booleano de variável de ambiente: true/false em qualquer caixa; ausente ou vazio usa o padrão; outro valor é erro
// de configuração (ex.: "sim" ou "1" desligariam a opção sem aviso).
export function parseBoolean(name, value, defaultValue) {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return defaultValue;
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${name} deve ser true ou false (recebido: ${value})`);
}
