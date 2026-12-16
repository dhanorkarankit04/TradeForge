import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Edit3,
  LineChart,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { JournalCategory, JournalEntry } from '../types/tradeforge';

const CATEGORIES: JournalCategory[] = [
  'Pre-Trade Thesis',
  'Post-Trade Review',
  'Market Regime',
  'Mistake / Lesson',
  'Weekly Review',
];

interface ResearchJournalViewProps {
  store: TradeForgeStore;
  onInspectChart: (symbol: string) => void;
}

export function ResearchJournalView({ store, onInspectChart }: ResearchJournalViewProps) {
  const {
    instruments,
    tradePlans,
    paperTrades,
    journalEntries,
    saveJournalEntry,
    deleteJournalEntry,
    notify,
  } = store;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | JournalCategory>('All');
  const [editorOpen, setEditorOpen] = useState(false);

  // Editor state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [symbol, setSymbol] = useState('MARKET');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<JournalCategory>('Pre-Trade Thesis');
  const [bias, setBias] = useState<'Bullish' | 'Bearish' | 'Neutral'>('Bullish');
  const [disciplineScore, setDisciplineScore] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [tagsText, setTagsText] = useState('Breakout, Nifty 500');
  const [body, setBody] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState<string>('');
  const [linkedPaperTradeId, setLinkedPaperTradeId] = useState<string>('');

  const resetEditor = () => {
    setEditingId(undefined);
    setSymbol('MARKET');
    setTitle('');
    setCategory('Pre-Trade Thesis');
    setBias('Bullish');
    setDisciplineScore(4);
    setTagsText('');
    setBody('');
    setLinkedPlanId('');
    setLinkedPaperTradeId('');
  };

  const openForEdit = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setSymbol(entry.symbol);
    setTitle(entry.title);
    setCategory(entry.category);
    setBias(entry.bias);
    setDisciplineScore(entry.disciplineScore);
    setTagsText(entry.tags.join(', '));
    setBody(entry.body);
    setLinkedPlanId(entry.linkedPlanId ?? '');
    setLinkedPaperTradeId(entry.linkedPaperTradeId ?? '');
    setEditorOpen(true);
  };

  const handleSave = () => {
    if (!title.trim() || !body.trim()) {
      notify('Enter both a title and research notes before saving.', 'warning');
      return;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);

    saveJournalEntry({
      id: editingId,
      symbol,
      title: title.trim(),
      category,
      bias,
      disciplineScore,
      tags,
      body: body.trim(),
      linkedPlanId: linkedPlanId || null,
      linkedPaperTradeId: linkedPaperTradeId || null,
    });
    resetEditor();
    setEditorOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return journalEntries.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.symbol.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [journalEntries, categoryFilter, search]);

  const avgDiscipline = useMemo(() => {
    if (journalEntries.length === 0) return 0;
    return (
      journalEntries.reduce((a, e) => a + e.disciplineScore, 0) / journalEntries.length
    );
  }, [journalEntries]);

  const handleExportMarkdown = () => {
    const md = journalEntries
      .map(
        (e) =>
          `## ${e.title}\n- **Symbol:** ${e.symbol} | **Category:** ${e.category} | **Bias:** ${e.bias} | **Discipline:** ${e.disciplineScore}/5\n- **Date (IST):** ${formatIST(e.createdAtUtc)}\n- **Tags:** ${e.tags.join(', ') || 'None'}\n\n${e.body}\n`
      )
      .join('\n---\n\n');
    const blob = new Blob([`# TradeForge Research Journal\n\n${md}`], {
      type: 'text/markdown;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-journal-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Metrics */}
      <section className="rounded-xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-primary" />
            <span>Personal Research Journal &amp; Post-Trade Reviews</span>
          </h2>
          <p className="text-xs text-ink-muted mt-0.5 font-mono tabular-nums">
            {journalEntries.length} total entries · Avg Process Discipline {avgDiscipline.toFixed(1)}/5 · Stored locally in browser
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={journalEntries.length === 0}
            className="h-9 px-3 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink hover:text-primary flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" /> Export Markdown
          </button>
          <button
            type="button"
            onClick={() => {
              resetEditor();
              setEditorOpen((v) => !v);
            }}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" /> New Journal Entry
          </button>
        </div>
      </section>

      {/* Journal Entry Editor */}
      {editorOpen && (
        <section className="rounded-xl border border-primary/50 bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">
              {editingId ? 'Edit Journal Entry' : 'Write New Research Journal Entry'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                resetEditor();
              }}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Scope / NSE Symbol</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
              >
                <option value="MARKET">MARKET (Broad Nifty / Macro)</option>
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol} — {i.sector}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Entry Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as JournalCategory)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Directional Bias</label>
              <select
                value={bias}
                onChange={(e) => setBias(e.target.value as 'Bullish' | 'Bearish' | 'Neutral')}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="Bullish">Bullish</option>
                <option value="Neutral">Neutral</option>
                <option value="Bearish">Bearish</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                Process Discipline Score (1–5)
              </label>
              <select
                value={disciplineScore}
                onChange={(e) => setDisciplineScore(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono text-ink"
              >
                <option value={5}>5 / 5 — Textbook Plan Adherence</option>
                <option value={4}>4 / 5 — High Discipline</option>
                <option value={3}>3 / 5 — Minor Deviation</option>
                <option value={2}>2 / 5 — Impulsive / Early Entry</option>
                <option value={1}>1 / 5 — Rule Violation</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Entry Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., ICICIBANK EMA 20 pullback review — why patience improved R:R"
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Breakout, Banking, Earnings"
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                Link Saved Trade Plan (Optional)
              </label>
              <select
                value={linkedPlanId}
                onChange={(e) => setLinkedPlanId(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="">None</option>
                {tradePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.symbol} · {p.strategyName} ({p.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">
                Link Paper Trade (Optional)
              </label>
              <select
                value={linkedPaperTradeId}
                onChange={(e) => setLinkedPaperTradeId(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="">None</option>
                {paperTrades.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.symbol} · {pt.status} ({pt.strategyName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">
              Thesis, Observations &amp; Lessons Learned
            </label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Document technical confluence, invalidation rules, emotional state, or post-trade execution takeaways..."
              className="w-full rounded-lg bg-surface-secondary border border-line p-3 text-xs text-ink leading-relaxed focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              className="h-9 px-5 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              {editingId ? 'Update Journal Entry' : 'Save Journal Entry'}
            </button>
          </div>
        </section>
      )}

      {/* Search & Category Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol, thesis text, or tags..."
            className="w-full h-9 rounded-lg bg-surface border border-line pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
          />
        </div>

        <div className="inline-flex flex-wrap rounded-lg bg-surface border border-line p-1 gap-1 text-xs">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Journal Feed */}
      <section className="space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-10 text-center text-xs text-ink-muted">
            No research journal entries match your current filter.
          </div>
        ) : (
          filtered.map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-line bg-surface p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    {entry.symbol !== 'MARKET' ? (
                      <button
                        type="button"
                        onClick={() => onInspectChart(entry.symbol)}
                        className="font-bold text-primary hover:underline cursor-pointer"
                      >
                        {entry.symbol}
                      </button>
                    ) : (
                      <span className="font-bold text-primary">MARKET</span>
                    )}
                    <span>·</span>
                    <span className="font-medium text-ink">{entry.category}</span>
                    <span>·</span>
                    <span
                      className={
                        entry.bias === 'Bullish'
                          ? 'text-success font-medium'
                          : entry.bias === 'Bearish'
                            ? 'text-danger-ink font-medium'
                            : 'text-ink-muted'
                      }
                    >
                      {entry.bias}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      Discipline {entry.disciplineScore}/5
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{formatIST(entry.createdAtUtc)}</span>
                  </div>
                  <h3 className="text-sm font-bold text-ink">{entry.title}</h3>
                </div>

                <div className="flex items-center gap-1.5">
                  {entry.symbol !== 'MARKET' && (
                    <button
                      type="button"
                      onClick={() => onInspectChart(entry.symbol)}
                      title="Inspect Stock Chart"
                      className="h-8 w-8 rounded-lg border border-line bg-surface-secondary hover:text-primary text-ink flex items-center justify-center cursor-pointer"
                    >
                      <LineChart className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openForEdit(entry)}
                    title="Edit entry"
                    className="h-8 w-8 rounded-lg border border-line bg-surface-secondary hover:text-primary text-ink flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteJournalEntry(entry.id)}
                    aria-label="Delete journal entry"
                    className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">{entry.body}</p>

              {entry.tags.length > 0 && (
                <div className="pt-2 border-t border-line flex flex-wrap items-center gap-2 text-[11.5px] text-ink-muted">
                  <span>Tags:</span>
                  <span>{entry.tags.join(' · ')}</span>
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
