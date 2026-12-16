import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookmarkPlus,
  Download,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatINR } from '../engine/risk';
import {
  evaluateConditionGroup,
  INDICATOR_OPTIONS,
} from '../engine/strategies';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  IndicatorField,
  RuleOperator,
  StrategyRule,
  UniverseId,
} from '../types/tradeforge';

interface ScreenerViewProps {
  store: TradeForgeStore;
  initialSector?: string;
  onSelectStock: (symbol: string) => void;
  onPromoteToStrategy: (payload: {
    universe: UniverseId;
    logic: 'AND' | 'OR';
    rules: StrategyRule[];
  }) => void;
}

type SortKey = 'symbol' | 'close' | 'changePct' | 'rsi' | 'rvol' | 'score' | 'pe' | 'roce';

export function ScreenerView({
  store,
  initialSector,
  onSelectStock,
  onPromoteToStrategy,
}: ScreenerViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    watchlists,
    addSymbolToWatchlist,
    screenerPresets,
    saveScreenerPreset,
    deleteScreenerPreset,
    tableDensity,
    setTableDensity,
    notify,
  } = store;

  const scannerDefaults = store.workspaceDefaults.scanner;
  const savedScreener = useMemo(() => {
    const defaultWl =
      scannerDefaults.defaultWatchlistId &&
      watchlists.some((w) => w.id === scannerDefaults.defaultWatchlistId)
        ? scannerDefaults.defaultWatchlistId
        : watchlists.find((w) => !w.isSmart)?.id ?? watchlists[0]?.id ?? '';
    return loadPageState<{
      universe: UniverseId | 'ALL';
      sector: string;
      search: string;
      logic: 'AND' | 'OR';
      rules: StrategyRule[];
      sortKey: SortKey;
      sortAsc: boolean;
      targetWatchlistId: string;
    }>('screener', {
      universe: scannerDefaults.screenerUniverse,
      sector: 'ALL',
      search: '',
      logic: scannerDefaults.screenerLogic,
      rules: [
        {
          id: 'scr-1',
          leftType: 'indicator',
          leftField: 'RSI',
          leftPeriod: 14,
          operator: 'between',
          rightType: 'range',
          rightMin: 45,
          rightMax: 78,
        },
      ],
      sortKey: scannerDefaults.screenerSortKey,
      sortAsc: false,
      targetWatchlistId: defaultWl,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [universe, setUniverse] = useState<UniverseId | 'ALL'>(() => savedScreener.universe);
  const [sector, setSector] = useState<string>(() => initialSector || savedScreener.sector || 'ALL');
  const [search, setSearch] = useState(() => savedScreener.search);
  const [logic, setLogic] = useState<'AND' | 'OR'>(() => savedScreener.logic);
  const [rules, setRules] = useState<StrategyRule[]>(() => savedScreener.rules);

  const [sortKey, setSortKey] = useState<SortKey>(() => savedScreener.sortKey);
  const [sortAsc, setSortAsc] = useState(() => savedScreener.sortAsc);
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([]);
  const [targetWatchlistId, setTargetWatchlistId] = useState(() =>
    watchlists.some((w) => w.id === savedScreener.targetWatchlistId)
      ? savedScreener.targetWatchlistId
      : watchlists.find((w) => !w.isSmart)?.id ?? watchlists[0]?.id ?? ''
  );
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    if (initialSector) setSector(initialSector);
  }, [initialSector]);

  // Always persist last Stock Screener settings automatically
  useEffect(() => {
    savePageState('screener', {
      universe,
      sector,
      search,
      logic,
      rules,
      sortKey,
      sortAsc,
      targetWatchlistId,
    });
  }, [universe, sector, search, logic, rules, sortKey, sortAsc, targetWatchlistId]);

  const sectors = useMemo(
    () => Array.from(new Set(instruments.map((i) => i.sector))).sort(),
    [instruments]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = instruments
      .filter((inst) => {
        if (universe !== 'ALL' && !inst.indexes.includes(universe)) return false;
        if (sector !== 'ALL' && inst.sector !== sector) return false;
        if (
          q &&
          !inst.symbol.toLowerCase().includes(q) &&
          !inst.companyName.toLowerCase().includes(q)
        ) {
          return false;
        }
        const snap = dailySnapshotsBySymbol[inst.symbol];
        if (!snap) return false;
        if (rules.length === 0) return true;
        return evaluateConditionGroup({ logic, rules }, snap, inst).matched;
      })
      .map((inst) => ({
        inst,
        snap: dailySnapshotsBySymbol[inst.symbol],
        score: scoresBySymbol[inst.symbol],
      }));

    out.sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      const getVal = (row: (typeof out)[number]): number | string => {
        switch (sortKey) {
          case 'symbol':
            return row.inst.symbol;
          case 'close':
            return row.snap.close;
          case 'changePct':
            return row.snap.changePct;
          case 'rsi':
            return row.snap.rsi14 ?? -1;
          case 'rvol':
            return row.snap.rvol;
          case 'pe':
            return row.inst.fundamentals.pe ?? -1;
          case 'roce':
            return row.inst.fundamentals.roce ?? -1;
          default:
            return row.score?.total ?? 0;
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
      return (Number(va) - Number(vb)) * dir;
    });

    return out;
  }, [
    instruments,
    universe,
    sector,
    search,
    logic,
    rules,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    sortKey,
    sortAsc,
  ]);

  const addRule = () => {
    setRules((prev) => [
      ...prev,
      {
        id: `scr-${Date.now()}`,
        leftType: 'indicator',
        leftField: 'RVOL',
        leftPeriod: 20,
        operator: 'greater_than',
        rightType: 'number',
        rightValue: 1.2,
      },
    ]);
  };

  const updateRule = (id: string, patch: Partial<StrategyRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Symbol',
      'Company',
      'Sector',
      'Close_INR',
      'Change_Pct',
      'RSI_14',
      'RVOL',
      'Trend',
      'PE',
      'ROCE',
      'Rule_Score',
    ].join(',');
    const rows = filteredRows.map(({ inst, snap, score }) =>
      [
        inst.symbol,
        `"${inst.companyName}"`,
        inst.sector,
        snap.close,
        snap.changePct,
        snap.rsi14 ?? '',
        snap.rvol,
        snap.trendDirection,
        inst.fundamentals.pe ?? '',
        inst.fundamentals.roce ?? '',
        score?.total ?? '',
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-screener-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filteredRows.length} screener results to CSV.`, 'success');
  };

  const handleBulkAdd = () => {
    if (!targetWatchlistId || selectedSymbols.length === 0) return;
    selectedSymbols.forEach((sym) => addSymbolToWatchlist(targetWatchlistId, sym));
    setSelectedSymbols([]);
  };

  const rowPad = tableDensity === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-5">
      {/* Presets & Top Controls */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Multi-Condition NSE Stock Screener</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Combine technical and fundamental criteria with AND/OR logic · Missing fundamentals shown as N/A
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onPromoteToStrategy({
                  universe: universe === 'ALL' ? 'NIFTY_500' : universe,
                  logic,
                  rules: rules.length > 0 ? rules : [],
                })
              }
              className="h-8 px-3 rounded-lg border border-primary bg-primary-soft text-primary text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" /> Create Strategy From Filter
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-3 rounded-lg border border-line bg-surface text-ink text-xs font-medium flex items-center gap-1.5 hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {/* Saved Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-muted font-medium">Presets:</span>
          {screenerPresets.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center rounded-lg border border-line bg-surface-secondary overflow-hidden"
            >
              <button
                type="button"
                onClick={() => {
                  setUniverse(p.universe);
                  setSector(p.sector);
                  setLogic(p.logic);
                  setRules(p.rules);
                  notify(`Loaded preset "${p.name}".`, 'info');
                }}
                className="px-2.5 py-1 text-ink hover:text-primary font-medium cursor-pointer"
              >
                {p.name}
              </button>
              <button
                type="button"
                onClick={() => deleteScreenerPreset(p.id)}
                aria-label={`Delete preset ${p.name}`}
                className="px-1.5 py-1 text-ink-muted hover:text-danger-ink border-l border-line cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        {/* General Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Index Universe</label>
            <select
              value={universe}
              onChange={(e) => setUniverse(e.target.value as UniverseId | 'ALL')}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs text-ink"
            >
              <option value="ALL">All Available NSE</option>
              <option value="NIFTY_50">Nifty 50</option>
              <option value="NIFTY_NEXT_50">Nifty Next 50</option>
              <option value="NIFTY_100">Nifty 100</option>
              <option value="NIFTY_200">Nifty 200</option>
              <option value="NIFTY_500">Nifty 500 (Default)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Sector</label>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs text-ink"
            >
              <option value="ALL">All Sectors</option>
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Search Ticker / Name</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. RELIANCE, TCS..."
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs text-ink placeholder:text-ink-muted"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Rule Group Logic</label>
            <div className="inline-flex w-full h-9 rounded-lg bg-surface-secondary border border-line p-0.5">
              {(['AND', 'OR'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLogic(l)}
                  className={`flex-1 rounded-md text-xs font-semibold cursor-pointer ${
                    logic === l ? 'bg-surface text-primary' : 'text-ink-muted'
                  }`}
                >
                  Match {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dynamic Filter Conditions */}
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">
              Technical &amp; Fundamental Filter Conditions ({rules.length})
            </span>
            <button
              type="button"
              onClick={addRule}
              className="h-7 px-2.5 rounded-md border border-line bg-surface-secondary hover:bg-primary-soft hover:text-primary text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Condition
            </button>
          </div>

          {rules.map((rule) => (
            <div
              key={rule.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center rounded-lg border border-line bg-surface-secondary/45 p-2.5 text-xs"
            >
              <select
                value={rule.leftType === 'price' ? 'PRICE_CLOSE' : rule.leftField}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'PRICE_CLOSE') {
                    updateRule(rule.id, { leftType: 'price', leftField: 'close', leftPeriod: undefined });
                  } else {
                    const opt = INDICATOR_OPTIONS.find((o) => o.value === val);
                    updateRule(rule.id, {
                      leftType: 'indicator',
                      leftField: val as IndicatorField,
                      leftPeriod: opt?.defaultPeriod,
                    });
                  }
                }}
                className="md:col-span-3 h-8 rounded-md bg-surface border border-line px-2 text-ink"
              >
                <option value="PRICE_CLOSE">Close Price</option>
                {INDICATOR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                value={rule.operator}
                onChange={(e) => {
                  const op = e.target.value as RuleOperator;
                  updateRule(rule.id, {
                    operator: op,
                    rightType: op === 'between' ? 'range' : rule.rightType === 'range' ? 'number' : rule.rightType,
                    rightMin: op === 'between' ? (rule.rightMin ?? 40) : undefined,
                    rightMax: op === 'between' ? (rule.rightMax ?? 70) : undefined,
                  });
                }}
                className="md:col-span-2 h-8 rounded-md bg-surface border border-line px-2 text-ink"
              >
                <option value="greater_than">Greater than (&gt;)</option>
                <option value="less_than">Less than (&lt;)</option>
                <option value="between">Between</option>
                <option value="crosses_above">Crosses above</option>
                <option value="crosses_below">Crosses below</option>
              </select>

              {rule.operator === 'between' ? (
                <div className="md:col-span-6 flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    value={rule.rightMin ?? 0}
                    onChange={(e) => updateRule(rule.id, { rightMin: Number(e.target.value) })}
                    className="w-full h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
                    placeholder="Min"
                  />
                  <span className="text-ink-muted">to</span>
                  <input
                    type="number"
                    step="any"
                    value={rule.rightMax ?? 100}
                    onChange={(e) => updateRule(rule.id, { rightMax: Number(e.target.value) })}
                    className="w-full h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
                    placeholder="Max"
                  />
                </div>
              ) : (
                <div className="md:col-span-6 flex items-center gap-2">
                  <select
                    value={rule.rightType}
                    onChange={(e) =>
                      updateRule(rule.id, {
                        rightType: e.target.value as 'number' | 'indicator',
                        rightField: e.target.value === 'indicator' ? 'EMA' : undefined,
                        rightPeriod: e.target.value === 'indicator' ? 50 : undefined,
                      })
                    }
                    className="h-8 rounded-md bg-surface border border-line px-2 text-ink"
                  >
                    <option value="number">Value</option>
                    <option value="indicator">Indicator</option>
                  </select>
                  {rule.rightType === 'indicator' ? (
                    <>
                      <select
                        value={rule.rightField ?? 'SMA'}
                        onChange={(e) =>
                          updateRule(rule.id, { rightField: e.target.value as IndicatorField })
                        }
                        className="flex-1 h-8 rounded-md bg-surface border border-line px-2 text-ink"
                      >
                        <option value="SMA">SMA</option>
                        <option value="EMA">EMA</option>
                        <option value="WMA">WMA</option>
                        <option value="VWMA">VWMA</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={rule.rightPeriod ?? 21}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v >= 1) {
                            updateRule(rule.id, { rightPeriod: Math.floor(v) });
                          }
                        }}
                        aria-label="Right MA period"
                        className="w-20 h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
                      />
                    </>
                  ) : (
                    <input
                      type="number"
                      step="any"
                      value={rule.rightValue ?? 0}
                      onChange={(e) => updateRule(rule.id, { rightValue: Number(e.target.value) })}
                      className="flex-1 h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
                    />
                  )}
                </div>
              )}

              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeRule(rule.id)}
                  aria-label="Remove condition"
                  className="h-8 w-8 rounded-md text-ink-muted hover:text-danger-ink hover:bg-danger-soft/40 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          {/* Save Preset Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Save current filter as preset..."
                className="h-8 w-56 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs text-ink"
              />
              <button
                type="button"
                onClick={() => {
                  if (!presetName.trim()) return;
                  saveScreenerPreset({ name: presetName.trim(), logic, universe, sector, rules });
                  setPresetName('');
                }}
                className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Save Preset
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">Density:</span>
              <button
                type="button"
                onClick={() =>
                  setTableDensity(tableDensity === 'compact' ? 'comfortable' : 'compact')
                }
                className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary text-ink capitalize cursor-pointer"
              >
                {tableDensity}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bulk Watchlist Bar + Results Table */}
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-ink">
            Matching Instruments:{' '}
            <span className="font-mono tabular-nums text-primary">{filteredRows.length}</span> /{' '}
            {instruments.length}
          </div>

          {selectedSymbols.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">{selectedSymbols.length} selected</span>
              <select
                value={targetWatchlistId}
                onChange={(e) => setTargetWatchlistId(e.target.value)}
                className="h-8 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
              >
                {watchlists.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkAdd}
                className="h-8 px-3 rounded-lg bg-primary text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Add to Watchlist
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-secondary/60 text-ink-muted font-medium">
                <th className="px-4 py-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered stocks"
                    checked={
                      filteredRows.length > 0 &&
                      selectedSymbols.length === filteredRows.length
                    }
                    onChange={(e) =>
                      setSelectedSymbols(
                        e.target.checked ? filteredRows.map((r) => r.inst.symbol) : []
                      )
                    }
                  />
                </th>
                <SortTh label="Symbol" onClick={() => toggleSort('symbol')} />
                <SortTh label="Close" align="right" onClick={() => toggleSort('close')} />
                <SortTh label="1D %" align="right" onClick={() => toggleSort('changePct')} />
                <SortTh label="RSI(14)" align="right" onClick={() => toggleSort('rsi')} />
                <SortTh label="RVOL" align="right" onClick={() => toggleSort('rvol')} />
                <th className="px-3 py-2.5">Trend</th>
                <SortTh label="P/E" align="right" onClick={() => toggleSort('pe')} />
                <SortTh label="ROCE %" align="right" onClick={() => toggleSort('roce')} />
                <SortTh label="Score" align="right" onClick={() => toggleSort('score')} />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredRows.map(({ inst, snap, score }) => {
                const up = snap.changePct >= 0;
                const checked = selectedSymbols.includes(inst.symbol);
                return (
                  <tr
                    key={inst.symbol}
                    className="hover:bg-surface-secondary/50 transition-colors"
                  >
                    <td className={`px-4 ${rowPad}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedSymbols((prev) =>
                            e.target.checked
                              ? [...prev, inst.symbol]
                              : prev.filter((s) => s !== inst.symbol)
                          )
                        }
                      />
                    </td>
                    <td className={`px-3 ${rowPad}`}>
                      <button
                        type="button"
                        onClick={() => onSelectStock(inst.symbol)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-semibold text-ink group-hover:text-primary">
                          {inst.symbol}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate max-w-[200px]">
                          {inst.sector} · {inst.companyName}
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
                    <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink-muted`}>
                      {inst.fundamentals.pe !== null ? inst.fundamentals.pe.toFixed(1) : 'N/A'}
                    </td>
                    <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink-muted`}>
                      {inst.fundamentals.roce !== null
                        ? `${inst.fundamentals.roce.toFixed(1)}%`
                        : 'N/A'}
                    </td>
                    <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-primary`}>
                      {score ? `${score.total}/100` : '—'}
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-6 py-10 text-center text-ink-muted">
                    No stocks match the active filter combination. Adjust your conditions or switch logic to OR.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function SortTh({
  label,
  align = 'left',
  onClick,
}: {
  label: string;
  align?: 'left' | 'right';
  onClick: () => void;
}) {
  return (
    <th className={`px-3 py-2.5 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 hover:text-ink cursor-pointer ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        <ArrowUpDown className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );
}
