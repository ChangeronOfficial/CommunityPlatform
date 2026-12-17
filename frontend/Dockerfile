FROM node:24-alpine
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY nuxt.config.ts ./
COPY app ./app
EXPOSE 3000
CMD ["npm", "run", "dev"]
