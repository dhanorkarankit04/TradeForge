# TradeForge — Automated Testing & Validation Strategy

## 1. Testing Principles
- Use deterministic synthetic OHLCV datasets with mathematically known outputs to verify every indicator and rule before running against live market feeds.
- Strictly mock external providers (`growwapi`, Gemini AI, Telegram webhooks) in automated test suites.
- Never report tests as passing unless they have actually been executed against the current build.

## 2. Priority Test Matrix (Pytest + pytest-django Blueprint & TypeScript Engine Checks)
| Domain | Key Verification Cases |
| :--- | :--- |
| **Indicators** | SMA/EMA/WMA parity, Wilder RSI(14) convergence, MACD histogram sign, ATR(14) true range gaps, Bollinger bands std-dev, Supertrend flip points, zero look-ahead bias on historical bars |
| **Patterns** | Double Bottom/Top ATR tolerance matching, Breakout confirmation timestamp ≥ breakout candle close, Hammer/Engulfing body-to-wick thresholds |
| **Strategy Rules** | Nested AND/OR evaluation, `between` inclusive bounds, `crosses_above`/`crosses_below` requiring `t-1` and `t`, invalid operator rejection |
| **Versioning & Rollback** | Edit increments version number; old scan remains tied to `v1`; rollback appends `v3` without mutating `v1`/`v2` |
| **Scoring** | Weight validation enforcing sum = `100%`; explicit null handling when fundamentals are unavailable |
| **Smart Watchlists** | Auto-population deduplication `(watchlist, symbol)`; manually pinned stocks persist when strategy match expires |
| **Trade Planner** | Bullish SL < Entry < T1 < T2 < T3 enforcement; Bearish T3 < T2 < T1 < Entry < SL enforcement; risk-budget position sizing capped by available capital |
| **Data Integrity** | Rejecting malformed CSV rows (`high < low`, negative volume, missing timestamps); safe handling of stale/missing candles |
