import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileText,
  PlusCircle,
  Radio,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { formatIST, parseOHLCVCsv } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  ExchangeId,
  RefreshIntervalSec,
} from '../types/tradeforge';
export { SettingsView } from './SettingsView';

const SAMPLE_CSV = `date,open,high,low,close,volume
2026-11-10,1410.00,1428.50,1404.20,1422.40,1842000
2026-11-11,1424.00,1439.80,1418.00,1435.60,2104500
2026-11-12,1436.00,1445.00,1426.10,1431.20,1690200
2026-11-13,1432.50,1449.00,1428.00,1446.80,2315000
2026-11-16,1447.00,1462.40,1441.50,1458.90,2640100
2026-11-17,1459.00,1468.20,1449.80,1454.10,1750400
2026-11-18,1455.20,1472.00,1451.00,1469.50,2480900
2026-11-19,1470.00,1478.60,1460.20,1464.80,1890300
2026-11-20,1465.00,1484.00,1462.50,1481.20,2915000
2026-11-23,1482.00,1490.50,1474.00,1486.40,2210000
2026-11-24,1487.00,1495.20,1478.50,1482.10,1640000
2026-11-25,1483.00,1498.80,1479.00,1496.50,2560000
2026-11-26,1497.00,1508.40,1490.00,1504.20,2780400
2026-11-27,1505.00,1514.00,1496.50,1501.80,1920100
2026-11-30,1502.50,1519.60,1499.00,1516.40,2650000
2026-12-01,1517.00,1528.00,1510.20,1524.90,2890200
2026-12-02,1525.00,1531.50,1514.00,1519.60,1830000
2026-12-03,1520.00,1538.40,1518.20,1535.10,3010500
2026-12-04,1536.00,1549.00,1531.50,1546.80,3240000
2026-12-07,1547.50,1562.20,1542.00,1559.40,3580200
2026-12-08,1560.00,1578.50,1555.00,1574.60,4120000`;

