import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileDown,
  FileJson,
  FileSpreadsheet,
  Info,
  Layers,
  Loader2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  buildOptionChain,
  evaluateOptionStrategy,
  FNO_UNDERLYING_SPECS,
  OIBuildupType,
  OptionStrategyId,
} from '../engine/options';
import { formatCompactNumber, formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';

interface ReportsAndFnOViewProps {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
}

type ActiveTab = 'option-chain' | 'payoff-lab' | 'reports';

const STRATEGY_CHOICES: Array<{ id: OptionStrategyId; label: string }> = [
  { id: 'bull_call_spread', label: 'Bull Call Spread' },
  { id: 'bear_put_spread', label: 'Bear Put Spread' },
  { id: 'iron_condor', label: 'Iron Condor' },
  { id: 'long_call', label: 'Long ATM Call' },
  { id: 'long_put', label: 'Long ATM Put' },
  { id: 'short_straddle', label: 'Short ATM Straddle' },
  { id: 'long_strangle', label: 'Long OTM Strangle' },
];

function buildupTone(buildup: OIBuildupType): string {
  switch (buildup) {
    case 'Long Buildup':
      return 'text-success bg-success-soft/60';
    case 'Short Covering':
      return 'text-primary bg-primary-soft/60';
    case 'Short Buildup':
      return 'text-danger-ink bg-danger-soft/60';
    case 'Long Unwinding':
      return 'text-warning-ink bg-warning-soft/60';
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function ReportsAndFnOView({ store, onSelectStock }: ReportsAndFnOViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    liveIndices,
    activeExchange,
    tradePlans,
    paperTrades,
    watchlists,
    strategies,
    alerts,
    journalEntries,
    notify,
  } = store;

  const [activeTab, setActiveTab] = useState<ActiveTab>('option-chain');
  const [selectedUnderlying, setSelectedUnderlying] = useState<string>('NIFTY 50');
  const [daysToExpiry, setDaysToExpiry] = useState<number>(7);
  const [ivOverride, setIvOverride] = useState<number | null>(null);
  const [showFullGreeks, setShowFullGreeks] = useState<boolean>(true);
  const [selectedStrategy, setSelectedStrategy] = useState<OptionStrategyId>('iron_condor');
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);

  const selectedSpec = useMemo(
    () =>
      FNO_UNDERLYING_SPECS.find((s) => s.symbol === selectedUnderlying) ??
      FNO_UNDERLYING_SPECS[0],
    [selectedUnderlying]
  );

  // Pull live spot price and day change from TradeForge's live NSE/BSE feeds
  const spotMeta = useMemo(() => {
    const idx = liveIndices.find((i) => i.code === selectedSpec.symbol);
    if (idx) {
      return {
        spotPrice: idx.value,
        changePct: idx.changePct,
        exchange: (idx.exchange ?? selectedSpec.exchange) as 'NSE' | 'BSE',
        isLive: Boolean(idx.isLive),
        isEquity: false,
      };
    }
    const snap = dailySnapshotsBySymbol[selectedSpec.symbol];
    const inst = instruments.find((i) => i.symbol === selectedSpec.symbol);
    if (snap) {
      return {
        spotPrice: snap.close,
        changePct: snap.changePct,
        exchange: (inst?.exchange ?? selectedSpec.exchange) as 'NSE' | 'BSE',
        isLive: inst?.dataSource === 'Live NSE' || inst?.dataSource === 'Live BSE',
        isEquity: true,
      };
    }
    return {
      spotPrice: 25000,
      changePct: 0,
      exchange: selectedSpec.exchange,
      isLive: false,
      isEquity: false,
    };
  }, [selectedSpec, liveIndices, dailySnapshotsBySymbol, instruments]);

  const effectiveIv = ivOverride ?? selectedSpec.defaultIvPct;

  const chain = useMemo(
    () =>
      buildOptionChain({
        symbol: selectedSpec.symbol,
        exchange: spotMeta.exchange,
        spotPrice: spotMeta.spotPrice,
        dayChangePct: spotMeta.changePct,
        daysToExpiry,
        baseIvPct: effectiveIv,
        riskFreeRatePct: 6.8,
        lotSize: selectedSpec.lotSize,
        strikeStep: selectedSpec.strikeStep,
        strikesEachSide: 7,
      }),
    [selectedSpec, spotMeta, daysToExpiry, effectiveIv]
  );

  const strategyResult = useMemo(
    () => evaluateOptionStrategy(chain, selectedStrategy),
    [chain, selectedStrategy]
  );

  const maxRowOi = useMemo(() => {
    let maxVal = 1;
    for (const r of chain.rows) {
      if (r.call.oi > maxVal) maxVal = r.call.oi;
      if (r.put.oi > maxVal) maxVal = r.put.oi;
    }
    return maxVal;
  }, [chain]);

  // Research Digest & Export Handlers
  const handleDownloadResearchDigestPdf = async () => {
    if (generatingPdf) return;
    setGeneratingPdf(true);
    try {
      const allRows = instruments
        .map((inst) => ({
          inst,
          snap: dailySnapshotsBySymbol[inst.symbol],
          score: scoresBySymbol[inst.symbol],
        }))
        .filter((x) => x.snap && x.score)
        .sort((a, b) => b.score.total - a.score.total);

      const advancing = allRows.filter((x) => x.snap.changePct >= 0).length;
      const declining = allRows.length - advancing;
      const bullishCount = allRows.filter((x) => x.snap.trendDirection === 'Bullish').length;
      const bearishCount = allRows.filter((x) => x.snap.trendDirection === 'Bearish').length;
      const sidewaysCount = allRows.length - bullishCount - bearishCount;

      const openTrades = paperTrades.filter((t) => t.status === 'Open');
      const closedTrades = paperTrades.filter((t) => t.status === 'Closed');
      const calcClosedPnl = (t: (typeof closedTrades)[number]) => {
        const exit = t.exitPrice ?? t.entryPrice;
        const dir = t.direction === 'bullish' ? 1 : -1;
        return (exit - t.entryPrice) * dir * t.quantity - t.chargesAndSlippage;
      };
      const realizedPnl = closedTrades.reduce((acc, t) => acc + calcClosedPnl(t), 0);
      const unrealizedPnl = openTrades.reduce((acc, t) => {
        const ltp = dailySnapshotsBySymbol[t.symbol]?.close ?? t.entryPrice;
        const dir = t.direction === 'bullish' ? 1 : -1;
        return acc + (ltp - t.entryPrice) * dir * t.quantity;
      }, 0);
      const wins = closedTrades.filter((t) => calcClosedPnl(t) > 0).length;
      const winRatePct = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;

      const payload = {
        exchange: activeExchange,
        generatedAtIst: formatIST(new Date().toISOString()),
        breadth: {
          universeCount: allRows.length,
          advancing,
          declining,
          bullishCount,
          bearishCount,
          sidewaysCount,
        },
        indices: liveIndices.map((ix) => ({
          code: ix.code,
          exchange: ix.exchange ?? 'NSE',
          value: ix.value,
          changePct: ix.changePct,
        })),
        topSetups: allRows.slice(0, 15).map((r) => ({
          symbol: r.inst.symbol,
          sector: r.inst.sector,
          price: r.snap.close,
          changePct: r.snap.changePct,
          score: r.score.total,
          trend: r.snap.trendDirection,
          rsi: r.snap.rsi14,
          pattern: r.snap.chartPatterns[0]?.patternType ?? r.snap.candlestickPatterns[0]?.name ?? 'None',
        })),
        tradePlans: tradePlans.slice(0, 12).map((tp) => ({
          symbol: tp.symbol,
          direction: tp.direction,
          entry: tp.entryPrice,
          stopLoss: tp.stopLossPrice,
          target1: tp.targets[0]?.price ?? tp.entryPrice,
          rr: tp.targets[0]?.rrRatio ?? 0,
          status: tp.status,
        })),
        paperSummary: {
          openCount: openTrades.length,
          closedCount: closedTrades.length,
          realizedPnl,
          unrealizedPnl,
          winRatePct,
        },
        fnoSnapshot: {
          symbol: chain.symbol,
          spotPrice: chain.spotPrice,
          pcrOi: chain.pcrOi,
          maxPainStrike: chain.maxPainStrike,
          atmIvPct: chain.baseIvPct,
          sentimentLabel: chain.sentimentLabel,
          maxCallOiStrike: chain.maxCallOiStrike,
          maxPutOiStrike: chain.maxPutOiStrike,
        },
        journalNotes: journalEntries.slice(0, 8).map((j) => ({
          symbol: j.symbol,
          title: j.title,
          bias: j.bias,
          date: j.createdAtUtc.slice(0, 10),
        })),
      };

      const res = await fetch('/api/reports/research-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('PDF request failed');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TradeForge-Research-Digest-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify('Downloaded Daily Research Digest PDF.', 'success');
    } catch {
      notify('Unable to generate Daily Research Digest PDF right now.', 'danger');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleExportOptionChainCsv = () => {
    const header = [
      'Strike',
      'CE_OI',
      'CE_OI_Chg',
      'CE_Buildup',
      'CE_IV%',
      'CE_Delta',
      'CE_Gamma',
      'CE_Theta',
      'CE_Vega',
      'CE_LTP',
      'PE_LTP',
      'PE_Delta',
      'PE_Gamma',
      'PE_Theta',
      'PE_Vega',
      'PE_IV%',
      'PE_Buildup',
      'PE_OI_Chg',
      'PE_OI',
    ].join(',');
    const lines = chain.rows.map((r) =>
      [
        r.strike,
        r.call.oi,
        r.call.oiChange,
        `"${r.call.buildup}"`,
        r.call.ivPct,
        r.call.delta,
        r.call.gamma,
        r.call.theta,
        r.call.vega,
        r.call.ltp,
        r.put.ltp,
        r.put.delta,
        r.put.gamma,
        r.put.theta,
        r.put.vega,
        r.put.ivPct,
        `"${r.put.buildup}"`,
        r.put.oiChange,
        r.put.oi,
      ].join(',')
    );
    downloadTextFile(
      `TradeForge-OptionChain-${chain.symbol.replace(/\s+/g, '-')}-${daysToExpiry}D.csv`,
      [header, ...lines].join('\n'),
      'text/csv;charset=utf-8;'
    );
    notify(`Exported ${chain.symbol} option chain CSV.`, 'success');
  };

  const handleExportUniverseCsv = () => {
    const header = 'Symbol,Exchange,Sector,Price,ChangePct,Trend,RSI14,RVOL,ADX14,Score,ChartPattern,CandlestickPattern';
    const lines = instruments
      .map((inst) => {
        const snap = dailySnapshotsBySymbol[inst.symbol];
        const score = scoresBySymbol[inst.symbol];
        if (!snap || !score) return null;
        return [
          inst.symbol,
          inst.exchange,
          `"${inst.sector}"`,
          snap.close.toFixed(2),
          snap.changePct.toFixed(2),
          snap.trendDirection,
          snap.rsi14?.toFixed(1) ?? '',
          snap.rvol.toFixed(2),
          snap.adx14?.toFixed(1) ?? '',
          score.total,
          `"${snap.chartPatterns[0]?.patternType ?? ''}"`,
          `"${snap.candlestickPatterns[0]?.name ?? ''}"`,
        ].join(',');
      })
      .filter(Boolean);
    downloadTextFile(
      `TradeForge-Universe-${activeExchange}-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...lines].join('\n'),
      'text/csv;charset=utf-8;'
    );
    notify(`Exported ${lines.length} screened ${activeExchange} stocks to CSV.`, 'success');
  };

  const handleExportWorkspaceBackupJson = () => {
    const backup = {
      exportedAtUtc: new Date().toISOString(),
      exchange: activeExchange,
      watchlists,
      strategies,
      tradePlans,
      paperTrades,
      alerts,
      journalEntries,
    };
    downloadTextFile(
      `TradeForge-Research-Backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
      'application/json'
    );
    notify('Exported full TradeForge research workspace JSON backup.', 'success');
  };

  // Payoff SVG coordinate math
  const payoffSvg = useMemo(() => {
    const pts = strategyResult.payoffCurve;
    const width = 720;
    const height = 240;
    const padL = 62;
    const padR = 20;
    const padT = 18;
    const padB = 30;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const minSpot = pts[0]?.spot ?? chain.spotPrice * 0.9;
    const maxSpot = pts[pts.length - 1]?.spot ?? chain.spotPrice * 1.1;
    const rawMinPnl = Math.min(0, ...pts.map((p) => p.pnlPerLot));
    const rawMaxPnl = Math.max(0, ...pts.map((p) => p.pnlPerLot));
    const spread = Math.max(100, rawMaxPnl - rawMinPnl);
    const minPnl = rawMinPnl - spread * 0.1;
    const maxPnl = rawMaxPnl + spread * 0.1;

    const xOf = (s: number) => padL + ((s - minSpot) / Math.max(1e-6, maxSpot - minSpot)) * plotW;
    const yOf = (p: number) => padT + ((maxPnl - p) / Math.max(1e-6, maxPnl - minPnl)) * plotH;

    const zeroY = yOf(0);
    const spotX = xOf(chain.spotPrice);
    const pathD = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.spot).toFixed(1)} ${yOf(p.pnlPerLot).toFixed(1)}`)
      .join(' ');

    return { width, height, padL, padR, padT, padB, zeroY, spotX, pathD, minSpot, maxSpot, minPnl, maxPnl, xOf, yOf };
  }, [strategyResult, chain.spotPrice]);

  return (
    <div className="space-y-6">
      {/* Top Module Header & Tabs */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Layers className="h-4 w-4" />
              <span>Phase 9 · F&amp;O Derivatives Analytics &amp; Research Packet Exports</span>
            </div>
            <h2 className="text-lg font-bold text-ink">
              Option Chain, OI Buildup, PCR, Greeks &amp; Research Reports
            </h2>
            <p className="text-xs text-ink-muted max-w-2xl">
              Live NSE/BSE spot prices combined with deterministic Black-Scholes-Merton pricing,
              Greeks, Max Pain, OI wall modeling, multi-leg payoff charts, and printable PDF research digests.
            </p>
          </div>

          <button
            type="button"
            disabled={generatingPdf}
            onClick={() => void handleDownloadResearchDigestPdf()}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer shrink-0"
          >
            {generatingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>{generatingPdf ? 'Compiling Digest PDF...' : 'Download Daily Research PDF'}</span>
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
          {(
            [
              { id: 'option-chain', label: 'Option Chain, OI & Greeks' },
              { id: 'payoff-lab', label: 'F&O Strategy Payoff Lab' },
              { id: 'reports', label: 'Research Digest & Exports' },
            ] as Array<{ id: ActiveTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`h-8 px-3.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-line bg-surface-secondary/40 text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* Shared F&O Controls + KPI Strip for Option Chain & Payoff Lab */}
      {activeTab !== 'reports' && (
        <>
          <section className="rounded-xl border border-line bg-surface p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  Underlying ({spotMeta.exchange})
                </label>
                <select
                  value={selectedUnderlying}
                  onChange={(e) => {
                    setSelectedUnderlying(e.target.value);
                    setIvOverride(null);
                  }}
                  className="h-9 rounded-lg border border-line bg-surface-secondary px-3 text-xs font-semibold text-ink focus:outline-none focus:border-primary"
                >
                  {FNO_UNDERLYING_SPECS.map((u) => (
                    <option key={u.symbol} value={u.symbol}>
                      {u.symbol} · {u.name} (Lot {u.lotSize})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  Expiry Horizon
                </label>
                <div className="inline-flex h-9 rounded-lg border border-line bg-surface-secondary p-0.5 text-xs">
                  {[
                    { d: 3, label: '3D' },
                    { d: 7, label: '7D Wkly' },
                    { d: 14, label: '14D' },
                    { d: 30, label: '30D Mthly' },
                  ].map((opt) => (
                    <button
                      key={opt.d}
                      type="button"
                      onClick={() => setDaysToExpiry(opt.d)}
                      className={`px-2.5 rounded-md font-medium cursor-pointer ${
                        daysToExpiry === opt.d
                          ? 'bg-surface text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-[165px]">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-ink-muted">ATM IV</span>
                  <span className="font-mono font-semibold text-ink">{effectiveIv.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={45}
                  step={0.5}
                  value={effectiveIv}
                  onChange={(e) => setIvOverride(Number(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              {spotMeta.isEquity && (
                <button
                  type="button"
                  onClick={() => onSelectStock(selectedSpec.symbol)}
                  className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink cursor-pointer"
                >
                  Open {selectedSpec.symbol} Chart
                </button>
              )}
              <button
                type="button"
                onClick={handleExportOptionChainCsv}
                className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Chain CSV</span>
              </button>
            </div>
          </section>

          {/* F&O KPI Cards */}
          <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted flex items-center justify-between">
                <span>Live Spot</span>
                <span className="text-[10px] font-semibold text-success">
                  {spotMeta.isLive ? `Live ${spotMeta.exchange}` : spotMeta.exchange}
                </span>
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-ink">
                {formatINR(chain.spotPrice)}
              </div>
              <div
                className={`text-[11px] font-mono tabular-nums flex items-center gap-0.5 ${
                  spotMeta.changePct >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {spotMeta.changePct >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                <span>
                  {spotMeta.changePct >= 0 ? '+' : ''}
                  {spotMeta.changePct.toFixed(2)}%
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted">PCR (OI / Vol)</div>
              <div className="text-base font-bold font-mono tabular-nums text-ink">
                {chain.pcrOi.toFixed(2)}{' '}
                <span className="text-xs font-normal text-ink-muted">
                  / {chain.pcrVolume.toFixed(2)}
                </span>
              </div>
              <div
                className={`text-[11px] font-medium ${
                  chain.pcrOi >= 1.12
                    ? 'text-success'
                    : chain.pcrOi <= 0.85
                      ? 'text-danger-ink'
                      : 'text-ink-muted'
                }`}
              >
                {chain.sentimentLabel}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted">Max Pain Strike</div>
              <div className="text-base font-bold font-mono tabular-nums text-primary">
                {chain.maxPainStrike.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-ink-muted">Expiry {chain.expiryLabel}</div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted">Max Call OI (Res)</div>
              <div className="text-base font-bold font-mono tabular-nums text-danger-ink">
                {chain.maxCallOiStrike.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-mono text-ink-muted">
                OI {formatCompactNumber(chain.maxCallOi)}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted">Max Put OI (Sup)</div>
              <div className="text-base font-bold font-mono tabular-nums text-success">
                {chain.maxPutOiStrike.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-mono text-ink-muted">
                OI {formatCompactNumber(chain.maxPutOi)}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <div className="text-[11px] text-ink-muted">Expected ±1σ Move</div>
              <div className="text-base font-bold font-mono tabular-nums text-ink">
                ±{chain.expectedMovePct.toFixed(2)}%
              </div>
              <div className="text-[11px] font-mono text-ink-muted">
                {Math.round(chain.lowerExpected).toLocaleString('en-IN')} –{' '}
                {Math.round(chain.upperExpected).toLocaleString('en-IN')}
              </div>
            </div>
          </section>
        </>
      )}

      {/* TAB 1: Option Chain, OI Buildup & Black-Scholes Greeks */}
      {activeTab === 'option-chain' && (
        <section className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                {chain.symbol} Option Chain · {daysToExpiry} DTE · Lot Size {chain.lotSize}
              </h3>
              <p className="text-[11px] text-ink-muted">
                Live {spotMeta.exchange} Spot ({formatINR(chain.spotPrice)}) · Black-Scholes Greeks
                (r = 6.8%) · Modeled OI walls for research analysis
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={showFullGreeks}
                onChange={(e) => setShowFullGreeks(e.target.checked)}
                className="accent-primary"
              />
              <span>Show Gamma / Theta / Vega</span>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px] font-mono tabular-nums border-collapse">
              <thead>
                <tr className="bg-surface-secondary/70 border-b border-line text-[10.5px] font-sans font-semibold text-ink-muted">
                  <th
                    colSpan={showFullGreeks ? 8 : 5}
                    className="px-3 py-2 text-center border-r border-line text-success"
                  >
                    CALLS (CE)
                  </th>
                  <th className="px-3 py-2 text-center border-r border-line text-ink">STRIKE</th>
                  <th
                    colSpan={showFullGreeks ? 8 : 5}
                    className="px-3 py-2 text-center text-danger-ink"
                  >
                    PUTS (PE)
                  </th>
                </tr>
                <tr className="bg-surface-secondary/40 border-b border-line text-[10.5px] font-sans text-ink-muted">
                  <th className="px-2 py-2 text-right">OI</th>
                  <th className="px-2 py-2 text-center">Buildup</th>
                  <th className="px-2 py-2 text-right">IV%</th>
                  <th className="px-2 py-2 text-right">Δ</th>
                  {showFullGreeks && (
                    <>
                      <th className="px-2 py-2 text-right">Γ</th>
                      <th className="px-2 py-2 text-right">Θ/d</th>
                      <th className="px-2 py-2 text-right">Vega</th>
                    </>
                  )}
                  <th className="px-2.5 py-2 text-right border-r border-line">LTP</th>
                  <th className="px-3 py-2 text-center border-r border-line bg-surface-secondary/70">
                    Price
                  </th>
                  <th className="px-2.5 py-2 text-left">LTP</th>
                  {showFullGreeks && (
                    <>
                      <th className="px-2 py-2 text-right">Vega</th>
                      <th className="px-2 py-2 text-right">Θ/d</th>
                      <th className="px-2 py-2 text-right">Γ</th>
                    </>
                  )}
                  <th className="px-2 py-2 text-right">Δ</th>
                  <th className="px-2 py-2 text-right">IV%</th>
                  <th className="px-2 py-2 text-center">Buildup</th>
                  <th className="px-2 py-2 text-right">OI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {chain.rows.map((row) => {
                  const callBarPct = Math.round((row.call.oi / maxRowOi) * 100);
                  const putBarPct = Math.round((row.put.oi / maxRowOi) * 100);
                  const callBg = row.call.isItm ? 'bg-primary-soft/20' : '';
                  const putBg = row.put.isItm ? 'bg-primary-soft/20' : '';

                  return (
                    <tr
                      key={row.strike}
                      className={
                        row.isAtm
                          ? 'bg-primary-soft/35 font-semibold'
                          : 'hover:bg-surface-secondary/40'
                      }
                    >
                      {/* CALL SIDE */}
                      <td className={`px-2 py-2 text-right relative ${callBg}`}>
                        <div
                          className="absolute inset-y-1 right-0 bg-danger/15 pointer-events-none"
                          style={{ width: `${callBarPct}%` }}
                        />
                        <span className="relative z-10 text-ink">
                          {formatCompactNumber(row.call.oi)}
                        </span>
                      </td>
                      <td className={`px-2 py-2 text-center font-sans ${callBg}`}>
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${buildupTone(
                            row.call.buildup
                          )}`}
                        >
                          {row.call.buildup.replace('Buildup', 'Build')}
                        </span>
                      </td>
                      <td className={`px-2 py-2 text-right text-ink-muted ${callBg}`}>
                        {row.call.ivPct.toFixed(1)}
                      </td>
                      <td className={`px-2 py-2 text-right text-ink ${callBg}`}>
                        {row.call.delta.toFixed(2)}
                      </td>
                      {showFullGreeks && (
                        <>
                          <td className={`px-2 py-2 text-right text-ink-muted ${callBg}`}>
                            {row.call.gamma.toFixed(4)}
                          </td>
                          <td className={`px-2 py-2 text-right text-danger-ink ${callBg}`}>
                            {row.call.theta.toFixed(1)}
                          </td>
                          <td className={`px-2 py-2 text-right text-ink-muted ${callBg}`}>
                            {row.call.vega.toFixed(1)}
                          </td>
                        </>
                      )}
                      <td
                        className={`px-2.5 py-2 text-right font-semibold text-ink border-r border-line ${callBg}`}
                      >
                        {row.call.ltp.toFixed(2)}
                      </td>

                      {/* STRIKE CENTER */}
                      <td className="px-3 py-2 text-center font-bold text-ink border-r border-line bg-surface-secondary/50 whitespace-nowrap">
                        {row.strike.toLocaleString('en-IN')}
                        {row.isAtm && (
                          <span className="ml-1 text-[9.5px] font-sans text-primary">ATM</span>
                        )}
                      </td>

                      {/* PUT SIDE */}
                      <td className={`px-2.5 py-2 text-left font-semibold text-ink ${putBg}`}>
                        {row.put.ltp.toFixed(2)}
                      </td>
                      {showFullGreeks && (
                        <>
                          <td className={`px-2 py-2 text-right text-ink-muted ${putBg}`}>
                            {row.put.vega.toFixed(1)}
                          </td>
                          <td className={`px-2 py-2 text-right text-danger-ink ${putBg}`}>
                            {row.put.theta.toFixed(1)}
                          </td>
                          <td className={`px-2 py-2 text-right text-ink-muted ${putBg}`}>
                            {row.put.gamma.toFixed(4)}
                          </td>
                        </>
                      )}
                      <td className={`px-2 py-2 text-right text-ink ${putBg}`}>
                        {row.put.delta.toFixed(2)}
                      </td>
                      <td className={`px-2 py-2 text-right text-ink-muted ${putBg}`}>
                        {row.put.ivPct.toFixed(1)}
                      </td>
                      <td className={`px-2 py-2 text-center font-sans ${putBg}`}>
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${buildupTone(
                            row.put.buildup
                          )}`}
                        >
                          {row.put.buildup.replace('Buildup', 'Build')}
                        </span>
                      </td>
                      <td className={`px-2 py-2 text-right relative ${putBg}`}>
                        <div
                          className="absolute inset-y-1 left-0 bg-success/15 pointer-events-none"
                          style={{ width: `${putBarPct}%` }}
                        />
                        <span className="relative z-10 text-ink">
                          {formatCompactNumber(row.put.oi)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-line bg-surface-secondary/35 text-[11px] text-ink-muted flex items-center gap-2">
            <Info className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>
              Spot price is synced live from NSE/BSE; option prices &amp; Greeks are calculated via
              exact Black-Scholes-Merton math with modeled OI walls for strategy research. Execute
              actual F&amp;O orders manually on Groww.
            </span>
          </div>
        </section>
      )}

      {/* TAB 2: Multi-Leg Strategy Payoff Lab */}
      {activeTab === 'payoff-lab' && (
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 rounded-xl border border-line bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  {strategyResult.name} · {chain.symbol} (1 Lot = {chain.lotSize} Qty)
                </h3>
                <p className="text-xs text-ink-muted">{strategyResult.outlook}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STRATEGY_CHOICES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStrategy(st.id)}
                    className={`h-7 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                      selectedStrategy === st.id
                        ? 'border-primary bg-primary-soft text-primary font-semibold'
                        : 'border-line bg-surface-secondary/40 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Expiry Payoff SVG Diagram */}
            <div className="rounded-lg border border-line bg-surface-secondary/25 p-3 overflow-x-auto">
              <svg
                viewBox={`0 0 ${payoffSvg.width} ${payoffSvg.height}`}
                className="w-full h-60 min-w-[520px]"
                role="img"
                aria-label={`${strategyResult.name} expiry payoff curve`}
              >
                {/* Zero P&L Line */}
                <line
                  x1={payoffSvg.padL}
                  x2={payoffSvg.width - payoffSvg.padR}
                  y1={payoffSvg.zeroY}
                  y2={payoffSvg.zeroY}
                  stroke="var(--line)"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                {/* Current Spot Vertical Line */}
                <line
                  x1={payoffSvg.spotX}
                  x2={payoffSvg.spotX}
                  y1={payoffSvg.padT}
                  y2={payoffSvg.height - payoffSvg.padB}
                  stroke="var(--primary)"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                {/* Breakeven Vertical Markers */}
                {strategyResult.breakevens.map((be) => (
                  <g key={be}>
                    <circle
                      cx={payoffSvg.xOf(be)}
                      cy={payoffSvg.zeroY}
                      r="4"
                      fill="var(--warning-ink)"
                    />
                    <text
                      x={payoffSvg.xOf(be)}
                      y={payoffSvg.height - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--ink-muted)"
                    >
                      BE {Math.round(be)}
                    </text>
                  </g>
                ))}

                {/* Payoff Curve */}
                <path
                  d={payoffSvg.pathD}
                  fill="none"
                  stroke="var(--success)"
                  strokeWidth="2.4"
                />

                {/* Y-axis Labels */}
                <text x={payoffSvg.padL - 6} y={payoffSvg.padT + 8} textAnchor="end" fontSize="10" fill="var(--success)">
                  +{formatCompactNumber(payoffSvg.maxPnl)}
                </text>
                <text x={payoffSvg.padL - 6} y={payoffSvg.zeroY + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
                  ₹0
                </text>
                <text
                  x={payoffSvg.padL - 6}
                  y={payoffSvg.height - payoffSvg.padB}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--danger-ink)"
                >
                  {formatCompactNumber(payoffSvg.minPnl)}
                </text>

                {/* Spot Label */}
                <text
                  x={payoffSvg.spotX}
                  y={payoffSvg.padT - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="var(--primary)"
                >
                  Spot {Math.round(chain.spotPrice)}
                </text>
              </svg>
            </div>

            {/* Strategy Legs Table */}
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-xs font-mono tabular-nums">
                <thead className="bg-surface-secondary/60 text-ink-muted font-sans text-[11px]">
                  <tr>
                    <th className="px-3 py-2 text-left">Action</th>
                    <th className="px-3 py-2 text-left">Contract</th>
                    <th className="px-3 py-2 text-right">Premium (₹)</th>
                    <th className="px-3 py-2 text-right">Delta</th>
                    <th className="px-3 py-2 text-right">Theta/d</th>
                    <th className="px-3 py-2 text-right">Vega</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {strategyResult.legs.map((leg, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-sans font-semibold">
                        <span
                          className={
                            leg.action === 'BUY' ? 'text-success' : 'text-danger-ink'
                          }
                        >
                          {leg.action}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-ink">
                        {chain.symbol} {leg.strike} {leg.type}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">{leg.premium.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{leg.delta.toFixed(3)}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{leg.theta.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right text-ink-muted">{leg.vega.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Panel: Payoff Risk Metrics & Net Greeks */}
          <div className="rounded-xl border border-line bg-surface p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary" />
              <span>Risk Profile &amp; Net Greeks (1 Lot)</span>
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-line">
                <span className="text-ink-muted">Net Cash Flow (1 Lot)</span>
                <span
                  className={`font-mono font-semibold ${
                    strategyResult.netPremiumPerLot >= 0 ? 'text-success' : 'text-ink'
                  }`}
                >
                  {strategyResult.netPremiumPerLot >= 0 ? 'Credit ' : 'Debit '}
                  {formatINR(Math.abs(strategyResult.netPremiumPerLot))}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-line">
                <span className="text-ink-muted">Max Profit (Expiry)</span>
                <span className="font-mono font-semibold text-success">
                  {strategyResult.maxProfitPerLot === null
                    ? 'Unlimited'
                    : formatINR(strategyResult.maxProfitPerLot)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-line">
                <span className="text-ink-muted">Max Loss (Expiry)</span>
                <span className="font-mono font-semibold text-danger-ink">
                  {strategyResult.maxLossPerLot === null
                    ? 'Unlimited (Undefined)'
                    : formatINR(Math.abs(strategyResult.maxLossPerLot))}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-line">
                <span className="text-ink-muted">Breakeven(s)</span>
                <span className="font-mono font-semibold text-ink">
                  {strategyResult.breakevens.length > 0
                    ? strategyResult.breakevens.map((b) => b.toLocaleString('en-IN')).join(' / ')
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-lg bg-surface-secondary/50 border border-line p-3">
                <div className="text-[10.5px] text-ink-muted">Net Delta</div>
                <div className="text-sm font-bold font-mono text-ink">
                  {strategyResult.netDelta.toFixed(3)}
                </div>
              </div>
              <div className="rounded-lg bg-surface-secondary/50 border border-line p-3">
                <div className="text-[10.5px] text-ink-muted">Net Gamma</div>
                <div className="text-sm font-bold font-mono text-ink">
                  {strategyResult.netGamma.toFixed(4)}
                </div>
              </div>
              <div className="rounded-lg bg-surface-secondary/50 border border-line p-3">
                <div className="text-[10.5px] text-ink-muted">Net Theta / Day</div>
                <div
                  className={`text-sm font-bold font-mono ${
                    strategyResult.netTheta >= 0 ? 'text-success' : 'text-danger-ink'
                  }`}
                >
                  {strategyResult.netTheta >= 0 ? '+' : ''}
                  {formatINR(strategyResult.netTheta)}
                </div>
              </div>
              <div className="rounded-lg bg-surface-secondary/50 border border-line p-3">
                <div className="text-[10.5px] text-ink-muted">Net Vega / 1% IV</div>
                <div className="text-sm font-bold font-mono text-ink">
                  {formatINR(strategyResult.netVega)}
                </div>
              </div>
            </div>

            {strategyResult.maxLossPerLot === null && (
              <div className="rounded-lg border border-warning bg-warning-soft/50 p-3 text-[11.5px] text-warning-ink flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Short naked option legs carry undefined gap risk. Always define hedges or hard
                  stop-loss rules before manual execution on Groww.
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: Exportable Research Reports & Packets */}
      {activeTab === 'reports' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-primary/40 bg-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-primary text-xs font-semibold">
                <FileDown className="h-4 w-4" />
                <span>Printable Research Packet (PDF)</span>
              </div>
              <h3 className="text-sm font-bold text-ink">Daily Stock &amp; F&amp;O Research Digest</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Compiles live {activeExchange} market breadth, all 5 NSE/BSE benchmark indices,
                current {chain.symbol} F&amp;O PCR &amp; Max Pain positioning, Top 15 scored setups
                with detected chart &amp; candlestick patterns, active trade plans, paper trading
                stats, and recent journal entries into one printable PDF.
              </p>
            </div>
            <button
              type="button"
              disabled={generatingPdf}
              onClick={() => void handleDownloadResearchDigestPdf()}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {generatingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{generatingPdf ? 'Generating PDF...' : 'Download Daily Digest PDF'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-success text-xs font-semibold">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Spreadsheet Export (CSV)</span>
              </div>
              <h3 className="text-sm font-bold text-ink">
                Full {activeExchange} Screened Universe &amp; Patterns
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Exports all {instruments.length} tracked stocks with live prices, 1D %, Trend, RSI
                14, RVOL, ADX 14, 0–100 Rule Alignment Score, and latest Phase 4 swing-peak chart
                and candlestick patterns for Excel or Python analysis.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportUniverseCsv}
              className="h-9 px-4 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Export {activeExchange} Universe CSV</span>
            </button>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-primary text-xs font-semibold">
                <TrendingUp className="h-4 w-4" />
                <span>Derivatives Snapshot (CSV)</span>
              </div>
              <h3 className="text-sm font-bold text-ink">
                {chain.symbol} Option Chain &amp; BSM Greeks Table
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Exports all {chain.rows.length} strikes centered on ATM {chain.atmStrike} with Call
                &amp; Put OI, OI Change, Buildup classification, IV%, Delta, Gamma, Theta, Vega, and
                theoretical LTP.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportOptionChainCsv}
              className="h-9 px-4 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Export {chain.symbol} Option Chain CSV</span>
            </button>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-ink-muted text-xs font-semibold">
                <FileJson className="h-4 w-4" />
                <span>Portable Archive (JSON)</span>
              </div>
              <h3 className="text-sm font-bold text-ink">Full Research Workspace Backup</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Download a structured JSON archive containing all {watchlists.length} watchlists,{' '}
                {strategies.length} strategies, {tradePlans.length} trade plans,{' '}
                {paperTrades.length} paper trades, {alerts.length} alerts, and{' '}
                {journalEntries.length} research journal entries.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportWorkspaceBackupJson}
              className="h-9 px-4 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download Workspace Backup JSON</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
