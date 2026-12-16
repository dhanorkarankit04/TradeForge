# Multi-stage hardened production container for TradeForge
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json bun.lock* package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Create non-root runtime user with writable home directory for license vault
RUN addgroup -S tradeforge && adduser -S -h /home/tradeforge tradeforge -G tradeforge \
  && mkdir -p /home/tradeforge/.tradeforge \
  && chown -R tradeforge:tradeforge /home/tradeforge

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/docs ./docs
COPY --from=builder /app/README.md ./README.md
COPY --from=builder /app/TASKS.md ./TASKS.md

USER tradeforge
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1'

CMD ["./node_modules/.bin/tsx", "server.ts"]
