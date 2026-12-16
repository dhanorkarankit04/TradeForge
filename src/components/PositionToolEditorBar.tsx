import React from 'react';
import { ArrowDownRight, ArrowUpRight, Copy, Eye, EyeOff, Send, Trash2, Type, X } from 'lucide-react';
import { ChartDrawing } from '../engine/chartDrawings';

interface PositionToolEditorBarProps {
  drawing: ChartDrawing;
  priceFormatter: (val: number) => string;
  onUpdate: (updater: (d: ChartDrawing) => ChartDrawing) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
  onSendToPlanner?: (side: 'BUY' | 'SELL', price: number) => void;
}

const RR_PRESETS = [1, 1.5, 2, 3, 4] as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const PositionToolEditorBar: React.FC<PositionToolEditorBarProps> = ({
  drawing,
  priceFormatter,
  onUpdate,
  onDuplicate,
  onDelete,
  onClose,
  onSendToPlanner,
}) => {
  if (
    (drawing.kind !== 'longPosition' && drawing.kind !== 'shortPosition') ||
    drawing.points.length < 3
  ) {
    return null;
  }

  const isLong = drawing.kind === 'longPosition';
  const entry = drawing.points[0].price;
  const target = drawing.points[1].price;
  const stop = drawing.points[2].price;

  const accountSize = drawing.meta?.accountSize ?? 100000;
  const riskPct = drawing.meta?.riskPct ?? 1;

  const riskPerShare = Math.max(0.01, Math.abs(entry - stop));
  const rewardPerShare = Math.max(0, Math.abs(target - entry));
  const rrRatio = rewardPerShare / riskPerShare;
  const riskBudget = (accountSize * riskPct) / 100;
  const qty = Math.max(1, Math.floor(riskBudget / riskPerShare));
  const estProfit = qty * rewardPerShare;
  const estLoss = qty * riskPerShare;

  const applyEntry = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    onUpdate((d) => {
      const pts = d.points.slice();
      const oldEntry = pts[0].price;
      const delta = val - oldEntry;
      pts[0] = { ...pts[0], price: round2(val) };
      // Shift target & stop by same delta so R:R stays preserved
      pts[1] = { ...pts[1], price: round2(Math.max(0.05, pts[1].price + delta)) };
      pts[2] = { ...pts[2], price: round2(Math.max(0.05, pts[2].price + delta)) };
      return { ...d, points: pts };
    });
  };

  const applyTarget = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    onUpdate((d) => {
      const pts = d.points.slice();
      const clamped = isLong ? Math.max(pts[0].price + 0.05, val) : Math.min(pts[0].price - 0.05, val);
      pts[1] = { ...pts[1], price: round2(Math.max(0.05, clamped)) };
      return { ...d, points: pts };
    });
  };

  const applyStop = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    onUpdate((d) => {
      const pts = d.points.slice();
      const clamped = isLong ? Math.min(pts[0].price - 0.05, val) : Math.max(pts[0].price + 0.05, val);
      pts[2] = { ...pts[2], price: round2(Math.max(0.05, clamped)) };
      return { ...d, points: pts };
    });
  };

  const applyRRPreset = (ratio: number) => {
    onUpdate((d) => {
      const pts = d.points.slice();
      const ePrice = pts[0].price;
      const sPrice = pts[2].price;
      const rDist = Math.max(0.05, Math.abs(ePrice - sPrice));
      const nextTarget = isLong
        ? round2(ePrice + rDist * ratio)
        : round2(Math.max(0.05, ePrice - rDist * ratio));
      pts[1] = { ...pts[1], price: nextTarget };
      return { ...d, points: pts };
    });
  };

  const toggleSide = () => {
    onUpdate((d) => {
      const nextIsLong = d.kind !== 'longPosition';
      const pts = d.points.slice();
      const ePrice = pts[0].price;
      const rewardDist = Math.max(0.05, Math.abs(pts[1].price - ePrice));
      const riskDist = Math.max(0.05, Math.abs(ePrice - pts[2].price));
      pts[1] = {
        ...pts[1],
        price: nextIsLong ? round2(ePrice + rewardDist) : round2(Math.max(0.05, ePrice - rewardDist)),
      };
      pts[2] = {
        ...pts[2],
        price: nextIsLong ? round2(Math.max(0.05, ePrice - riskDist)) : round2(ePrice + riskDist),
      };
      return {
        ...d,
        kind: nextIsLong ? 'longPosition' : 'shortPosition',
        color: nextIsLong ? '#089981' : '#F23645',
        label: d.label.replace(/^(Long|Short)/i, nextIsLong ? 'Long' : 'Short'),
        points: pts,
      };
    });
  };

  const updateMeta = (patch: { accountSize?: number; riskPct?: number }) => {
    onUpdate((d) => ({
      ...d,
      meta: {
        ...d.meta,
        ...patch,
      },
    }));
  };

  return (
    <div
      role="region"
      aria-label="Position Risk/Reward Editor"
      className="px-3 py-1.5 border-b border-line bg-surface-secondary/50 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11.5px]"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* Side Toggle */}
        <button
          type="button"
          onClick={toggleSide}
          title="Flip between Long and Short position"
          className={`h-6 px-2 rounded font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
            isLong
              ? 'bg-[#089981] text-white'
              : 'bg-[#F23645] text-white'
          }`}
        >
          {isLong ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
          <span>{isLong ? 'LONG' : 'SHORT'}</span>
        </button>

        {/* Entry Price Input */}
        <label className="inline-flex items-center gap-1 text-ink-muted">
          <span>Entry</span>
          <input
            type="number"
            step="0.05"
            value={entry}
            onChange={(e) => applyEntry(Number(e.target.value))}
            className="w-20 h-6 px-1.5 rounded border border-line bg-surface font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
          />
        </label>

        {/* Target (Green) Input */}
        <label className="inline-flex items-center gap-1 text-[#089981] font-medium">
          <span>Target</span>
          <input
            type="number"
            step="0.05"
            value={target}
            onChange={(e) => applyTarget(Number(e.target.value))}
            className="w-20 h-6 px-1.5 rounded border border-[#089981]/50 bg-surface font-mono tabular-nums text-ink focus:outline-none focus:border-[#089981]"
          />
        </label>

        {/* Stop Loss (Red) Input */}
        <label className="inline-flex items-center gap-1 text-[#F23645] font-medium">
          <span>Stop</span>
          <input
            type="number"
            step="0.05"
            value={stop}
            onChange={(e) => applyStop(Number(e.target.value))}
            className="w-20 h-6 px-1.5 rounded border border-[#F23645]/50 bg-surface font-mono tabular-nums text-ink focus:outline-none focus:border-[#F23645]"
          />
        </label>

        {/* Quick R:R Presets */}
        <div className="inline-flex items-center gap-0.5 pl-1 border-l border-line">
          <span className="text-[10.5px] text-ink-muted mr-1">R:R</span>
          {RR_PRESETS.map((r) => {
            const active = Math.abs(rrRatio - r) < 0.06;
            return (
              <button
                key={r}
                type="button"
                onClick={() => applyRRPreset(r)}
                className={`h-6 px-1.5 rounded font-mono tabular-nums text-[10.5px] cursor-pointer transition-colors ${
                  active
                    ? 'bg-primary text-white font-semibold'
                    : 'text-ink-muted hover:text-ink hover:bg-surface'
                }`}
              >
                1:{r}
              </button>
            );
          })}
        </div>

        {/* Account & Risk % Sizing */}
        <div className="inline-flex items-center gap-2 pl-1.5 border-l border-line">
          <label className="inline-flex items-center gap-1 text-ink-muted">
            <span>Cap ₹</span>
            <input
              type="number"
              step="10000"
              min="1000"
              value={accountSize}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1000) updateMeta({ accountSize: v });
              }}
              className="w-20 h-6 px-1.5 rounded border border-line bg-surface font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-ink-muted">
            <span>Risk %</span>
            <input
              type="number"
              step="0.25"
              min="0.1"
              max="25"
              value={riskPct}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0 && v <= 50) updateMeta({ riskPct: v });
              }}
              className="w-14 h-6 px-1.5 rounded border border-line bg-surface font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
            />
          </label>
        </div>
      </div>

      {/* Live Computed Sizing Readout + Quick Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
          <span className="text-ink-muted">
            Qty <strong className="text-ink">{qty.toLocaleString('en-IN')}</strong>
          </span>
          <span aria-hidden="true" className="text-line">·</span>
          <span className="text-[#089981] font-semibold">
            +₹{Math.round(estProfit).toLocaleString('en-IN')}
          </span>
          <span aria-hidden="true" className="text-line">/</span>
          <span className="text-[#F23645] font-semibold">
            -₹{Math.round(estLoss).toLocaleString('en-IN')}
          </span>
          <span aria-hidden="true" className="text-line">·</span>
          <span className="font-semibold text-ink">
            R:R {rrRatio.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center gap-1 pl-1.5 border-l border-line">
          <button
            type="button"
            onClick={() => onUpdate((d) => ({ ...d, hideText: !d.hideText }))}
            title={drawing.hideText ? 'Show Target / R:R / Stop text labels' : 'Hide Target / R:R / Stop text labels'}
            aria-label={drawing.hideText ? 'Show position text labels' : 'Hide position text labels'}
            className={`h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
              drawing.hideText
                ? 'bg-primary-soft text-primary'
                : 'text-ink-muted hover:text-ink hover:bg-surface'
            }`}
          >
            <Type className="h-3 w-3" />
            <span>{drawing.hideText ? 'Show Text' : 'Hide Text'}</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdate((d) => ({ ...d, visible: !d.visible }))}
            title={drawing.visible ? 'Hide this position from chart' : 'Show this position on chart'}
            aria-label={drawing.visible ? 'Hide position' : 'Show position'}
            className={`h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
              !drawing.visible
                ? 'bg-primary-soft text-primary'
                : 'text-ink-muted hover:text-ink hover:bg-surface'
            }`}
          >
            {drawing.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span>{drawing.visible ? 'Hide' : 'Show'}</span>
          </button>
          {onSendToPlanner && (
            <button
              type="button"
              onClick={() => onSendToPlanner(isLong ? 'BUY' : 'SELL', entry)}
              title={`Open Trade Planner at ${priceFormatter(entry)}`}
              className="h-6 px-2 rounded bg-primary text-white hover:opacity-95 inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Send className="h-3 w-3" />
              <span>Plan</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate position"
            aria-label="Duplicate position"
            className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete position (Del)"
            aria-label="Delete position"
            className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:text-danger-ink hover:bg-surface cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Deselect position"
            aria-label="Deselect position"
            className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
