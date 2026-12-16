import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Loader2,
  RefreshCw,
  Scale,
  Search,
} from 'lucide-react';
import { computeTechnicalSnapshot } from '../engine/indicators';
import { formatINR } from '../engine/risk';
import {
  getPreferredHistoryRange,
  getPreferredTimeframe,
  savePreferredTimeframe,
} from '../engine/userChartConfig';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  ChartHistoryRange,
  compareHistoryRangeDepth,
  OHLCVCandle,
  Timeframe,
} from '../types/tradeforge';
import { LightweightChartPanel } from './LightweightChartPanel';

interface ChartStudioViewProps {
  store: TradeForgeStore;
  initialSymbol?: string;
  initialTimeframe?: Timeframe;
  onSelectStockResearch: (symbol: string) => void;
  onPlanTrade: (symbol: string) => void;
  onOpenSeasonality?: () => void;
  onSymbolChange?: (symbol: string) => void;
}

const BENCHMARK_CODES = [
  { code: 'NIFTY 50', name: 'NSE Nifty 50', exchange: 'NSE' as const },
  { code: 'BSE SENSEX', name: 'BSE Sensex 30', exchange: 'BSE' as const },
  { code: 'NIFTY BANK', name: 'NSE Nifty Bank', exchange: 'NSE' as const },
  { code: 'NIFTY IT', name: 'NSE Nifty IT', exchange: 'NSE' as const },
  { code: 'NIFTY 500', name: 'NSE Nifty 500', exchange: 'NSE' as const },
];

