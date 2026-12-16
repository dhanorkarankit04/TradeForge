# TradeForge — Market Data Providers & Groww Trade API Specification

## 1. Provider-Independent Architecture
Market data ingestion is abstracted behind clean provider interfaces so TradeForge works seamlessly with demonstration data, local CSV historical imports, and authorized live/historical broker feeds without coupling the technical analysis engine to any single vendor.

### Provider Interfaces
- `MarketDataProvider`: `discover_instruments()`, `fetch_historical_candles()`, `fetch_latest_quotes()`, `stream_quotes()`, `fetch_index_constituents()`, `fetch_market_calendar()`, `health_check()`
- `FundamentalDataProvider`: `fetch_fundamentals()`, `fetch_quarterly_results()`, `fetch_corporate_actions()` (strictly recording `published_at_utc` and never fabricating missing values)

### Implemented Providers
1. **`GrowwMarketDataProvider`** (Django production adapter — verified against official Groww Trade API docs at `https://groww.in/trade-api`)
2. **`CSVMarketDataProvider`** (Active in both web app and Django blueprint — imports validated OHLCV CSV files locally)
3. **`MockMarketDataProvider`** (Active deterministic NSE demonstration dataset — always explicitly badged as **Demonstration Data**, never represented as live prices)

## 2. Official Groww Trade API Verification Summary
Per Groww's official developer documentation (`growwapi` Python SDK):
- **SDK Package**: `pip install growwapi` (Python 3.9+, requires active Groww Trading API subscription; optional `pyotp` for TOTP authentication).
- **Authentication**: HTTP Bearer token (`Authorization: Bearer <ACCESS_TOKEN>`) + required header `X-API-VERSION: 1.0`. Supports API Key + Secret / TOTP programmatic token minting or daily manual approval via the Groww Cloud API Keys dashboard.
- **Historical Candles**: Retrieved via `groww.get_historical_candle_data(trading_symbol, exchange, segment, start_time, end_time, interval_in_minutes)`. Returns arrays of `[epoch_seconds, open, high, low, close, volume]`.
  - Intraday minute candles cover rolling windows (e.g., up to 3 months) with per-request date range caps; daily/weekly candles span multi-year histories.
  - Synchronization must chunk requests incrementally, validate missing candles against NSE market calendars, and respect `429 Too Many Requests` rate limits via exponential backoff with jitter.
- **Live Streaming**: Handled by `GrowwFeed` WebSocket client (`subscribe_live_data(GrowwAPI.SEGMENT_CASH, symbol)`).
- **Coverage Caveat**: Groww provides market quotes, historical OHLCV, and F&O option chains (`NSE`, `BSE`, `MCX`), but does **not** supply comprehensive historical fundamental statements—those must come from a separate authorized fundamental provider or CSV import.

## 3. Data Quality & Integrity Safeguards
- Store `data_source`, `exchange`, `timeframe`, `timestamp_utc`, `is_adjusted`, and `ingested_at_utc` on every candle.
- Reject OHLC anomalies (`high < max(open, close)`, `low > min(open, close)`, negative volume, NaN prices).
- Enforce token-bucket rate limiting and Redis quote caching to stay well inside provider quotas.
- Credentials live strictly in server-side environment variables / encrypted secrets and are never exposed to the browser.
