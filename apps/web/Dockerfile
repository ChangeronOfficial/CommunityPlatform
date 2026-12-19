FROM oven/bun:1.4.2
WORKDIR /workspace
ENV NUXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN bun install --frozen-lockfile
COPY apps/web/nuxt.config.ts ./apps/web/nuxt.config.ts
COPY apps/web/app ./apps/web/app
COPY apps/web/server ./apps/web/server
COPY apps/api/src ./apps/api/src
WORKDIR /workspace/apps/web
EXPOSE 3000
CMD ["bun", "run", "dev"]
