FROM oven/bun:1.4
WORKDIR /app

COPY package.json bun.lock ./
COPY app/package.json app/package.json
COPY server/package.json server/package.json
RUN bun install --frozen-lockfile --production --filter server

COPY server/src server/src
COPY server/drizzle server/drizzle

ENV NODE_ENV=production
EXPOSE 8080
USER bun
WORKDIR /app/server
CMD ["bun", "run", "start"]
