FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./

RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm ci

COPY src ./src

RUN npm run build

FROM node:24-alpine AS runtime

WORKDIR /app

ARG APP_VERSION=dev
ENV NODE_ENV=production
ENV APP_VERSION=$APP_VERSION
ENV NODE_OPTIONS=--max-old-space-size=384
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts ./

RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm ci --omit=dev && rm -rf src

COPY --from=builder --chown=node:node /app/dist ./dist

USER node

EXPOSE 5000

CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec node dist/index.js"]
