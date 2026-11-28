# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm prisma generate && pnpm build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
# openssl is required by Prisma engines on Alpine. The Prisma CLI runs
# `migrate deploy` from the entrypoint, so the app container is self-contained
# (no separate migration service is needed when redeploying from Portainer).
# Install the CLI with npm overrides so its transitive dependencies use the
# patched effect/deepmerge-ts versions from the advisories.
RUN apk add --no-cache openssl \
  && addgroup -S nodejs && adduser -S nextjs -G nodejs \
  && mkdir -p /app/data/images /home/nextjs/.cache /opt/prisma \
  && chown -R nextjs:nodejs /app/data /home/nextjs \
  && printf '%s\n' '{"private":true,"dependencies":{"prisma":"6.19.3"},"overrides":{"effect":"3.22.1","deepmerge-ts":"8.0.2"}}' > /opt/prisma/package.json \
  && cd /opt/prisma && npm install --omit=dev --no-fund --no-audit \
  && ln -s /opt/prisma/node_modules/.bin/prisma /usr/local/bin/prisma
COPY docker/entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "server.js"]
