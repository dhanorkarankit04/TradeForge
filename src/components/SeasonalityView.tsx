import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CalendarRange,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  aggregateCandlesToMonthly,
  buildSeasonalityMatrix,
  exportSeasonalityCsv,
  formatSeasonalityPct,
  PineTextSize,
  SEASONALITY_MONTHS,
  SeasonalityCell,
} from '../engine/seasonality';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatINR } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { ExchangeId, OHLCVCandle } from '../types/tradeforge';

interface SeasonalityViewProps {
  store: TradeForgeStore;
  initialSymbol?: string;
  onSelectStock: (symbol: string) => void;
}

interface MonthlyApiResponse {
  symbol: string;
  displayName: string;
  exchange: ExchangeId;
  upstreamTicker: string;
  isIndex: boolean;
  currency: string;
  currentPrice: number;
  marketTimeUtc: string;
  fetchedAtUtc: string;
  candles: OHLCVCandle[];
}

const BENCHMARK_OPTIONS = [
  { code: 'NIFTY 50', name: 'NSE Nifty 50', exchange: 'NSE' as ExchangeId },
  { code: 'BSE SENSEX', name: 'BSE Sensex 30', exchange: 'BSE' as ExchangeId },
  { code: 'NIFTY BANK', name: 'NSE Nifty Bank', exchange: 'NSE' as ExchangeId },
  { code: 'NIFTY IT', name: 'NSE Nifty IT', exchange: 'NSE' as ExchangeId },
  { code: 'NIFTY 500', name: 'NSE Nifty 500', exchange: 'NSE' as ExchangeId },
];

const TEXT_SIZE_CLASSES: Record<PineTextSize, { cell: string; pad: string; label: string }> = {
  auto: { cell: 'text-[12px]', pad: 'px-2 py-1.5', label: 'Auto' },
  tiny: { cell: 'text-[10.5px]', pad: 'px-1.5 py-1', label: 'Tiny' },
  small: { cell: 'text-[11.5px]', pad: 'px-2 py-1', label: 'Small' },
  normal: { cell: 'text-[12.5px]', pad: 'px-2.5 py-1.5', label: 'Normal' },
  large: { cell: 'text-[13.5px]', pad: 'px-2.5 py-2', label: 'Large' },
  huge: { cell: 'text-[15px]', pad: 'px-3 py-2.5', label: 'Huge' },
};

const START_YEAR_PRESETS = [2000, 2005, 2010, 2015, 2020];

