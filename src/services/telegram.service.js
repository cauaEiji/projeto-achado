import 'dotenv/config';
import axios from 'axios';
export async function sendTelegramMessage(text) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId } = process.env;
  if (!token || !chatId) throw new Error('Configure TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID');
  let data;
  try {
    ({ data } = await axios.post(`https://api.telegram.org/bot${token}/sendMessage`,
      { chat_id: chatId, text, disable_web_page_preview: true }, { timeout: 10000 }));
  } catch (err) {
    // O erro do axios carrega a URL com o token: nunca propagar o objeto original.
    const status = err.response?.status ?? err.code ?? 'sem resposta';
    const description = err.response?.data?.description ?? 'erro de rede';
    throw new Error(`Telegram falhou (${status}): ${description}`);
  }
  if (!data.ok) throw new Error('Telegram recusou a mensagem');
  return data.result;
}
