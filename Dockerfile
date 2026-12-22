FROM node:22-bookworm-slim
ENV NODE_ENV=production DB_PATH=/data/ta-na-lista.db RUN_AS=node
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
COPY demo ./demo
# O disco da hospedagem chega como root. O serviço acerta o dono da pasta e larga o root antes de abrir a porta.
RUN mkdir /data
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "src/server.js"]
