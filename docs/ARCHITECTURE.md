# TradeForge — System Architecture Blueprint

## 1. Purpose & Boundary
TradeForge is a personal Indian equity (NSE/BSE) stock research, technical analysis, strategy scanning, and trade-planning workbench. It is strictly a **decision-support platform**—actual trades are executed manually through Groww. No live broker order placement, order routing, or automated execution endpoints exist anywhere in the system.

> **Workspace Dual-Delivery Note**: In this AI Studio live preview workspace, TradeForge runs as an immediately usable React + TypeScript + Express + TradingView Lightweight Charts web application backed by local browser persistence and an optional server-side Gemini AI proxy. This `docs/` suite documents the complete production Python 3.12 / Django 5.2 LTS / PostgreSQL / Redis / Celery / Docker Compose monolith blueprint for private VPS deployment.

## 2. Production Django Monolith Architecture

```text
                    ┌──────────────────────────────┐
                    │   Nginx Reverse Proxy (TLS)  │
                    │  Static Cache + WebSockets   │
                    └──────────────┬───────────────┘
                                   │
                    ┌──────────────▼───────────────┐
                    │     Uvicorn ASGI Server      │
                    │  Django 5.2 LTS + Channels   │
                    │  Templates + HTMX + DRF API  │
                    └───────┬──────────────┬───────┘
                            │              │
         ┌──────────────────▼───┐      ┌───▼──────────────────┐
         │   PostgreSQL 16      │      │   Redis 7            │
         │  Normalized Models   │      │  Cache + Channels    │
         │  DecimalField + UTC  │      │  + Celery Broker     │
         └──────────────────────┘      └──────────┬───────────┘
                                                  │
                    ┌─────────────────────────────▼──────────────────────────┐
                    │       Independent Celery Workers + Celery Beat         │
                    │  Queues: market_data | scanner | patterns | backtest   │
                    │          | alerts | maintenance                        │
                    └─────────────────────────────┬──────────────────────────┘
                                                  │
                    ┌─────────────────────────────▼──────────────────────────┐
                    │      Reusable Python research_core/ (Framework-Free)   │
                    │  Providers (Groww/CSV/Mock) · Indicators (Pandas/NumPy)│
                    │  Patterns (SciPy) · Rules AST · Scoring · Risk Engine  │
                    └────────────────────────────────────────────────────────┘
```

## 3. Core Architectural Principles
1. **Framework-Independent `research_core/`**: Every mathematical indicator, pattern detector, JSON rule evaluator, scoring formula, position-size calculator, and backtest loop lives outside Django views/models so it can be unit-tested with pure synthetic DataFrames.
2. **Compute-Once Shared Indicators**: During a Nifty 500 scan, historical OHLCV candles are loaded once per instrument/timeframe and shared indicator arrays (EMA, SMA, RSI, MACD, ADX, ATR, Bollinger, Supertrend, VWAP, RVOL) are computed once and reused across all active strategies.
3. **Queue Isolation**: Long-running backtests run on the dedicated `backtest` Celery queue so they never starve scheduled `scanner` or `alerts` workers.
4. **Immutable Strategy Versions**: Every published strategy revision creates a new `StrategyVersion` record. Historical `StrategyScan` and `StrategyMatch` rows always link to the exact version that produced them; rollback creates a new version rather than mutating history.
5. **Timezones & Currency**: All database timestamps are stored in UTC (`USE_TZ = True`) and formatted to `Asia/Kolkata` (IST) in the presentation layer. Monetary values default to `INR` (`₹`) using `DecimalField(max_digits=14, decimal_places=4)`.
6. **Zero Live Order Execution & Strict Secret Isolation**: Broker API credentials (Groww tokens), AI API keys, and Telegram bot tokens are encrypted at rest via environment keys and never exposed to templates, JavaScript, or logs.

## 4. Assumptions & Unresolved External Dependencies
- **Groww Trade API Subscription**: Requires an active Groww Trading API subscription (`growwapi` Python SDK) for live/historical market data beyond the bundled demonstration dataset and CSV imports.
- **Fundamental Data Coverage**: Groww Trade API focuses on market quotes, historical OHLCV candles, and option chains; full quarterly/annual fundamental statements require a separate authorized fundamental data provider or CSV upload.
- **Exchange Calendar Maintenance**: NSE holiday calendars must be refreshed annually via a scheduled maintenance task.
