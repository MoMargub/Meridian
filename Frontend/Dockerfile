# own layer so pnpm install is skipped on rebuilds that only touch app code
FROM node:22-alpine AS deps
WORKDIR /srv
RUN corepack enable && corepack prepare pnpm@10.34.4 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:22-alpine AS builder
WORKDIR /srv
RUN corepack enable && corepack prepare pnpm@10.34.4 --activate
COPY --from=deps /srv/node_modules ./node_modules
COPY . .
# rewrites() resolves and freezes this into routes-manifest.json at build time, not runtime
ARG API_BASE_URL=http://localhost:8000/v1
ENV API_BASE_URL=$API_BASE_URL
RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /srv
ENV NODE_ENV=production

RUN addgroup --system app && adduser --system --ingroup app app

COPY --from=builder /srv/public ./public
COPY --from=builder --chown=app:app /srv/.next/standalone ./
COPY --from=builder --chown=app:app /srv/.next/static ./.next/static

USER app
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0

CMD ["node", "server.js"]
