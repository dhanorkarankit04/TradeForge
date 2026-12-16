# TradeForge — Normalized PostgreSQL Database Schema

All models use UTC timestamps, `DecimalField` for monetary values and prices, UUID primary keys for externally referenced research entities, composite indexes on `(instrument_id, timeframe, timestamp)`, and strict unique constraints to prevent duplicate candles, scan results, strategy matches, and watchlist items.

## Entity Relationship Diagram

```text
┌──────────────┐       ┌──────────────────┐       ┌─────────────────────┐
│   Exchange   │──1:N──│    Instrument    │──1:N──│    MarketCandle     │
│ (NSE, BSE)   │       │ (symbol, isin)   │       │ (tf, ts_utc, OHLCV) │
└──────────────┘       └────┬────┬────┬───┘       └─────────────────────┘
                            │    │    │
               ┌────────────┘    │    └──────────────┐
               ▼                 ▼                   ▼
     ┌──────────────────┐ ┌──────────────┐  ┌─────────────────────┐
     │ IndexMembership  │ │ Fundamental  │  │  PatternDetection   │
     │ (Nifty 50/500)   │ │  Snapshot    │  │ (type, status, lvl) │
     └─────────┬────────┘ └──────────────┘  └─────────────────────┘
               │
               ▼
     ┌──────────────────┐
     │   MarketIndex    │
     └──────────────────┘

┌──────────────┐       ┌──────────────────┐       ┌─────────────────────┐
│   Strategy   │──1:N──│ StrategyVersion  │──1:N──│    StrategyScan     │
│ (owner, slug)│       │ (immutable JSON) │       │ (status, stats)     │
└──────┬───────┘       └──────────────────┘       └──────────┬──────────┘
       │                                                     │
       │ M:N (WatchlistStrategy)                             │ 1:N
       ▼                                                     ▼
┌──────────────┐       ┌──────────────────┐       ┌─────────────────────┐
│  Watchlist   │──1:N──│  WatchlistItem   │       │   StrategyMatch     │
│ (auto/manual)│       │ (pinned, notes)  │       │ (score, breakdown)  │
└──────────────┘       └──────────────────┘       └──────────┬──────────┘
                                                             │ 0..1
                                                             ▼
┌──────────────┐       ┌──────────────────┐       ┌─────────────────────┐
│  TradeSetup  │──1:N──│   TradeTarget    │       │  TradeSetupEvent    │
│ (entry, sl)  │       │ (T1, T2, T3)     │       │ (lifecycle history) │
└──────────────┘       └──────────────────┘       └─────────────────────┘
```

## Model Groups & Key Constraints

### 1. Market Data
- `Exchange` (`code` unique: `NSE`, `BSE`, `timezone`: `Asia/Kolkata`)
- `MarketCalendar` (`exchange`, `trading_date`, `is_holiday`, `session_open_utc`, `session_close_utc`; unique `(exchange, trading_date)`)
- `MarketIndex` (`code` unique: `NIFTY_50`, `NIFTY_100`, `NIFTY_200`, `NIFTY_500`, `NIFTY_NEXT_50`, sectoral indices)
- `Sector` & `Industry` (hierarchical taxonomy)
- `Instrument` (`id` UUID, `exchange`, `symbol`, `company_name`, `isin`, `sector`, `industry`, `market_cap_inr`, `is_active`; unique `(exchange, symbol)`)
- `InstrumentSpecification` (`lot_size`, `tick_size`, `series`, `face_value`)
- `InstrumentAlias` (provider-specific symbol mappings)
- `IndexMembership` (`index`, `instrument`, `effective_from`, `effective_to` — supports point-in-time backtesting to prevent survivorship bias)
- `DataProvider` & `BrokerConnection` (encrypted credentials, connection health, rate limit policy)
- `MarketCandle` (`instrument`, `timeframe`, `timestamp_utc`, `open`, `high`, `low`, `close`, `volume`, `data_source`, `is_adjusted`, `ingested_at_utc`; unique `(instrument, timeframe, timestamp_utc, data_source)`)
- `MarketQuote`, `CorporateAction`, `FundamentalSnapshot` (`published_at_utc` stored to avoid backtest look-ahead bias)

### 2. Analysis
- `IndicatorDefinition`, `IndicatorConfiguration`, `IndicatorSnapshot`
- `PatternDefinition`, `PatternDetection` (`pattern_type`, `timeframe`, `status`, `start_ts_utc`, `detected_ts_utc`, `confirmed_ts_utc`, `breakout_level`, `invalidation_level`, `quality_score`, `volume_confirmed`, `explanation`)
- `SupportResistanceLevel` (`level_type`, `price`, `strength`, `touches`, `timeframe`)
- `ScoreConfiguration` (check constraint ensuring weights sum to `100`) & `TechnicalScore`

### 3. Strategies & Scanning
- `Strategy` (`id` UUID, `name`, `category`, `status`: `draft|active|paused|archived`, `active_version`)
- `StrategyVersion` (`strategy`, `version_number`, `config_json`, `change_summary`, `parent_version`, `created_at_utc`; unique `(strategy, version_number)`, immutable after creation)
- `StrategyTemplate`, `StrategySchedule`
- `StrategyScan` (`status`, `total_instruments`, `processed_count`, `matched_count`, `failed_count`, `duration_ms`, `started_at_utc`, `completed_at_utc`)
- `StrategyScanResult`, `StrategyMatch` (unique `(scan, strategy_version, instrument)`), `StrategyMatchCondition`

### 4. Watchlists & Trade Research
- `Watchlist` (`name`, `is_smart`, `expiration_days`, `alerts_enabled`)
- `WatchlistItem` (`watchlist`, `instrument`, `is_pinned`, `status`: `active|invalidated`, `notes`, `tags`; unique `(watchlist, instrument)`)
- `WatchlistStrategy`, `WatchlistMatchHistory`
- `TradeSetup` (`direction`: `long|short`, `status`, `calculated_entry`, `override_entry`, `calculated_sl`, `override_sl`, `virtual_capital`, `risk_pct`, `position_size`, `charges_estimate`, `invalidation_notes`)
- `TradeSetupVersion`, `TradeTarget` (`target_index`: 1..3, `price`, `rr_ratio`), `TradeSetupEvent`
- `PaperTrade`, `PaperTradeEvent`, `ResearchNote`

### 5. Backtesting & Monitoring
- `BacktestDataset`, `BacktestRun` (linked to `StrategyVersion`), `BacktestTrade`, `BacktestMetric`
- `AlertRule`, `AlertEvent` (deduplication key + cooldown window), `Notification`, `NotificationDelivery`
- `BackgroundJob`, `AuditLog`, `ApplicationSettings`, `UserPreference`
