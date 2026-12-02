FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci --no-audit --no-fund
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && mkdir -p /data && chown -R node:node /data /app/.next
USER node
ENV NODE_ENV=production DATABASE_URL=file:/data/menu.db PORT=3000
EXPOSE 3000
CMD ["sh","-c","touch /data/menu.db && npm run db:migrate && exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000"]
