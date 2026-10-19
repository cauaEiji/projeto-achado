export const TIMEZONE = 'America/Sao_Paulo';
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
// Dia civil no horário de Brasília, no formato AAAA-MM-DD.
export const dayKey = (date) => dayFormat.format(date);
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
