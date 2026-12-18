import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Menu,
  Monitor,
  Moon,
  Palette,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import { DARK_PALETTES } from '../data/darkPalettes';
import {
  DarkPaletteId,
  ExchangeId,
  Instrument,
  NavViewId,
  TechnicalSnapshot,
  ThemePreference,
} from '../types/tradeforge';
import { formatINR } from '../engine/risk';

interface TopBarProps {
  activeView: NavViewId;
  activePlannedLabel: string | null;
  selectedSymbol: string;
  instruments: Instrument[];
  snapshotsBySymbol: Record<string, TechnicalSnapshot>;
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  darkPalette: DarkPaletteId;
  activeExchange: ExchangeId;
  isSyncingLive: boolean;
  isStreamConnected: boolean;
  refreshIntervalSec: number;
  liveUpdatedCount: number;
  isScanning: boolean;
  onCycleTheme: () => void;
  onSelectDarkPalette: (palette: DarkPaletteId) => void;
  onSelectExchange: (exchange: ExchangeId) => void;
  onSyncLiveNow: () => void;
  onAddLiveSymbol: (symbol: string) => Promise<string | null>;
  onSelectStock: (symbol: string) => void;
  onRunScanner: () => void;
  onOpenMobileMenu: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  backLabel?: string;
  forwardLabel?: string;
  onGoBack: () => void;
  onGoForward: () => void;
}

const VIEW_BREADCRUMBS: Record<NavViewId, [string, string]> = {
  dashboard: ['Overview', 'Dashboard'],
  'market-overview': ['Overview', 'Market Overview'],
  screener: ['Research', 'Stock Screener'],
  'chartink-screener': ['Research', 'Chartink Screener'],
  'index-rebalance': ['Research', 'Nifty 50/100/200/500 Changes'],
  'stock-research': ['Research', 'Stock Research'],
  'chart-studio': ['Research', 'Chart Studio'],
  seasonality: ['Research', 'Seasonality Monthly'],
  'strategy-playbook': ['Strategies', 'Strategy Playbook & Guide'],
  'strategy-library': ['Strategies', 'Strategy Library'],
  'strategy-builder': ['Strategies', 'Visual Strategy Builder'],
  'strategy-scanner': ['Strategies', 'Strategy Scanner'],
  backtesting: ['Strategies', 'Historical Backtesting'],
  watchlists: ['Opportunities', 'Smart Watchlists'],
  'trade-planner': ['Opportunities', 'Trade Planner'],
  'paper-trades': ['Opportunities', 'Paper Trade Tracker'],
  alerts: ['Monitoring', 'Alerts & Channels'],
  journal: ['Monitoring', 'Research Journal'],
  'reports-fno': ['Monitoring', 'Reports & F&O Research'],
  documents: ['Administration', 'Documents & PDF Pack'],
  'data-sources': ['Administration', 'Market Data Sources'],
  settings: ['Administration', 'Application Settings'],
  'planned-roadmap': ['Roadmap', 'Planned Module'],
};

