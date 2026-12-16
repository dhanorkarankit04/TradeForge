# TradeForge — Development Roadmap & Benchmarks (All Phases 1–9 Delivered)

## Phased Rollout Status
- **Phase 1 — Foundation & UI**: Core shell, Light/Dark/System modes + 5 dark color palettes (including RAL 6019 Pastel Green), collapsible sidebar, global stock search, documentation suite & PDF center. *(Completed)*
- **Phase 2 — Market Data & Technical Analysis**: Live NSE & official BSE India feeds with zero-delay SSE streaming, Market Overview benchmark index charts, CSV OHLCV import, deterministic indicator engine (EMA, SMA, WMA, RSI, MACD, Bollinger Bands, ATR, ADX, Supertrend, VWAP, OBV, RVOL), Support/Resistance, multi-timeframe Stock Research. *(Completed)*
- **Phase 3 — Strategy Management & Scanner**: No-code visual strategy builder, immutable versioning & rollback, JSON import/export, 10+ predefined templates, Stock Screener, compute-once Scanner Engine, configurable 0–100 scoring, Smart Watchlists. *(Completed)*
- **Phase 4 — Pattern Detection**: Exact Pine Script v6 12-candlestick pattern engine with interactive toggles + full swing-peak geometric chart pattern suite (Resistance Breakout, Support Breakdown, Rectangle Consolidation, Double Top/Bottom, Head & Shoulders, Inverse H&S, Cup & Handle, Ascending/Descending/Symmetrical Triangles, Rising & Falling Wedges). *(Completed)*
- **Phase 5 — Trade Planner, Paper Trades, Alerts & Journal**: Directional Trade Planner (Entry, SL, T1–T3, R:R, Position Sizing), Paper Trade Tracker (MFE/MAE/R-Multiple), Alerts & Channels with cooldown deduplication, Research Journal. *(Completed)*
- **Phase 6 — Event-Driven Backtesting**: Multi-stock & single-stock historical replay, walk-forward In-Sample/Out-of-Sample validation, conservative same-bar SL-first sequencing, Sharpe/Sortino/Drawdown metrics & equity curve. *(Completed)*
- **Phase 7 — Fundamental & AI Research**: Fundamental screening filters & optional server-side Gemini AI research assistant and natural-language strategy drafter. *(Completed)*
- **Phase 8 — Optimization & Production VPS Deployment**: Hardened multi-stage `Dockerfile`, `docker-compose.yml` (App + PostgreSQL 16 + Redis 7 + Nginx), `nginx/tradeforge.conf` with unbuffered SSE support, `deploy/backup_postgres.sh`, and `docs/DEPLOYMENT.md`. *(Completed)*
- **Phase 9 — Reports & F&O Research**: Live-spot Option Chain with exact Black-Scholes-Merton Greeks (Delta, Gamma, Theta, Vega, Rho), IV skew, OI Buildup, PCR, Max Pain solver, ±1σ Expected Move, Multi-Leg Strategy Payoff Lab, and server-side Daily Research Digest PDF / CSV / JSON exports. *(Completed)*

## Engineering Benchmark Targets
- Cached dashboard response p95 < 300ms
- Cached stock research payload p95 < 500ms
- Live SSE tick updates every 3 seconds with strict NSE/BSE exchange isolation
- Zero duplicate strategy matches or watchlist entries under concurrent runs
