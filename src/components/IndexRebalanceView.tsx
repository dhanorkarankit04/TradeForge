import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  BookmarkPlus,
  Check,
  Download,
  FileDiff,
  LineChart,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { lookupUniverseMeta } from '../data/indianUniverses';
import { TRACKED_NIFTY_INDICES } from '../data/indexRebalance';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  IndexChangeEvent,
  IndexConstituentItem,
  Timeframe,
  TrackedNiftyIndexId,
} from '../types/tradeforge';

interface IndexRebalanceViewProps {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
  onOpenChartStudio: (symbol: string, timeframe?: Timeframe) => void;
}

type IndexFilter = 'ALL' | TrackedNiftyIndexId;
type ActionFilter = 'ALL' | 'ADDED' | 'REMOVED';
type SourceFilter = 'ALL' | IndexChangeEvent['source'];
type ActiveTab = 'changes' | 'constituents';

interface IndexRebalancePageState extends Record<string, unknown> {
  activeTab: ActiveTab;
  indexFilter: IndexFilter;
  actionFilter: ActionFilter;
  sourceFilter: SourceFilter;
  searchQuery: string;
  manageIndexId: TrackedNiftyIndexId;
  constituentSearch: string;
}

const INDEX_LABEL_MAP: Record<TrackedNiftyIndexId, string> = {
  NIFTY_50: 'Nifty 50',
  NIFTY_100: 'Nifty 100',
  NIFTY_200: 'Nifty 200',
  NIFTY_500: 'Nifty 500',
};