const formatIndexPoints = (val: number): string =>
  val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function ChartStudioView({
  store,
  initialSymbol,
  initialTimeframe,
  onSelectStockResearch,
  onPlanTrade,
  onOpenSeasonality,
  onSymbolChange,
}: ChartStudioViewProps) {
  const {
    instruments,
    liveIndices,
    getSnapshotForTimeframe,
    fetchLiveChartForSymbol,
    getChartHistoryRange,
    addLiveInstrument,
    tradePlans,
    resolvedTheme,
    darkPalette,
    activeExchange,
    isFetchingSymbolChart,
  } = store;

  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol || 'RELIANCE');
  const [timeframe, setTimeframe] = useState<Timeframe>(
    () => initialTimeframe ?? getPreferredTimeframe()
  );
  useEffect(() => {
    if (initialTimeframe) {
      savePreferredTimeframe(initialTimeframe);
      setTimeframe(initialTimeframe);
    }
  }, [initialTimeframe]);
  const handleChangeTimeframe = useCallback((nextTf: Timeframe) => {
    savePreferredTimeframe(nextTf);
    setTimeframe(nextTf);
  }, []);
  const [tickerQuery, setTickerQuery] = useState('');
  const [loadingCustom, setLoadingCustom] = useState(false);

  // Separate live index candle state when viewing a benchmark index in Chart Studio
  const [indexCandles, setIndexCandles] = useState<OHLCVCandle[]>([]);
  const [indexRangeByKey, setIndexRangeByKey] = useState<Record<string, ChartHistoryRange>>({});
  const indexRangeByKeyRef = useRef<Record<string, ChartHistoryRange>>({});
  const [indexLoading, setIndexLoading] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSymbol) {
      setSelectedSymbol(initialSymbol);
    }
  }, [initialSymbol]);

  const benchmarkMeta = useMemo(
    () => BENCHMARK_CODES.find((b) => b.code === selectedSymbol) ?? null,
    [selectedSymbol]
  );
  const isIndex = Boolean(benchmarkMeta);
  const equityInstrument = useMemo(
    () => (isIndex ? null : instruments.find((i) => i.symbol === selectedSymbol) ?? null),
    [isIndex, instruments, selectedSymbol]
  );

  // Fetch live candles for either benchmark index or equity
  const loadIndexCandles = useCallback(
    async (
      code: string,
      tf: Timeframe,
      refresh = false,
      rangeOverride?: ChartHistoryRange
    ) => {
      const key = `${code}:${tf}`;
      const preferredRange = getPreferredHistoryRange(tf);
      const existingRange = indexRangeByKeyRef.current[key];
      const targetRange: ChartHistoryRange =
        rangeOverride ??
        (existingRange && compareHistoryRangeDepth(tf, existingRange, preferredRange) >= 0
          ? existingRange
          : preferredRange);
      setIndexLoading(true);
      setIndexError(null);
      try {
        const res = await fetch(
          `/api/market/index-chart?code=${encodeURIComponent(code)}&timeframe=${encodeURIComponent(
            tf
          )}&range=${encodeURIComponent(targetRange)}${refresh ? '&refresh=1' : ''}`
        );
        const json = await res.json();
        if (!res.ok || !Array.isArray(json?.candles)) {
          setIndexError(json?.error || `Unable to load ${code} candles.`);
          return;
        }
        const resolvedRange: ChartHistoryRange =
          (json.range as ChartHistoryRange | undefined) ?? targetRange;
        indexRangeByKeyRef.current = { ...indexRangeByKeyRef.current, [key]: resolvedRange };
        setIndexRangeByKey((prev) =>
          prev[key] === resolvedRange ? prev : { ...prev, [key]: resolvedRange }
        );
        setIndexCandles(json.candles as OHLCVCandle[]);
      } catch {
        setIndexError(`Network error while loading live ${code} candles.`);
      } finally {
        setIndexLoading(false);
      }
    },
    []
  );

  const equitySymbol = equityInstrument?.symbol ?? null;

  useEffect(() => {
    if (isIndex) {
      void loadIndexCandles(selectedSymbol, timeframe, false);
    } else if (equitySymbol) {
      void fetchLiveChartForSymbol(equitySymbol, timeframe);
    }
  }, [isIndex, selectedSymbol, timeframe, activeExchange, equitySymbol, loadIndexCandles, fetchLiveChartForSymbol]);

  // Patch live benchmark index tick onto latest bar
  const liveIndexQuote = useMemo(
    () => (isIndex ? liveIndices.find((i) => i.code === selectedSymbol) : undefined),
    [isIndex, liveIndices, selectedSymbol]
  );

  const patchedIndexCandles = useMemo(() => {
    if (!isIndex || indexCandles.length === 0) return indexCandles;
    if (!liveIndexQuote || !liveIndexQuote.isLive) return indexCandles;
    const copy = indexCandles.slice();
    const lastIdx = copy.length - 1;
    const last = copy[lastIdx];
    const p = liveIndexQuote.value;
    copy[lastIdx] = {
      ...last,
      high: Math.max(last.high, p),
      low: Math.min(last.low, p),
      close: p,
    };
    return copy;
  }, [isIndex, indexCandles, liveIndexQuote]);

  const activeSnapshot = useMemo(() => {
    if (isIndex) {
      if (patchedIndexCandles.length < 2) return null;
      return computeTechnicalSnapshot(selectedSymbol, timeframe, patchedIndexCandles);
    }
    if (!equityInstrument) return null;
    return getSnapshotForTimeframe(equityInstrument.symbol, timeframe);
  }, [isIndex, patchedIndexCandles, selectedSymbol, timeframe, equityInstrument, getSnapshotForTimeframe]);

  const activeTradePlan = useMemo(() => {
    if (isIndex || !equityInstrument) return null;
    return (
      tradePlans.find(
        (p) =>
          p.symbol === equityInstrument.symbol &&
          p.status !== 'Closed' &&
          p.status !== 'Archived'
      ) ?? null
    );
  }, [isIndex, equityInstrument, tradePlans]);

  const handleLookupTicker = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tickerQuery
      .trim()
      .toUpperCase()
      .replace(/\.(NS|BO)$/i, '')
      .replace(/[^A-Z0-9&\s-]/g, '');
    if (!cleaned) return;

    const matchedBench = BENCHMARK_CODES.find((b) => b.code === cleaned);
    if (matchedBench) {
      setSelectedSymbol(matchedBench.code);
      onSymbolChange?.(matchedBench.code);
      setTickerQuery('');
      return;
    }

    const existing = instruments.find((i) => i.symbol === cleaned);
    if (existing) {
      setSelectedSymbol(existing.symbol);
      onSymbolChange?.(existing.symbol);
      setTickerQuery('');
      return;
    }

    setLoadingCustom(true);
    const added = await addLiveInstrument(cleaned);
    setLoadingCustom(false);
    if (added) {
      setSelectedSymbol(added);
      onSymbolChange?.(added);
      setTickerQuery('');
    }
  };

  const handleRefresh = () => {
    if (isIndex) {
      void loadIndexCandles(selectedSymbol, timeframe, true);
    } else if (equityInstrument) {
      void fetchLiveChartForSymbol(equityInstrument.symbol, timeframe, true);
    }
  };

  const activeHistoryRange: ChartHistoryRange = isIndex
    ? indexRangeByKey[`${selectedSymbol}:${timeframe}`] ?? getPreferredHistoryRange(timeframe)
    : equityInstrument
      ? getChartHistoryRange(equityInstrument.symbol, timeframe)
      : getPreferredHistoryRange(timeframe);

  const handleChangeHistoryRange = (nextRange: ChartHistoryRange) => {
    if (isIndex) {
      void loadIndexCandles(selectedSymbol, timeframe, false, nextRange);
    } else if (equityInstrument) {
      void fetchLiveChartForSymbol(equityInstrument.symbol, timeframe, false, nextRange);
    }
  };

  const displayPrice = isIndex
    ? liveIndexQuote?.value ?? activeSnapshot?.close ?? 0
    : activeSnapshot?.close ?? 0;
  const displayChange = isIndex
    ? liveIndexQuote?.change ?? activeSnapshot?.change ?? 0
    : activeSnapshot?.change ?? 0;
  const displayChangePct = isIndex
    ? liveIndexQuote?.changePct ?? activeSnapshot?.changePct ?? 0
    : activeSnapshot?.changePct ?? 0;
  const isUp = displayChange >= 0;
  const isBusy = isIndex ? indexLoading : isFetchingSymbolChart;

  const studioHeaderSlot = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <select
          aria-label="Select chart symbol"
          value={selectedSymbol}
          onChange={(e) => {
            setSelectedSymbol(e.target.value);
            onSymbolChange?.(e.target.value);
          }}
          className="h-9 rounded-lg border border-line bg-surface-secondary px-2.5 text-sm font-bold text-ink focus:outline-none focus:border-primary cursor-pointer"
        >
          <optgroup label="Benchmark Indices">
            {BENCHMARK_CODES.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} ({b.exchange})
              </option>
            ))}
          </optgroup>
          <optgroup label={`${activeExchange} Stocks (${instruments.length})`}>
            {instruments.map((inst) => (
              <option key={inst.symbol} value={inst.symbol}>
                {inst.symbol} — {inst.companyName}
              </option>
            ))}
          </optgroup>
        </select>

        <form onSubmit={(e) => void handleLookupTicker(e)} className="flex items-center gap-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              value={tickerQuery}
              onChange={(e) => setTickerQuery(e.target.value)}
              placeholder={`Load any ${activeExchange} ticker...`}
              className="h-9 w-40 sm:w-48 rounded-lg border border-line bg-surface-secondary pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            disabled={loadingCustom || !tickerQuery.trim()}
            className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {loadingCustom ? 'Loading...' : 'Go'}
          </button>
        </form>

        {displayPrice > 0 && (
          <div className="flex items-baseline gap-2 font-mono tabular-nums pl-1">
            <span className="text-base font-bold text-ink">
              {isIndex ? formatIndexPoints(displayPrice) : formatINR(displayPrice)}
            </span>
            <span
              className={`text-xs font-semibold flex items-center gap-0.5 ${
                isUp ? 'text-success' : 'text-danger-ink'
              }`}
            >
              {isUp ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {isUp ? '+' : ''}
              {displayChange.toFixed(2)} ({isUp ? '+' : ''}
              {displayChangePct.toFixed(2)}%)
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {activeSnapshot && (
          <div className="hidden xl:flex items-center gap-2 text-xs text-ink-muted font-mono tabular-nums mr-1">
            <span>
              Trend:{' '}
              <strong
                className={
                  activeSnapshot.trendDirection === 'Bullish'
                    ? 'text-success'
                    : activeSnapshot.trendDirection === 'Bearish'
                      ? 'text-danger-ink'
                      : 'text-ink'
                }
              >
                {activeSnapshot.trendDirection}
              </strong>
            </span>
            <span>·</span>
            <span>
              RSI{' '}
              <strong className="text-ink">
                {activeSnapshot.rsi14 !== null ? activeSnapshot.rsi14.toFixed(1) : '—'}
              </strong>
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isBusy}
          className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin text-primary' : 'text-success'}`} />
          <span>{isBusy ? 'Syncing' : 'Refresh'}</span>
        </button>

        {!isIndex && equityInstrument && (
          <>
            <button
              type="button"
              onClick={() => onSelectStockResearch(equityInstrument.symbol)}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 text-primary" />
              <span>Research</span>
            </button>
            <button
              type="button"
              onClick={() => onPlanTrade(equityInstrument.symbol)}
              className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Plan Trade</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Main Dedicated TradingView-Style Candlestick Studio */}
      {!activeSnapshot ? (
        <section className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-2.5 border-b border-line">{studioHeaderSlot}</div>
          <div className="h-[560px] flex flex-col items-center justify-center gap-2 text-xs text-ink-muted p-6">
            {isBusy ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading live {selectedSymbol} ({timeframe}) candles...</span>
              </div>
            ) : indexError ? (
              <>
                <span className="text-danger-ink">{indexError}</span>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="px-3 py-1.5 rounded-lg border border-line bg-surface text-ink hover:border-primary cursor-pointer"
                >
                  Retry
                </button>
              </>
            ) : (
              <span>Select any NSE/BSE stock or benchmark index to open the candlestick canvas.</span>
            )}
          </div>
        </section>
      ) : (
        <LightweightChartPanel
          snapshot={activeSnapshot}
          timeframe={timeframe}
          onChangeTimeframe={handleChangeTimeframe}
          historyRange={activeHistoryRange}
          isLoadingMoreHistory={isBusy}
          onChangeHistoryRange={handleChangeHistoryRange}
          resolvedTheme={resolvedTheme}
          darkPalette={darkPalette}
          activeTradePlan={activeTradePlan}
          titleLabel={
            isIndex
              ? `${benchmarkMeta?.name ?? selectedSymbol} · ${benchmarkMeta?.exchange ?? 'NSE'}`
              : `${equityInstrument?.symbol ?? selectedSymbol} · ${equityInstrument?.exchange ?? activeExchange}`
          }
          headerSlot={studioHeaderSlot}
          priceFormatter={isIndex ? formatIndexPoints : formatINR}
          onQuickTrade={
            !isIndex && equityInstrument
              ? () => onPlanTrade(equityInstrument.symbol)
              : () => onPlanTrade(instruments[0]?.symbol ?? 'RELIANCE')
          }
          onOpenSeasonality={onOpenSeasonality}
          studioMode
        />
      )}
    </div>
  );
}
