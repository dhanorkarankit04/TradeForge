# TradeForge — Production Deployment & Optimization Guide

## 0. One-Click Cloud Deployment on Render.com (Live NSE/BSE Data)
GitHub Pages only serves static files (so it falls back to the Demo NSE Dataset). To run TradeForge with **live NSE & BSE feeds, real-time SSE streaming, intraday charts, and PDF exports** for free, deploy the full-stack container on Render using the included `render.yaml` Blueprint:

1. Push your repository to GitHub (make sure `render.yaml` and `Dockerfile` are committed).
2. Sign in to [dashboard.render.com](https://dashboard.render.com) with GitHub.
3. Click **New +** → **Blueprint**, select your TradeForge repository, and click **Apply**.
4. Render builds `Dockerfile` in the **Singapore** region (low latency to Indian exchanges), binds `PORT` automatically, and verifies `/api/health`.
5. *(Optional)* In Render Dashboard → **Environment**, add:
   - `GEMINI_API_KEY` — enables server-side AI research briefs.
   - `TRADEFORGE_LICENSE_KEY` — keeps your signed license active across free-tier container restarts.
   - `TRADEFORGE_OWNER_PASSWORD` & `TRADEFORGE_CONTACT_EMAIL` — configures your Owner Key Studio.

> **Note on Render Free Tier:** Free instances spin down after 15 minutes of inactivity and take ~30–50 seconds to wake on the first visit. Upgrade to Render Starter ($7/mo) for always-on instant access during market hours.

## 1. Self-Hosted VPS Deployment Topology
TradeForge also ships with a hardened production container stack (`Dockerfile`, `docker-compose.yml`, `nginx/tradeforge.conf`, and `deploy/backup_postgres.sh`):

| Service | Image / Build | Purpose | Health Check |
| --- | --- | --- | --- |
| `tradeforge` | Multi-stage Node 22 Alpine (non-root) | Express API, live NSE & official BSE SSE streamer, PDF engines & SPA | `GET /api/health` |
| `postgres` | `postgres:16-alpine` | Primary relational database for Django/VPS deployments | `pg_isready` |
| `redis` | `redis:7-alpine` | Cache + Celery broker (`allkeys-lru`, 256MB cap) | `redis-cli ping` |
| `nginx` | `nginx:1.27-alpine` | Reverse proxy, TLS termination point, security headers, unbuffered SSE | Upstream `/api/health` |

## 2. Quick-Start VPS Launch
1. Copy `.env.example` to `.env` and set strong secrets (`POSTGRES_PASSWORD`, optional `GEMINI_API_KEY`, `APP_URL`).
2. Start the full stack:
   ```bash
   docker compose up -d --build
   ```
3. Verify health and live NSE/BSE feed readiness:
   ```bash
   curl -fsS http://localhost:8080/api/health
   ```

## 3. Performance & Streaming Optimizations
- **Zero-Delay SSE Proxy**: `nginx/tradeforge.conf` explicitly disables `proxy_buffering` and sets `proxy_read_timeout 3600s` on `/api/market/stream` so 3-second NSE & official BSE India ticks stream without Nginx buffering lag.
- **Official BSE Scrip Directory Caching**: The 5,152-scrip BSE equity directory is cached in memory for 6 hours, keeping parallel BSE quote refreshes under ~750ms.
- **Compute-Once Technical Snapshots**: Indicator and Phase 4 swing-peak chart pattern computations execute once per instrument and feed Dashboard, Screener, Scanner, Alerts, and PDF Reports simultaneously.

## 4. Security Hardening Checklist
- Non-root container user (`tradeforge`) inside `Dockerfile`.
- Strict symbol, index code, document whitelist, and research digest payload sanitization on all server endpoints.
- Nginx `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers enabled.
- Research-only platform boundary enforced — no live broker execution credentials or order placement endpoints.

## 5. Automated Database Backups
Schedule `deploy/backup_postgres.sh` via cron (e.g. daily at 01:30 IST / 20:00 UTC):
```bash
0 20 * * * /opt/tradeforge/deploy/backup_postgres.sh >> /var/log/tradeforge-backup.log 2>&1
```
Backups are gzip-compressed and automatically pruned after 14 days (`RETENTION_DAYS=14`).
