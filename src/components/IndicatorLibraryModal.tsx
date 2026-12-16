import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  ChartIndicatorInstance,
  ChartIndicatorType,
  INDICATOR_CATALOG,
  IndicatorCategory,
} from '../engine/chartIndicators';

interface IndicatorLibraryModalProps {
  open: boolean;
  onClose: () => void;
  activeIndicators: ChartIndicatorInstance[];
  onAddIndicator: (type: ChartIndicatorType) => void;
  onRemoveByType: (type: ChartIndicatorType) => void;
  onClearAll: () => void;
  onResetDefaults: () => void;
}

type CategoryFilter = 'All' | 'Popular' | IndicatorCategory;

const CATEGORIES: CategoryFilter[] = [
  'All',
  'Popular',
  'Overlays',
  'Moving Averages',
  'Volatility & Channels',
  'Oscillators',
  'Volume',
];

export function IndicatorLibraryModal({
  open,
  onClose,
  activeIndicators,
  onAddIndicator,
  onRemoveByType,
  onClearAll,
  onResetDefaults,
}: IndicatorLibraryModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('All');

  const countByType = useMemo(() => {
    const map = new Map<ChartIndicatorType, number>();
    activeIndicators.forEach((ind) => {
      map.set(ind.type, (map.get(ind.type) ?? 0) + 1);
    });
    return map;
  }, [activeIndicators]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INDICATOR_CATALOG.filter((item) => {
      if (category === 'Popular' && !item.popular) return false;
      if (category !== 'All' && category !== 'Popular' && item.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Indicators library"
    >
      <div
        className="w-full max-w-2xl max-h-[82vh] rounded-xl border border-line bg-surface shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <span className="font-mono italic text-primary text-base leading-none">fx</span>
              <span>Indicators, Metrics &amp; Overlays</span>
              <span className="text-xs font-mono font-normal text-ink-muted">
                ({activeIndicators.length} active)
              </span>
            </h3>
            <p className="text-[11.5px] text-ink-muted mt-0.5">
              Add TradingView-style overlays (VWAP, Supertrend, BB, Ichimoku, EMA/SMA) and synchronized oscillator panes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close indicators modal"
            className="h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Category Filter Strip */}
        <div className="px-5 py-3 border-b border-line bg-surface-secondary/40 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search indicators: VWAP, Supertrend, Bollinger Bands, EMA, Ichimoku, RSI, MACD, ADX..."
              className="w-full h-9 rounded-lg border border-line bg-surface pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear indicator search"
                className="absolute right-2.5 top-2.5 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-primary text-white'
                    : 'bg-surface border border-line text-ink-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Indicator List */}
        <div className="flex-1 overflow-y-auto divide-y divide-line/70">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No indicators matched &ldquo;{query}&rdquo;. Try VWAP, Supertrend, BB, EMA, RSI, MACD, or Ichimoku.
            </div>
          ) : (
            filtered.map((item) => {
              const count = countByType.get(item.type) ?? 0;
              const isAdded = count > 0;
              return (
                <div
                  key={item.type}
                  className="px-5 py-3 hover:bg-surface-secondary/45 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.defaultColor }}
                      />
                      <span className="text-xs font-semibold text-ink">{item.name}</span>
                      <span className="text-[10.5px] font-mono text-ink-muted">
                        {item.pane === 'overlay' ? 'Overlay' : 'Pane'}
                      </span>
                      {item.popular && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary">
                          <Sparkles className="h-2.5 w-2.5" />
                          Popular
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAdded && !item.allowMultiple ? (
                      <button
                        type="button"
                        onClick={() => onRemoveByType(item.type)}
                        className="h-8 px-3 rounded-lg border border-primary/40 bg-primary-soft text-primary hover:border-danger-ink/50 hover:text-danger-ink hover:bg-danger-soft/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title={`Remove ${item.shortName} from chart`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Added</span>
                      </button>
                    ) : (
                      <>
                        {isAdded && (
                          <span className="text-[11px] font-mono text-primary font-semibold px-1.5">
                            {count} active
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onAddIndicator(item.type)}
                          className="h-8 px-3 rounded-lg border border-line bg-surface hover:border-primary hover:text-primary text-ink text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{isAdded ? 'Add Another' : 'Add'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-line bg-surface-secondary/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onResetDefaults}
              className="text-primary font-medium hover:underline cursor-pointer"
            >
              Reset Defaults
            </button>
            {activeIndicators.length > 0 && (
              <>
                <span className="text-ink-muted">·</span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-danger-ink hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove All</span>
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