export function SeasonalityView({
  store,
  initialSymbol,
  onSelectStock,
}: SeasonalityViewProps) {
  const generalDefaults = store.workspaceDefaults.general;
  const savedSeasonality = useMemo(
    () =>
      loadPageState<{
        selectedTarget: string;
        startYear: number;
        textSize: PineTextSize;
        colorMode: 'classic' | 'heatmap';
        showAnnualCol: boolean;
        sortOrder: 'asc' | 'desc';
      }>('seasonality', {
        selectedTarget: generalDefaults.seasonalityTarget || 'NIFTY 50',
        startYear: generalDefaults.seasonalityStartYear,
        textSize: 'auto',
        colorMode: generalDefaults.seasonalityColorMode,
        showAnnualCol: true,
        sortOrder: generalDefaults.seasonalitySortOrder,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [selectedTarget, setSelectedTarget] = useState<string>(
    initialSymbol || savedSeasonality.selectedTarget || 'NIFTY 50'
  );
  const [customTickerInput, setCustomTickerInput] = useState('');
  const [startYear, setStartYear] = useState<number>(() => savedSeasonality.startYear);
  const [textSize, setTextSize] = useState<PineTextSize>(() => savedSeasonality.textSize);
  const [colorMode, setColorMode] = useState<'classic' | 'heatmap'>(
    () => savedSeasonality.colorMode
  );
  const [showAnnualCol, setShowAnnualCol] = useState<boolean>(
    () => savedSeasonality.showAnnualCol
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(() => savedSeasonality.sortOrder);

  useEffect(() => {
    savePageState('seasonality', {
      selectedTarget,
      startYear,
      textSize,
      colorMode,
      showAnnualCol,
      sortOrder,
    });
  }, [selectedTarget, startYear, textSize, colorMode, showAnnualCol, sortOrder]);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const [inspectedCell, setInspectedCell] = useState<SeasonalityCell | null>(null);

  const [monthlyData, setMonthlyData] = useState<MonthlyApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState<boolean>(false);

  const currentIstMonthIdx = useMemo(
    () => new Date(Date.now() + 19_800 * 1000).getUTCMonth(),
    []
  );

  const snapshotsRef = useRef(store.dailySnapshotsBySymbol);
  snapshotsRef.current = store.dailySnapshotsBySymbol;
  const instrumentsRef = useRef(store.instruments);
  instrumentsRef.current = store.instruments;

  const fetchMonthly = useCallback(
    async (targetSymbol: string, exchange: ExchangeId, refresh = false) => {
      setLoading(true);
      setErrorMsg(null);
      setUsingFallback(false);

      try {
        const params = new URLSearchParams({
          symbol: targetSymbol,
          exchange,
        });
        if (refresh) params.set('refresh', '1');

        const res = await fetch(`/api/market/monthly?${params.toString()}`);
        if (!res.ok) {
          const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errPayload?.error || `Unable to load monthly history (${res.status}).`);
        }

        const payload = (await res.json()) as MonthlyApiResponse;
        setMonthlyData(payload);
        setInspectedCell(null);
      } catch (err: unknown) {
        // Fallback cleanly to aggregating locally stored candles if this is a loaded equity
        const localSnap = snapshotsRef.current[targetSymbol];
        const localInst = instrumentsRef.current.find((i) => i.symbol === targetSymbol);
        if (localSnap && localSnap.candles.length > 0) {
          const monthlyCandles = aggregateCandlesToMonthly(localSnap.candles);
          setMonthlyData({
            symbol: targetSymbol,
            displayName: localInst?.companyName ?? targetSymbol,
            exchange: localInst?.exchange ?? exchange,
            upstreamTicker: `${targetSymbol} (Local)`,
            isIndex: false,
            currency: 'INR',
            currentPrice: localSnap.close,
            marketTimeUtc: new Date().toISOString(),
            fetchedAtUtc: new Date().toISOString(),
            candles: monthlyCandles,
          });
          setUsingFallback(true);
          setErrorMsg(
            'Live multi-year monthly feed is temporarily unavailable; displaying local loaded history.'
          );
        } else {
          setMonthlyData(null);
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to load monthly seasonality history.'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchMonthly(selectedTarget, store.activeExchange, false);
  }, [selectedTarget, store.activeExchange, fetchMonthly]);

  const matrix = useMemo(() => {
    if (!monthlyData || monthlyData.candles.length === 0) return null;
    return buildSeasonalityMatrix(monthlyData.candles, startYear);
  }, [monthlyData, startYear]);

  const displayRows = useMemo(() => {
    if (!matrix) return [];
    return sortOrder === 'asc' ? matrix.rows : [...matrix.rows].reverse();
  }, [matrix, sortOrder]);

  const currentMonthStat = matrix ? matrix.monthStats[currentIstMonthIdx] : null;
  const activeMonthStat =
    matrix && selectedMonthIdx !== null ? matrix.monthStats[selectedMonthIdx] : null;

  const isEquityInStore = useMemo(
    () => Boolean(monthlyData && !monthlyData.isIndex),
    [monthlyData]
  );

  const handleLoadCustomTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTickerInput
      .trim()
      .toUpperCase()
      .replace(/\.(NS|BO)$/i, '')
      .replace(/[^A-Z0-9&\s-]/g, '');
    if (!cleaned) return;
    setSelectedTarget(cleaned);
    setCustomTickerInput('');
  };

  const handleExportCsv = () => {
    if (!matrix || !monthlyData) return;
    const csv = exportSeasonalityCsv(monthlyData.exchange, monthlyData.symbol, matrix);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TradeForge-Seasonality-${monthlyData.exchange}-${monthlyData.symbol.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    store.notify(`Exported monthly seasonality CSV for ${monthlyData.symbol}.`, 'success');
  };

  const getCellStyle = (val: number | null, isAggregate = false): React.CSSProperties => {
    if (val === null) return {};
    if (val === 0) {
      return {
        backgroundColor: isAggregate ? 'rgba(148, 163, 184, 0.22)' : 'rgba(148, 163, 184, 0.12)',
      };
    }

    if (colorMode === 'classic') {
      // Mirrors Pine Script color.new(color.green/red, 80) for data cells and 50 for aggregates
      const alpha = isAggregate ? 0.28 : 0.16;
      return {
        backgroundColor:
          val > 0 ? `rgba(22, 163, 74, ${alpha})` : `rgba(220, 38, 38, ${alpha})`,
      };
    }

    // Heatmap intensity mode scaled smoothly to max absolute return
    const scaleCap = Math.min(Math.max(matrix?.maxAbsReturn ?? 0.15, 0.08), 0.25);
    const ratio = Math.min(Math.abs(val) / scaleCap, 1);
    const alpha = isAggregate ? 0.22 + ratio * 0.26 : 0.09 + ratio * 0.32;
    return {
      backgroundColor:
        val > 0 ? `rgba(22, 163, 74, ${alpha.toFixed(3)})` : `rgba(220, 38, 38, ${alpha.toFixed(3)})`,
    };
  };

  const sizeStyle = TEXT_SIZE_CLASSES[textSize];

  // SVG chart scaling for 12-month average bar profile
  const maxAbsAvg = useMemo(() => {
    if (!matrix) return 0.03;
    return Math.max(0.015, ...matrix.monthStats.map((m) => Math.abs(m.avg)));
  }, [matrix]);

  return (
    <div className="space-y-6">
      {/* Page Title & Clean Metadata Line */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <CalendarRange className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>Seasonality Monthly v2.0</span>
            <span aria-hidden="true">·</span>
            <span>Monthly Close-to-Close Returns</span>
            <span aria-hidden="true">·</span>
            <span>
              {usingFallback
                ? 'Local History Fallback'
                : monthlyData
                  ? `Live ${monthlyData.exchange} Monthly Feed`
                  : `Live ${store.activeExchange} Feed`}
            </span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink text-balance">
            Monthly Seasonality Performance Matrix
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEquityInStore && monthlyData && (
            <button
              type="button"
              onClick={() => onSelectStock(monthlyData.symbol)}
              className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-primary" />
              <span>Open {monthlyData.symbol} Chart</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchMonthly(selectedTarget, store.activeExchange, true)}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
            <span>{loading ? 'Loading...' : 'Refresh Monthly'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!matrix}
            className="h-9 px-4 rounded-lg bg-primary text-white hover:opacity-95 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Pine Script Inputs & Controls Toolbar */}
      <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 items-end">
          {/* Instrument / Benchmark Selector */}
          <div className="xl:col-span-4 space-y-1.5">
            <label
              htmlFor="seasonality-symbol-select"
              className="block text-xs font-medium text-ink-muted"
            >
              Index or {store.activeExchange} Stock
            </label>
            <select
              id="seasonality-symbol-select"
              value={
                BENCHMARK_OPTIONS.some((b) => b.code === selectedTarget) ||
                store.instruments.some((i) => i.symbol === selectedTarget)
                  ? selectedTarget
                  : '__CUSTOM__'
              }
              onChange={(e) => {
                if (e.target.value !== '__CUSTOM__') {
                  setSelectedTarget(e.target.value);
                }
              }}
              className="w-full h-9 rounded-lg border border-line bg-surface-secondary px-3 text-sm font-medium text-ink focus:outline-none focus:border-primary"
            >
              {!BENCHMARK_OPTIONS.some((b) => b.code === selectedTarget) &&
                !store.instruments.some((i) => i.symbol === selectedTarget) && (
                  <option value="__CUSTOM__">{selectedTarget} (Custom Symbol)</option>
                )}
              <optgroup label="Indian Benchmark Indices">
                {BENCHMARK_OPTIONS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={`${store.activeExchange} Stocks (${store.instruments.length})`}>
                {store.instruments.map((inst) => (
                  <option key={inst.symbol} value={inst.symbol}>
                    {inst.symbol} — {inst.companyName}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Fetch Any Custom NSE/BSE Ticker */}
          <form onSubmit={handleLoadCustomTicker} className="xl:col-span-3 space-y-1.5">
            <label
              htmlFor="seasonality-custom-symbol"
              className="block text-xs font-medium text-ink-muted"
            >
              Lookup Any {store.activeExchange} Ticker
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" />
                <input
                  id="seasonality-custom-symbol"
                  type="text"
                  value={customTickerInput}
                  onChange={(e) => setCustomTickerInput(e.target.value)}
                  placeholder="e.g. TATAPOWER, M&M"
                  className="w-full h-9 rounded-lg border border-line bg-surface-secondary pl-8 pr-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-3 rounded-lg border border-line bg-surface-secondary hover:bg-surface text-xs font-semibold text-ink whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load
              </button>
            </div>
          </form>

          {/* Start Year (Pine Script i_year_start) */}
          <div className="xl:col-span-2 space-y-1.5">
            <label
              htmlFor="seasonality-start-year"
              className="block text-xs font-medium text-ink-muted"
            >
              Start Year
            </label>
            <input
              id="seasonality-start-year"
              type="number"
              min={1990}
              max={new Date().getFullYear()}
              value={startYear}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed >= 1990 && parsed <= 2035) {
                  setStartYear(Math.floor(parsed));
                }
              }}
              className="w-full h-9 rounded-lg border border-line bg-surface-secondary px-3 text-sm font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
            />
          </div>

          {/* Text Size (Pine Script i_text_size) */}
          <div className="xl:col-span-3 space-y-1.5">
            <label
              htmlFor="seasonality-text-size"
              className="block text-xs font-medium text-ink-muted"
            >
              Table Text Size
            </label>
            <div className="flex items-center gap-1 p-0.5 rounded-lg border border-line bg-surface-secondary h-9">
              {(Object.keys(TEXT_SIZE_CLASSES) as PineTextSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setTextSize(sz)}
                  className={`flex-1 h-7 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    textSize === sz
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {TEXT_SIZE_CLASSES[sz].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Secondary Quick Controls Row */}
        <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-muted mr-1">Start Year Presets:</span>
            {START_YEAR_PRESETS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setStartYear(yr)}
                className={`h-7 px-2.5 rounded-md text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  startYear === yr
                    ? 'bg-primary-soft text-primary'
                    : 'bg-surface-secondary text-ink-muted hover:text-ink'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Color Style Toggle */}
            <div className="inline-flex items-center rounded-lg border border-line bg-surface-secondary p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setColorMode('classic')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  colorMode === 'classic'
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Pine Classic
              </button>
              <button
                type="button"
                onClick={() => setColorMode('heatmap')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  colorMode === 'heatmap'
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Heatmap Scale
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAnnualCol((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showAnnualCol
                  ? 'border-primary/40 bg-primary-soft text-primary'
                  : 'border-line bg-surface-secondary text-ink-muted hover:text-ink'
              }`}
            >
              {showAnnualCol ? 'Annual Col: On' : 'Annual Col: Off'}
            </button>

            <button
              type="button"
              onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary hover:bg-surface text-xs font-medium text-ink flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-ink-muted" />
              <span>{sortOrder === 'asc' ? 'Oldest → Newest' : 'Newest → Oldest'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPI Strip */}
      {matrix && monthlyData && (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() =>
              matrix.strongestMonth && setSelectedMonthIdx(matrix.strongestMonth.monthIndex)
            }
            className="rounded-xl border border-line bg-surface p-4 text-left hover:border-primary/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Strongest Month (AVG)</span>
              <TrendingUp className="h-3.5 w-3.5 text-success shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-ink">
                {matrix.strongestMonth?.label ?? '—'}
              </span>
              <span className="text-lg font-bold font-mono tabular-nums text-success">
                {formatSeasonalityPct(matrix.strongestMonth?.avg ?? null, true)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-ink-muted font-mono tabular-nums">
              {matrix.strongestMonth
                ? `WR ${(matrix.strongestMonth.winRate * 100).toFixed(1)}% · +ive ${matrix.strongestMonth.countPos}/${matrix.strongestMonth.count}`
                : 'No observations'}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              matrix.weakestMonth && setSelectedMonthIdx(matrix.weakestMonth.monthIndex)
            }
            className="rounded-xl border border-line bg-surface p-4 text-left hover:border-primary/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Weakest Month (AVG)</span>
              <TrendingDown className="h-3.5 w-3.5 text-danger-ink shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-ink">
                {matrix.weakestMonth?.label ?? '—'}
              </span>
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  (matrix.weakestMonth?.avg ?? 0) >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {formatSeasonalityPct(matrix.weakestMonth?.avg ?? null, true)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-ink-muted font-mono tabular-nums">
              {matrix.weakestMonth
                ? `WR ${(matrix.weakestMonth.winRate * 100).toFixed(1)}% · +ive ${matrix.weakestMonth.countPos}/${matrix.weakestMonth.count}`
                : 'No observations'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedMonthIdx(currentIstMonthIdx)}
            className="rounded-xl border border-line bg-surface p-4 text-left hover:border-primary/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Current Month ({SEASONALITY_MONTHS[currentIstMonthIdx]})</span>
              <span className="font-mono tabular-nums text-primary">Active</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-ink">
                {currentMonthStat ? `${(currentMonthStat.winRate * 100).toFixed(1)}% WR` : '—'}
              </span>
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  (currentMonthStat?.avg ?? 0) >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {formatSeasonalityPct(currentMonthStat?.avg ?? null, true)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-ink-muted font-mono tabular-nums">
              {currentMonthStat
                ? `Avg return · +ive ${currentMonthStat.countPos}/${currentMonthStat.count} years`
                : 'No data'}
            </div>
          </button>

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Dataset Span & Spot</span>
              <span className="font-mono tabular-nums">{monthlyData.exchange}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-ink">
                {matrix.effectiveStartYear}–{matrix.endYear}
              </span>
              <span className="text-sm font-semibold font-mono tabular-nums text-ink">
                {monthlyData.isIndex
                  ? monthlyData.currentPrice.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : formatINR(monthlyData.currentPrice)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-ink-muted font-mono tabular-nums">
              {matrix.rows.length} yrs · {matrix.totalPositiveMonths}/{matrix.totalObservedMonths}{' '}
              positive ({(matrix.overallWinRate * 100).toFixed(1)}%)
            </div>
          </div>
        </section>
      )}

      {/* Error Notice */}
      {errorMsg && (
        <div className="rounded-xl border border-warning bg-surface p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-warning-ink">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchMonthly(selectedTarget, store.activeExchange, true)}
            className="h-8 px-3 rounded-lg border border-warning text-warning-ink hover:bg-surface-secondary font-semibold cursor-pointer"
          >
            Retry Live Fetch
          </button>
        </div>
      )}

      {/* Focal Anchor: Seasonality Monthly Performance Matrix (Exact Pine Script v5 Replica) */}
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        {/* Pine Script Banner Header */}
        <div className="bg-primary px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm tracking-tight">
            Seasonality Monthly Performance -{' '}
            {monthlyData ? `${monthlyData.exchange}:${monthlyData.symbol}` : selectedTarget}
          </div>
          <div className="text-xs text-white/85 flex items-center gap-2">
            {monthlyData && <span>{monthlyData.displayName}</span>}
            {matrix && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {matrix.effectiveStartYear}–{matrix.endYear}
                </span>
              </>
            )}
          </div>
        </div>

        {loading && !matrix ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="h-8 rounded-md bg-surface-secondary animate-pulse"
              />
            ))}
          </div>
        ) : !matrix ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-ink">
              No monthly return history available for &ldquo;{selectedTarget}&rdquo; starting from{' '}
              {startYear}.
            </p>
            <p className="text-xs text-ink-muted">
              Try selecting an earlier/later start year or switching to a listed NSE/BSE symbol.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedTarget('NIFTY 50');
                setStartYear(2000);
              }}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer"
            >
              Reset to NIFTY 50 (2000)
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right font-mono tabular-nums">
              <thead>
                <tr className="bg-surface-secondary border-b border-line text-ink">
                  <th
                    className={`sticky left-0 z-10 bg-surface-secondary text-left font-semibold border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                  >
                    Year
                  </th>
                  {SEASONALITY_MONTHS.map((m, mIdx) => {
                    const isCurrentMonth = mIdx === currentIstMonthIdx;
                    const isFocused = mIdx === selectedMonthIdx;
                    return (
                      <th
                        key={m}
                        onClick={() =>
                          setSelectedMonthIdx((prev) => (prev === mIdx ? null : mIdx))
                        }
                        title={`Click to highlight ${m} column statistics`}
                        className={`font-semibold border-r border-line/70 cursor-pointer select-none transition-colors ${sizeStyle.pad} ${sizeStyle.cell} ${
                          isFocused
                            ? 'bg-primary text-white'
                            : isCurrentMonth
                              ? 'bg-primary-soft text-primary'
                              : 'hover:bg-surface text-ink'
                        }`}
                      >
                        {m}
                      </th>
                    );
                  })}
                  {showAnnualCol && (
                    <th
                      className={`font-semibold text-ink ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      Annual
                    </th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-line/70">
                {displayRows.map((row) => (
                  <tr
                    key={row.year}
                    className="hover:bg-surface-secondary/40 transition-colors"
                  >
                    <td
                      className={`sticky left-0 z-10 bg-surface-secondary font-semibold text-left text-ink border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {row.year}
                    </td>
                    {row.months.map((cell) => {
                      const val = cell.returnPct;
                      const isFocused = selectedMonthIdx === cell.monthIndex;
                      const isInspected =
                        inspectedCell?.year === cell.year &&
                        inspectedCell?.monthIndex === cell.monthIndex;
                      const textTone =
                        val === null
                          ? 'text-ink-muted/50'
                          : val > 0
                            ? 'text-success font-medium'
                            : val < 0
                              ? 'text-danger-ink font-medium'
                              : 'text-ink-muted';

                      return (
                        <td
                          key={cell.monthIndex}
                          style={getCellStyle(val, false)}
                          onClick={() => {
                            if (val !== null) {
                              setInspectedCell(cell);
                              setSelectedMonthIdx(cell.monthIndex);
                            }
                          }}
                          title={
                            val !== null && cell.close !== null
                              ? `${SEASONALITY_MONTHS[cell.monthIndex]} ${cell.year}: ${formatSeasonalityPct(val, true)} (Close: ${cell.close.toLocaleString('en-IN')})`
                              : `${SEASONALITY_MONTHS[cell.monthIndex]} ${cell.year}: No data`
                          }
                          className={`border-r border-line/60 whitespace-nowrap transition-opacity ${
                            val !== null ? 'cursor-pointer hover:opacity-90' : ''
                          } ${textTone} ${sizeStyle.pad} ${sizeStyle.cell} ${
                            isInspected
                              ? 'ring-2 ring-inset ring-primary'
                              : isFocused
                                ? 'ring-1 ring-inset ring-primary/50'
                                : ''
                          }`}
                        >
                          {val === null ? '—' : formatSeasonalityPct(val, false)}
                        </td>
                      );
                    })}
                    {showAnnualCol && (
                      <td
                        style={getCellStyle(row.annualCompounded, false)}
                        className={`font-semibold whitespace-nowrap ${sizeStyle.pad} ${sizeStyle.cell} ${
                          row.annualCompounded === null
                            ? 'text-ink-muted/50'
                            : row.annualCompounded > 0
                              ? 'text-success'
                              : row.annualCompounded < 0
                                ? 'text-danger-ink'
                                : 'text-ink-muted'
                        }`}
                      >
                        {formatSeasonalityPct(row.annualCompounded, true)}
                      </td>
                    )}
                  </tr>
                ))}

                {/* Exact Pine Script Aggregate Rows: AVG, SUM, +ive, WR */}
                <tr className="border-t-2 border-line font-semibold">
                  <td
                    className={`sticky left-0 z-10 bg-surface-secondary text-left text-ink border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                  >
                    AVG
                  </td>
                  {matrix.monthStats.map((stat) => (
                    <td
                      key={`avg-${stat.monthIndex}`}
                      style={getCellStyle(stat.count > 0 ? stat.sum : null, true)}
                      onClick={() => setSelectedMonthIdx(stat.monthIndex)}
                      className={`border-r border-line/60 whitespace-nowrap cursor-pointer ${sizeStyle.pad} ${sizeStyle.cell} ${
                        stat.sum > 0
                          ? 'text-success'
                          : stat.sum < 0
                            ? 'text-danger-ink'
                            : 'text-ink-muted'
                      }`}
                    >
                      {stat.count > 0 ? formatSeasonalityPct(stat.avg, false) : '—'}
                    </td>
                  ))}
                  {showAnnualCol && (
                    <td
                      className={`bg-surface-secondary text-ink font-semibold whitespace-nowrap ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {formatSeasonalityPct(matrix.overallAvgMonthly, true)}
                    </td>
                  )}
                </tr>

                <tr className="font-semibold">
                  <td
                    className={`sticky left-0 z-10 bg-surface-secondary text-left text-ink border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                  >
                    SUM
                  </td>
                  {matrix.monthStats.map((stat) => (
                    <td
                      key={`sum-${stat.monthIndex}`}
                      style={getCellStyle(stat.count > 0 ? stat.sum : null, true)}
                      onClick={() => setSelectedMonthIdx(stat.monthIndex)}
                      className={`border-r border-line/60 whitespace-nowrap cursor-pointer ${sizeStyle.pad} ${sizeStyle.cell} ${
                        stat.sum > 0
                          ? 'text-success'
                          : stat.sum < 0
                            ? 'text-danger-ink'
                            : 'text-ink-muted'
                      }`}
                    >
                      {stat.count > 0 ? formatSeasonalityPct(stat.sum, false) : '—'}
                    </td>
                  ))}
                  {showAnnualCol && (
                    <td
                      className={`bg-surface-secondary text-ink-muted whitespace-nowrap ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      —
                    </td>
                  )}
                </tr>

                <tr className="font-medium">
                  <td
                    className={`sticky left-0 z-10 bg-surface-secondary text-left text-ink font-semibold border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                  >
                    +ive
                  </td>
                  {matrix.monthStats.map((stat) => (
                    <td
                      key={`pos-${stat.monthIndex}`}
                      style={getCellStyle(stat.count > 0 ? stat.sum : null, true)}
                      onClick={() => setSelectedMonthIdx(stat.monthIndex)}
                      className={`border-r border-line/60 whitespace-nowrap text-ink cursor-pointer ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {stat.count > 0 ? `${stat.countPos}/${stat.count}` : '—'}
                    </td>
                  ))}
                  {showAnnualCol && (
                    <td
                      className={`bg-surface-secondary text-ink whitespace-nowrap ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {matrix.totalPositiveMonths}/{matrix.totalObservedMonths}
                    </td>
                  )}
                </tr>

                <tr className="font-semibold">
                  <td
                    className={`sticky left-0 z-10 bg-surface-secondary text-left text-ink border-r border-line ${sizeStyle.pad} ${sizeStyle.cell}`}
                  >
                    WR
                  </td>
                  {matrix.monthStats.map((stat) => (
                    <td
                      key={`wr-${stat.monthIndex}`}
                      style={getCellStyle(stat.count > 0 ? stat.sum : null, true)}
                      onClick={() => setSelectedMonthIdx(stat.monthIndex)}
                      className={`border-r border-line/60 whitespace-nowrap text-ink cursor-pointer ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {stat.count > 0 ? formatSeasonalityPct(stat.winRate, false) : '—'}
                    </td>
                  ))}
                  {showAnnualCol && (
                    <td
                      className={`bg-surface-secondary text-ink whitespace-nowrap ${sizeStyle.pad} ${sizeStyle.cell}`}
                    >
                      {formatSeasonalityPct(matrix.overallWinRate, false)}
                    </td>
                  )}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Interactive Cell & Month Inspector Footer */}
        {matrix && (inspectedCell || activeMonthStat) && (
          <div className="border-t border-line bg-surface-secondary/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-ink">
              {inspectedCell && inspectedCell.returnPct !== null && (
                <>
                  <span className="font-semibold">
                    {SEASONALITY_MONTHS[inspectedCell.monthIndex]} {inspectedCell.year}
                  </span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      inspectedCell.returnPct >= 0 ? 'text-success' : 'text-danger-ink'
                    }`}
                  >
                    {formatSeasonalityPct(inspectedCell.returnPct, true)}
                  </span>
                  {inspectedCell.prevClose !== null && inspectedCell.close !== null && (
                    <>
                      <span aria-hidden="true" className="text-ink-muted">·</span>
                      <span className="font-mono tabular-nums text-ink-muted">
                        Prev Close {inspectedCell.prevClose.toLocaleString('en-IN')} → Close{' '}
                        {inspectedCell.close.toLocaleString('en-IN')}
                      </span>
                    </>
                  )}
                  {inspectedCell.high !== null && inspectedCell.low !== null && (
                    <>
                      <span aria-hidden="true" className="text-ink-muted">·</span>
                      <span className="font-mono tabular-nums text-ink-muted">
                        Range {inspectedCell.low.toLocaleString('en-IN')} –{' '}
                        {inspectedCell.high.toLocaleString('en-IN')}
                      </span>
                    </>
                  )}
                </>
              )}

              {activeMonthStat && (
                <>
                  {inspectedCell && (
                    <span aria-hidden="true" className="text-ink-muted">
                      |
                    </span>
                  )}
                  <span className="font-semibold text-primary">
                    {activeMonthStat.label} History:
                  </span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    Best{' '}
                    {activeMonthStat.best
                      ? `${activeMonthStat.best.year} (${formatSeasonalityPct(activeMonthStat.best.returnPct, true)})`
                      : '—'}
                  </span>
                  <span aria-hidden="true" className="text-ink-muted">·</span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    Worst{' '}
                    {activeMonthStat.worst
                      ? `${activeMonthStat.worst.year} (${formatSeasonalityPct(activeMonthStat.worst.returnPct, true)})`
                      : '—'}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setInspectedCell(null);
                setSelectedMonthIdx(null);
              }}
              className="text-ink-muted hover:text-ink font-medium cursor-pointer"
            >
              Clear selection
            </button>
          </div>
        )}
      </section>

      {/* 12-Month Seasonal Return & Win Rate Visual Profile */}
      {matrix && (
        <section className="rounded-xl border border-line bg-surface p-4 lg:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                12-Month Seasonal Profile — Average Return & Win Rate
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Click any month bar to highlight its column in the table above.
              </p>
            </div>
            <div className="text-xs text-ink-muted font-mono tabular-nums">
              Formula: chg_pct = close / close[1] - 1 · Non-NA column averages
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 840 210"
              role="img"
              aria-label="Average monthly return bar chart across January to December"
              className="w-full min-w-[600px] h-[210px]"
            >
              {/* Zero baseline */}
              <line
                x1="20"
                y1="108"
                x2="820"
                y2="108"
                stroke="currentColor"
                strokeOpacity="0.22"
                strokeWidth="1"
              />
              {matrix.monthStats.map((stat, idx) => {
                const colWidth = 800 / 12;
                const centerX = 20 + idx * colWidth + colWidth / 2;
                const barWidth = 36;
                const barMaxHeight = 72;
                const barH = Math.max(
                  stat.count > 0 ? 3 : 0,
                  (Math.abs(stat.avg) / maxAbsAvg) * barMaxHeight
                );
                const isPos = stat.avg >= 0;
                const barY = isPos ? 108 - barH : 108;
                const isSelected = selectedMonthIdx === idx;
                const isCurrent = currentIstMonthIdx === idx;
                const fill = isPos ? '#16A34A' : '#DC2626';

                return (
                  <g
                    key={stat.label}
                    onClick={() =>
                      setSelectedMonthIdx((prev) => (prev === idx ? null : idx))
                    }
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <rect
                        x={centerX - colWidth / 2 + 4}
                        y={8}
                        width={colWidth - 8}
                        height={194}
                        rx="6"
                        fill="currentColor"
                        fillOpacity="0.06"
                      />
                    )}
                    <rect
                      x={centerX - barWidth / 2}
                      y={barY}
                      width={barWidth}
                      height={barH}
                      rx="4"
                      fill={fill}
                      fillOpacity={isSelected ? 0.95 : 0.78}
                    />
                    <text
                      x={centerX}
                      y={isPos ? barY - 6 : barY + barH + 13}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="monospace"
                      fontWeight="600"
                      fill={fill}
                    >
                      {stat.count > 0 ? formatSeasonalityPct(stat.avg, true) : '—'}
                    </text>
                    <text
                      x={centerX}
                      y={186}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight={isCurrent || isSelected ? '700' : '500'}
                      fill="currentColor"
                    >
                      {stat.label}
                    </text>
                    <text
                      x={centerX}
                      y={201}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="monospace"
                      fill="currentColor"
                      fillOpacity="0.6"
                    >
                      {stat.count > 0 ? `${Math.round(stat.winRate * 100)}% WR` : '—'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}
    </div>
  );
}
