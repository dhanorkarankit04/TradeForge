import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { computeTechnicalSnapshot } from '../engine/indicators';
import {
  getPreferredHistoryRange,
  getPreferredTimeframe,
  savePreferredTimeframe,
} from '../engine/userChartConfig';
import {
  BenchmarkIndex,
  ChartHistoryRange,
  compareHistoryRangeDepth,
  OHLCVCandle,
  Timeframe,
} from '../types/tradeforge';
import { LightweightChartPanel } from './LightweightChartPanel';

interface MarketIndexChartProps {
  indexCode: string;
  availableIndices: BenchmarkIndex[];
  liveIndexQuote?: BenchmarkIndex;
  resolvedTheme: 'light' | 'dark';
  darkPalette: string;
  onSelectIndexCode: (code: string) => void;
  onClose?: () => void;
  onOpenStudio?: (code: string) => void;
}

interface IndexChartResponse {
  code: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  timeframe: Timeframe;
  range?: ChartHistoryRange;
  value: number;
  previousClose: number;
  change: number;
  changePct: number;
  marketTimeUtc: string;
  fetchedAtUtc: string;
  candles: OHLCVCandle[];
}

const formatIndexPoints = (val: number): string =>
  val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function MarketIndexChart({
  indexCode,
  availableIndices,
  liveIndexQuote,
  resolvedTheme,
  darkPalette,
  onSelectIndexCode,
  onClose,
  onOpenStudio,
}: MarketIndexChartProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>(() => getPreferredTimeframe());
  const handleChangeTimeframe = useCallback((nextTf: Timeframe) => {
    savePreferredTimeframe(nextTf);
    setTimeframe(nextTf);
  }, []);
  const [rangeByKey, setRangeByKey] = useState<Record<string, ChartHistoryRange>>({});
  const rangeByKeyRef = useRef<Record<string, ChartHistoryRange>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<IndexChartResponse | null>(null);

  const loadChart = useCallback(
    async (
      code: string,
      tf: Timeframe,
      refresh = false,
      rangeOverride?: ChartHistoryRange
    ) => {
      const key = `${code}:${tf}`;
      const preferredRange = getPreferredHistoryRange(tf);
      const existingRange = rangeByKeyRef.current[key];
      const targetRange: ChartHistoryRange =
        rangeOverride ??
        (existingRange && compareHistoryRangeDepth(tf, existingRange, preferredRange) >= 0
          ? existingRange
          : preferredRange);
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/market/index-chart?code=${encodeURIComponent(code)}&timeframe=${encodeURIComponent(
            tf
          )}&range=${encodeURIComponent(targetRange)}${refresh ? '&refresh=1' : ''}`
        );
        const json = await res.json();
        if (!res.ok || !json?.candles) {
          setError(json?.error || `Unable to load chart for ${code}.`);
          return;
        }
        const resolvedRange: ChartHistoryRange =
          (json.range as ChartHistoryRange | undefined) ?? targetRange;
        rangeByKeyRef.current = { ...rangeByKeyRef.current, [key]: resolvedRange };
        setRangeByKey((prev) =>
          prev[key] === resolvedRange ? prev : { ...prev, [key]: resolvedRange }
        );
        setData(json as IndexChartResponse);
      } catch {
        setError(`Network error while loading live ${code} chart.`);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadChart(indexCode, timeframe, false);
  }, [indexCode, timeframe, loadChart]);

  const activeRange: ChartHistoryRange =
    rangeByKey[`${indexCode}:${timeframe}`] ?? getPreferredHistoryRange(timeframe);

  // Live-patch the latest bar whenever SSE pushes a fresher index value
  const liveCandles = useMemo<OHLCVCandle[]>(() => {
    const base = data?.candles ?? [];
    if (base.length === 0) return base;
    if (!liveIndexQuote || liveIndexQuote.code !== indexCode || !liveIndexQuote.isLive) {
      return base;
    }
    const patched = base.slice();
    const lastIdx = patched.length - 1;
    const last = patched[lastIdx];
    const p = liveIndexQuote.value;
    patched[lastIdx] = {
      ...last,
      high: Math.max(last.high, p),
      low: Math.min(last.low, p),
      close: p,
    };
    return patched;
  }, [data?.candles, liveIndexQuote, indexCode]);

  // Compute the exact same full TechnicalSnapshot (EMA 20/50/200, SMA, Bollinger, Supertrend,
  // S/R levels, Pine Script candlestick patterns, chart patterns, RSI, MACD) as individual stock charts
  const indexSnapshot = useMemo(() => {
    if (liveCandles.length < 2) return null;
    return computeTechnicalSnapshot(indexCode, timeframe, liveCandles);
  }, [indexCode, timeframe, liveCandles]);

  const activeVal = liveIndexQuote?.value ?? data?.value ?? indexSnapshot?.close ?? 0;
  const activeChange = liveIndexQuote?.change ?? data?.change ?? indexSnapshot?.change ?? 0;
  const activeChangePct =
    liveIndexQuote?.changePct ?? data?.changePct ?? indexSnapshot?.changePct ?? 0;
  const isUp = activeChange >= 0;

  const headerSlot = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        {/* Benchmark Index Switcher Tabs */}
        <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface-secondary p-0.5 text-xs">
          {availableIndices.map((idx) => {
            const selected = idx.code === indexCode;
            return (
              <button
                key={idx.code}
                type="button"
                onClick={() => onSelectIndexCode(idx.code)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {idx.code}
              </button>
            );
          })}
        </div>

        {activeVal > 0 && (
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-base font-bold text-ink">
              {formatIndexPoints(activeVal)}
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
              {activeChange.toFixed(2)} ({isUp ? '+' : ''}
              {activeChangePct.toFixed(2)}%)
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {indexSnapshot && (
          <span className="hidden md:inline text-xs text-ink-muted font-mono tabular-nums">
            Trend:{' '}
            <strong
              className={
                indexSnapshot.trendDirection === 'Bullish'
                  ? 'text-success'
                  : indexSnapshot.trendDirection === 'Bearish'
                    ? 'text-danger-ink'
                    : 'text-ink'
              }
            >
              {indexSnapshot.trendDirection}
            </strong>
          </span>
        )}
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadChart(indexCode, timeframe, true)}
          title={`Refresh ${indexCode} ${timeframe} chart`}
          className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center gap-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-primary' : 'text-success'}`} />
          <span className="hidden sm:inline">{loading ? 'Syncing' : 'Refresh'}</span>
        </button>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide index chart"
            className="h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  if (!indexSnapshot) {
    return (
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-line">{headerSlot}</div>
        <div className="h-[390px] flex flex-col items-center justify-center gap-2 text-xs text-ink-muted p-4">
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading live {indexCode} ({timeframe}) candlestick chart...</span>
            </div>
          ) : error ? (
            <>
              <span className="text-danger-ink">{error}</span>
              <button
                type="button"
                onClick={() => void loadChart(indexCode, timeframe, true)}
                className="px-3 py-1.5 rounded-lg border border-line bg-surface text-ink hover:border-primary cursor-pointer"
              >
                Retry
              </button>
            </>
          ) : (
            <span>No live candle bars available for {indexCode} yet.</span>
          )}
        </div>
      </section>
    );
  }

  return (
    <LightweightChartPanel
      snapshot={indexSnapshot}
      timeframe={timeframe}
      onChangeTimeframe={handleChangeTimeframe}
      historyRange={activeRange}
      isLoadingMoreHistory={loading}
      onChangeHistoryRange={(nextRange) => void loadChart(indexCode, timeframe, false, nextRange)}
      resolvedTheme={resolvedTheme}
      darkPalette={darkPalette}
      titleLabel={`${data?.name ?? indexCode} (${data?.exchange ?? 'NSE'}) · ${timeframe}`}
      headerSlot={headerSlot}
      priceFormatter={formatIndexPoints}
      onOpenStudio={onOpenStudio ? () => onOpenStudio(indexCode) : undefined}
    />
  );
}