export function TopBar({
  activeView,
  activePlannedLabel,
  selectedSymbol,
  instruments,
  snapshotsBySymbol,
  theme,
  resolvedTheme,
  darkPalette,
  activeExchange,
  isSyncingLive,
  isStreamConnected,
  refreshIntervalSec,
  liveUpdatedCount,
  isScanning,
  onCycleTheme,
  onSelectDarkPalette,
  onSelectExchange,
  onSyncLiveNow,
  onAddLiveSymbol,
  onSelectStock,
  onRunScanner,
  onOpenMobileMenu,
  canGoBack,
  canGoForward,
  backLabel,
  forwardLabel,
  onGoBack,
  onGoForward,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fetchingCustom, setFetchingCustom] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        setPaletteOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
      if (paletteRef.current && !paletteRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const cleanedQuerySymbol = query.trim().toUpperCase().replace(/[^A-Z0-9&-]/g, '');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instruments.slice(0, 7);
    return instruments
      .filter(
        (i) =>
          i.symbol.toLowerCase().includes(q) ||
          i.companyName.toLowerCase().includes(q) ||
          i.sector.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [query, instruments]);

  const exactMatchExists = useMemo(
    () => Boolean(cleanedQuerySymbol && instruments.some((i) => i.symbol === cleanedQuerySymbol)),
    [cleanedQuerySymbol, instruments]
  );

  const handleFetchDirectSymbol = async () => {
    if (!cleanedQuerySymbol || fetchingCustom) return;
    setFetchingCustom(true);
    const added = await onAddLiveSymbol(cleanedQuerySymbol);
    setFetchingCustom(false);
    if (added) {
      onSelectStock(added);
      setQuery('');
      setOpen(false);
    }
  };

  const [section, page] = VIEW_BREADCRUMBS[activeView];
  const displayPage =
    activeView === 'stock-research'
      ? `${page} · ${selectedSymbol}`
      : activeView === 'planned-roadmap' && activePlannedLabel
        ? activePlannedLabel
        : page;

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const activePaletteMeta =
    DARK_PALETTES.find((p) => p.id === darkPalette) ?? DARK_PALETTES[0];

  return (
    <header className="sticky top-0 z-30 h-15 bg-surface border-b border-line px-4 lg:px-6 flex items-center justify-between gap-3">
      {/* Left: Mobile menu + Back/Forward + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink hover:bg-surface-secondary shrink-0 cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label="Page history navigation">
          <button
            type="button"
            onClick={onGoBack}
            disabled={!canGoBack}
            title={backLabel ? `Back to ${backLabel} (Alt+←)` : 'No previous page'}
            aria-label={backLabel ? `Back to ${backLabel}` : 'Back'}
            className="h-8 px-2 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <button
            type="button"
            onClick={onGoForward}
            disabled={!canGoForward}
            title={forwardLabel ? `Forward to ${forwardLabel} (Alt+→)` : 'No next page'}
            aria-label={forwardLabel ? `Forward to ${forwardLabel}` : 'Forward'}
            className="h-8 w-8 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-sm min-w-0 truncate">
          <span className="text-ink-muted hidden xl:inline whitespace-nowrap">{section}</span>
          <span className="text-ink-muted/60 hidden xl:inline">/</span>
          <h1 className="font-semibold text-ink truncate">{displayPage}</h1>
        </div>
      </div>

      {/* Center: Instant NSE/BSE Stock Search + On-Demand Live Lookup */}
      <div ref={containerRef} className="relative flex-1 max-w-md hidden md:block">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results.length === 0 && cleanedQuerySymbol.length >= 2) {
                void handleFetchDirectSymbol();
              }
            }}
            placeholder={`Search ${activeExchange} stock or fetch any ticker... (/)`}
            className="w-full h-9 rounded-lg bg-surface-secondary border border-line pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        {open && (
          <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-surface border border-line shadow-lg overflow-hidden z-50">
            <div className="px-3 py-2 text-[11px] font-medium text-ink-muted border-b border-line flex items-center justify-between">
              <span>{activeExchange} Universe ({instruments.length} stocks)</span>
              <span className={liveUpdatedCount > 0 ? 'text-success font-semibold' : ''}>
                {liveUpdatedCount > 0 ? `Live ${activeExchange}` : 'Syncing / Demo'}
              </span>
            </div>
            {results.length === 0 ? (
              <div className="p-3 space-y-2 text-center">
                <div className="text-xs text-ink-muted">
                  &ldquo;{query}&rdquo; is not in the loaded list yet.
                </div>
                {cleanedQuerySymbol.length >= 2 && (
                  <button
                    type="button"
                    disabled={fetchingCustom}
                    onClick={() => void handleFetchDirectSymbol()}
                    className="w-full h-9 rounded-lg bg-primary text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>
                      {fetchingCustom
                        ? `Fetching ${cleanedQuerySymbol} from ${activeExchange}...`
                        : `Fetch Live ${cleanedQuerySymbol} (${activeExchange})`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <ul className="max-h-72 overflow-y-auto divide-y divide-line">
                {results.map((inst) => {
                  const snap = snapshotsBySymbol[inst.symbol];
                  const isUp = (snap?.changePct ?? 0) >= 0;
                  return (
                    <li key={inst.symbol}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStock(inst.symbol);
                          setQuery('');
                          setOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-secondary transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-ink">{inst.symbol}</span>
                            <span className="text-[11px] font-mono text-ink-muted">
                              {inst.exchange}
                            </span>
                            <span className="text-xs text-ink-muted truncate">{inst.sector}</span>
                          </div>
                          <div className="text-xs text-ink-muted truncate">{inst.companyName}</div>
                        </div>
                        {snap && (
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-sm font-medium text-ink">{formatINR(snap.close)}</div>
                            <div
                              className={`text-xs ${isUp ? 'text-success' : 'text-danger-ink'}`}
                            >
                              {isUp ? '+' : ''}
                              {snap.changePct.toFixed(2)}%
                            </div>
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
                {cleanedQuerySymbol.length >= 2 && !exactMatchExists && (
                  <li className="p-2 bg-surface-secondary/40">
                    <button
                      type="button"
                      disabled={fetchingCustom}
                      onClick={() => void handleFetchDirectSymbol()}
                      className="w-full h-8 rounded-lg border border-primary/40 bg-primary-soft/60 text-primary text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-primary-soft cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>
                        {fetchingCustom
                          ? `Loading ${cleanedQuerySymbol}...`
                          : `Fetch Live ${cleanedQuerySymbol} from ${activeExchange}`}
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Right: NSE/BSE Exchange Switcher + Live Sync + Dark Palette + Theme + Run Scanner */}
      <div className="flex items-center gap-2 shrink-0">
        {/* NSE / BSE Switcher */}
        <div
          role="group"
          aria-label="Select Indian stock exchange feed"
          className="inline-flex h-9 rounded-lg border border-line bg-surface-secondary p-0.5 text-xs font-semibold"
        >
          {(['NSE', 'BSE'] as ExchangeId[]).map((ex) => {
            const active = activeExchange === ex;
            return (
              <button
                key={ex}
                type="button"
                onClick={() => onSelectExchange(ex)}
                className={`px-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {ex}
              </button>
            );
          })}
        </div>

        {/* Instant Live Tick Sync + Stream Status */}
        <button
          type="button"
          onClick={onSyncLiveNow}
          disabled={isSyncingLive}
          title={
            isStreamConnected
              ? `Live ${activeExchange} stream active (every ${refreshIntervalSec}s) — click for instant tick`
              : `Sync live ${activeExchange} ticks now`
          }
          aria-label={`Sync live ${activeExchange} ticks`}
          className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink disabled:opacity-60 flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
        >
          {isStreamConnected && !isSyncingLive ? (
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
            </span>
          ) : (
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncingLive ? 'animate-spin text-primary' : 'text-success'}`}
            />
          )}
          <span className="hidden xl:inline font-mono tabular-nums">
            {isSyncingLive
              ? 'Syncing'
              : isStreamConnected
                ? `Live ${refreshIntervalSec}s`
                : 'Refresh'}
          </span>
        </button>

        {/* Dark Color Theme Popover */}
        <div ref={paletteRef} className="relative">
          <button
            type="button"
            onClick={() => setPaletteOpen((o) => !o)}
            title={`Dark Color Theme: ${activePaletteMeta.name}`}
            aria-label="Choose dark mode color theme"
            className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              paletteOpen
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink'
            }`}
          >
            <Palette className="h-4 w-4 shrink-0" />
            <span
              className="h-3 w-3 rounded-sm border border-line shrink-0"
              style={{ backgroundColor: activePaletteMeta.previewPrimary }}
              aria-hidden="true"
            />
          </button>

          {paletteOpen && (
            <div className="absolute right-0 mt-1.5 w-72 rounded-xl bg-surface border border-line shadow-lg p-3 space-y-2 z-50">
              <div className="flex items-center justify-between text-xs pb-1 border-b border-line">
                <span className="font-semibold text-ink">Dark Color Theme</span>
                <span className="text-[11px] text-ink-muted">
                  {resolvedTheme === 'dark' ? 'Active' : 'Switches to Dark'}
                </span>
              </div>
              <div className="space-y-1.5">
                {DARK_PALETTES.map((pal) => {
                  const selected = darkPalette === pal.id && resolvedTheme === 'dark';
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => {
                        onSelectDarkPalette(pal.id);
                        setPaletteOpen(false);
                      }}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer space-y-1.5 ${
                        selected
                          ? 'border-primary bg-primary-soft/60'
                          : 'border-line bg-surface-secondary/35 hover:border-primary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink truncate">{pal.name}</span>
                        {selected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                      </div>
                      <div className="flex items-center gap-1">
                        {pal.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="h-2.5 flex-1 rounded-xs border border-black/10"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCycleTheme}
          title={`Mode: ${theme} (click to switch Light / Dark / System)`}
          className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink-muted hover:text-ink flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
        >
          <ThemeIcon className="h-4 w-4" />
          <span className="hidden sm:inline capitalize">{theme}</span>
        </button>

        <button
          type="button"
          onClick={onRunScanner}
          disabled={isScanning}
          className="h-9 px-4 rounded-lg bg-primary text-white hover:opacity-95 disabled:opacity-60 flex items-center gap-2 text-xs font-semibold transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{isScanning ? 'Scanning...' : 'Run Scanner'}</span>
        </button>
      </div>
    </header>
  );
}
