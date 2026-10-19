import { sendTelegramMessage } from '../src/services/telegram.service.js';
const message = await sendTelegramMessage('🤖 Bot de Achadinhos conectado! Mensagem de teste.');
console.log(`Mensagem enviada: ${message.message_id}`);
