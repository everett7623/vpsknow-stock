FROM node:22-alpine AS build

WORKDIR /app
ENV COREPACK_HOME=/usr/local/share/corepack

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps ./apps
COPY packages ./packages

RUN corepack enable && corepack prepare pnpm@11.6.0 --activate \
  && pnpm install --frozen-lockfile \
  && pnpm --filter @vpsknow/database db:generate \
  && find /app/node_modules -name 'libquery_engine-debian-openssl-3.0.x.so.node' -print -quit | grep -q . \
  && pnpm --filter @vpsknow/worker... build \
  && pnpm --filter @vpsknow/bot... build \
  && pnpm --filter @vpsknow/web build

FROM mcr.microsoft.com/playwright:v1.62.0-noble AS worker-runtime

WORKDIR /app
ENV NODE_ENV=production COREPACK_HOME=/usr/local/share/corepack

RUN corepack enable && corepack prepare pnpm@11.6.0 --activate && chmod -R a+rX /usr/local/share/corepack
COPY --from=build --chown=pwuser:pwuser /app /app

USER pwuser
CMD ["pnpm", "--filter", "@vpsknow/worker", "start"]

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production COREPACK_HOME=/usr/local/share/corepack

RUN corepack enable && corepack prepare pnpm@11.6.0 --activate && chmod -R a+rX /usr/local/share/corepack
COPY --from=build --chown=node:node /app /app

USER node
CMD ["pnpm", "--filter", "@vpsknow/web", "start"]
