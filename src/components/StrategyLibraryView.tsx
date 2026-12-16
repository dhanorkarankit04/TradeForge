import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  Edit3,
  History,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatIST } from '../engine/risk';
import { formatRuleLabel } from '../engine/strategies';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { Strategy } from '../types/tradeforge';

interface StrategyLibraryViewProps {
  store: TradeForgeStore;
  onCreateNew: () => void;
  onEditStrategy: (strategy: Strategy) => void;
  onRunSingleStrategy: (strategyId: string) => void;
}

export function StrategyLibraryView({
  store,
  onCreateNew,
  onEditStrategy,
  onRunSingleStrategy,
}: StrategyLibraryViewProps) {
  const {
    strategies,
    cloneStrategy,
    updateStrategyStatus,
    deleteDraftStrategy,
    rollbackStrategyVersion,
    saveStrategy,
    notify,
  } = store;

  const [statusFilter, setStatusFilter] = useState<'all' | Strategy['status']>('all');
  const [historyStrategyId, setHistoryStrategyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(
    () =>
      strategies.filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter)),
    [strategies, statusFilter]
  );

  const historyStrategy = strategies.find((s) => s.id === historyStrategyId) ?? null;

  const handleExportJson = (s: Strategy) => {
    const activeVer =
      s.versions.find((v) => v.versionNumber === s.activeVersion) ??
      s.versions[s.versions.length - 1];
    const payload = {
      name: s.name,
      category: s.category,
      description: s.description,
      version: activeVer.versionNumber,
      config: activeVer.config,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${activeVer.versionNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported "${s.name}" v${activeVer.versionNumber} as validated JSON.`, 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.name || !parsed.config?.conditions?.rules) {
        notify('Invalid TradeForge strategy JSON schema.', 'danger');
        return;
      }
      saveStrategy({
        name: String(parsed.name).slice(0, 80),
        category: parsed.category || 'Custom',
        description: String(parsed.description || 'Imported from JSON'),
        status: 'draft',
        linkedWatchlistId: null,
        alertsEnabled: false,
        config: parsed.config,
        changeSummary: 'Imported from JSON file',
      });
    } catch {
      notify('Could not parse strategy JSON file.', 'danger');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="rounded-xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Strategy Library &amp; Versioned Custom Strategies
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Predefined templates are research starting points (no claim of guaranteed profitability).
            Every published update creates an immutable version.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" /> New Strategy
          </button>
        </div>
      </div>

      {/* Status Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-secondary border border-line w-fit">
        {(['all', 'active', 'paused', 'draft', 'archived'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-surface text-primary font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Strategy Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((s) => {
          const activeVer =
            s.versions.find((v) => v.versionNumber === s.activeVersion) ??
            s.versions[s.versions.length - 1];
          return (
            <div
              key={s.id}
              className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{s.name}</h3>
                    <div className="mt-0.5 text-[11.5px] text-ink-muted flex flex-wrap items-center gap-1.5">
                      <span>{s.category}</span>
                      <span>·</span>
                      <span className="font-mono">v{s.activeVersion}</span>
                      <span>·</span>
                      <span>{activeVer.config.universe.replace('_', ' ')}</span>
                      <span>·</span>
                      <span className="font-mono">{activeVer.config.timeframe}</span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold capitalize ${
                      s.status === 'active'
                        ? 'text-success'
                        : s.status === 'paused'
                          ? 'text-warning-ink'
                          : 'text-ink-muted'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>

                <p className="text-xs text-ink-muted leading-relaxed">{s.description}</p>

                <div className="rounded-lg bg-surface-secondary/55 border border-line p-3 space-y-1">
                  <div className="text-[11px] font-semibold text-ink-muted">
                    Rules ({activeVer.config.conditions.logic})
                  </div>
                  {activeVer.config.conditions.rules.map((r) => (
                    <div key={r.id} className="text-xs font-mono text-ink truncate">
                      • {formatRuleLabel(r)}
                    </div>
                  ))}
                  <div className="pt-1 text-[11px] text-ink-muted font-mono">
                    SL: {activeVer.config.stopLoss.method} ({activeVer.config.stopLoss.value}) ·
                    Target: {activeVer.config.target.method} ({activeVer.config.target.ratio}x)
                  </div>
                </div>
              </div>

              {/* Action Row */}
              <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRunSingleStrategy(s.id)}
                    className="h-8 px-2.5 rounded-lg bg-primary text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" /> Run
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditStrategy(s)}
                    className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => cloneStrategy(s.id)}
                    className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Clone
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryStrategyId(s.id)}
                    className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink flex items-center gap-1 cursor-pointer"
                  >
                    <History className="h-3 w-3" /> v{s.versions.length}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportJson(s)}
                    title="Export JSON"
                    className="h-8 w-8 rounded-lg border border-line hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {s.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => updateStrategyStatus(s.id, 'paused')}
                      title="Pause strategy"
                      className="h-8 w-8 rounded-lg border border-line hover:bg-surface-secondary text-warning-ink flex items-center justify-center cursor-pointer"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateStrategyStatus(s.id, 'active')}
                      title="Activate strategy"
                      className="h-8 w-8 rounded-lg border border-line hover:bg-success-soft text-success flex items-center justify-center cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {s.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => deleteDraftStrategy(s.id)}
                      title="Delete unused draft"
                      className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateStrategyStatus(s.id, 'archived')}
                      title="Archive strategy (preserves scan history)"
                      className="h-8 w-8 rounded-lg border border-line hover:bg-surface-secondary text-ink-muted flex items-center justify-center cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Immutable Version History & Rollback Modal */}
      {historyStrategy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="w-full max-w-2xl rounded-xl border border-line bg-surface shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Immutable Version History — {historyStrategy.name}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Rolling back appends a new version copied from the target snapshot without altering past scans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStrategyId(null)}
                className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="max-h-[65vh] overflow-y-auto divide-y divide-line">
              {[...historyStrategy.versions].reverse().map((v) => {
                const isCurrent = v.versionNumber === historyStrategy.activeVersion;
                return (
                  <div key={v.versionNumber} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-ink">
                          Version {v.versionNumber}
                        </span>
                        {isCurrent && (
                          <span className="ml-2 text-success font-medium">Current Active</span>
                        )}
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          {formatIST(v.createdAtUtc)} · {v.changeSummary}
                        </div>
                      </div>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => {
                            rollbackStrategyVersion(historyStrategy.id, v.versionNumber);
                          }}
                          className="h-8 px-3 rounded-lg border border-primary bg-primary-soft text-primary font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Rollback to v{v.versionNumber}
                        </button>
                      )}
                    </div>
                    <div className="rounded-md bg-surface-secondary/50 p-2.5 font-mono text-[11px] text-ink space-y-0.5">
                      {v.config.conditions.rules.map((r) => (
                        <div key={r.id}>• {formatRuleLabel(r)}</div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
