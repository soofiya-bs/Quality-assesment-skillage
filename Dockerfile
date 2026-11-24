# The database lives in /data: attach a persistent volume there.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY . .
RUN npm run build
ENV NODE_ENV=production DATABASE_URL=file:/data/skillage.db
EXPOSE 3000
CMD ["node", "scripts/start.mjs", "hosted"]
