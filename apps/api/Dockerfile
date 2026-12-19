FROM oven/bun:1.4.2
WORKDIR /workspace
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN bun install --frozen-lockfile --filter @myapp/api
COPY --chown=bun:bun apps/api/src ./apps/api/src
COPY --chown=bun:bun apps/api/drizzle.config.ts ./apps/api/drizzle.config.ts
COPY --chown=bun:bun apps/api/drizzle ./apps/api/drizzle
WORKDIR /workspace/apps/api
USER bun
EXPOSE 3001
CMD ["bun", "run", "start"]
