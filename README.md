# TradeForge

**Indian Stock (NSE & BSE) Research, Technical Analysis, Chart Studio, Formula Screener & Trade Planning Workbench**

TradeForge is an all-in-one equity research and decision-support platform designed for Indian market traders and investors. It combines live NSE/BSE charting, TradingView-style forecasting and volume-profile drawing tools, Chartink-style formula screening, strategy backtesting, seasonality heatmaps, F&O analytics, paper trading, and risk-managed trade planning.

> **Research & Education Only**: TradeForge never places live broker orders or executes automated trades. Nothing in this application constitutes financial or investment advice.

---

## Key Features

### Charting & Technical Analysis
- **Chart Studio (`Lightweight Charts`)**: Multi-timeframe candlestick/line/bar charts (`5m`, `15m`, `1H`, `1D`, `1W`), volume histogram, indicator library (EMA, SMA, VWAP, Bollinger Bands, Supertrend, RSI, MACD, ATR, Pivot/Auto Support & Resistance), and fixed-position indicator legends.
- **TradingView-Style Drawing & Forecasting Rail**:
  - **Forecasting**: Long Position & Short Position (red/green Stop Loss & Target zones, live Risk:Reward ratio, quantity & P&L sizing, draggable handles, floating editor bar), Position Forecast, Bars Pattern, and Ghost Feed.
  - **Volume-Based**: Anchored VWAP (with ±1σ bands), Fixed Range Volume Profile, and Anchored Volume Profile (24-row Up/Down histogram with POC, VAH, VAL).
  - **Measurers & Annotations**: Price Range, Date Range, Date & Price Range, Trendlines, Horizontal Rays, Fibonacci Retracements, Channels, and Callouts.
  - **Visibility Controls**: Ultra-transparent label pills so candlesticks stay visible behind text, per-drawing and global **Hide/Show Drawing** and **Hide/Show Text** toggles, Undo/Redo, and a Drawings Manager drawer.
- **Global Back / Forward Navigation**: Top-bar history navigation (`Alt + ←` / `Alt + →`) across both views and viewed symbols.

### Screening, Strategies & Backtesting
- **Chartink Formula Screener**: Multi-clause technical/fundamental formula screener with nested AND/OR logic, presets, sorting, and CSV export.
- **Multi-Condition Screener**: Technical & fundamental filters with compact/comfortable density, bulk watchlist adds, and one-click strategy promotion.
- **Strategy Library, Visual Builder & Scanner**: Prebuilt templates, visual rule builder, versioned history with rollback, JSON import/export, and full-universe scanning.
- **Backtesting Engine**: Historical signal simulation with win rate, expectancy, drawdown, equity curve, and trade log.

### Planning, Research & Portfolio Workflow
- **Stock Research**: Multi-timeframe overview, transparent 0–100 composite score breakdown, pattern detection, optional server-side AI research assistant, and downloadable PDF research digests.
- **Trade Planner & Stop-Loss Calculator**: Directional Long/Short validation, Entry/SL/T1–T3 calculators, INR position sizing with brokerage/slippage estimates, and setup lifecycle tracking.
- **Paper Trades, Smart Watchlists, Alerts & Research Journal**: Track simulated setups, tagged watchlists, price/condition alerts, and trade notes.
- **Seasonality & F&O Analytics**: Monthly return seasonality heatmaps and F&O/derivatives analytical views.
- **Owner License Studio**: Built-in 7-day machine-bound evaluation trial with offline cryptographic license verification (`RSA-2048` / `Ed25519`), in-app key generator for the owner, and one-click public-key repository lock.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TradingView Lightweight Charts, Lucide Icons, Motion
- **Backend**: Node.js (v20+), Express, TypeScript (`tsx`), PDFKit, `@google/genai` (optional server-side AI)
- **Deployment**: Docker multi-stage build, Docker Compose (Nginx + PostgreSQL + Redis blueprint), GitHub Actions CI

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 20+** (Node 22 LTS recommended)
- **npm** (or Bun)

### 1. Clone and install dependencies
```bash
git clone <your-github-repo-url>
cd tradeforge
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
```
Edit `.env` if you want to enable optional server-side AI features (`GEMINI_API_KEY`) or custom licensing variables. All core charting, indicators, screening, and backtesting work out of the box without any API key.

### 3. Run the development server
```bash
npm run dev
```
Open **http://localhost:3000** in your browser.

### Available Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Express API + Vite dev server on port `3000` |
| `npm run lint` | Runs TypeScript static type-checking (`tsc --noEmit`) |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `npm run preview` | Previews the built Vite bundle |
| `npm run clean` | Removes `dist/` and compiled build artifacts |

---

## Environment Variables

All supported variables are documented in [`.env.example`](.env.example):

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Server port (defaults to `3000`) |
| `GEMINI_API_KEY` | No | Server-side Gemini API key for optional AI research summaries & strategy drafting |
| `APP_URL` | No | Public application URL (e.g. `http://localhost:3000`) |
| `TRADEFORGE_PUBLIC_KEY` | No | Base64-encoded RSA-2048 / Ed25519 public key for license verification |
| `TRADEFORGE_PRIVATE_KEY` | No | Server-side private key for signing licenses (**never commit to Git**) |
| `TRADEFORGE_LICENSE_KEY` | No | Pre-installed signed license key for headless/server deployments |
| `TRADEFORGE_OWNER_PASSWORD` | No | Overrides the first-run Owner License Studio password |
| `TRADEFORGE_CONTACT_EMAIL` | No | Support email shown on trial expiry / license activation screens |

---

## Before Publishing or Sharing on GitHub

1. **Never commit secrets**: `.env`, `*.pem`, `*.key`, and local scratch folders are automatically excluded by `.gitignore`. Verify with `git status` before pushing.
2. **Optional — Lock your Public Verification Key**: If you plan to distribute TradeForge with your 7-day evaluation trial, open **Settings → Owner License Studio** and click **Lock Build for GitHub**. This writes only your **public** verification key into `server/licensePublicKey.ts` (safe for GitHub; it can only verify keys, never forge them) while keeping your private signing key strictly off the repository.
3. **CI Verification**: Pushing to `main` or opening a pull request automatically runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) to check for accidental private keys, run `npm run lint`, and run `npm run build`.

---

## Publish Live Website with GitHub Pages

TradeForge includes an automatic GitHub Pages workflow at [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml):

1. Push this repository to GitHub (`main` or `master` branch).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push a commit (or run **Actions → Deploy to GitHub Pages → Run workflow**). Your live site will publish at `https://<your-username>.github.io/<repo-name>/`.

> **Note on static hosting**: On GitHub Pages, all charting, TradingView-style drawing tools, indicators, Chartink screener, strategy builder, backtesting, seasonality, paper trading, and trade planning run directly in the browser using the built-in NSE dataset (with CSV OHLCV import support). Server-only features (live NSE/BSE proxy streaming, PDF generation, and AI summaries) require running the Node/Express server locally or via Docker/Cloud Run.

---

## Docker Deployment

```bash
cp .env.example .env
docker compose up -d --build
```
The production stack runs behind Nginx on `http://localhost:8080` (configurable via `HTTP_PORT` in `.env`) with SSE streaming support for live market ticks and a `/api/health` readiness endpoint.

Architecture and deployment reference documentation is available in [`docs/`](docs/).

---

## License & Contact

Copyright © 2026 **Ankit Dhanorkar** (`dhanorkarankit04@gmail.com`). All Rights Reserved.

See [`LICENSE`](LICENSE) for full Proprietary Evaluation & Commercial License terms and [`SECURITY.md`](SECURITY.md) for security reporting guidelines.
