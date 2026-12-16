# Changelog

All notable changes to **TradeForge** are documented in this file.

## [1.0.0] - 2026-12-15

### Added
- **Chart Studio & TradingView-Style Tools**:
  - Grouped left drawing toolbar with Forecasting tools (Long Position, Short Position with red/green Stop Loss & Target boxes + Risk:Reward sizing, Position Forecast, Bars Pattern, Ghost Feed), Volume-Based tools (Anchored VWAP with ±1σ bands, Fixed Range Volume Profile, Anchored Volume Profile with POC/VAH/VAL), and Measurers (Price Range, Date Range, Date & Price Range).
  - Transparent chart drawing labels with crisp halos so candlesticks remain visible behind text.
  - Per-drawing and global Hide/Show Drawing and Hide/Show Text controls across the chart toolbar, legend, quick bar, and drawings drawer.
  - Fixed-position indicator legend layout so indicator prices display at the end without shifting action buttons.
- **Global Navigation History**:
  - Back and Forward navigation buttons in the top bar (`Alt + Left` / `Alt + Right`) tracking both views and selected stocks.
- **Screening, Strategies & Backtesting**:
  - Chartink Formula Screener, Multi-Condition Screener, Strategy Library, Visual Builder, Universe Scanner, and Historical Backtesting engine.
- **Research & Portfolio Suite**:
  - Stock Research with multi-timeframe charts & PDF research digest export, Trade Planner, Paper Trades, Smart Watchlists, Alerts, Seasonality, F&O Analytics, and Research Journal.
- **Licensing & Owner License Studio**:
  - 7-day machine-bound evaluation trial, offline RSA-2048/Ed25519 signature verification, in-app Owner License Studio for generating custom trial or permanent keys, and one-click public-key lock for GitHub distribution.
- **GitHub & Deployment Readiness**:
  - GitHub Actions CI workflow (private-key leak check, TypeScript lint, Vite production build), issue/PR templates, `.dockerignore`, `.editorconfig`, `SECURITY.md`, and updated Docker configuration.
