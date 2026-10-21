import test from 'node:test';
import assert from 'node:assert/strict';
import { sendTelegramMessage, CAPTION_LIMIT } from '../src/services/telegram.service.js';

process.env.TELEGRAM_BOT_TOKEN = '123:segredo';
process.env.TELEGRAM_CHAT_ID = '@canal';

function fakeHttp(responses) {
  const calls = [];
  return {
    calls,
    async post(url, body) {
      calls.push({ method: url.split('/').pop(), body });
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return { data: { ok: true, result: next } };
    }
  };
}
const rejected = (status) => Object.assign(new Error('falhou'), { response: { status, data: { description: 'Bad Request: wrong file' } } });

test('com foto, envia sendPhoto com o texto na legenda', async () => {
  const http = fakeHttp([{ message_id: 1 }]);
  const result = await sendTelegramMessage('oferta', { photoUrl: 'https://img/x.jpg', http });
  assert.equal(result.message_id, 1);
  assert.deepEqual(http.calls, [{ method: 'sendPhoto', body: { chat_id: '@canal', photo: 'https://img/x.jpg', caption: 'oferta' } }]);
});

test('sem foto, envia só o texto', async () => {
  const http = fakeHttp([{ message_id: 2 }]);
  await sendTelegramMessage('oferta', { http });
  assert.deepEqual(http.calls.map((c) => c.method), ['sendMessage']);
});

test('foto recusada (400) cai para texto', async () => {
  const http = fakeHttp([rejected(400), { message_id: 3 }]);
  const result = await sendTelegramMessage('oferta', { photoUrl: 'https://img/quebrada.jpg', http });
  assert.equal(result.message_id, 3);
  assert.deepEqual(http.calls.map((c) => c.method), ['sendPhoto', 'sendMessage']);
});

test('erro de rede na foto não reenvia (evita publicação duplicada) nem expõe o token', async () => {
  const http = fakeHttp([Object.assign(new Error('timeout https://api.telegram.org/bot123:segredo'), { code: 'ECONNABORTED' })]);
  await assert.rejects(sendTelegramMessage('oferta', { photoUrl: 'https://img/x.jpg', http }), (err) => {
    assert.doesNotMatch(err.message, /segredo/);
    return true;
  });
  assert.equal(http.calls.length, 1);
});

test('texto maior que o limite da legenda vai sem foto', async () => {
  const http = fakeHttp([{ message_id: 4 }]);
  await sendTelegramMessage('x'.repeat(CAPTION_LIMIT + 1), { photoUrl: 'https://img/x.jpg', http });
  assert.deepEqual(http.calls.map((c) => c.method), ['sendMessage']);
});
