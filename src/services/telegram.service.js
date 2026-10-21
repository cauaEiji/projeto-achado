import 'dotenv/config';
import axios from 'axios';

// Limite do Telegram para legenda de foto; acima disso a mensagem vai só como texto.
export const CAPTION_LIMIT = 1024;

// Com photoUrl, envia a foto com o texto na legenda. Se o Telegram recusar a foto (400, ex.: URL inacessível),
// reenvia só o texto. Erros de rede não caem no fallback: a foto pode ter sido publicada e duplicaria a oferta.
export async function sendTelegramMessage(text, { photoUrl, http = axios } = {}) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId } = process.env;
  if (!token || !chatId) throw new Error('Configure TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID');
  const call = (method, body) => request(http, `https://api.telegram.org/bot${token}/${method}`, { chat_id: chatId, ...body });

  if (photoUrl && text.length <= CAPTION_LIMIT) {
    try {
      return await call('sendPhoto', { photo: photoUrl, caption: text });
    } catch (err) {
      if (err.status !== 400) throw err;
      console.warn(`[telegram] foto recusada (${err.message}); enviando só o texto`);
    }
  }
  return call('sendMessage', { text, disable_web_page_preview: true });
}

async function request(http, url, body) {
  let data;
  try {
    ({ data } = await http.post(url, body, { timeout: 10000 }));
  } catch (err) {
    // O erro do axios carrega a URL com o token: nunca propagar o objeto original.
    const status = err.response?.status ?? err.code ?? 'sem resposta';
    const description = err.response?.data?.description ?? 'erro de rede';
    throw Object.assign(new Error(`Telegram falhou (${status}): ${description}`), { status: err.response?.status });
  }
  if (!data.ok) throw new Error('Telegram recusou a mensagem');
  return data.result;
}
