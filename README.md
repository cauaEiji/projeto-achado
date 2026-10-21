# Achadinhos Bot — MVP

Pré-requisitos: Node.js 22+, Docker Desktop com Docker Compose, bot Telegram e canal onde o bot é administrador.

## Início

```bash
cp .env.example .env
# Preencha TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID no .env
npm install
docker compose up -d
npm run db:migrate
npm run telegram:test
npm run dev
```

No PowerShell, use `Copy-Item .env.example .env` no lugar de `cp`.

Verifique http://localhost:3000/health. Para rodar o scanner a cada 15 minutos, defina `ENABLE_SCHEDULER=true` no `.env` e reinicie. Para uma varredura avulsa: `npm run offers:scan`. Testes: `npm test`.

## Rodando em container

```bash
docker compose --profile app up -d --build   # banco + migrations + bot
docker compose --profile app logs -f app
docker compose --profile app stop app        # encerramento limpo (SIGTERM)
```

O serviço `migrate` aplica as migrations e termina; o `app` só inicia depois dele.

## Produção

- Use a imagem do `Dockerfile`. Ela roda como usuário sem privilégios e não inclui o `.env`.
- Cadastre as variáveis do `.env.example` no painel da hospedagem, com `NODE_ENV=production` e a `DATABASE_URL` do banco gerenciado.
- Use `DATABASE_SSL=true`. Só use `DATABASE_SSL_REJECT_UNAUTHORIZED=false` se o provedor usar certificado autoassinado.
- Configure `node node_modules/sequelize-cli/lib/sequelize db:migrate` como comando de pré-deploy. Esquema e índices vivem só nas migrations; não use `sequelize.sync()`.
- Aponte o health check da plataforma para `GET /health`: responde 503 quando o banco não responde em 2s ou, com `ENABLE_SCHEDULER=true`, quando não há varredura com sucesso há mais de `HEALTH_MAX_SCAN_AGE_MINUTES` (padrão 60). Uma varredura só conta como sucesso se ao menos uma fonte (Shopee ou Awin) respondeu; pulada pelo lock de outra instância não conta. O corpo mostra `scanner.lastSuccessAt`, `scanner.lastFailureAt` e `scanner.failedSources` (fontes que falharam na última varredura).
- Dê ao processo pelo menos 30s entre o SIGTERM e o SIGKILL. O bot para de agendar, termina a publicação em andamento e fecha o banco (limite em `SHUTDOWN_TIMEOUT_MS`, padrão 25s).
- Várias instâncias são seguras: um advisory lock do Postgres garante uma única varredura por vez.
- A inicialização falha se uma regra for inválida, se `PUBLISH_ENABLED` não for `true` ou `false` (qualquer caixa), se `PUBLISH_ENABLED=true` não tiver as variáveis do Telegram ou se só uma das chaves da Shopee estiver definida.

## Como o bot decide publicar

1. Coleta ofertas das fontes configuradas (hoje: Shopee, por palavras-chave em `SHOPEE_KEYWORDS`).
2. Grava o preço observado: no máximo um por dia enquanto o preço não muda; qualquer mudança é gravada.
3. Calcula o preço de referência como a mediana do último preço de cada dia **anterior** a hoje, nos últimos `PRICE_HISTORY_LOOKBACK_DAYS` dias. Exige pelo menos `MIN_PRICE_HISTORY_SAMPLES` dias distintos. O preço riscado da loja é ignorado.
4. Publica se o desconto for >= `MIN_DISCOUNT_PERCENT`, o produto não tiver sido publicado nos últimos `PUBLICATION_COOLDOWN_DAYS` dias e o limite `MAX_DAILY_PUBLICATIONS` do dia não tiver sido atingido (maiores descontos primeiro).

Com os valores padrão, o bot precisa de **pelo menos 3 dias de coleta** antes da primeira publicação. Mantenha `PUBLISH_ENABLED=false` no começo: o scanner só mostra no log o que publicaria.

## Formato das mensagens

