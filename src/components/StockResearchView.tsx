import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookmarkPlus,
  Loader2,
  RefreshCw,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatCompactNumber, formatINR, formatIST } from '../engine/risk';
import { getPreferredTimeframe, savePreferredTimeframe } from '../engine/userChartConfig';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { Timeframe } from '../types/tradeforge';
import { LightweightChartPanel } from './LightweightChartPanel';

interface StockResearchViewProps {
  store: TradeForgeStore;
  symbol: string;
  onSelectStock: (symbol: string) => void;
  onPlanTrade: (symbol: string) => void;
  onOpenStudio?: (symbol: string) => void;
  onOpenSeasonality?: () => void;
}

export function StockResearchView({
  store,
  symbol,
  onSelectStock,
  onPlanTrade,
  onOpenStudio,
  onOpenSeasonality,
}: StockResearchViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    getSnapshotForTimeframe,
    watchlists,
    addSymbolToWatchlist,
    tradePlans,
    scanRuns,
    notes,
    addResearchNote,
    deleteResearchNote,
    resolvedTheme,
    activeExchange,
    isFetchingSymbolChart,
    fetchLiveChartForSymbol,
    getChartHistoryRange,
  } = store;

  const [timeframe, setTimeframe] = useState<Timeframe>(() => getPreferredTimeframe());
  const handleChangeTimeframe = (nextTf: Timeframe) => {
    savePreferredTimeframe(nextTf);
    setTimeframe(nextTf);
  };
  const [selectedWatchlistId, setSelectedWatchlistId] = useState(
    watchlists.find((w) => !w.isSmart)?.id ?? watchlists[0]?.id ?? ''
  );
  const [noteInput, setNoteInput] = useState('');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const instrument = instruments.find((i) => i.symbol === symbol) ?? instruments[0];

  // Fetch genuine live NSE/BSE OHLCV candles when viewing a symbol or changing timeframe/exchange
  useEffect(() => {
    if (!instrument?.symbol) return;
    void fetchLiveChartForSymbol(instrument.symbol, timeframe);
  }, [instrument?.symbol, timeframe, activeExchange, fetchLiveChartForSymbol]);

  const snapshot = useMemo(
    () => getSnapshotForTimeframe(instrument.symbol, timeframe),
    [getSnapshotForTimeframe, instrument.symbol, timeframe]
  );
  const dailySnap = dailySnapshotsBySymbol[instrument.symbol];
  const score = scoresBySymbol[instrument.symbol];

  const mtfSummary = useMemo(() => {
    const tfs: Timeframe[] = ['5m', '15m', '1H', '1D', '1W'];
    return tfs.map((tf) => {
      const s = getSnapshotForTimeframe(instrument.symbol, tf);
      return {
        tf,
        trend: s?.trendDirection ?? 'Sideways',
        rsi: s?.rsi14 ?? null,
        supertrend: s?.supertrendDir ?? 'bullish',
      };
    });
  }, [getSnapshotForTimeframe, instrument.symbol]);

  const activePlan = tradePlans.find(
    (p) => p.symbol === instrument.symbol && p.status !== 'Closed' && p.status !== 'Archived'
  );

  const matchingStrategies = useMemo(() => {
    const latest = scanRuns[0];
    if (!latest) return [];
    return latest.matches.filter((m) => m.symbol === instrument.symbol);
  }, [scanRuns, instrument.symbol]);

  const stockNotes = notes.filter((n) => n.symbol === instrument.symbol);

  if (!snapshot || !dailySnap || !score) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-ink-muted">
        Insufficient candle history for {instrument.symbol}. Import at least 20 candles in Market Data Sources.
      </div>
    );
  }

  const isUp = dailySnap.changePct >= 0;

  const handleAskAi = async (customPrompt?: string) => {
    setAiLoading(true);
    setAiError(null);
    const question = customPrompt ?? aiQuestion;

    const deterministicPayload = {
      symbol: instrument.symbol,
      companyName: instrument.companyName,
      sector: instrument.sector,
      dataSource: instrument.dataSource,
      timeframe,
      priceINR: snapshot.close,
      changePct: snapshot.changePct,
      trendDirection: snapshot.trendDirection,
      momentumStatus: snapshot.momentumStatus,
      volumeStatus: snapshot.volumeStatus,
      indicators: {
        ema20: snapshot.ema20,
        ema50: snapshot.ema50,
        ema200: snapshot.ema200,
        rsi14: snapshot.rsi14,
        macdHist: snapshot.macdHist,
        adx14: snapshot.adx14,
        atr14: snapshot.atr14,
        rvol: snapshot.rvol,
        supertrendDir: snapshot.supertrendDir,
      },
      ruleAlignmentScore: score.total,
      scoreClassification: score.classification,
      supportLevels: snapshot.supportLevels.map((s) => s.price),
      resistanceLevels: snapshot.resistanceLevels.map((r) => r.price),
      chartPatterns: snapshot.chartPatterns.map((p) => `${p.patternType} (${p.status})`),
      candlestickPatterns: snapshot.candlestickPatterns.map((c) => c.name),
      fundamentals: instrument.fundamentals,
      hasConflictingSignals: snapshot.hasConflict,
    };

    try {
      const res = await fetch('/api/ai/explain-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockSummary: deterministicPayload,
          userQuestion: question,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'AI analysis failed.');
      } else {
        setAiResponse(data.explanation);
      }
    } catch {
      setAiError('Unable to reach server AI endpoint. Deterministic metrics above remain active.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Stock Header & Quick Actions */}
      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Switch stock symbol"
                value={instrument.symbol}
                onChange={(e) => {
                  setAiResponse(null);
                  setAiError(null);
                  onSelectStock(e.target.value);
                }}
                className="text-lg font-bold text-ink bg-surface-secondary border border-line rounded-lg px-2.5 py-1 focus:outline-none focus:border-primary cursor-pointer"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol}
                  </option>
                ))}
              </select>
              <span className="text-sm font-medium text-ink">{instrument.companyName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span>{instrument.exchange}</span>
              <span>·</span>
              <span>{instrument.sector}</span>
              <span>·</span>
              <span>{instrument.industry}</span>
              {instrument.marketCapCr > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    MCap ₹{instrument.marketCapCr.toLocaleString('en-IN')} Cr
                  </span>
                </>
              )}
              <span>·</span>
              <span
                className={
                  instrument.dataSource === 'Demo NSE Dataset'
                    ? 'text-warning-ink font-medium'
                    : 'text-success font-medium'
                }
              >
                {instrument.dataSource}
                {instrument.upstreamTicker ? ` (${instrument.upstreamTicker})` : ''}
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">{formatIST(instrument.updatedAtUtc)}</span>
              {isFetchingSymbolChart && (
                <>
                  <span>·</span>
                  <span className="text-primary font-medium">Updating {timeframe} candles...</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="font-mono tabular-nums text-left lg:text-right">
              <div className="text-2xl font-bold text-ink">{formatINR(dailySnap.close)}</div>
              <div
                className={`text-xs font-semibold flex items-center lg:justify-end gap-1 ${
                  isUp ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {isUp ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                <span>
                  {isUp ? '+' : ''}
                  {dailySnap.change.toFixed(2)} ({isUp ? '+' : ''}
                  {dailySnap.changePct.toFixed(2)}%)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isFetchingSymbolChart}
                onClick={() => void fetchLiveChartForSymbol(instrument.symbol, timeframe, true)}
                title={`Refresh live ${activeExchange} ${timeframe} candles for ${instrument.symbol}`}
                className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center gap-1.5 text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetchingSymbolChart ? 'animate-spin text-primary' : 'text-success'}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <div className="flex items-center rounded-lg border border-line overflow-hidden bg-surface-secondary">
                <select
                  aria-label="Target watchlist"
                  value={selectedWatchlistId}
                  onChange={(e) => setSelectedWatchlistId(e.target.value)}
                  className="h-9 bg-transparent px-2.5 text-xs text-ink focus:outline-none"
                >
                  {watchlists.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => addSymbolToWatchlist(selectedWatchlistId, instrument.symbol)}
                  className="h-9 px-3 bg-surface border-l border-line text-xs font-medium text-ink hover:bg-primary-soft hover:text-primary flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" /> Add
                </button>
              </div>

              <button
                type="button"
                onClick={() => onPlanTrade(instrument.symbol)}
                className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                <Scale className="h-3.5 w-3.5" /> Plan Trade
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width Interactive TradingView Lightweight Chart */}
      <LightweightChartPanel
        snapshot={snapshot}
        timeframe={timeframe}
        onChangeTimeframe={handleChangeTimeframe}
        historyRange={getChartHistoryRange(instrument.symbol, timeframe)}
        isLoadingMoreHistory={isFetchingSymbolChart}
        onChangeHistoryRange={(nextRange) =>
          void fetchLiveChartForSymbol(instrument.symbol, timeframe, false, nextRange)
        }
        resolvedTheme={resolvedTheme}
        darkPalette={store.darkPalette}
        activeTradePlan={activePlan}
        titleLabel={`${instrument.symbol} · ${instrument.exchange} · ${instrument.companyName}`}
        onOpenStudio={onOpenStudio ? () => onOpenStudio(instrument.symbol) : undefined}
        onQuickTrade={() => onPlanTrade(instrument.symbol)}
        onOpenSeasonality={onOpenSeasonality}
      />

      {/* Technical Summary + Rule-Alignment Score */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Rule Alignment Score Breakdown */}
        <div className="xl:col-span-5 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Rule-Alignment Technical Score</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Transparent weighted rubric (does not predict profit probability)
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-2xl font-bold text-primary">{score.total}/100</div>
              <div className="text-[11px] font-medium text-ink-muted">{score.classification}</div>
            </div>
          </div>

          <div className="space-y-3">
            {score.components.map((comp) => (
              <div key={comp.key}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-ink">
                    {comp.label}{' '}
                    <span className="text-ink-muted font-normal">({comp.weight}%)</span>
                  </span>
                  <span className="font-mono tabular-nums text-ink font-semibold">
                    {comp.rawScore}/100
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${comp.rawScore}%` }}
                  />
                </div>
                <div className="text-[11px] text-ink-muted mt-0.5">{comp.reason}</div>
              </div>
            ))}
          </div>

          {score.missingDataNotes.length > 0 && (
            <div className="text-[11px] text-warning-ink bg-warning-soft/60 rounded-lg px-3 py-2">
              Missing inputs noted: {score.missingDataNotes.join('; ')}
            </div>
          )}
        </div>

        {/* Technical Observations + Multi-Timeframe Matrix */}
        <div className="xl:col-span-7 space-y-5">
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Technical Observations ({timeframe})
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Trend: <strong className="text-ink">{snapshot.trendDirection}</strong> · Momentum:{' '}
                  <strong className="text-ink">{snapshot.momentumStatus}</strong> · Volume:{' '}
                  <strong className="text-ink">{snapshot.volumeStatus}</strong>
                </p>
              </div>
              {snapshot.hasConflict && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-warning-ink">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Conflicting Signals Present</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {snapshot.observations.map((obs) => (
                <div
                  key={obs.label}
                  className="rounded-lg border border-line bg-surface-secondary/45 p-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">{obs.label}</span>
                    <span
                      className={`font-medium capitalize ${
                        obs.bias === 'bullish'
                          ? 'text-success'
                          : obs.bias === 'bearish'
                            ? 'text-danger-ink'
                            : 'text-ink-muted'
                      }`}
                    >
                      {obs.bias}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] text-ink-muted leading-relaxed">{obs.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Multi-Timeframe + Key Levels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-line bg-surface p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">Multi-Timeframe Alignment</h3>
              <div className="divide-y divide-line text-xs">
                {mtfSummary.map((row) => (
                  <div key={row.tf} className="py-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleChangeTimeframe(row.tf)}
                      className={`font-mono font-semibold cursor-pointer ${
                        timeframe === row.tf ? 'text-primary' : 'text-ink hover:text-primary'
                      }`}
                    >
                      {row.tf}
                    </button>
                    <span
                      className={`font-medium ${
                        row.trend === 'Bullish'
                          ? 'text-success'
                          : row.trend === 'Bearish'
                            ? 'text-danger-ink'
                            : 'text-ink-muted'
                      }`}
                    >
                      {row.trend}
                    </span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      RSI {row.rsi !== null ? row.rsi.toFixed(1) : '—'}
                    </span>
                    <span className="capitalize text-ink-muted">ST {row.supertrend}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">Support, Resistance &amp; ATR</h3>
              <div className="space-y-2 text-xs font-mono tabular-nums">
                {snapshot.resistanceLevels.map((r, i) => (
                  <div key={`r-${i}`} className="flex items-center justify-between">
                    <span className="text-danger-ink font-sans font-medium">
                      Resistance {i + 1} ({r.strength})
                    </span>
                    <span className="text-ink font-semibold">{formatINR(r.price)}</span>
                  </div>
                ))}
                <div className="border-t border-line my-1.5" />
                {snapshot.supportLevels.map((s, i) => (
                  <div key={`s-${i}`} className="flex items-center justify-between">
                    <span className="text-success font-sans font-medium">
                      Support {i + 1} ({s.strength})
                    </span>
                    <span className="text-ink font-semibold">{formatINR(s.price)}</span>
                  </div>
                ))}
                <div className="border-t border-line pt-2 flex items-center justify-between text-ink-muted">
                  <span className="font-sans">ATR(14) · 52W Range</span>
                  <span>
                    {formatINR(snapshot.atr14)} · {formatINR(snapshot.low52w, 0)}–
                    {formatINR(snapshot.high52w, 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Patterns, Matching Strategies, Fundamentals */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 rounded-xl border border-line bg-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-ink">
            Detected Patterns &amp; Active Strategy Matches
          </h2>

          <div className="space-y-2.5">
            {snapshot.chartPatterns.map((p) => (
              <div key={p.id} className="rounded-lg border border-line bg-surface-secondary/45 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    {p.patternType} · {p.status}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-primary">
                    Quality {p.qualityScore}/100
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{p.explanation}</p>
                <div className="mt-1.5 text-[11px] font-mono tabular-nums text-ink-muted">
                  Breakout {formatINR(p.breakoutLevel)} · Invalidation {formatINR(p.invalidationLevel)}
                </div>
              </div>
            ))}

            {snapshot.candlestickPatterns.map((c, idx) => (
              <div
                key={`${c.name}-${c.time}-${idx}`}
                className="rounded-lg border border-line bg-surface-secondary/35 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-semibold ${
                        c.direction === 'bullish'
                          ? 'text-success'
                          : c.direction === 'bearish'
                            ? 'text-danger-ink'
                            : 'text-ink'
                      }`}
                    >
                      {c.name}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      ({c.shortLabel} · {c.category})
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                    {formatIST(c.time, timeframe === '5m' || timeframe === '15m' || timeframe === '1H')} ·{' '}
                    {c.volumeConfirmed ? 'Vol Confirmed' : 'Std Vol'}
                    {c.nearKeyLevel ? ' · Near S/R' : ''}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{c.contextNote}</p>
              </div>
            ))}

            {snapshot.chartPatterns.length === 0 && snapshot.candlestickPatterns.length === 0 && (
              <p className="text-xs text-ink-muted">
                No confirmed chart or candlestick pattern detected across the loaded {timeframe} bars.
              </p>
            )}
          </div>

          <div className="border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-ink mb-2">
              Matching Strategies ({matchingStrategies.length})
            </h3>
            {matchingStrategies.length === 0 ? (
              <p className="text-xs text-ink-muted">
                Not currently matched by active strategies in the latest scan.
              </p>
            ) : (
              <div className="space-y-2">
                {matchingStrategies.map((m) => (
                  <div
                    key={m.strategyId}
                    className="rounded-lg border border-line p-2.5 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-ink">
                        {m.strategyName} (v{m.strategyVersion})
                      </div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        {m.matchedConditions.slice(0, 2).join(' · ')}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-success font-semibold shrink-0">
                      {m.score.total}/100
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Fundamental Overview */}
        <div className="xl:col-span-6 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Fundamental Overview</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {instrument.fundamentals.sourceLabel} · Published{' '}
                {instrument.fundamentals.publishedDate}
              </p>
            </div>
            <span className="text-[11px] text-ink-muted">Missing metrics shown as N/A</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <FundStat label="P/E Ratio" value={instrument.fundamentals.pe} suffix="x" />
            <FundStat label="P/B Ratio" value={instrument.fundamentals.pb} suffix="x" />
            <FundStat label="ROE" value={instrument.fundamentals.roe} suffix="%" />
            <FundStat label="ROCE" value={instrument.fundamentals.roce} suffix="%" />
            <FundStat label="Debt / Equity" value={instrument.fundamentals.debtToEquity} />
            <FundStat label="Operating Margin" value={instrument.fundamentals.operatingMargin} suffix="%" />
            <FundStat label="Revenue Growth YoY" value={instrument.fundamentals.revenueGrowthYoY} suffix="%" />
            <FundStat label="Profit Growth YoY" value={instrument.fundamentals.profitGrowthYoY} suffix="%" />
            <FundStat label="Promoter Holding" value={instrument.fundamentals.promoterHolding} suffix="%" />
            <FundStat label="Promoter Pledge" value={instrument.fundamentals.promoterPledge} suffix="%" />
            <FundStat label="Dividend Yield" value={instrument.fundamentals.dividendYield} suffix="%" />
            <div className="rounded-lg bg-surface-secondary/50 border border-line p-2.5">
              <div className="text-[11px] text-ink-muted">20D Avg Volume</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-ink">
                {formatCompactNumber(dailySnap.avgVolume20)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Optional AI Research Assistant + Personal Research Notes */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-xl border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>Optional AI Research Assistant</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Summarizes strictly the deterministic indicators above without inventing prices or promising returns.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Explain technical alignment and conflicting signals',
              'Evaluate support/resistance and stop-loss risk',
              'List key questions to verify before manual Groww execution',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setAiQuestion(prompt);
                  handleAskAi(prompt);
                }}
                disabled={aiLoading}
                className="text-[11.5px] px-2.5 py-1.5 rounded-lg border border-line bg-surface-secondary hover:bg-primary-soft hover:text-primary text-ink transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAskAi();
              }}
              placeholder={`Ask about ${instrument.symbol}'s computed technical setup...`}
              className="flex-1 h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => handleAskAi()}
              disabled={aiLoading}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Analyze</span>
            </button>
          </div>

          {aiError && (
            <div className="rounded-lg border border-line bg-danger-soft/60 px-3.5 py-2.5 text-xs text-danger-ink">
              {aiError}
            </div>
          )}

          {aiResponse && (
            <div className="rounded-lg border border-line bg-surface-secondary/50 p-4 text-xs text-ink leading-relaxed whitespace-pre-wrap">
              {aiResponse}
            </div>
          )}
        </div>

        {/* Personal Research Notes */}
        <div className="xl:col-span-5 rounded-xl border border-line bg-surface p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">
            Personal Research Notes ({stockNotes.length})
          </h2>
          <div className="space-y-2">
            <textarea
              rows={3}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={`Record thesis, earnings dates, or invalidation rules for ${instrument.symbol}...`}
              className="w-full rounded-lg bg-surface-secondary border border-line p-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary resize-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!noteInput.trim()) return;
                addResearchNote(instrument.symbol, noteInput);
                setNoteInput('');
              }}
              className="h-8 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              Save Note
            </button>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
            {stockNotes.length === 0 ? (
              <p className="text-xs text-ink-muted">No personal notes logged for this stock yet.</p>
            ) : (
              stockNotes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-line bg-surface-secondary/45 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono tabular-nums">
                    <span>{formatIST(n.createdAtUtc)}</span>
                    <button
                      type="button"
                      onClick={() => deleteResearchNote(n.id)}
                      aria-label="Delete note"
                      className="text-ink-muted hover:text-danger-ink cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-ink leading-relaxed">{n.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function FundStat({
  label,
  value,
  suffix = '',
}: {
  label: string;
  value: number | null;
  suffix?: string;
}) {
  return (
    <div className="rounded-lg bg-surface-secondary/50 border border-line p-2.5">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div className="mt-1 font-mono tabular-nums font-semibold text-ink">
        {value === null ? (
          <span className="text-ink-muted font-normal">N/A</span>
        ) : (
          `${value.toFixed(2)}${suffix}`
        )}
      </div>
    </div>
  );
}
