import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileDown,
  FileText,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { TradeForgeStore } from '../store/useTradeForgeStore';

interface DocSummaryItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  pdfFilename: string;
  sourceLabel: string;
  sizeBytes: number;
  lineCount: number;
  wordCount: number;
  headings: string[];
}

interface DocDetailPayload {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  pdfFilename: string;
  sourceLabel: string;
  content: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/**
 * Safe structured Markdown viewer rendered purely with React elements (no raw HTML injection).
 */
function SafeMarkdownPreview({ markdown }: { markdown: string }) {
  const blocks = useMemo(() => {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const out: Array<
      | { type: 'heading'; level: number; text: string }
      | { type: 'code'; lang: string; text: string }
      | { type: 'table'; header: string[]; rows: string[][] }
      | { type: 'list'; items: string[] }
      | { type: 'quote'; text: string }
      | { type: 'para'; text: string }
    > = [];

    let i = 0;
    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        i++;
        continue;
      }

      if (trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        out.push({ type: 'code', lang, text: codeLines.join('\n') });
        continue;
      }

      const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (hMatch) {
        out.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2].trim() });
        i++;
        continue;
      }

      if (
        trimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        const parseRow = (l: string) =>
          l
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const header = parseRow(lines[i]);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        out.push({ type: 'table', header, rows });
        continue;
      }

      if (trimmed.startsWith('>')) {
        const q: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          q.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        out.push({ type: 'quote', text: q.join(' ') });
        continue;
      }

      if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (
          i < lines.length &&
          (/^[-*+]\s+/.test(lines[i].trim()) || /^\d+\.\s+/.test(lines[i].trim()))
        ) {
          items.push(lines[i].trim().replace(/^([-*+]|\d+\.)\s+/, ''));
          i++;
        }
        out.push({ type: 'list', items });
        continue;
      }

      if (/^[-*_]{3,}$/.test(trimmed)) {
        i++;
        continue;
      }

      const p: string[] = [trimmed];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !lines[i].trim().startsWith('#') &&
        !lines[i].trim().startsWith('```') &&
        !lines[i].trim().startsWith('>') &&
        !/^([-*+]|\d+\.)\s+/.test(lines[i].trim())
      ) {
        p.push(lines[i].trim());
        i++;
      }
      out.push({ type: 'para', text: p.join(' ') });
    }
    return out;
  }, [markdown]);

  return (
    <div className="space-y-3.5 text-sm leading-relaxed text-ink">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2 key={idx} className="text-lg font-bold text-ink border-b border-line pb-1.5 pt-2">
                {block.text}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3 key={idx} className="text-base font-semibold text-ink pt-2">
                {block.text}
              </h3>
            );
          }
          return (
            <h4 key={idx} className="text-sm font-semibold text-primary pt-1">
              {block.text}
            </h4>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="rounded-lg border border-line bg-surface-secondary/70 p-3 text-xs font-mono text-ink overflow-x-auto leading-relaxed"
            >
              <code>{block.text}</code>
            </pre>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-surface-secondary text-ink font-semibold">
                  <tr>
                    {block.header.map((h, ci) => (
                      <th key={ci} className="px-3 py-2 border-b border-line">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {block.rows.map((r, ri) => (
                    <tr key={ri} className="hover:bg-surface-secondary/35">
                      {r.map((cell, ci) => (
                        <td key={ci} className="px-3 py-2 text-ink-muted">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="border-l-3 border-primary bg-surface-secondary/45 px-3.5 py-2 text-xs italic text-ink-muted rounded-r-lg"
            >
              {block.text}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1 text-xs text-ink-muted">
              {block.items.map((item, li) => (
                <li key={li}>{item}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="text-xs text-ink-muted leading-relaxed">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

export function DocumentsPdfView({ store }: { store: TradeForgeStore }) {
  const { notify } = store;

  const [docs, setDocs] = useState<DocSummaryItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<DocDetailPayload | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    fetch('/api/docs')
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (Array.isArray(d.documents)) {
          setDocs(d.documents);
          setListError(null);
        } else {
          setListError(d.error || 'Could not load documentation catalog.');
        }
      })
      .catch(() => {
        if (active) setListError('Network error while loading documentation catalog.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    docs.forEach((d) => set.add(d.category));
    return Array.from(set);
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.headings.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [docs, category, search]);

  const triggerBlobDownload = async (url: string, filename: string) => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error('Download failed');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleDownloadAllPdf = async () => {
    if (downloadingAll) return;
    setDownloadingAll(true);
    try {
      await triggerBlobDownload(
        '/api/docs/all/pdf',
        'TradeForge-Complete-Documentation-Pack.pdf'
      );
      notify('Downloaded Complete TradeForge Documentation Pack (PDF).', 'success');
    } catch {
      notify('Unable to generate combined PDF pack right now.', 'danger');
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadSinglePdf = async (docItem: {
    id: string;
    title: string;
    pdfFilename: string;
  }) => {
    if (downloadingId) return;
    setDownloadingId(docItem.id);
    try {
      await triggerBlobDownload(
        `/api/docs/${encodeURIComponent(docItem.id)}/pdf`,
        docItem.pdfFilename
      );
      notify(`Downloaded ${docItem.pdfFilename}`, 'success');
    } catch {
      notify(`Unable to generate PDF for ${docItem.title}.`, 'danger');
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePreviewDoc = async (docItem: DocSummaryItem) => {
    setLoadingPreviewId(docItem.id);
    try {
      const res = await fetch(`/api/docs/${encodeURIComponent(docItem.id)}`);
      const data = await res.json();
      if (!res.ok || !data?.content) {
        notify(data?.error || 'Could not load document preview.', 'danger');
        return;
      }
      setPreviewDoc(data as DocDetailPayload);
    } catch {
      notify('Network error while loading document preview.', 'danger');
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const totalWords = useMemo(() => docs.reduce((acc, d) => acc + d.wordCount, 0), [docs]);

  return (
    <div className="space-y-6">
      {/* Header Banner + Combined Master PDF Download */}
      <section className="rounded-xl border border-primary/40 bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <BookOpen className="h-4 w-4" />
            <span>TradeForge Technical Documentation &amp; PDF Center</span>
          </div>
          <h2 className="text-lg font-bold text-ink">
            All Architecture, Quant Engine &amp; Blueprint Documents
          </h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Download the complete compiled PDF volume ({docs.length} documents · ~
            {totalWords.toLocaleString('en-IN')} words with cover page, table of contents, tables,
            and code blocks) or export any individual specification as a standalone PDF.
          </p>
        </div>

        <button
          type="button"
          disabled={downloadingAll || docs.length === 0}
          onClick={() => void handleDownloadAllPdf()}
          className="h-10 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer shrink-0"
        >
          {downloadingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileDown className="h-4 w-4" />
          )}
          <span>
            {downloadingAll
              ? 'Generating Master PDF...'
              : `Download All ${docs.length || 10} Docs (1 PDF)`}
          </span>
        </button>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'border-primary bg-primary-soft text-primary font-semibold'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter documents or topics..."
            className="w-full h-8 rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
          />
        </div>
      </section>

      {/* Inline Document Reader Drawer/Panel when viewing a document */}
      {previewDoc && (
        <section className="rounded-xl border border-primary/50 bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line bg-surface-secondary/50 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-primary">
                <span>{previewDoc.category}</span>
                <span>·</span>
                <span className="font-mono text-ink-muted">{previewDoc.sourceLabel}</span>
              </div>
              <h3 className="text-sm font-bold text-ink truncate mt-0.5">{previewDoc.title}</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={downloadingId === previewDoc.id}
                onClick={() => void handleDownloadSinglePdf(previewDoc)}
                className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {downloadingId === previewDoc.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="p-5 max-h-[560px] overflow-y-auto">
            <SafeMarkdownPreview markdown={previewDoc.content} />
          </div>
        </section>
      )}

      {/* Document Cards Grid */}
      {loadingList ? (
        <div className="rounded-xl border border-line bg-surface p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading TradeForge documentation catalog...</span>
        </div>
      ) : listError ? (
        <div className="rounded-xl border border-danger bg-surface p-6 text-xs text-danger-ink">
          {listError}
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((docItem, idx) => {
            const isDownloading = downloadingId === docItem.id;
            const isPreviewing = loadingPreviewId === docItem.id;
            const isOpen = previewDoc?.id === docItem.id;

            return (
              <div
                key={docItem.id}
                className={`rounded-xl border bg-surface p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isOpen ? 'border-primary bg-primary-soft/15' : 'border-line hover:border-primary/50'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-7 w-7 rounded-lg bg-primary-soft text-primary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-primary">
                          {docItem.category}
                        </div>
                        <h3 className="text-sm font-semibold text-ink truncate">
                          {docItem.title}
                        </h3>
                      </div>
                    </div>
                    <FileText className="h-4 w-4 text-ink-muted shrink-0 mt-1" />
                  </div>

                  <p className="text-xs text-ink-muted leading-relaxed">{docItem.subtitle}</p>

                  {docItem.headings.length > 0 && (
                    <div className="rounded-lg bg-surface-secondary/50 border border-line/70 px-3 py-2 space-y-1">
                      <div className="text-[10.5px] font-semibold text-ink-muted uppercase tracking-wide">
                        Key Sections
                      </div>
                      <ul className="space-y-0.5 text-[11.5px] text-ink-muted">
                        {docItem.headings.slice(0, 4).map((h, hi) => (
                          <li key={hi} className="truncate flex items-center gap-1.5">
                            <CheckCircle2 className="h-3 w-3 text-success shrink-0" />
                            <span className="truncate">{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-mono tabular-nums text-ink-muted">
                    {docItem.wordCount.toLocaleString('en-IN')} words ·{' '}
                    {formatFileSize(docItem.sizeBytes)}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPreviewing}
                      onClick={() => void handlePreviewDoc(docItem)}
                      className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isPreviewing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>View</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(downloadingId)}
                      onClick={() => void handleDownloadSinglePdf(docItem)}
                      className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
