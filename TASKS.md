# TradeForge — Implementation Tasks (All Phases 1–9 Complete)

## Phase 1 & Architecture Blueprint Documentation
- [x] Create `docs/ARCHITECTURE.md` (Production Django monolith & live preview dual-delivery architecture)
- [x] Create `docs/DATABASE_SCHEMA.md` (Normalized PostgreSQL ER diagram & constraints)
- [x] Create `docs/UI_DESIGN_SYSTEM.md` (Pastel Light/Dark tokens, contrast, typography, 5 dark color palettes)
- [x] Create `docs/DATA_PROVIDERS.md` (Official Groww Trade API `growwapi` spec, live NSE/BSE & CSV providers)
- [x] Create `docs/STRATEGY_ENGINE.md` (Safe JSON AST rules, immutable versioning, 0–100 scoring)
- [x] Create `docs/PATTERN_DETECTION.md` (Chart & candlestick pattern lifecycle and ATR tolerances)
- [x] Create `docs/DEVELOPMENT_PLAN.md` (Phases 1–9 roadmap & performance targets)
- [x] Create `docs/TESTING.md` (Synthetic math & regression verification matrix)
- [x] Create `docs/DEPLOYMENT.md` (Production Docker Compose, Nginx SSE proxy & backup guide)
- [x] Create `README.md` with local run instructions and research-only boundary
- [x] Build in-app **Documents & PDF Center** (`GET /api/docs/all/pdf` & individual PDF exports for all 11 documents)

## Phase 2 — Live NSE & Official BSE Market Data + Technical Analysis
- [x] Live NSE (`.NS`) & Official BSE India (`api.bseindia.com` live equity LTP & live BSE SENSEX) market feeds
- [x] Real-time Server-Sent Events (SSE) zero-delay live tick streaming (`3s` / `5s` / `10s` / `30s`) with strict exchange isolation
- [x] Interactive Market Overview Benchmark Index Chart (`NIFTY 50`, `BSE SENSEX`, `NIFTY BANK`, `NIFTY IT`, `NIFTY 500`) + clickable KPI & benchmark drill-down cards
- [x] Full deterministic indicator engine (EMA, SMA, WMA, RSI, MACD, Bollinger Bands, ATR, ADX, Supertrend, VWAP, OBV, RVOL, Support/Resistance) + CSV OHLCV importer

## Phase 3 — Strategy Management, Screener & Smart Watchlists
- [x] Multi-condition AND/OR Stock Screener (General, Technical, Fundamental), presets, CSV export & promote-to-strategy
- [x] Strategy Library, Visual No-Code Strategy Builder (immutable versions, rollback, JSON import/export), Compute-Once Scanner & Scan History
- [x] Smart Watchlists (auto-populated & manual, pinning, tags, notes, CSV export)

## Phase 4 — Complete Candlestick & Swing-Peak Chart Pattern Suite
- [x] Exact Pine Script v6 12-candlestick pattern engine with 10 interactive chart overlay toggles
- [x] Full swing-peak & geometric chart pattern detector suite: Resistance Breakout, Support Breakdown, Rectangle Consolidation, Double Bottom, Double Top, Head & Shoulders, Inverse Head & Shoulders, Cup & Handle, Ascending/Descending/Symmetrical Triangles, Rising & Falling Wedges

## Phase 5 — Trade Planner, Paper Trades, Alerts & Research Journal
- [x] Directional Trade Planner & Stop-Loss Calculator (Entry, SL, T1–T3, R:R, Position Sizing, lifecycle status log)
- [x] Paper Trade Tracker (MFE/MAE, R-Multiple, one-click launch from Trade Plans, exit attribution, CSV export)
- [x] Alerts & Channels (Price, RSI, RVOL, Proximity & Pattern Invalidation rules, cooldown deduplication, channel config & trigger log)
- [x] Research Journal (Cross-instrument thesis/review entries, process discipline scoring, plan/paper-trade links, Markdown export)

## Phase 6 — Event-Driven Historical Backtesting Engine
- [x] Single-stock & multi-stock universe replay, zero look-ahead `bar[t+1]` open fills, conservative SL-first sequencing, Lightweight Charts equity curve & drawdown pane, Walk-Forward In-Sample/Out-of-Sample split, CSV ledger

## Phase 7 — Fundamental Filters, Dark Themes & Optional AI Research Assistant
- [x] Fundamental filters (PE, ROE, ROCE, Debt/Equity) + optional server-side Gemini AI proxy (`/api/ai/explain-stock`, `/api/ai/draft-strategy`)
- [x] Light/Dark/System mode + 5 Dark Color Palettes (RAL 6019 Pastel Green, Midnight Lavender, Obsidian Amber, Nordic Ocean, Graphite Rose) synced across UI & charts

## Phase 8 — Optimization & Production VPS Deployment Kit
- [x] Hardened multi-stage `Dockerfile` (non-root user, healthcheck)
- [x] `docker-compose.yml` (TradeForge app + PostgreSQL 16 + Redis 7 + Nginx reverse proxy)
- [x] `nginx/tradeforge.conf` (security headers, gzip, unbuffered SSE live streaming)
- [x] `deploy/backup_postgres.sh` (automated gzip PostgreSQL backups with 14-day retention) & `docs/DEPLOYMENT.md`

## Phase 9 — Reports & F&O Research (Option Chain, OI, PCR, IV, Greeks & Research PDF Digest)
- [x] Black-Scholes-Merton Option Pricing & Greeks Engine (Delta, Gamma, Theta, Vega, Rho, IV smile/skew, exact Max Pain solver, PCR OI/Volume, OI Buildup classification, ±1σ Expected Move)
- [x] Live-spot F&O Option Chain Workbench & Multi-Leg Strategy Payoff Lab (Long Call/Put, Bull Call Spread, Bear Put Spread, Iron Condor, Short Straddle, Long Strangle)
- [x] Server-side Daily Stock & F&O Research Digest PDF (`POST /api/reports/research-pdf`), Universe CSV, Option Chain CSV & Workspace JSON backup exports
