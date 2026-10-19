FROM node:22-alpine

# tini como PID 1: repassa SIGTERM ao Node e recolhe processos órfãos.
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production

# Dependências primeiro: a camada só é refeita quando package*.json muda.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Só o necessário para rodar; os arquivos ficam com o root e o processo roda sem privilégios.
COPY .sequelizerc sequelize-config.cjs ./
COPY migrations ./migrations
COPY scripts ./scripts
COPY src ./src
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