`src/domain/messageTemplate.js` gera `{ imageUrl, caption }` a partir de um objeto genérico (`title`, `price`, `priceType`, `coupon`, `affiliateUrl`, `imageUrl`, `description`, `store`, `priceUpdatedAt`). Não conhece nenhuma loja: uma loja nova só precisa converter os próprios dados para esse objeto. Para ver exemplos sem enviar nada: `npm run preview-message`.

```
💥 😱 {título, até 120 caracteres sem cortar palavra}

💸: [a partir de] R$ 2.069 {no pix | à vista | texto do dado}
📉: 27% abaixo do preço dos últimos dias (R$ 549,90)   ← só ofertas com preço de referência
💰: cupom: {CUPOM}                                       ← só com cupom
👉: {link de afiliado com rastreio}

{descrição: 2 a 3 frases}                                ← some se não houver

🕒 Preço verificado em dd/mm hh:mm. {MESSAGE_DISCLAIMER_TEXT}
#publi Link de afiliado: posso receber comissão pela compra.
```

- A descrição escrita à mão (`description`) tem prioridade. Sem ela, `src/domain/descriptions.js` monta frases por categoria (placa de vídeo, SSD, notebook, monitor, periférico) usando só o que está no título, sem IA. Para trocar a fonte da descrição, passe outra função em `describe`.
- Sem link de afiliado, ou com preço lido há mais de `MAX_PRICE_AGE_MINUTES`, a mensagem não é gerada (`MessageError` com o motivo em `code`).
- A legenda respeita o limite de 1024 caracteres da foto no Telegram; se passar, só a descrição é cortada.
- Cupons usam o mesmo formato, com validade (`⏰`) e sem preço.

## Shopee

1. Cadastre-se em https://affiliate.shopee.com.br e aguarde a aprovação.
2. No painel de afiliado, solicite acesso à Open API e copie o AppId e o Secret para `SHOPEE_APP_ID` e `SHOPEE_APP_SECRET`.
3. Rode `npm run offers:scan`. O erro `10035` significa que a conta ainda não tem acesso à Open API.

## Cupons Awin (KaBuM)

1. Na Awin, em Toolbox > API Credentials, gere o token e copie para `AWIN_API_TOKEN`.
2. Preencha `AWIN_PUBLISHER_ID` (seu ID de afiliado) e `AWIN_ADVERTISER_IDS` (KaBuM = `17729`).
3. Rode `npm run db:migrate` e `npm run offers:scan`: a mesma varredura coleta os cupons.

A cada varredura o bot busca as promoções ativas dos programas aprovados e publica as novas, uma única vez cada. Ignora as que vencem em menos de 1h e publica primeiro as que vencem antes, até `MAX_DAILY_COUPON_PUBLICATIONS` por dia. Esse limite é separado do limite das ofertas. Os links recebem `clickref=telegram`, visível no relatório Click References da Awin. Quando a promoção aponta para a página de um produto, a foto vem da imagem de compartilhamento (`og:image`) dessa página. Cupons de campanha saem só com texto.

O catálogo de produtos da KaBuM (Enhanced Feed) não está disponível pela API, então a KaBuM entra só com cupons, sem histórico de preços.

## Bot Telegram

1. Converse com @BotFather no Telegram e crie o bot com `/newbot`.
2. Crie um canal e adicione o bot como administrador com permissão para publicar.
3. Para um canal público, `TELEGRAM_CHAT_ID=@nome_do_canal` pode funcionar. Para canal privado, obtenha o ID numérico via `getUpdates` após uma publicação de teste; não compartilhe o token.
4. Rode `npm run telegram:test`.

## Limitações atuais

- Mercado Livre ainda não é suportado: não há API oficial de afiliados e a busca pública da API retorna 403.
- O banco usa credenciais de desenvolvimento: troque-as antes de expor qualquer serviço.
- Se o provedor do banco encerrar transações ociosas (`idle_in_transaction_session_timeout`) em menos tempo que uma varredura, o lock é liberado antes do fim; o índice único ainda impede publicar o mesmo produto duas vezes no dia.
- O serviço Telegram usa texto simples, sem parse_mode, para evitar injeção de formatação.
- Ofertas e cupons com imagem saem como foto com legenda (até 1024 caracteres). Se o Telegram recusar a foto, o bot envia só o texto.
- Um cupom cujo envio falhou não é tentado de novo.