export function DataSourcesView({
  store,
  onSelectStock,
}: {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
}) {
  const {
    importCsvCandles,
    customCandlesBySymbol,
    notify,
    activeExchange,
    setActiveExchange,
    autoRefreshEnabled,
    setAutoRefreshEnabled,
    refreshIntervalSec,
    setRefreshIntervalSec,
    isSyncingLive,
    isStreamConnected,
    lastLiveSyncUtc,
    liveUpdatedCount,
    instruments,
    syncLiveTicksNow,
    addLiveInstrument,
  } = store;

  const [symbol, setSymbol] = useState('MYCUSTOM');
  const [companyName, setCompanyName] = useState('Custom NSE Equity');
  const [sector, setSector] = useState('IT');
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<boolean | null>(null);

  const [lookupTicker, setLookupTicker] = useState('');
  const [lookupExchange, setLookupExchange] = useState<ExchangeId>(activeExchange);
  const [lookupSector, setLookupSector] = useState('NSE/BSE Live');
  const [lookupLoading, setLookupLoading] = useState(false);

  useEffect(() => {
    setLookupExchange(activeExchange);
  }, [activeExchange]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setAiStatus(Boolean(d.aiConfigured)))
      .catch(() => setAiStatus(false));
  }, []);

  const handleLookupLiveTicker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupTicker.trim() || lookupLoading) return;
    setLookupLoading(true);
    const added = await addLiveInstrument(lookupTicker, lookupExchange, lookupSector);
    setLookupLoading(false);
    if (added) {
      setLookupTicker('');
      onSelectStock(added);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    if (!symbol || symbol === 'MYCUSTOM') {
      setSymbol(file.name.replace(/\.csv$/i, '').toUpperCase().slice(0, 14));
    }
  };

  const handleImport = () => {
    const res = parseOHLCVCsv(csvText);
    if (res.errors.length > 0 || res.candles.length < 20) {
      const msg =
        res.errors[0] ||
        `Parsed ${res.candles.length} valid candles; at least 20 candles are required for indicators.`;
      setParseFeedback(msg);
      notify(msg, 'danger');
      return;
    }
    importCsvCandles(symbol, companyName, sector, res.candles);
    setParseFeedback(
      `Imported ${res.candles.length} validated candles for ${symbol.toUpperCase()}${
        res.rejectedRows > 0 ? ` (${res.rejectedRows} malformed rows rejected)` : ''
      }.`
    );
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tradeforge-ohlcv-sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importedSymbols = Object.keys(customCandlesBySymbol);

  return (
    <div className="space-y-6">
      {/* Provider Registry Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-primary/50 bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-success" />
              Live NSE / BSE Feed
            </span>
            <span className="text-success font-semibold">
              {liveUpdatedCount > 0 ? `Active · ${activeExchange}` : 'Connecting'}
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Server-side live NSE (<code className="font-mono">.NS</code>) &amp; BSE (
            <code className="font-mono">.BO</code>) OHLCV candles, intraday <code className="font-mono">15m/1H</code>{' '}
            bars, and benchmark indices (Nifty 50, BSE Sensex, Nifty Bank, Nifty IT, Nifty 500).
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">CSVMarketDataProvider</span>
            <span className="text-success font-medium">Active · Local Import</span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Upload or paste custom historical OHLCV CSV data below. Explicit CSV uploads take priority over live feeds for backtesting custom datasets.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">GrowwMarketDataProvider</span>
            <span className="text-ink-muted font-medium">Django Blueprint</span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Specified in <code className="font-mono">docs/DATA_PROVIDERS.md</code> against official{' '}
            <code className="font-mono">growwapi</code> SDK (Bearer + <code className="font-mono">X-API-VERSION: 1.0</code>,{' '}
            <code className="font-mono">get_historical_candle_data()</code>, <code className="font-mono">GrowwFeed</code>). Credentials stay strictly server-side.
          </p>
        </div>
      </section>

      {/* Live NSE / BSE Sync Settings & On-Demand Symbol Lookup */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-success" />
              <span>Real-Time NSE / BSE Live Stream Controls</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {liveUpdatedCount}/{instruments.length} stocks streaming live {activeExchange} ticks
              {isStreamConnected ? ` every ${refreshIntervalSec}s` : ''}
              {lastLiveSyncUtc ? ` · Updated ${formatIST(lastLiveSyncUtc)}` : ''}.
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncingLive}
            onClick={() => void syncLiveTicksNow()}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLive ? 'animate-spin' : ''}`} />
            <span>{isSyncingLive ? `Updating ${activeExchange}...` : `Instant ${activeExchange} Tick`}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="font-medium text-ink mb-1.5">Primary Exchange Feed</div>
            <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
              {(['NSE', 'BSE'] as ExchangeId[]).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setActiveExchange(ex)}
                  className={`px-3.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                    activeExchange === ex
                      ? 'bg-surface text-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {ex} ({ex === 'NSE' ? '.NS' : '.BO'})
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-medium text-ink mb-1.5">Real-Time Live Stream</div>
            <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
              {[
                { label: 'Streaming', val: true },
                { label: 'Manual Only', val: false },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setAutoRefreshEnabled(opt.val)}
                  className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                    autoRefreshEnabled === opt.val
                      ? 'bg-surface text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-medium text-ink mb-1.5">Stream Update Cadence</div>
            <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
              {([3, 5, 10, 30] as RefreshIntervalSec[]).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={!autoRefreshEnabled}
                  onClick={() => setRefreshIntervalSec(sec)}
                  className={`px-2.5 py-1.5 rounded-md font-mono font-medium cursor-pointer disabled:opacity-45 ${
                    refreshIntervalSec === sec
                      ? 'bg-surface text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Fetch & Add Any Live NSE / BSE Stock */}
        <form
          onSubmit={handleLookupLiveTicker}
          className="pt-4 border-t border-line space-y-3"
        >
          <div>
            <h3 className="text-xs font-semibold text-ink">
              Fetch &amp; Add Any Live NSE / BSE Stock to Universe
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Enter any NSE or BSE ticker (e.g., <span className="font-mono">TITAN</span>,{' '}
              <span className="font-mono">ASIANPAINT</span>, <span className="font-mono">BAJAJ-AUTO</span>,{' '}
              <span className="font-mono">ADANIPORTS</span>) to load 1 year of live OHLCV history and open its chart.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <input
              type="text"
              value={lookupTicker}
              onChange={(e) => setLookupTicker(e.target.value.toUpperCase())}
              placeholder="Ticker symbol (e.g. TITAN)"
              className="sm:col-span-4 h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono font-semibold text-ink focus:outline-none focus:border-primary"
            />
            <select
              aria-label="Lookup exchange"
              value={lookupExchange}
              onChange={(e) => setLookupExchange(e.target.value as ExchangeId)}
              className="sm:col-span-2 h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink font-semibold"
            >
              <option value="NSE">NSE (.NS)</option>
              <option value="BSE">BSE (.BO)</option>
            </select>
            <input
              type="text"
              value={lookupSector}
              onChange={(e) => setLookupSector(e.target.value)}
              placeholder="Sector label"
              className="sm:col-span-3 h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={lookupLoading || !lookupTicker.trim()}
              className="sm:col-span-3 h-9 rounded-lg bg-primary text-white font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>{lookupLoading ? 'Fetching...' : 'Fetch Live Stock'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* CSV OHLCV Importer */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <Database className="h-4 w-4 text-primary" />
              <span>Import Historical NSE OHLCV Candles (CSV)</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Required headers: <span className="font-mono">date, open, high, low, close, volume</span> (minimum 20 completed bars).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="h-8 px-3 rounded-lg border border-line bg-surface-secondary text-xs text-ink flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Sample CSV
            </button>
            <label className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Load .CSV File
              <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">NSE Symbol</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono font-semibold text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Company Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Sector</label>
            <input
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
            />
          </div>
        </div>

        <textarea
          rows={8}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-lg bg-surface-secondary border border-line p-3 font-mono text-xs text-ink focus:outline-none focus:border-primary"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-ink-muted">
            Optional Server AI Proxy:{' '}
            <strong className={aiStatus ? 'text-success' : 'text-ink-muted'}>
              {aiStatus === null ? 'Checking...' : aiStatus ? 'Configured server-side' : 'Offline (deterministic engine active)'}
            </strong>
          </div>
          <button
            type="button"
            onClick={handleImport}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Validate &amp; Import Candles
          </button>
        </div>

        {parseFeedback && (
          <div className="rounded-lg bg-surface-secondary border border-line px-3.5 py-2 text-xs text-ink flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
            <span>{parseFeedback}</span>
          </div>
        )}

        {importedSymbols.length > 0 && (
          <div className="pt-3 border-t border-line">
            <div className="text-xs font-semibold text-ink mb-2">
              Imported CSV Instruments ({importedSymbols.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {importedSymbols.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectStock(sym)}
                  className="px-3 py-1.5 rounded-lg border border-line bg-surface-secondary hover:border-primary text-xs font-mono font-semibold text-ink cursor-pointer"
                >
                  {sym} ({customCandlesBySymbol[sym].length} bars)
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}



export function PlannedRoadmapView({ selectedLabel }: { selectedLabel: string | null }) {
  const modules = [
    {
      name: 'Reports & F&O',
      phase: 'Phase 9',
      detail:
        'Exportable PDF/CSV research digests plus NSE Index & Stock Option Chain, Open Interest buildup, PCR, IV, and Greeks research.',
    },
    {
      name: 'Production VPS Deployment (Django 5.2)',
      phase: 'Phase 8',
      detail:
        'Django 5.2 + PostgreSQL + Redis + Celery + Nginx Docker Compose deployment with live Groww Trade API ingestion and background alert workers.',
    },
  ];

  const docsList = [
    'docs/ARCHITECTURE.md',
    'docs/DATABASE_SCHEMA.md',
    'docs/UI_DESIGN_SYSTEM.md',
    'docs/DATA_PROVIDERS.md',
    'docs/STRATEGY_ENGINE.md',
    'docs/PATTERN_DETECTION.md',
    'docs/DEVELOPMENT_PLAN.md',
    'docs/TESTING.md',
    'TASKS.md',
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-xl border border-line bg-surface p-5 space-y-2">
        <div className="text-xs font-semibold text-primary">Planned Future Phase Module</div>
        <h2 className="text-base font-bold text-ink">
          {selectedLabel || 'TradeForge Extended Roadmap'}
        </h2>
        <p className="text-xs text-ink-muted leading-relaxed">
          TradeForge now includes the full Core Research Suite plus Phase 5 (Paper Trade Tracker with MFE/MAE, Alerts &amp; Channels with cooldown deduplication, and Research Journal) and Phase 6 (Event-Driven Historical Backtesting with Equity Curves &amp; Walk-Forward Validation). The remaining modules below are scoped for production VPS deployment and F&amp;O expansion.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {modules.map((m) => {
          const highlighted = selectedLabel === m.name;
          return (
            <div
              key={m.name}
              className={`rounded-xl border p-4 space-y-1.5 ${
                highlighted
                  ? 'border-primary bg-primary-soft/35'
                  : 'border-line bg-surface'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">{m.name}</span>
                <span className="font-mono text-[11px] text-primary">{m.phase}</span>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">{m.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-primary" />
          <span>Generated Django 5.2 / PostgreSQL Architecture Blueprints</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono text-ink-muted">
          {docsList.map((d) => (
            <div key={d} className="rounded-lg bg-surface-secondary/60 border border-line px-3 py-2">
              {d}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