export function IndexRebalanceView({
  store,
  onSelectStock,
  onOpenChartStudio,
}: IndexRebalanceViewProps) {
  const {
    indexSnapshots,
    indexChanges,
    lastIndexSyncUtc,
    isSyncingIndexConstituents,
    syncLiveIndexConstituents,
    addConstituentToIndex,
    removeConstituentFromIndex,
    applyConstituentListDiff,
    deleteIndexChangeEvent,
    resetIndexTracking,
    dailySnapshotsBySymbol,
    instruments,
    addLiveInstrument,
    watchlists,
    addSymbolToWatchlist,
    tableDensity,
    notify,
  } = store;

  const initialSaved = useMemo(
    () =>
      loadPageState<IndexRebalancePageState>('index-rebalance', {
        activeTab: 'changes',
        indexFilter: 'ALL',
        actionFilter: 'ALL',
        sourceFilter: 'ALL',
        searchQuery: '',
        manageIndexId: 'NIFTY_50',
        constituentSearch: '',
      }),
    []
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialSaved.activeTab);
  const [indexFilter, setIndexFilter] = useState<IndexFilter>(initialSaved.indexFilter);
  const [actionFilter, setActionFilter] = useState<ActionFilter>(initialSaved.actionFilter);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(initialSaved.sourceFilter);
  const [searchQuery, setSearchQuery] = useState<string>(initialSaved.searchQuery);
  const [manageIndexId, setManageIndexId] = useState<TrackedNiftyIndexId>(
    initialSaved.manageIndexId
  );
  const [constituentSearch, setConstituentSearch] = useState<string>(
    initialSaved.constituentSearch
  );

  // Add stock form state
  const [newSymbol, setNewSymbol] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newSector, setNewSector] = useState('');
  const [newNote, setNewNote] = useState('');

  // Bulk list diff state
  const [showBulkDiff, setShowBulkDiff] = useState(false);
  const [bulkSymbolsText, setBulkSymbolsText] = useState('');
  const [bulkNote, setBulkNote] = useState('');

  const [openingSymbol, setOpeningSymbol] = useState<string | null>(null);
  const [addedWatchSym, setAddedWatchSym] = useState<string | null>(null);

  // Always persist last page settings automatically
  useEffect(() => {
    savePageState<IndexRebalancePageState>('index-rebalance', {
      activeTab,
      indexFilter,
      actionFilter,
      sourceFilter,
      searchQuery,
      manageIndexId,
      constituentSearch,
    });
  }, [
    activeTab,
    indexFilter,
    actionFilter,
    sourceFilter,
    searchQuery,
    manageIndexId,
    constituentSearch,
  ]);

  // Per-index KPI counts
  const statsByIndex = useMemo(() => {
    const map: Record<
      TrackedNiftyIndexId,
      { count: number; added: number; removed: number }
    > = {
      NIFTY_50: { count: indexSnapshots.NIFTY_50.length, added: 0, removed: 0 },
      NIFTY_100: { count: indexSnapshots.NIFTY_100.length, added: 0, removed: 0 },
      NIFTY_200: { count: indexSnapshots.NIFTY_200.length, added: 0, removed: 0 },
      NIFTY_500: { count: indexSnapshots.NIFTY_500.length, added: 0, removed: 0 },
    };
    for (const ev of indexChanges) {
      const entry = map[ev.indexId];
      if (!entry) continue;
      if (ev.action === 'ADDED') entry.added += 1;
      else entry.removed += 1;
    }
    return map;
  }, [indexSnapshots, indexChanges]);

  // Filtered change events
  const filteredChanges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return indexChanges.filter((ev) => {
      if (indexFilter !== 'ALL' && ev.indexId !== indexFilter) return false;
      if (actionFilter !== 'ALL' && ev.action !== actionFilter) return false;
      if (sourceFilter !== 'ALL' && ev.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        ev.symbol.toLowerCase().includes(q) ||
        ev.companyName.toLowerCase().includes(q) ||
        ev.sector.toLowerCase().includes(q) ||
        ev.note.toLowerCase().includes(q) ||
        INDEX_LABEL_MAP[ev.indexId].toLowerCase().includes(q)
      );
    });
  }, [indexChanges, indexFilter, actionFilter, sourceFilter, searchQuery]);

  // Filtered constituents for management tab
  const managedConstituents = useMemo(() => {
    const list = indexSnapshots[manageIndexId] ?? [];
    const q = constituentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.symbol.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.sector.toLowerCase().includes(q)
    );
  }, [indexSnapshots, manageIndexId, constituentSearch]);

  // Live preview of Bulk Diff before applying
  const bulkDiffPreview = useMemo(() => {
    if (!showBulkDiff || !bulkSymbolsText.trim()) return null;
    const tokens = Array.from(
      new Set(
        bulkSymbolsText
          .split(/[\s,;\n\r\t]+/)
          .map((t) => t.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
          .filter((t) => /^[A-Z0-9&-]{1,20}$/.test(t))
      )
    );
    if (tokens.length === 0) return null;
    const currentSet = new Set((indexSnapshots[manageIndexId] ?? []).map((c) => c.symbol));
    const nextSet = new Set(tokens);
    const toAdd = tokens.filter((s) => !currentSet.has(s));
    const toRemove = Array.from(currentSet).filter((s) => !nextSet.has(s));
    return { total: tokens.length, tokens, toAdd, toRemove };
  }, [showBulkDiff, bulkSymbolsText, indexSnapshots, manageIndexId]);

  const handleApplyBulkDiff = () => {
    if (!bulkDiffPreview || bulkDiffPreview.tokens.length === 0) return;
    const currentMap = new Map(
      (indexSnapshots[manageIndexId] ?? []).map((c) => [c.symbol, c])
    );
    const nextItems: IndexConstituentItem[] = bulkDiffPreview.tokens.map((sym) => {
      const existing = currentMap.get(sym);
      if (existing) return existing;
      const meta = lookupUniverseMeta(sym);
      return {
        symbol: sym,
        companyName: meta.name,
        sector: meta.sector,
      };
    });
    const res = applyConstituentListDiff(
      manageIndexId,
      nextItems,
      'Manual',
      bulkNote.trim() || 'List comparison'
    );
    notify(
      `Updated ${INDEX_LABEL_MAP[manageIndexId]}: +${res.added} added, -${res.removed} removed.`,
      res.added > 0 || res.removed > 0 ? 'success' : 'info'
    );
    setBulkSymbolsText('');
    setBulkNote('');
    setShowBulkDiff(false);
    setActiveTab('changes');
    setIndexFilter(manageIndexId);
  };

  const handleAddManualStock = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = newSymbol.trim().toUpperCase();
    if (!sym) return;
    const meta = lookupUniverseMeta(sym);
    const ok = addConstituentToIndex(
      manageIndexId,
      sym,
      newCompany.trim() || meta.name,
      newSector.trim() || meta.sector,
      newNote.trim() || undefined
    );
    if (ok) {
      setNewSymbol('');
      setNewCompany('');
      setNewSector('');
      setNewNote('');
    }
  };

  const handleNavigateStock = async (symbol: string, target: 'research' | 'chart') => {
    if (!instruments.some((i) => i.symbol === symbol)) {
      setOpeningSymbol(symbol);
      await addLiveInstrument(symbol);
      setOpeningSymbol(null);
    }
    if (target === 'chart') onOpenChartStudio(symbol, '1D');
    else onSelectStock(symbol);
  };

  const handleQuickAddWatchlist = async (ev: IndexChangeEvent) => {
    const wl = watchlists[0];
    if (!wl) return;
    if (!instruments.some((i) => i.symbol === ev.symbol)) {
      await addLiveInstrument(ev.symbol);
    }
    addSymbolToWatchlist(
      wl.id,
      ev.symbol,
      `${INDEX_LABEL_MAP[ev.indexId]} ${ev.action === 'ADDED' ? 'Addition' : 'Removal'} (${ev.effectiveDate})`
    );
    setAddedWatchSym(ev.id);
    window.setTimeout(() => setAddedWatchSym(null), 1600);
  };

  const handleExportCsv = () => {
    if (filteredChanges.length === 0) return;
    const headers = [
      'Effective Date',
      'Index',
      'Action',
      'Symbol',
      'Company Name',
      'Sector',
      'Source',
      'Note',
    ];
    const lines = [
      headers.join(','),
      ...filteredChanges.map((ev) =>
        [
          ev.effectiveDate,
          INDEX_LABEL_MAP[ev.indexId],
          ev.action,
          ev.symbol,
          `"${ev.companyName.replace(/"/g, '""')}"`,
          `"${ev.sector.replace(/"/g, '""')}"`,
          `"${ev.source}"`,
          `"${ev.note.replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-nifty-index-changes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rowPad = tableDensity === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-5">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-primary" />
            <span>Nifty 50 / 100 / 200 / 500 Index Changes</span>
          </h1>
          <p className="text-xs text-ink-muted mt-1">
            Track every stock added to or removed from Nifty 50, Nifty 100, Nifty 200, and Nifty 500. Sync live NSE Indices CSV lists to auto-detect new rebalance inclusions and exclusions.
            {lastIndexSyncUtc && (
              <span className="font-mono text-ink ml-1.5">
                · Last NSE sync: {formatIST(lastIndexSyncUtc)}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncingIndexConstituents}
            onClick={() => void syncLiveIndexConstituents(true)}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncingIndexConstituents ? 'animate-spin' : ''}`}
            />
            <span>
              {isSyncingIndexConstituents ? 'Syncing NSE Lists...' : 'Sync Live NSE Lists'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredChanges.length === 0}
            className="h-9 px-3 rounded-lg border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={resetIndexTracking}
            title="Restore baseline snapshots and NSE semi-annual rebalance history"
            className="h-9 px-3 rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:border-primary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 4 Index Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {TRACKED_NIFTY_INDICES.map((meta) => {
          const st = statsByIndex[meta.id];
          const isSelected =
            (activeTab === 'changes' && indexFilter === meta.id) ||
            (activeTab === 'constituents' && manageIndexId === meta.id);
          return (
            <button
              key={meta.id}
              type="button"
              onClick={() => {
                if (activeTab === 'changes') {
                  setIndexFilter((prev) => (prev === meta.id ? 'ALL' : meta.id));
                } else {
                  setManageIndexId(meta.id);
                }
              }}
              className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-primary bg-primary-soft/45'
                  : 'border-line bg-surface hover:border-primary/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink">{meta.label}</span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-secondary border border-line text-ink-muted">
                  {st.count} stocks
                </span>
              </div>
              <p className="text-[11px] text-ink-muted mt-1 truncate">{meta.description}</p>
              <div className="mt-3 pt-2.5 border-t border-line/70 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1 text-success font-semibold">
                  <ArrowUpRight className="h-3.5 w-3.5" />+{st.added} Added
                </span>
                <span className="inline-flex items-center gap-1 text-danger-ink font-semibold">
                  <ArrowDownRight className="h-3.5 w-3.5" />-{st.removed} Removed
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2.5">
        <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('changes')}
            className={`px-3.5 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
              activeTab === 'changes'
                ? 'bg-surface text-primary'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Additions &amp; Removals Log ({indexChanges.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('constituents')}
            className={`px-3.5 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
              activeTab === 'constituents'
                ? 'bg-surface text-primary'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Constituents &amp; Diff Manager
          </button>
        </div>

        <div className="text-xs text-ink-muted">
          {activeTab === 'changes'
            ? `Showing ${filteredChanges.length} of ${indexChanges.length} logged index events`
            : `${INDEX_LABEL_MAP[manageIndexId]}: ${indexSnapshots[manageIndexId].length} tracked constituents`}
        </div>
      </div>

      {/* ==================== TAB 1: ADDITIONS & REMOVALS LOG ==================== */}
      {activeTab === 'changes' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Index Pills */}
              <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5 gap-0.5">
                {(
                  [
                    ['ALL', 'All'],
                    ['NIFTY_50', 'Nifty 50'],
                    ['NIFTY_100', 'Nifty 100'],
                    ['NIFTY_200', 'Nifty 200'],
                    ['NIFTY_500', 'Nifty 500'],
                  ] as [IndexFilter, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setIndexFilter(val)}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                      indexFilter === val
                        ? 'bg-surface text-primary font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Action Filter */}
              <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5 gap-0.5">
                {(
                  [
                    ['ALL', 'All Events'],
                    ['ADDED', 'Added (+)'],
                    ['REMOVED', 'Removed (-)'],
                  ] as [ActionFilter, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setActionFilter(val)}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                      actionFilter === val
                        ? val === 'ADDED'
                          ? 'bg-success-soft text-success font-semibold'
                          : val === 'REMOVED'
                            ? 'bg-danger-soft text-danger-ink font-semibold'
                            : 'bg-surface text-primary font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
                aria-label="Filter by source"
                className="h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Sources</option>
                <option value="Live NSE Sync">Live NSE Sync</option>
                <option value="NSE Rebalance">NSE Rebalance</option>
                <option value="Manual">Manual Entry</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symbol, sector, note..."
                className="h-8 w-full rounded-lg border border-line bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Changes Table */}
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            {filteredChanges.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-ink">
                  No index addition or removal records match these filters
                </div>
                <p className="text-xs text-ink-muted">
                  Click <strong>Sync Live NSE Lists</strong> to detect live Nifty 50/100/200/500 changes or add/remove stocks under the Constituents tab.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-secondary/60 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      <th className="px-4 py-2.5">Date &amp; Source</th>
                      <th className="px-3 py-2.5">Index</th>
                      <th className="px-3 py-2.5">Change</th>
                      <th className="px-3 py-2.5">Stock &amp; Sector</th>
                      <th className="px-3 py-2.5 text-right">LTP / Day %</th>
                      <th className="px-3 py-2.5">Rebalance Details</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {filteredChanges.map((ev) => {
                      const snap = dailySnapshotsBySymbol[ev.symbol];
                      const isAdded = ev.action === 'ADDED';
                      return (
                        <tr
                          key={ev.id}
                          className="hover:bg-surface-secondary/45 transition-colors"
                        >
                          <td className={`px-4 ${rowPad} whitespace-nowrap`}>
                            <div className="font-mono font-semibold text-ink">
                              {ev.effectiveDate}
                            </div>
                            <div className="text-[11px] text-ink-muted">{ev.source}</div>
                          </td>
                          <td className={`px-3 ${rowPad} whitespace-nowrap`}>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-line bg-surface-secondary font-mono font-semibold text-[11px] text-ink">
                              {INDEX_LABEL_MAP[ev.indexId]}
                            </span>
                          </td>
                          <td className={`px-3 ${rowPad} whitespace-nowrap`}>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                isAdded
                                  ? 'bg-success-soft text-success'
                                  : 'bg-danger-soft text-danger-ink'
                              }`}
                            >
                              {isAdded ? (
                                <ArrowUpRight className="h-3 w-3" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3" />
                              )}
                              {isAdded ? 'ADDED' : 'REMOVED'}
                            </span>
                          </td>
                          <td className={`px-3 ${rowPad}`}>
                            <button
                              type="button"
                              onClick={() => void handleNavigateStock(ev.symbol, 'research')}
                              className="font-bold text-ink hover:text-primary text-left cursor-pointer"
                            >
                              {ev.symbol}
                            </button>
                            <div className="text-[11px] text-ink-muted truncate max-w-[230px]">
                              {ev.companyName} · {ev.sector}
                            </div>
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums whitespace-nowrap`}>
                            {snap ? (
                              <>
                                <div className="font-semibold text-ink">
                                  {formatINR(snap.close)}
                                </div>
                                <div
                                  className={`text-[11px] font-medium ${
                                    snap.changePct >= 0 ? 'text-success' : 'text-danger-ink'
                                  }`}
                                >
                                  {snap.changePct >= 0 ? '+' : ''}
                                  {snap.changePct.toFixed(2)}%
                                </div>
                              </>
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>
                          <td className={`px-3 ${rowPad} text-ink-muted max-w-[280px]`}>
                            <span className="leading-snug">{ev.note}</span>
                          </td>
                          <td className={`px-4 ${rowPad} text-right whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={openingSymbol === ev.symbol}
                                onClick={() => void handleNavigateStock(ev.symbol, 'chart')}
                                title="Open in Chart Studio"
                                className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary hover:text-primary inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                              >
                                {openingSymbol === ev.symbol ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <BarChart3 className="h-3 w-3" />
                                )}
                                <span>Chart</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleNavigateStock(ev.symbol, 'research')}
                                title="Open Stock Research"
                                className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary hover:text-primary inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                              >
                                <LineChart className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickAddWatchlist(ev)}
                                title="Add to Watchlist"
                                className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary hover:text-primary inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                              >
                                {addedWatchSym === ev.id ? (
                                  <Check className="h-3 w-3 text-success" />
                                ) : (
                                  <BookmarkPlus className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteIndexChangeEvent(ev.id)}
                                title="Delete log entry"
                                className="h-7 px-1.5 rounded-md border border-line bg-surface text-ink-muted hover:text-danger-ink hover:border-danger/60 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CONSTITUENTS & DIFF MANAGER ==================== */}
      {activeTab === 'constituents' && (
        <div className="space-y-4">
          {/* Index Selector + Quick Add + Bulk Diff Trigger */}
          <div className="rounded-xl border border-line bg-surface p-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5 gap-0.5">
                {TRACKED_NIFTY_INDICES.map((meta) => (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => setManageIndexId(meta.id)}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                      manageIndexId === meta.id
                        ? 'bg-surface text-primary font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {meta.label} ({indexSnapshots[meta.id].length})
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowBulkDiff((v) => !v)}
                className={`h-8 px-3 rounded-lg border font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  showBulkDiff
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface-secondary text-ink hover:border-primary'
                }`}
              >
                <FileDiff className="h-3.5 w-3.5" />
                <span>Paste List to Auto-Diff</span>
              </button>
            </div>

            {/* Quick Manual Add Stock Form */}
            <form
              onSubmit={handleAddManualStock}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-line"
            >
              <input
                type="text"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="Ticker (e.g. ZOMATO, INDIGO)"
                className="sm:col-span-3 h-9 rounded-lg border border-line bg-surface-secondary px-2.5 font-mono uppercase text-ink placeholder:normal-case placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <input
                type="text"
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company name (optional)"
                className="sm:col-span-3 h-9 rounded-lg border border-line bg-surface-secondary px-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <input
                type="text"
                value={newSector}
                onChange={(e) => setNewSector(e.target.value)}
                placeholder="Sector (optional)"
                className="sm:col-span-2 h-9 rounded-lg border border-line bg-surface-secondary px-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Reason / replaced stock"
                className="sm:col-span-2 h-9 rounded-lg border border-line bg-surface-secondary px-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={!newSymbol.trim()}
                className="sm:col-span-2 h-9 rounded-lg bg-primary text-white font-semibold inline-flex items-center justify-center gap-1 hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add to {INDEX_LABEL_MAP[manageIndexId]}
              </button>
            </form>

            {/* Optional Bulk Diff Panel */}
            {showBulkDiff && (
              <div className="rounded-lg border border-line bg-surface-secondary/45 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-ink">
                      Compare &amp; Update {INDEX_LABEL_MAP[manageIndexId]} Constituents
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      Paste the latest comma- or line-separated NSE symbols. TradeForge will automatically detect every stock added or removed and log them on the Changes tab.
                    </p>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={bulkSymbolsText}
                  onChange={(e) => setBulkSymbolsText(e.target.value)}
                  placeholder="RELIANCE, TCS, HDFCBANK, ICICIBANK, INDIGO, MAXHEALTH..."
                  className="w-full rounded-lg border border-line bg-surface p-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={bulkNote}
                    onChange={(e) => setBulkNote(e.target.value)}
                    placeholder="Rebalance label (e.g. Sept 2026 NSE Review)"
                    className="h-8 flex-1 min-w-[200px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={!bulkDiffPreview}
                    onClick={handleApplyBulkDiff}
                    className="h-8 px-3.5 rounded-lg bg-primary text-white font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Apply &amp; Log Changes
                  </button>
                </div>

                {bulkDiffPreview && (
                  <div className="rounded-lg border border-line bg-surface p-3 space-y-2 text-[11px]">
                    <div className="font-semibold text-ink">
                      Diff Preview ({bulkDiffPreview.total} pasted symbols vs{' '}
                      {indexSnapshots[manageIndexId].length} current):
                    </div>
                    <div className="flex flex-wrap gap-3 font-mono">
                      <span className="text-success font-semibold">
                        +{bulkDiffPreview.toAdd.length} Added
                        {bulkDiffPreview.toAdd.length > 0 &&
                          `: ${bulkDiffPreview.toAdd.slice(0, 10).join(', ')}${
                            bulkDiffPreview.toAdd.length > 10 ? '...' : ''
                          }`}
                      </span>
                      <span className="text-danger-ink font-semibold">
                        -{bulkDiffPreview.toRemove.length} Removed
                        {bulkDiffPreview.toRemove.length > 0 &&
                          `: ${bulkDiffPreview.toRemove.slice(0, 10).join(', ')}${
                            bulkDiffPreview.toRemove.length > 10 ? '...' : ''
                          }`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Searchable Constituents Table */}
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-ink">
                {INDEX_LABEL_MAP[manageIndexId]} Current Constituents ({managedConstituents.length})
              </div>
              <div className="relative w-60">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={constituentSearch}
                  onChange={(e) => setConstituentSearch(e.target.value)}
                  placeholder="Filter constituents..."
                  className="h-8 w-full rounded-lg border border-line bg-surface-secondary pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-surface-secondary border-b border-line z-10 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-3 py-2.5">Symbol</th>
                    <th className="px-3 py-2.5">Company</th>
                    <th className="px-3 py-2.5">Sector</th>
                    <th className="px-3 py-2.5 text-right">LTP / Day %</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {managedConstituents.map((item, idx) => {
                    const snap = dailySnapshotsBySymbol[item.symbol];
                    return (
                      <tr key={item.symbol} className="hover:bg-surface-secondary/40">
                        <td className={`px-4 ${rowPad} font-mono text-ink-muted`}>{idx + 1}</td>
                        <td className={`px-3 ${rowPad}`}>
                          <button
                            type="button"
                            onClick={() => void handleNavigateStock(item.symbol, 'research')}
                            className="font-bold text-ink hover:text-primary cursor-pointer"
                          >
                            {item.symbol}
                          </button>
                        </td>
                        <td className={`px-3 ${rowPad} text-ink`}>{item.companyName}</td>
                        <td className={`px-3 ${rowPad} text-ink-muted`}>{item.sector}</td>
                        <td className={`px-3 ${rowPad} text-right font-mono tabular-nums`}>
                          {snap ? (
                            <span>
                              {formatINR(snap.close)}{' '}
                              <span
                                className={
                                  snap.changePct >= 0 ? 'text-success' : 'text-danger-ink'
                                }
                              >
                                ({snap.changePct >= 0 ? '+' : ''}
                                {snap.changePct.toFixed(2)}%)
                              </span>
                            </span>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className={`px-4 ${rowPad} text-right whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleNavigateStock(item.symbol, 'chart')}
                              className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary hover:text-primary text-[11px] font-medium cursor-pointer"
                            >
                              Chart
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                removeConstituentFromIndex(manageIndexId, item.symbol)
                              }
                              title={`Remove ${item.symbol} from ${INDEX_LABEL_MAP[manageIndexId]} and log removal`}
                              className="h-7 px-2 rounded-md border border-line bg-surface text-danger-ink hover:bg-danger-soft/40 text-[11px] font-medium cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
