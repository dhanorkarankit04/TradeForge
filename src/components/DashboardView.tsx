import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  ChevronRight,
  Database,
  Info,
  Layers,
  LineChart,
  Play,
  PlusCircle,
  Radio,
  RefreshCw,
  Scale,
  X,
} from 'lucide-react';
import { formatCompactNumber, formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { NavViewId } from '../types/tradeforge';
import { MarketIndexChart } from './MarketIndexChart';

type KpiDrilldownId = 'universe' | 'matches' | 'trend' | 'watchlists';
type UniverseTab = 'all' | 'advancing' | 'declining';
type TrendTab = 'bullish' | 'bearish' | 'sideways' | 'breakouts' | 'reversals';
type WatchlistPlanTab = 'watchlists' | 'plans';

interface DashboardViewProps {
  store: TradeForgeStore;
  mode: 'dashboard' | 'market-overview';
  onNavigate: (view: NavViewId) => void;
  onSelectStock: (symbol: string) => void;
  onFilterBySector: (sector: string) => void;
  onPlanTradeForStock: (symbol: string) => void;
  onOpenChartStudio?: (symbol: string) => void;
}

export function DashboardView({
  store,
  mode,
  onNavigate,
  onSelectStock,
  onFilterBySector,
  onPlanTradeForStock,
  onOpenChartStudio,
}: DashboardViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    sectorStats,
    strategies,
    scanRuns,
    watchlists,
    tradePlans,
    tableDensity,
    executeScan,
    activeExchange,
    liveIndices,
    isSyncingLive,
    isStreamConnected,
    lastLiveSyncUtc,
    liveSyncError,
    liveUpdatedCount,
    autoRefreshEnabled,
    refreshIntervalSec,
    syncLiveTicksNow,
    resolvedTheme,
    darkPalette,
  } = store;

  const [activeDrilldown, setActiveDrilldown] = useState<KpiDrilldownId | null>(null);
  const [universeTab, setUniverseTab] = useState<UniverseTab>('all');
  const [trendTab, setTrendTab] = useState<TrendTab>('bullish');
  const [watchlistPlanTab, setWatchlistPlanTab] = useState<WatchlistPlanTab>('watchlists');
  const [selectedIndexCode, setSelectedIndexCode] = useState<string>(() =>
    activeExchange === 'BSE' ? 'BSE SENSEX' : 'NIFTY 50'
  );
  const [showDashboardIndexChart, setShowDashboardIndexChart] = useState<boolean>(false);

  React.useEffect(() => {
    setSelectedIndexCode(activeExchange === 'BSE' ? 'BSE SENSEX' : 'NIFTY 50');
  }, [activeExchange]);

  const latestScan = scanRuns[0] ?? null;
  const hasLiveFeed = liveUpdatedCount > 0;
  const formatLiveClockIST = (iso: string) =>
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso)) + ' IST';

  const stats = useMemo(() => {
    const allRows = instruments
      .map((inst) => ({
        inst,
        snap: dailySnapshotsBySymbol[inst.symbol],
        score: scoresBySymbol[inst.symbol],
      }))
      .filter((x) => x.snap && x.score)
      .sort((a, b) => b.score.total - a.score.total);

    const bullishRows = allRows.filter((x) => x.snap.trendDirection === 'Bullish');
    const bearishRows = allRows.filter((x) => x.snap.trendDirection === 'Bearish');
    const sidewaysRows = allRows.filter((x) => x.snap.trendDirection === 'Sideways');
    const advancingRows = allRows
      .filter((x) => x.snap.changePct >= 0)
      .sort((a, b) => b.snap.changePct - a.snap.changePct);
    const decliningRows = allRows
      .filter((x) => x.snap.changePct < 0)
      .sort((a, b) => a.snap.changePct - b.snap.changePct);
    const breakoutRows = allRows.filter((x) =>
      x.snap.chartPatterns.some((p) => p.patternType === 'Resistance Breakout')
    );
    const reversalRows = allRows.filter(
      (x) =>
        x.snap.chartPatterns.some((p) => p.patternType === 'Double Bottom') ||
        (x.snap.rsi14 !== null && x.snap.rsi14 <= 42 && x.snap.changePct > 0)
    );

    const activeWatchlistRows = watchlists.flatMap((w) =>
      w.items
        .filter((item) => item.status === 'Active')
        .map((item) => ({
          watchlistId: w.id,
          watchlistName: w.name,
          isSmart: w.isSmart,
          item,
          snap: dailySnapshotsBySymbol[item.symbol],
          score: scoresBySymbol[item.symbol],
        }))
    );

    const uniqueWatchlistSymbols = new Set(activeWatchlistRows.map((r) => r.item.symbol)).size;

    const topGainers = [...allRows].sort((a, b) => b.snap.changePct - a.snap.changePct).slice(0, 6);
    const topLosers = [...allRows].sort((a, b) => a.snap.changePct - b.snap.changePct).slice(0, 6);
    const rvolLeaders = [...allRows].sort((a, b) => b.snap.rvol - a.snap.rvol).slice(0, 6);

    const detectedPatterns = allRows
      .flatMap((x) => x.snap.chartPatterns)
      .sort((a, b) => b.qualityScore - a.qualityScore)
      .slice(0, 8);

    return {
      allRows,
      bullishRows,
      bearishRows,
      sidewaysRows,
      advancingRows,
      decliningRows,
      breakoutRows,
      reversalRows,
      activeWatchlistRows,
      bullish: bullishRows.length,
      bearish: bearishRows.length,
      sideways: sidewaysRows.length,
      advancing: advancingRows.length,
      declining: decliningRows.length,
      breakouts: breakoutRows.length,
      reversals: reversalRows.length,
      uniqueWatchlistSymbols,
      topScored: allRows.slice(0, 8),
      topGainers,
      topLosers,
      rvolLeaders,
      detectedPatterns,
    };
  }, [instruments, dailySnapshotsBySymbol, scoresBySymbol, watchlists]);

  const toggleDrilldown = (id: KpiDrilldownId) => {
    setActiveDrilldown((prev) => (prev === id ? null : id));
  };

  const handleSelectBenchmarkCard = (code: string) => {
    setSelectedIndexCode(code);
    if (mode === 'dashboard') {
      setShowDashboardIndexChart(true);
    }
  };

  const activeIndexQuote = liveIndices.find((i) => i.code === selectedIndexCode);
  const showIndexChart = mode === 'market-overview' || showDashboardIndexChart;

  const rowPad = tableDensity === 'compact' ? 'py-2' : 'py-3';
  const activeStrategiesCount = strategies.filter((s) => s.status === 'active').length;
  const entryTriggeredPlans = tradePlans.filter((p) => p.status === 'Entry Triggered').length;

  return (
    <div className="space-y-6">
      {/* Transparent Live NSE/BSE Feed Banner */}
      <div
        className={`rounded-xl border border-line px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
          hasLiveFeed ? 'bg-success-soft/60' : 'bg-warning-soft/70'
        }`}
      >
        <div
          className={`flex items-start sm:items-center gap-2.5 ${
            hasLiveFeed ? 'text-ink' : 'text-warning-ink'
          }`}
        >
          {hasLiveFeed ? (
            <Radio className="h-4 w-4 text-success shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <Info className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" />
          )}
          <span>
            {hasLiveFeed ? (
              <>
                <strong className="text-success">
                  Real-Time {activeExchange} Stream Active
                </strong>{' '}
                — {liveUpdatedCount}/{instruments.length} stocks updating live
                {autoRefreshEnabled
                  ? ` every ${refreshIntervalSec}s${isStreamConnected ? ' (connected)' : ''}`
                  : ' (manual mode)'}
                . Adjust stream speed or add any NSE/BSE ticker in{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('data-sources')}
                  className="underline font-semibold text-primary cursor-pointer"
                >
                  Market Data Sources
                </button>
                . Research only; manual execution via Groww.
              </>
            ) : (
              <>
                <strong>
                  {isSyncingLive
                    ? `Connecting to Live ${activeExchange} Stream...`
                    : liveSyncError || 'Demo NSE Dataset Active (Fallback)'}
                </strong>{' '}
                — Showing built-in sample candles until live NSE/BSE quotes complete syncing.
              </>
            )}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
          <span className={hasLiveFeed ? 'text-ink-muted' : 'text-warning-ink'}>
            {lastLiveSyncUtc
              ? `Updated: ${formatLiveClockIST(lastLiveSyncUtc)}`
              : latestScan
                ? `Last Scan: ${formatIST(latestScan.completedAtUtc)}`
                : 'Connecting...'}
          </span>
          <button
            type="button"
            disabled={isSyncingLive}
            onClick={() => void syncLiveTicksNow()}
            className="h-7 px-2.5 rounded-md border border-line bg-surface text-ink hover:border-primary flex items-center gap-1 text-[11px] font-sans font-medium cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncingLive ? 'animate-spin text-primary' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Quick Actions Strip */}
      {mode === 'dashboard' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => executeScan()}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Run Active Strategies
          </button>
          <button
            type="button"
            onClick={() => onNavigate('strategy-builder')}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="h-3.5 w-3.5 text-primary" /> Create Strategy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('stock-research')}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            <LineChart className="h-3.5 w-3.5 text-primary" /> Research Stock
          </button>
          <button
            type="button"
            onClick={() => onNavigate('watchlists')}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            <Bookmark className="h-3.5 w-3.5 text-primary" /> Smart Watchlists
          </button>
          <button
            type="button"
            onClick={() => onNavigate('trade-planner')}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            <Scale className="h-3.5 w-3.5 text-primary" /> Create Trade Plan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('data-sources')}
            className="h-9 px-3.5 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5 text-primary" /> Import CSV Data
          </button>
        </div>
      )}

      {/* Primary KPI Grid — Every Card Clickable */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Universe Tracked"
          value={String(instruments.length)}
          sub={`Live ${activeExchange} · ${stats.advancing} Adv / ${stats.declining} Dec`}
          active={activeDrilldown === 'universe'}
          onClick={() => toggleDrilldown('universe')}
        />
        <KpiCard
          label="Strategy Matches"
          value={String(latestScan?.matchingCount ?? 0)}
          sub={`${activeStrategiesCount} active strategies · ${latestScan ? `${latestScan.durationMs}ms` : 'idle'}`}
          accent="primary"
          active={activeDrilldown === 'matches'}
          onClick={() => toggleDrilldown('matches')}
        />
        <KpiCard
          label="Bullish / Bearish Trend"
          value={`${stats.bullish} / ${stats.bearish}`}
          sub={`${stats.breakouts} breakouts · ${stats.reversals} reversal setups`}
          accent="success"
          active={activeDrilldown === 'trend'}
          onClick={() => toggleDrilldown('trend')}
        />
        <KpiCard
          label="Watchlists & Trade Plans"
          value={`${stats.uniqueWatchlistSymbols} / ${tradePlans.length}`}
          sub={`${watchlists.length} lists · ${entryTriggeredPlans} entry triggered`}
          active={activeDrilldown === 'watchlists'}
          onClick={() => toggleDrilldown('watchlists')}
        />
      </section>

      {/* Interactive Drill-Down Panel for Clicked KPI Card */}
      {activeDrilldown && (
        <section className="rounded-xl border border-primary/45 bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line bg-surface-secondary/45 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold text-ink">
                {activeDrilldown === 'universe' && `Universe Tracked (${instruments.length} Stocks)`}
                {activeDrilldown === 'matches' &&
                  `Strategy Matches (${latestScan?.matchingCount ?? 0})`}
                {activeDrilldown === 'trend' && 'Bullish / Bearish Trend Breakdown'}
                {activeDrilldown === 'watchlists' && 'Watchlists & Saved Trade Plans'}
              </h2>

              {activeDrilldown === 'universe' && (
                <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                  {(
                    [
                      ['all', `All (${stats.allRows.length})`],
                      ['advancing', `Advancing (${stats.advancing})`],
                      ['declining', `Declining (${stats.declining})`],
                    ] as [UniverseTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setUniverseTab(id)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        universeTab === id
                          ? 'bg-primary-soft text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {activeDrilldown === 'trend' && (
                <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5 text-xs">
                  {(
                    [
                      ['bullish', `Bullish (${stats.bullish})`],
                      ['bearish', `Bearish (${stats.bearish})`],
                      ['sideways', `Sideways (${stats.sideways})`],
                      ['breakouts', `Breakouts (${stats.breakouts})`],
                      ['reversals', `Reversals (${stats.reversals})`],
                    ] as [TrendTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTrendTab(id)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                        trendTab === id
                          ? 'bg-primary-soft text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {activeDrilldown === 'watchlists' && (
                <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                  {(
                    [
                      ['watchlists', `Active Watchlist Stocks (${stats.activeWatchlistRows.length})`],
                      ['plans', `Trade Plans (${tradePlans.length})`],
                    ] as [WatchlistPlanTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setWatchlistPlanTab(id)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        watchlistPlanTab === id
                          ? 'bg-primary-soft text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {activeDrilldown === 'universe' && (
                <button
                  type="button"
                  onClick={() => onNavigate('screener')}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Open Full Screener
                </button>
              )}
              {activeDrilldown === 'matches' && (
                <button
                  type="button"
                  onClick={() => onNavigate('strategy-scanner')}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Open Strategy Scanner
                </button>
              )}
              {activeDrilldown === 'watchlists' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(watchlistPlanTab === 'plans' ? 'trade-planner' : 'watchlists')
                  }
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  {watchlistPlanTab === 'plans' ? 'Open Trade Planner' : 'Open Watchlists'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveDrilldown(null)}
                aria-label="Close card details"
                className="h-7 w-7 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Drill-down Content Body */}
          {(activeDrilldown === 'universe' || activeDrilldown === 'trend') && (() => {
            const rows =
              activeDrilldown === 'universe'
                ? universeTab === 'advancing'
                  ? stats.advancingRows
                  : universeTab === 'declining'
                    ? stats.decliningRows
                    : stats.allRows
                : trendTab === 'bullish'
                  ? stats.bullishRows
                  : trendTab === 'bearish'
                    ? stats.bearishRows
                    : trendTab === 'sideways'
                      ? stats.sidewaysRows
                      : trendTab === 'breakouts'
                        ? stats.breakoutRows
                        : stats.reversalRows;

            return rows.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-ink-muted">
                No stocks currently match this category in the live snapshot.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-surface-secondary border-b border-line text-ink-muted font-medium">
                    <tr>
                      <th className="px-4 py-2">Symbol</th>
                      <th className="px-3 py-2">Sector</th>
                      <th className="px-3 py-2">Trend</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">1D %</th>
                      <th className="px-3 py-2 text-right">RSI(14)</th>
                      <th className="px-3 py-2 text-right">RVOL</th>
                      <th className="px-3 py-2 text-right">Score</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map(({ inst, snap, score }) => {
                      const up = snap.changePct >= 0;
                      return (
                        <tr
                          key={inst.symbol}
                          className="hover:bg-surface-secondary/50 transition-colors"
                        >
                          <td className={`px-4 ${rowPad}`}>
                            <button
                              type="button"
                              onClick={() => onSelectStock(inst.symbol)}
                              className="text-left group cursor-pointer"
                            >
                              <span className="font-semibold text-ink group-hover:text-primary">
                                {inst.symbol}
                              </span>
                              <span className="ml-1.5 text-[10px] font-mono text-ink-muted">
                                {inst.exchange}
                              </span>
                            </button>
                          </td>
                          <td className={`px-3 ${rowPad} text-ink-muted`}>{inst.sector}</td>
                          <td className={`px-3 ${rowPad}`}>
                            <span
                              className={`font-medium ${
                                snap.trendDirection === 'Bullish'
                                  ? 'text-success'
                                  : snap.trendDirection === 'Bearish'
                                    ? 'text-danger-ink'
                                    : 'text-ink-muted'
                              }`}
                            >
                              {snap.trendDirection}
                            </span>
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                            {formatINR(snap.close)}
                          </td>
                          <td
                            className={`px-3 ${rowPad} text-right font-mono tabular-nums font-medium ${
                              up ? 'text-success' : 'text-danger-ink'
                            }`}
                          >
                            {up ? '+' : ''}
                            {snap.changePct.toFixed(2)}%
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                            {snap.rsi14 !== null ? snap.rsi14.toFixed(1) : '—'}
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                            {snap.rvol.toFixed(2)}x
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-primary`}>
                            {score.total}/100
                          </td>
                          <td className={`px-4 ${rowPad} text-right space-x-2 whitespace-nowrap`}>
                            <button
                              type="button"
                              onClick={() => onSelectStock(inst.symbol)}
                              className="text-xs font-medium text-ink hover:text-primary cursor-pointer"
                            >
                              Chart
                            </button>
                            <button
                              type="button"
                              onClick={() => onPlanTradeForStock(inst.symbol)}
                              className="text-xs font-medium text-primary hover:underline cursor-pointer"
                            >
                              Plan
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {activeDrilldown === 'matches' && (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              {(latestScan?.matches ?? []).length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-ink-muted space-y-2">
                  <div>No strategy matches in the latest scan yet.</div>
                  <button
                    type="button"
                    onClick={() => executeScan()}
                    className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer"
                  >
                    Run Active Strategies Now
                  </button>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-surface-secondary border-b border-line text-ink-muted font-medium">
                    <tr>
                      <th className="px-4 py-2">Symbol</th>
                      <th className="px-3 py-2">Strategy</th>
                      <th className="px-3 py-2 text-right">Entry</th>
                      <th className="px-3 py-2 text-right">Stop-Loss</th>
                      <th className="px-3 py-2 text-right">Target 1</th>
                      <th className="px-3 py-2 text-right">R:R</th>
                      <th className="px-3 py-2 text-right">Score</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(latestScan?.matches ?? []).map((m) => (
                      <tr
                        key={`${m.symbol}-${m.strategyId}`}
                        className="hover:bg-surface-secondary/50 transition-colors"
                      >
                        <td className={`px-4 ${rowPad}`}>
                          <button
                            type="button"
                            onClick={() => onSelectStock(m.symbol)}
                            className="font-semibold text-ink hover:text-primary cursor-pointer"
                          >
                            {m.symbol}
                          </button>
                        </td>
                        <td className={`px-3 ${rowPad} text-ink-muted`}>
                          {m.strategyName} (v{m.strategyVersion})
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                          {formatINR(m.suggestedEntry)}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-danger-ink`}>
                          {formatINR(m.suggestedStopLoss)}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-success`}>
                          {formatINR(m.suggestedTarget1)}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                          1:{m.riskRewardRatio}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-success`}>
                          {m.score.total}/100
                        </td>
                        <td className={`px-4 ${rowPad} text-right space-x-2 whitespace-nowrap`}>
                          <button
                            type="button"
                            onClick={() => onSelectStock(m.symbol)}
                            className="text-xs font-medium text-ink hover:text-primary cursor-pointer"
                          >
                            Chart
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlanTradeForStock(m.symbol)}
                            className="text-xs font-medium text-primary hover:underline cursor-pointer"
                          >
                            Plan
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeDrilldown === 'watchlists' && watchlistPlanTab === 'watchlists' && (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              {stats.activeWatchlistRows.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-ink-muted">
                  No active watchlist stocks yet. Add stocks from Stock Research or run the scanner.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-surface-secondary border-b border-line text-ink-muted font-medium">
                    <tr>
                      <th className="px-4 py-2">Symbol</th>
                      <th className="px-3 py-2">Watchlist</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">1D %</th>
                      <th className="px-3 py-2 text-right">Score</th>
                      <th className="px-3 py-2">Notes</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {stats.activeWatchlistRows.map((row, idx) => {
                      const up = (row.snap?.changePct ?? 0) >= 0;
                      return (
                        <tr
                          key={`${row.watchlistId}-${row.item.symbol}-${idx}`}
                          className="hover:bg-surface-secondary/50 transition-colors"
                        >
                          <td className={`px-4 ${rowPad}`}>
                            <button
                              type="button"
                              onClick={() => onSelectStock(row.item.symbol)}
                              className="font-semibold text-ink hover:text-primary cursor-pointer"
                            >
                              {row.item.symbol}
                            </button>
                          </td>
                          <td className={`px-3 ${rowPad} text-ink-muted`}>{row.watchlistName}</td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                            {row.snap ? formatINR(row.snap.close) : '—'}
                          </td>
                          <td
                            className={`px-3 ${rowPad} text-right font-mono tabular-nums font-medium ${
                              up ? 'text-success' : 'text-danger-ink'
                            }`}
                          >
                            {row.snap ? `${up ? '+' : ''}${row.snap.changePct.toFixed(2)}%` : '—'}
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-primary`}>
                            {row.score ? `${row.score.total}/100` : '—'}
                          </td>
                          <td className={`px-3 ${rowPad} text-ink-muted max-w-xs truncate`}>
                            {row.item.notes || '—'}
                          </td>
                          <td className={`px-4 ${rowPad} text-right whitespace-nowrap`}>
                            <button
                              type="button"
                              onClick={() => onSelectStock(row.item.symbol)}
                              className="text-xs font-medium text-primary hover:underline cursor-pointer"
                            >
                              Research
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeDrilldown === 'watchlists' && watchlistPlanTab === 'plans' && (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              {tradePlans.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-ink-muted">
                  No saved trade plans yet. Click Plan on any stock to build one.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-surface-secondary border-b border-line text-ink-muted font-medium">
                    <tr>
                      <th className="px-4 py-2">Symbol</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Entry</th>
                      <th className="px-3 py-2 text-right">Stop-Loss</th>
                      <th className="px-3 py-2 text-right">Target 1</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-4 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {tradePlans.map((p) => (
                      <tr key={p.id} className="hover:bg-surface-secondary/50 transition-colors">
                        <td className={`px-4 ${rowPad}`}>
                          <button
                            type="button"
                            onClick={() => onSelectStock(p.symbol)}
                            className="font-semibold text-ink hover:text-primary cursor-pointer"
                          >
                            {p.symbol}
                          </button>
                        </td>
                        <td className={`px-3 ${rowPad} text-ink-muted`}>{p.status}</td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                          {formatINR(p.entryPrice)}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-danger-ink`}>
                          {formatINR(p.stopLossPrice)}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-success`}>
                          {p.targets[0] ? formatINR(p.targets[0].price) : '—'}
                        </td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                          {p.positionSize}
                        </td>
                        <td className={`px-4 ${rowPad} text-right whitespace-nowrap`}>
                          <button
                            type="button"
                            onClick={() => onPlanTradeForStock(p.symbol)}
                            className="text-xs font-medium text-primary hover:underline cursor-pointer"
                          >
                            Open Plan
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      )}

      {/* Benchmark Indices & Market Breadth */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">NSE &amp; BSE Benchmark Overview</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {liveIndices.some((i) => i.isLive)
                  ? 'Click any benchmark index to view its live interactive chart · INR & IST'
                  : 'Syncing live NSE & BSE benchmark indices · Click any index to view chart'}
              </p>
            </div>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              Breadth {Math.round((stats.advancing / Math.max(1, instruments.length)) * 100)}% Adv
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            {liveIndices.map((idx) => {
              const up = idx.change >= 0;
              const isSelected = showIndexChart && selectedIndexCode === idx.code;
              return (
                <button
                  key={idx.code}
                  type="button"
                  onClick={() => handleSelectBenchmarkCard(idx.code)}
                  className={`rounded-lg border p-3 text-left transition-colors cursor-pointer group ${
                    isSelected
                      ? 'border-primary bg-primary-soft/45'
                      : 'border-line bg-surface-secondary/75 hover:border-primary/70 hover:bg-surface-secondary'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink-muted">
                    <span className="truncate group-hover:text-primary">{idx.code}</span>
                    {idx.exchange && (
                      <span className="font-mono text-[10px] text-primary shrink-0">
                        {idx.exchange}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-base font-semibold font-mono tabular-nums text-ink">
                    {idx.value.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div
                    className={`mt-1 flex items-center gap-0.5 text-[11.5px] font-mono tabular-nums font-medium ${
                      up ? 'text-success' : 'text-danger-ink'
                    }`}
                  >
                    {up ? (
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {up ? '+' : ''}
                      {idx.change.toFixed(1)} ({up ? '+' : ''}
                      {idx.changePct.toFixed(2)}%)
                    </span>
                  </div>
                  <div className="mt-1.5 text-[10.5px] text-ink-muted truncate flex items-center justify-between gap-1">
                    <span className="truncate">
                      {idx.isLive && idx.marketTimeUtc
                        ? `Live · ${formatIST(idx.marketTimeUtc)}`
                        : idx.advances !== undefined && idx.declines !== undefined
                          ? `${idx.advances} Adv · ${idx.declines} Dec`
                          : 'Fallback'}
                    </span>
                    <ChevronRight className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100 group-hover:text-primary" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Market Breadth Progress Bar (Clickable to filter Advancing / Declining) */}
          <div className="mt-4 pt-4 border-t border-line">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-ink">Universe Advance / Decline Breadth</span>
              <span className="font-mono tabular-nums text-ink-muted flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setUniverseTab('advancing');
                    setActiveDrilldown('universe');
                  }}
                  className="text-success font-medium hover:underline cursor-pointer"
                >
                  {stats.advancing} Advancing
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setUniverseTab('declining');
                    setActiveDrilldown('universe');
                  }}
                  className="text-danger-ink font-medium hover:underline cursor-pointer"
                >
                  {stats.declining} Declining
                </button>
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-danger-soft overflow-hidden flex">
              <div
                className="h-full bg-success transition-all"
                style={{
                  width: `${(stats.advancing / Math.max(1, instruments.length)) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Pastel Sector Heatmap */}
        <div className="lg:col-span-4 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Sector Heatmap</h2>
              <p className="text-xs text-ink-muted mt-0.5">Click a sector to screen constituents</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {sectorStats.list.map((sec) => {
              const up = sec.avgChangePct >= 0;
              return (
                <button
                  key={sec.sector}
                  type="button"
                  onClick={() => onFilterBySector(sec.sector)}
                  className={`rounded-lg border border-line p-2.5 text-left transition-colors cursor-pointer ${
                    up
                      ? 'bg-success-soft/75 hover:bg-success-soft'
                      : 'bg-danger-soft/75 hover:bg-danger-soft'
                  }`}
                >
                  <div className="text-xs font-semibold text-ink truncate">{sec.sector}</div>
                  <div className="mt-1 flex items-center justify-between font-mono tabular-nums">
                    <span
                      className={`text-xs font-semibold ${
                        up ? 'text-success' : 'text-danger-ink'
                      }`}
                    >
                      {up ? '+' : ''}
                      {sec.avgChangePct.toFixed(2)}%
                    </span>
                    <span className="text-[11px] text-ink-muted">{sec.count} stk</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live Interactive Market Overview Benchmark Chart */}
      {showIndexChart && (
        <MarketIndexChart
          indexCode={selectedIndexCode}
          availableIndices={liveIndices}
          liveIndexQuote={activeIndexQuote}
          resolvedTheme={resolvedTheme}
          darkPalette={darkPalette}
          onSelectIndexCode={setSelectedIndexCode}
          onClose={mode === 'dashboard' ? () => setShowDashboardIndexChart(false) : undefined}
          onOpenStudio={onOpenChartStudio}
        />
      )}

      {/* Highest-Scoring Research Candidates + Recent Strategy Matches */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Highest-Scoring Research Candidates
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                0–100 score measures technical rule alignment only (never guaranteed profit probability)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('screener')}
              className="text-xs font-medium text-primary hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Screener
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-secondary/60 text-ink-muted font-medium">
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-3 py-2.5 text-right">Price</th>
                  <th className="px-3 py-2.5 text-right">1D %</th>
                  <th className="px-3 py-2.5 text-right">RSI(14)</th>
                  <th className="px-3 py-2.5 text-right">RVOL</th>
                  <th className="px-3 py-2.5 text-right">Score</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.topScored.map(({ inst, snap, score }) => {
                  const up = snap.changePct >= 0;
                  return (
                    <tr
                      key={inst.symbol}
                      className="hover:bg-surface-secondary/50 transition-colors"
                    >
                      <td className={`px-4 ${rowPad}`}>
                        <button
                          type="button"
                          onClick={() => onSelectStock(inst.symbol)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-semibold text-ink group-hover:text-primary">
                            {inst.symbol}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {inst.sector} · {snap.trendDirection}
                          </div>
                        </button>
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                        {formatINR(snap.close)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-right font-mono tabular-nums font-medium ${
                          up ? 'text-success' : 'text-danger-ink'
                        }`}
                      >
                        {up ? '+' : ''}
                        {snap.changePct.toFixed(2)}%
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                        {snap.rsi14 !== null ? snap.rsi14.toFixed(1) : '—'}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                        {snap.rvol.toFixed(2)}x
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums`}>
                        <span
                          className={`font-semibold ${
                            score.total >= 80
                              ? 'text-success'
                              : score.total >= 65
                                ? 'text-primary'
                                : 'text-ink-muted'
                          }`}
                        >
                          {score.total}/100
                        </span>
                      </td>
                      <td className={`px-4 ${rowPad} text-right`}>
                        <button
                          type="button"
                          onClick={() => onPlanTradeForStock(inst.symbol)}
                          className="text-xs font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Plan
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Strategy Matches & Detected Patterns */}
        <div className="xl:col-span-5 space-y-5">
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Recent Strategy Matches</h2>
              <button
                type="button"
                onClick={() => onNavigate('strategy-scanner')}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                View All ({latestScan?.matchingCount ?? 0})
              </button>
            </div>
            <div className="divide-y divide-line">
              {(latestScan?.matches ?? []).slice(0, 5).map((m) => (
                <div
                  key={`${m.symbol}-${m.strategyId}`}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-secondary/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectStock(m.symbol)}
                        className="font-semibold text-sm text-ink hover:text-primary cursor-pointer"
                      >
                        {m.symbol}
                      </button>
                      <span className="text-xs text-ink-muted truncate">
                        {m.strategyName} (v{m.strategyVersion})
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5 font-mono tabular-nums">
                      Entry {formatINR(m.suggestedEntry)} · SL {formatINR(m.suggestedStopLoss)} · T1{' '}
                      {formatINR(m.suggestedTarget1)}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-semibold text-success">{m.score.total}/100</div>
                    <div className="text-[11px] text-ink-muted">R:R 1:{m.riskRewardRatio}</div>
                  </div>
                </div>
              ))}
              {(!latestScan || latestScan.matches.length === 0) && (
                <div className="px-5 py-8 text-center text-xs text-ink-muted">
                  Run the scanner to discover strategy matches across the NSE universe.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Latest Detected Chart Patterns</h2>
              <Layers className="h-4 w-4 text-ink-muted" />
            </div>
            <div className="divide-y divide-line">
              {stats.detectedPatterns.slice(0, 4).map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => onSelectStock(pat.symbol)}
                  className="w-full px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-surface-secondary/50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-ink">{pat.symbol}</span>
                      <span className="text-ink-muted">·</span>
                      <span className="font-medium text-ink">{pat.patternType}</span>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5 truncate">
                      {pat.status} · Breakout {formatINR(pat.breakoutLevel)}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div
                      className={`text-xs font-semibold ${
                        pat.direction === 'bullish'
                          ? 'text-success'
                          : pat.direction === 'bearish'
                            ? 'text-danger-ink'
                            : 'text-warning-ink'
                      }`}
                    >
                      {pat.qualityScore}/100
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {pat.volumeConfirmed ? 'Vol Confirmed' : 'Unconfirmed'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Movers & Relative Volume Leaders */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <MoverListCard
          title="Top Gainers (1D)"
          rows={stats.topGainers.map((x) => ({
            symbol: x.inst.symbol,
            sub: x.inst.sector,
            primary: formatINR(x.snap.close),
            secondary: `+${x.snap.changePct.toFixed(2)}%`,
            tone: 'success' as const,
          }))}
          onSelect={onSelectStock}
        />
        <MoverListCard
          title="Top Losers (1D)"
          rows={stats.topLosers.map((x) => ({
            symbol: x.inst.symbol,
            sub: x.inst.sector,
            primary: formatINR(x.snap.close),
            secondary: `${x.snap.changePct.toFixed(2)}%`,
            tone: 'danger' as const,
          }))}
          onSelect={onSelectStock}
        />
        <MoverListCard
          title="Relative Volume Leaders"
          rows={stats.rvolLeaders.map((x) => ({
            symbol: x.inst.symbol,
            sub: `Vol ${formatCompactNumber(x.snap.volume)}`,
            primary: `${x.snap.rvol.toFixed(2)}x`,
            secondary: `${x.snap.changePct >= 0 ? '+' : ''}${x.snap.changePct.toFixed(2)}%`,
            tone: x.snap.changePct >= 0 ? ('success' as const) : ('danger' as const),
          }))}
          onSelect={onSelectStock}
        />
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
  active,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'primary' | 'success';
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border p-4 text-left transition-colors cursor-pointer group ${
        active
          ? 'border-primary bg-primary-soft/35'
          : 'border-line bg-surface hover:border-primary/70 hover:bg-surface-secondary/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
        <span className="truncate group-hover:text-ink">{label}</span>
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
            active
              ? 'rotate-90 text-primary'
              : 'text-ink-muted/70 group-hover:text-primary group-hover:translate-x-0.5'
          }`}
        />
      </div>
      <div
        className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
          accent === 'primary'
            ? 'text-primary'
            : accent === 'success'
              ? 'text-success'
              : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11.5px] text-ink-muted truncate">{sub}</div>
    </button>
  );
}

function MoverListCard({
  title,
  rows,
  onSelect,
}: {
  title: string;
  rows: {
    symbol: string;
    sub: string;
    primary: string;
    secondary: string;
    tone: 'success' | 'danger';
  }[];
  onSelect: (symbol: string) => void;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface overflow-hidden">
      <div className="px-4 py-3 border-b border-line text-sm font-semibold text-ink">{title}</div>
      <div className="divide-y divide-line">
        {rows.map((r) => (
          <button
            key={r.symbol}
            type="button"
            onClick={() => onSelect(r.symbol)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-surface-secondary/60 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-xs font-semibold text-ink">{r.symbol}</div>
              <div className="text-[11px] text-ink-muted">{r.sub}</div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-xs font-medium text-ink">{r.primary}</div>
              <div
                className={`text-[11px] font-medium ${
                  r.tone === 'success' ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {r.secondary}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
