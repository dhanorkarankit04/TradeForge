import React, { useState } from 'react';
import {
  Bookmark,
  Download,
  Pin,
  PinOff,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import { formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';

interface WatchlistsViewProps {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
  onPlanTrade: (symbol: string) => void;
}

export function WatchlistsView({
  store,
  onSelectStock,
  onPlanTrade,
}: WatchlistsViewProps) {
  const {
    watchlists,
    instruments,
    strategies,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    createWatchlist,
    deleteWatchlist,
    addSymbolToWatchlist,
    removeSymbolFromWatchlist,
    togglePinWatchlistItem,
    updateWatchlistItemNotes,
    tableDensity,
    notify,
  } = store;

  const [selectedId, setSelectedId] = useState(watchlists[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newIsSmart, setNewIsSmart] = useState(false);
  const [newLinkedStrategies, setNewLinkedStrategies] = useState<string[]>([]);
  const [addSymbol, setAddSymbol] = useState(instruments[0]?.symbol ?? 'RELIANCE');
  const [editingNoteSymbol, setEditingNoteSymbol] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');

  const activeWatchlist = watchlists.find((w) => w.id === selectedId) ?? watchlists[0] ?? null;

  const handleCreate = () => {
    if (!newName.trim()) return;
    const id = createWatchlist(newName, newDesc, newIsSmart, newIsSmart ? newLinkedStrategies : []);
    setSelectedId(id);
    setNewName('');
    setNewDesc('');
    setNewLinkedStrategies([]);
    setShowCreate(false);
  };

  const handleExportCsv = () => {
    if (!activeWatchlist) return;
    const header = ['Symbol', 'Source', 'Status', 'Pinned', 'Close_INR', 'Score', 'Notes', 'Tags'].join(',');
    const rows = activeWatchlist.items.map((item) => {
      const snap = dailySnapshotsBySymbol[item.symbol];
      const sc = scoresBySymbol[item.symbol];
      return [
        item.symbol,
        item.source,
        item.status,
        item.isPinned ? 'Yes' : 'No',
        snap?.close ?? '',
        sc?.total ?? '',
        `"${item.notes.replace(/"/g, '""')}"`,
        `"${item.tags.join('; ')}"`,
      ].join(',');
    });
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWatchlist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported "${activeWatchlist.name}" to CSV.`, 'success');
  };

  const rowPad = tableDensity === 'compact' ? 'py-2.5' : 'py-3.5';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left Rail: Watchlist Directory */}
      <aside className="xl:col-span-4 space-y-4">
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Watchlists ({watchlists.length})</h2>
            <button
              type="button"
              onClick={() => setShowCreate(!showCreate)}
              className="h-7 px-2.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> New
            </button>
          </div>

          {showCreate && (
            <div className="p-4 border-b border-line bg-surface-secondary/45 space-y-3 text-xs">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Watchlist name (e.g. Q4 Leaders)"
                className="w-full h-8 rounded-lg bg-surface border border-line px-2.5 text-ink"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short description..."
                className="w-full h-8 rounded-lg bg-surface border border-line px-2.5 text-ink"
              />
              <label className="inline-flex items-center gap-2 text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsSmart}
                  onChange={(e) => setNewIsSmart(e.target.checked)}
                />
                <span>Smart Watchlist (auto-populated by strategies)</span>
              </label>
              {newIsSmart && (
                <div className="space-y-1 max-h-32 overflow-y-auto rounded-lg border border-line bg-surface p-2">
                  {strategies.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-[11.5px] text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newLinkedStrategies.includes(s.id)}
                        onChange={(e) =>
                          setNewLinkedStrategies((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                          )
                        }
                      />
                      <span className="truncate">{s.name}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-7 px-2.5 rounded-md text-ink-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="h-7 px-3 rounded-md bg-primary text-white font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-line max-h-[580px] overflow-y-auto">
            {watchlists.map((wl) => {
              const activeCount = wl.items.filter((i) => i.status === 'Active').length;
              const isSelected = activeWatchlist?.id === wl.id;
              return (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => setSelectedId(wl.id)}
                  className={`w-full px-4 py-3 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-primary-soft/65' : 'hover:bg-surface-secondary/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <Bookmark className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-primary' : 'text-ink-muted'}`} />
                      <span className="truncate">{wl.name}</span>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      {wl.isSmart ? 'Smart Auto-Synced' : 'Manual'} · {activeCount} active
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-ink shrink-0">
                    {wl.items.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right Workspace: Selected Watchlist Items */}
      <section className="xl:col-span-8">
        {activeWatchlist ? (
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="p-5 border-b border-line flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-ink">{activeWatchlist.name}</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {activeWatchlist.description || 'Research watchlist'} · Updated{' '}
                  <span className="font-mono">{formatIST(activeWatchlist.updatedAtUtc)}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-line overflow-hidden bg-surface-secondary">
                  <select
                    value={addSymbol}
                    onChange={(e) => setAddSymbol(e.target.value)}
                    className="h-8 bg-transparent px-2 text-xs text-ink"
                  >
                    {instruments.map((i) => (
                      <option key={i.symbol} value={i.symbol}>
                        {i.symbol}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => addSymbolToWatchlist(activeWatchlist.id, addSymbol)}
                    className="h-8 px-2.5 bg-surface border-l border-line text-xs font-medium text-primary hover:bg-primary-soft cursor-pointer"
                  >
                    + Add Stock
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs text-ink flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                {watchlists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteWatchlist(activeWatchlist.id)}
                    title="Delete watchlist"
                    className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-secondary/60 text-ink-muted font-medium">
                    <th className="px-4 py-2.5">Symbol &amp; Notes</th>
                    <th className="px-3 py-2.5 text-right">Close</th>
                    <th className="px-3 py-2.5 text-right">1D %</th>
                    <th className="px-3 py-2.5 text-right">Score</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...activeWatchlist.items]
                    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
                    .map((item) => {
                      const snap = dailySnapshotsBySymbol[item.symbol];
                      const sc = scoresBySymbol[item.symbol];
                      const up = (snap?.changePct ?? 0) >= 0;
                      const isEditing = editingNoteSymbol === item.symbol;

                      return (
                        <tr
                          key={item.symbol}
                          className="hover:bg-surface-secondary/45 transition-colors"
                        >
                          <td className={`px-4 ${rowPad}`}>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectStock(item.symbol)}
                                className="font-semibold text-ink hover:text-primary cursor-pointer"
                              >
                                {item.symbol}
                              </button>
                              {item.isPinned && (
                                <span className="text-[10.5px] font-medium text-primary">Pinned</span>
                              )}
                              <span className="text-[11px] text-ink-muted">
                                · {item.source === 'strategy' ? item.sourceStrategyName || 'Strategy' : 'Manual'}
                              </span>
                            </div>

                            {isEditing ? (
                              <div className="mt-1.5 space-y-1.5 max-w-md">
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  placeholder="Personal note..."
                                  className="w-full h-7 rounded bg-surface-secondary border border-line px-2 text-xs text-ink"
                                />
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={tagsDraft}
                                    onChange={(e) => setTagsDraft(e.target.value)}
                                    placeholder="Tags (comma separated)"
                                    className="flex-1 h-7 rounded bg-surface-secondary border border-line px-2 text-xs text-ink"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateWatchlistItemNotes(
                                        activeWatchlist.id,
                                        item.symbol,
                                        noteDraft,
                                        tagsDraft
                                          .split(',')
                                          .map((t) => t.trim())
                                          .filter(Boolean)
                                      );
                                      setEditingNoteSymbol(null);
                                    }}
                                    className="h-7 px-2.5 rounded bg-primary text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[11px] text-ink-muted">
                                <span>{item.notes || 'No notes'}</span>
                                {item.tags.length > 0 && (
                                  <span className="ml-1.5 text-ink-muted/80">
                                    · {item.tags.join(' / ')}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteSymbol(item.symbol);
                                    setNoteDraft(item.notes);
                                    setTagsDraft(item.tags.join(', '));
                                  }}
                                  className="ml-2 text-primary hover:underline cursor-pointer"
                                >
                                  Edit note
                                </button>
                              </div>
                            )}
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                            {snap ? formatINR(snap.close) : '—'}
                          </td>
                          <td
                            className={`px-3 ${rowPad} text-right font-mono tabular-nums font-medium ${
                              up ? 'text-success' : 'text-danger-ink'
                            }`}
                          >
                            {snap ? `${up ? '+' : ''}${snap.changePct.toFixed(2)}%` : '—'}
                          </td>
                          <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-primary`}>
                            {sc ? `${sc.total}/100` : '—'}
                          </td>
                          <td className={`px-3 ${rowPad}`}>
                            <span
                              className={`font-medium ${
                                item.status === 'Active' ? 'text-success' : 'text-ink-muted'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className={`px-4 ${rowPad} text-right`}>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onPlanTrade(item.symbol)}
                                title="Plan trade"
                                className="h-7 px-2 rounded-md border border-line hover:bg-primary-soft hover:text-primary text-ink flex items-center gap-1 cursor-pointer"
                              >
                                <Scale className="h-3 w-3" /> Plan
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePinWatchlistItem(activeWatchlist.id, item.symbol)}
                                title={item.isPinned ? 'Unpin stock' : 'Pin stock (persists independently of scans)'}
                                className={`h-7 w-7 rounded-md border border-line flex items-center justify-center cursor-pointer ${
                                  item.isPinned
                                    ? 'bg-primary-soft text-primary border-primary'
                                    : 'text-ink-muted hover:text-ink'
                                }`}
                              >
                                {item.isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSymbolFromWatchlist(activeWatchlist.id, item.symbol)}
                                title="Remove from watchlist"
                                className="h-7 w-7 rounded-md border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  {activeWatchlist.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-ink-muted">
                        No symbols in this watchlist yet. Add a stock above or run the Strategy Scanner to populate smart matches.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
