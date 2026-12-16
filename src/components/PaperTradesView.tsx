import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  LineChart,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { PaperExitReason, PaperTrade, Timeframe } from '../types/tradeforge';

const EXIT_REASONS: PaperExitReason[] = [
  'Target 1 Reached',
  'Target 2 Reached',
  'Target 3 Reached',
  'Stop-Loss Hit',
  'Trailing Stop',
  'Manual Exit',
  'Time Stop',
];

interface PaperTradesViewProps {
  store: TradeForgeStore;
  onInspectChart: (symbol: string) => void;
}

export function PaperTradesView({ store, onInspectChart }: PaperTradesViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    tradePlans,
    paperTrades,
    openPaperTrade,
    openPaperTradeFromPlan,
    closePaperTrade,
    deletePaperTrade,
    notify,
  } = store;

  const [filter, setFilter] = useState<'All' | 'Open' | 'Closed'>('All');
  const [showNewForm, setShowNewForm] = useState(false);

  // New paper trade draft
  const [symbol, setSymbol] = useState(instruments[0]?.symbol || 'RELIANCE');
  const [direction, setDirection] = useState<'bullish' | 'bearish'>('bullish');
  const [timeframe, setTimeframe] = useState<Timeframe>('1D');
  const [strategyName, setStrategyName] = useState('Swing Momentum Breakout');
  const [entryPrice, setEntryPrice] = useState<number>(
    dailySnapshotsBySymbol[instruments[0]?.symbol || 'RELIANCE']?.close ?? 1400
  );
  const [stopLossPrice, setStopLossPrice] = useState<number>(
    Math.round((dailySnapshotsBySymbol[instruments[0]?.symbol || 'RELIANCE']?.close ?? 1400) * 0.965 * 100) / 100
  );
  const [target1Price, setTarget1Price] = useState<number>(
    Math.round((dailySnapshotsBySymbol[instruments[0]?.symbol || 'RELIANCE']?.close ?? 1400) * 1.07 * 100) / 100
  );
  const [quantity, setQuantity] = useState<number>(20);
  const [entryNotes, setEntryNotes] = useState('');

  // Inline close modal/row state
  const [closingId, setClosingId] = useState<string | null>(null);
  const [exitPriceInput, setExitPriceInput] = useState<number>(0);
  const [exitReasonInput, setExitReasonInput] = useState<PaperExitReason>('Manual Exit');
  const [exitNotesInput, setExitNotesInput] = useState('');

  const handleSymbolChange = (nextSym: string) => {
    setSymbol(nextSym);
    const snap = dailySnapshotsBySymbol[nextSym];
    if (snap) {
      const e = snap.close;
      const sl =
        direction === 'bullish'
          ? Math.round(e * 0.965 * 100) / 100
          : Math.round(e * 1.035 * 100) / 100;
      const t1 =
        direction === 'bullish'
          ? Math.round((e + (e - sl) * 2) * 100) / 100
          : Math.round((e - (sl - e) * 2) * 100) / 100;
      setEntryPrice(e);
      setStopLossPrice(sl);
      setTarget1Price(t1);
    }
  };

  const computeMetrics = (t: PaperTrade) => {
    const snap = dailySnapshotsBySymbol[t.symbol];
    const markPrice = t.status === 'Closed' && t.exitPrice !== null ? t.exitPrice : snap?.close ?? t.entryPrice;
    const sign = t.direction === 'bullish' ? 1 : -1;
    const grossPnl = (markPrice - t.entryPrice) * t.quantity * sign;
    const netPnl = Math.round((grossPnl - t.chargesAndSlippage) * 100) / 100;
    const riskPerShare = Math.max(0.5, Math.abs(t.entryPrice - t.stopLossPrice));
    const totalRisk = riskPerShare * t.quantity;
    const rMultiple = totalRisk > 0 ? Math.round((netPnl / totalRisk) * 100) / 100 : 0;
    const returnPct = t.entryPrice > 0 ? ((markPrice - t.entryPrice) / t.entryPrice) * 100 * sign : 0;

    const hi = Math.max(t.highestPriceSeen, snap?.high ?? markPrice, markPrice);
    const lo = Math.min(t.lowestPriceSeen, snap?.low ?? markPrice, markPrice);

    const mfePct =
      t.direction === 'bullish'
        ? Math.max(0, ((hi - t.entryPrice) / t.entryPrice) * 100)
        : Math.max(0, ((t.entryPrice - lo) / t.entryPrice) * 100);
    const maePct =
      t.direction === 'bullish'
        ? Math.min(0, ((lo - t.entryPrice) / t.entryPrice) * 100)
        : Math.min(0, ((t.entryPrice - hi) / t.entryPrice) * 100);

    const endMs = t.closedAtUtc ? new Date(t.closedAtUtc).getTime() : Date.now();
    const holdingDays = Math.max(1, Math.round((endMs - new Date(t.openedAtUtc).getTime()) / 86400000));

    return { markPrice, netPnl, rMultiple, returnPct, mfePct, maePct, holdingDays };
  };

  const summary = useMemo(() => {
    const closed = paperTrades.filter((t) => t.status === 'Closed');
    const open = paperTrades.filter((t) => t.status === 'Open');

    const closedMetrics = closed.map((t) => computeMetrics(t));
    const openMetrics = open.map((t) => computeMetrics(t));

    const realizedPnl = closedMetrics.reduce((a, m) => a + m.netPnl, 0);
    const unrealizedPnl = openMetrics.reduce((a, m) => a + m.netPnl, 0);
    const wins = closedMetrics.filter((m) => m.netPnl > 0);
    const losses = closedMetrics.filter((m) => m.netPnl <= 0);
    const grossWin = wins.reduce((a, m) => a + m.netPnl, 0);
    const grossLoss = Math.abs(losses.reduce((a, m) => a + m.netPnl, 0));
    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const avgR =
      closedMetrics.length > 0
        ? closedMetrics.reduce((a, m) => a + m.rMultiple, 0) / closedMetrics.length
        : 0;
    const allM = [...openMetrics, ...closedMetrics];
    const avgMfe = allM.length > 0 ? allM.reduce((a, m) => a + m.mfePct, 0) / allM.length : 0;
    const avgMae = allM.length > 0 ? allM.reduce((a, m) => a + m.maePct, 0) / allM.length : 0;

    return {
      openCount: open.length,
      closedCount: closed.length,
      realizedPnl,
      unrealizedPnl,
      winRate,
      profitFactor,
      avgR,
      avgMfe,
      avgMae,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperTrades, dailySnapshotsBySymbol]);

  const filteredTrades = useMemo(
    () =>
      paperTrades.filter((t) => (filter === 'All' ? true : t.status === filter)),
    [paperTrades, filter]
  );

  const handleCreateTrade = () => {
    if (entryPrice <= 0 || stopLossPrice <= 0 || quantity <= 0) {
      notify('Enter valid positive entry price, stop-loss, and share quantity.', 'danger');
      return;
    }
    if (direction === 'bullish' && stopLossPrice >= entryPrice) {
      notify('For a bullish paper trade, Stop-Loss must be below Entry price.', 'danger');
      return;
    }
    if (direction === 'bearish' && stopLossPrice <= entryPrice) {
      notify('For a bearish paper trade, Stop-Loss must be above Entry price.', 'danger');
      return;
    }
    const charges = Math.round(entryPrice * quantity * 0.0035 + 40);
    openPaperTrade({
      symbol,
      direction,
      timeframe,
      strategyName: strategyName.trim() || 'Manual Research Idea',
      linkedPlanId: null,
      entryPrice,
      stopLossPrice,
      target1Price,
      target2Price: null,
      quantity,
      chargesAndSlippage: charges,
      entryNotes: entryNotes.trim() || 'Hypothetical paper trade opened for strategy tracking.',
    });
    setShowNewForm(false);
    setEntryNotes('');
  };

  const handleExportCsv = () => {
    const header =
      'Symbol,Direction,Status,Strategy,Entry,StopLoss,Target1,Exit,Qty,NetPnL_INR,R_Multiple,MFE_Pct,MAE_Pct,ExitReason,OpenedUTC,ClosedUTC\n';
    const rows = paperTrades
      .map((t) => {
        const m = computeMetrics(t);
        return [
          t.symbol,
          t.direction,
          t.status,
          `"${t.strategyName.replace(/"/g, '""')}"`,
          t.entryPrice,
          t.stopLossPrice,
          t.target1Price,
          t.exitPrice ?? '',
          t.quantity,
          m.netPnl.toFixed(2),
          m.rMultiple.toFixed(2),
          m.mfePct.toFixed(2),
          m.maePct.toFixed(2),
          `"${t.exitReason ?? ''}"`,
          t.openedAtUtc,
          t.closedAtUtc ?? '',
        ].join(',');
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-paper-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Research Boundary Notice */}
      <div className="rounded-xl border border-line bg-warning-soft/65 px-4 py-3 flex items-start gap-2.5 text-xs text-warning-ink">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          <strong>Hypothetical Paper Trade Ledger Only</strong> — Records simulated fills, conservative
          delivery charges/slippage, and MFE/MAE excursion telemetry for research validation. No real
          broker orders are transmitted; place actual trades manually on Groww.
        </span>
      </div>

      {/* Summary KPI Grid */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiBox
          label="Realized Net P&L"
          value={formatINR(summary.realizedPnl)}
          sub={`${summary.closedCount} closed trades`}
          tone={summary.realizedPnl >= 0 ? 'success' : 'danger'}
        />
        <KpiBox
          label="Unrealized Open P&L"
          value={formatINR(summary.unrealizedPnl)}
          sub={`${summary.openCount} active positions`}
          tone={summary.unrealizedPnl >= 0 ? 'success' : 'danger'}
        />
        <KpiBox
          label="Closed Win Rate"
          value={`${summary.winRate.toFixed(1)}%`}
          sub={`Profit Factor ${summary.profitFactor.toFixed(2)}`}
        />
        <KpiBox
          label="Avg R-Multiple"
          value={`${summary.avgR >= 0 ? '+' : ''}${summary.avgR.toFixed(2)}R`}
          sub="Closed expectancy"
          tone={summary.avgR >= 0 ? 'primary' : 'danger'}
        />
        <KpiBox
          label="Avg MFE"
          value={`+${summary.avgMfe.toFixed(2)}%`}
          sub="Max favorable move"
          tone="success"
        />
        <KpiBox
          label="Avg MAE"
          value={`${summary.avgMae.toFixed(2)}%`}
          sub="Max adverse heat"
          tone="danger"
        />
      </section>

      {/* Toolbar & Quick Actions */}
      <section className="rounded-xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1 text-xs">
          {(['All', 'Open', 'Closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-surface text-primary font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab}{' '}
              <span className="font-mono tabular-nums text-[11px] opacity-80">
                (
                {tab === 'All'
                  ? paperTrades.length
                  : paperTrades.filter((t) => t.status === tab).length}
                )
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tradePlans.length > 0 && (
            <select
              aria-label="Launch paper trade from saved plan"
              defaultValue=""
              onChange={(e) => {
                const plan = tradePlans.find((p) => p.id === e.target.value);
                if (plan) {
                  openPaperTradeFromPlan(plan);
                  e.target.value = '';
                }
              }}
              className="h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs text-ink cursor-pointer"
            >
              <option value="" disabled>
                Launch from Saved Plan ({tradePlans.length})...
              </option>
              {tradePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.symbol} · {p.direction} @ {formatINR(p.entryPrice)}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={paperTrades.length === 0}
            className="h-9 px-3 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink hover:text-primary flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" /> Log Paper Trade
          </button>
        </div>
      </section>

      {/* New Paper Trade Drawer */}
      {showNewForm && (
        <section className="rounded-xl border border-primary/50 bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Log Hypothetical Paper Trade</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">NSE Symbol</label>
              <select
                value={symbol}
                onChange={(e) => handleSymbolChange(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol} ({formatINR(dailySnapshotsBySymbol[i.symbol]?.close)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Direction</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'bullish' | 'bearish')}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="bullish">Bullish (Long)</option>
                <option value="bearish">Bearish (Short)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as Timeframe)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="15m">15m</option>
                <option value="1H">1H</option>
                <option value="1D">1D</option>
                <option value="1W">1W</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Strategy Tag</label>
              <input
                type="text"
                value={strategyName}
                onChange={(e) => setStrategyName(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Entry Price (₹)</label>
              <input
                type="number"
                step={0.5}
                value={entryPrice}
                onChange={(e) => setEntryPrice(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Stop-Loss (₹)</label>
              <input
                type="number"
                step={0.5}
                value={stopLossPrice}
                onChange={(e) => setStopLossPrice(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Target 1 (₹)</label>
              <input
                type="number"
                step={0.5}
                value={target1Price}
                onChange={(e) => setTarget1Price(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Quantity (Shares)</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              value={entryNotes}
              onChange={(e) => setEntryNotes(e.target.value)}
              placeholder="Entry hypothesis, volume trigger, or market context..."
              className="flex-1 h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleCreateTrade}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              Open Paper Position
            </button>
          </div>
        </section>
      )}

      {/* Paper Trades Ledger */}
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-primary" />
              <span>Paper Trade Ledger ({filteredTrades.length})</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Open trades mark-to-market against loaded NSE candle close · Tracks MFE, MAE &amp; net R-Multiple
            </p>
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-ink">No paper trades in this view</p>
            <p className="text-xs text-ink-muted">
              Log a hypothetical position above or launch one directly from any saved Trade Plan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {filteredTrades.map((t) => {
              const m = computeMetrics(t);
              const isProfit = m.netPnl >= 0;
              const isClosing = closingId === t.id;

              return (
                <div key={t.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectChart(t.symbol)}
                          className="text-sm font-bold text-ink hover:text-primary cursor-pointer"
                        >
                          {t.symbol}
                        </button>
                        <span
                          className={`font-semibold capitalize ${
                            t.direction === 'bullish' ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {t.direction}
                        </span>
                        <span className="text-ink-muted">·</span>
                        <span className="font-medium text-ink">{t.strategyName}</span>
                        <span className="text-ink-muted">·</span>
                        <span className="font-mono text-ink-muted">{t.timeframe}</span>
                        <span className="text-ink-muted">·</span>
                        <span
                          className={`font-semibold ${
                            t.status === 'Open' ? 'text-primary' : 'text-ink-muted'
                          }`}
                        >
                          {t.status}
                          {t.exitReason ? ` (${t.exitReason})` : ''}
                        </span>
                      </div>

                      <div className="font-mono tabular-nums text-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Entry <strong className="text-ink">{formatINR(t.entryPrice)}</strong>
                        </span>
                        <span>
                          {t.status === 'Closed' ? 'Exit' : 'Mark'}{' '}
                          <strong className="text-ink">{formatINR(m.markPrice)}</strong>
                        </span>
                        <span>
                          SL <strong className="text-danger-ink">{formatINR(t.stopLossPrice)}</strong>
                        </span>
                        <span>
                          T1 <strong className="text-success">{formatINR(t.target1Price)}</strong>
                        </span>
                        <span>
                          Qty <strong className="text-ink">{t.quantity}</strong>
                        </span>
                        <span>
                          MFE <strong className="text-success">+{m.mfePct.toFixed(2)}%</strong>
                        </span>
                        <span>
                          MAE <strong className="text-danger-ink">{m.maePct.toFixed(2)}%</strong>
                        </span>
                        <span>Held {m.holdingDays}d</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            isProfit ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {isProfit ? '+' : ''}
                          {formatINR(m.netPnl)}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {m.returnPct >= 0 ? '+' : ''}
                          {m.returnPct.toFixed(2)}% · {m.rMultiple >= 0 ? '+' : ''}
                          {m.rMultiple.toFixed(2)}R
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectChart(t.symbol)}
                          title="Inspect Stock Chart"
                          className="h-8 w-8 rounded-lg border border-line bg-surface-secondary hover:text-primary text-ink flex items-center justify-center cursor-pointer"
                        >
                          <LineChart className="h-3.5 w-3.5" />
                        </button>
                        {t.status === 'Open' && (
                          <button
                            type="button"
                            onClick={() => {
                              setClosingId(isClosing ? null : t.id);
                              setExitPriceInput(m.markPrice);
                              setExitReasonInput('Manual Exit');
                              setExitNotesInput('');
                            }}
                            className="h-8 px-2.5 rounded-lg border border-primary bg-primary-soft text-primary font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Close Trade
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deletePaperTrade(t.id)}
                          aria-label={`Delete paper trade ${t.symbol}`}
                          className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Notes & Timestamps */}
                  <div className="text-[11.5px] text-ink-muted flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {t.entryNotes}
                      {t.exitNotes ? ` — Exit review: ${t.exitNotes}` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      Opened {formatIST(t.openedAtUtc)}
                      {t.closedAtUtc ? ` · Closed ${formatIST(t.closedAtUtc)}` : ''}
                    </span>
                  </div>

                  {/* Inline Close Trade Form */}
                  {isClosing && (
                    <div className="rounded-lg border border-line bg-surface-secondary/50 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-ink-muted mb-1">
                          Exit Price (₹)
                        </label>
                        <input
                          type="number"
                          step={0.5}
                          value={exitPriceInput}
                          onChange={(e) => setExitPriceInput(Number(e.target.value))}
                          className="w-full h-8 rounded-md bg-surface border border-line px-2 font-mono tabular-nums text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-ink-muted mb-1">
                          Exit Attribution
                        </label>
                        <select
                          value={exitReasonInput}
                          onChange={(e) => setExitReasonInput(e.target.value as PaperExitReason)}
                          className="w-full h-8 rounded-md bg-surface border border-line px-2 text-ink"
                        >
                          {EXIT_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-ink-muted mb-1">
                          Exit Note
                        </label>
                        <input
                          type="text"
                          value={exitNotesInput}
                          onChange={(e) => setExitNotesInput(e.target.value)}
                          placeholder="What worked or what to improve..."
                          className="w-full h-8 rounded-md bg-surface border border-line px-2 text-ink"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          closePaperTrade(t.id, exitPriceInput, exitReasonInput, exitNotesInput);
                          setClosingId(null);
                        }}
                        className="h-8 px-3 rounded-md bg-primary text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Close
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiBox({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'success' | 'danger' | 'primary';
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="text-[11.5px] text-ink-muted">{label}</div>
      <div
        className={`mt-1 text-lg font-bold font-mono tabular-nums ${
          tone === 'success'
            ? 'text-success'
            : tone === 'danger'
              ? 'text-danger-ink'
              : tone === 'primary'
                ? 'text-primary'
                : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-ink-muted font-mono tabular-nums">{sub}</div>
    </div>
  );
}
