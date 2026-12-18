import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AlertsView } from './components/AlertsView';
import { BacktestingView } from './components/BacktestingView';
import { ChartinkScreenerView } from './components/ChartinkScreenerView';
import { ChartStudioView } from './components/ChartStudioView';
import { DashboardView } from './components/DashboardView';
import {
  DataSourcesView,
  PlannedRoadmapView,
  SettingsView,
} from './components/DataSourcesAndSettingsView';
import { DocumentsPdfView } from './components/DocumentsPdfView';
import { IndexRebalanceView } from './components/IndexRebalanceView';
import { LicenseGate } from './components/LicenseGate';
import { PaperTradesView } from './components/PaperTradesView';
import { ReportsAndFnOView } from './components/ReportsAndFnOView';
import { ResearchJournalView } from './components/ResearchJournalView';
import { ScreenerView } from './components/ScreenerView';
import { SeasonalityView } from './components/SeasonalityView';
import { Sidebar } from './components/Sidebar';
import { StockResearchView } from './components/StockResearchView';
import { StrategyBuilderView } from './components/StrategyBuilderView';
import { StrategyLibraryView } from './components/StrategyLibraryView';
import { StrategyPlaybookView } from './components/StrategyPlaybookView';
import { StrategyScannerView } from './components/StrategyScannerView';
import { TopBar } from './components/TopBar';
import { TradePlannerView } from './components/TradePlannerView';
import { WatchlistsView } from './components/WatchlistsView';
import { loadPageState, savePageState } from './engine/pageState';
import { useTradeForgeStore } from './store/useTradeForgeStore';
import {
  NavViewId,
  Strategy,
  StrategyRule,
  ThemePreference,
  Timeframe,
  UniverseId,
} from './types/tradeforge';

interface NavHistoryEntry {
  view: NavViewId;
  selectedSymbol: string;
  studioSymbol: string;
  studioTimeframe?: Timeframe;
  screenerSector?: string;
  plannedLabel: string | null;
  plannerContext: { symbol?: string; strategyName?: string };
}

const VIEW_LABELS: Record<NavViewId, string> = {
  dashboard: 'Dashboard',
  'market-overview': 'Market Overview',
  screener: 'Stock Screener',
  'chartink-screener': 'Chartink Screener',
  'index-rebalance': 'Nifty Index Changes',
  'stock-research': 'Stock Research',
  'chart-studio': 'Chart Studio',
  seasonality: 'Seasonality',
  'strategy-playbook': 'Strategy Playbook',
  'strategy-library': 'Strategy Library',
  'strategy-builder': 'Strategy Builder',
  'strategy-scanner': 'Strategy Scanner',
  backtesting: 'Backtesting',
  watchlists: 'Watchlists',
  'trade-planner': 'Trade Planner',
  'paper-trades': 'Paper Trades',
  alerts: 'Alerts',
  journal: 'Journal',
  'reports-fno': 'Reports & F&O',
  documents: 'Documents',
  'data-sources': 'Data Sources',
  settings: 'Settings',
  'planned-roadmap': 'Roadmap',
};

function formatHistoryEntryLabel(entry?: NavHistoryEntry): string | undefined {
  if (!entry) return undefined;
  const base = VIEW_LABELS[entry.view] ?? entry.view;
  if (entry.view === 'stock-research') return `${base} · ${entry.selectedSymbol}`;
  if (entry.view === 'chart-studio') return `${base} · ${entry.studioSymbol}`;
  if (entry.view === 'trade-planner' && entry.plannerContext.symbol) {
    return `${base} · ${entry.plannerContext.symbol}`;
  }
  if (entry.view === 'planned-roadmap' && entry.plannedLabel) return entry.plannedLabel;
  return base;
}

const INITIAL_NAV_ENTRY: NavHistoryEntry = {
  view: 'dashboard',
  selectedSymbol: 'RELIANCE',
  studioSymbol: 'RELIANCE',
  studioTimeframe: undefined,
  screenerSector: undefined,
  plannedLabel: null,
  plannerContext: {},
};

export default function App() {
  const store = useTradeForgeStore();

  const [historyState, setHistoryState] = useState<{
    entries: NavHistoryEntry[];
    index: number;
  }>(() => {
    const defaultSym = store.workspaceDefaults.general.defaultSymbol || 'RELIANCE';
    const startView = store.workspaceDefaults.general.startupView || 'dashboard';
    const savedShell = loadPageState<{
      view: NavViewId;
      selectedSymbol: string;
      studioSymbol: string;
      studioTimeframe?: Timeframe;
    }>('app-shell', {
      view: startView,
      selectedSymbol: defaultSym,
      studioSymbol: defaultSym,
      studioTimeframe: undefined,
    });
    return {
      entries: [
        {
          ...INITIAL_NAV_ENTRY,
          view: savedShell.view || startView,
          selectedSymbol: savedShell.selectedSymbol || defaultSym,
          studioSymbol: savedShell.studioSymbol || defaultSym,
          studioTimeframe: savedShell.studioTimeframe,
        },
      ],
      index: 0,
    };
  });

  const currentEntry = historyState.entries[historyState.index] ?? INITIAL_NAV_ENTRY;
  const activeView = currentEntry.view;
  const activePlannedLabel = currentEntry.plannedLabel;
  const selectedSymbol = currentEntry.selectedSymbol;
  const studioSymbol = currentEntry.studioSymbol;
  const studioTimeframe = currentEntry.studioTimeframe;
  const screenerSector = currentEntry.screenerSector;
  const plannerContext = currentEntry.plannerContext;

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => loadPageState<{ sidebarCollapsed: boolean }>('app-shell', { sidebarCollapsed: false }).sidebarCollapsed
  );

  // Always remember last active view, symbols & sidebar collapse state
  useEffect(() => {
    savePageState('app-shell', {
      view: activeView === 'planned-roadmap' ? 'dashboard' : activeView,
      selectedSymbol,
      studioSymbol,
      studioTimeframe,
      sidebarCollapsed,
    });
  }, [activeView, selectedSymbol, studioSymbol, studioTimeframe, sidebarCollapsed]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingStrategy, setEditingStrategy] = useState<Strategy | null>(null);
  const [builderSeed, setBuilderSeed] = useState<{
    universe: UniverseId;
    logic: 'AND' | 'OR';
    rules: StrategyRule[];
  } | null>(null);

  const navigateTo = useCallback((patch: Partial<NavHistoryEntry>) => {
    setHistoryState((prev) => {
      const cur = prev.entries[prev.index] ?? INITIAL_NAV_ENTRY;
      const next: NavHistoryEntry = {
        ...cur,
        ...patch,
      };
      // Avoid pushing identical duplicate consecutive entries
      const same =
        cur.view === next.view &&
        cur.selectedSymbol === next.selectedSymbol &&
        cur.studioSymbol === next.studioSymbol &&
        cur.studioTimeframe === next.studioTimeframe &&
        cur.screenerSector === next.screenerSector &&
        cur.plannedLabel === next.plannedLabel &&
        cur.plannerContext.symbol === next.plannerContext.symbol &&
        cur.plannerContext.strategyName === next.plannerContext.strategyName;
      if (same) return prev;
      const trimmed = prev.entries.slice(0, prev.index + 1);
      const nextEntries = [...trimmed, next].slice(-50);
      return {
        entries: nextEntries,
        index: nextEntries.length - 1,
      };
    });
  }, []);

  const canGoBack = historyState.index > 0;
  const canGoForward = historyState.index < historyState.entries.length - 1;
  const backLabel = canGoBack
    ? formatHistoryEntryLabel(historyState.entries[historyState.index - 1])
    : undefined;
  const forwardLabel = canGoForward
    ? formatHistoryEntryLabel(historyState.entries[historyState.index + 1])
    : undefined;

  const goBack = useCallback(() => {
    setHistoryState((prev) =>
      prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev
    );
  }, []);

  const goForward = useCallback(() => {
    setHistoryState((prev) =>
      prev.index < prev.entries.length - 1 ? { ...prev, index: prev.index + 1 } : prev
    );
  }, []);

  // Support Alt + Left / Alt + Right keyboard shortcuts for instant Back / Forward
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goBack, goForward]);

  const cycleTheme = () => {
    const order: ThemePreference[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(store.theme) + 1) % order.length];
    store.setTheme(next);
  };

  const openStockResearch = (symbol: string) => {
    navigateTo({ view: 'stock-research', selectedSymbol: symbol, plannedLabel: null });
  };

  const openChartStudio = (symbol: string, tf?: Timeframe) => {
    navigateTo({
      view: 'chart-studio',
      studioSymbol: symbol,
      studioTimeframe: tf,
      plannedLabel: null,
    });
  };

  const openTradePlanner = (symbol: string, strategyName?: string) => {
    navigateTo({
      view: 'trade-planner',
      plannerContext: { symbol, strategyName },
      plannedLabel: null,
    });
  };

  const handleSelectView = (view: NavViewId, plannedLabel?: string) => {
    if (view === 'strategy-builder') {
      setEditingStrategy(null);
      setBuilderSeed(null);
    }
    navigateTo({ view, plannedLabel: plannedLabel ?? null });
  };

  return (
    <LicenseGate>
    <div className="min-h-screen flex bg-bg text-ink">
      <Sidebar
        activeView={activeView}
        activePlannedLabel={activePlannedLabel}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onSelectView={handleSelectView}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={activeView}
          activePlannedLabel={activePlannedLabel}
          selectedSymbol={selectedSymbol}
          instruments={store.instruments}
          snapshotsBySymbol={store.dailySnapshotsBySymbol}
          theme={store.theme}
          resolvedTheme={store.resolvedTheme}
          darkPalette={store.darkPalette}
          activeExchange={store.activeExchange}
          isSyncingLive={store.isSyncingLive}
          isStreamConnected={store.isStreamConnected}
          refreshIntervalSec={store.refreshIntervalSec}
          liveUpdatedCount={store.liveUpdatedCount}
          isScanning={store.isScanning}
          onCycleTheme={cycleTheme}
          onSelectDarkPalette={(pal) => store.setDarkPalette(pal, true)}
          onSelectExchange={store.setActiveExchange}
          onSyncLiveNow={() => void store.syncLiveTicksNow()}
          onAddLiveSymbol={(sym) => store.addLiveInstrument(sym)}
          onSelectStock={openStockResearch}
          onRunScanner={() => {
            store.executeScan();
            if (activeView !== 'dashboard' && activeView !== 'strategy-scanner') {
              navigateTo({ view: 'strategy-scanner', plannedLabel: null });
            }
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          backLabel={backLabel}
          forwardLabel={forwardLabel}
          onGoBack={goBack}
          onGoForward={goForward}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {(activeView === 'dashboard' || activeView === 'market-overview') && (
            <DashboardView
              store={store}
              mode={activeView}
              onNavigate={(v) => handleSelectView(v)}
              onSelectStock={openStockResearch}
              onFilterBySector={(sec) => {
                navigateTo({ view: 'screener', screenerSector: sec, plannedLabel: null });
              }}
              onPlanTradeForStock={(sym) => openTradePlanner(sym)}
              onOpenChartStudio={openChartStudio}
            />
          )}

          {activeView === 'stock-research' && (
            <StockResearchView
              store={store}
              symbol={selectedSymbol}
              onSelectStock={openStockResearch}
              onPlanTrade={(sym) => openTradePlanner(sym)}
              onOpenStudio={openChartStudio}
              onOpenSeasonality={() => navigateTo({ view: 'seasonality', plannedLabel: null })}
            />
          )}

          {activeView === 'chart-studio' && (
            <ChartStudioView
              store={store}
              initialSymbol={studioSymbol}
              initialTimeframe={studioTimeframe}
              onSelectStockResearch={openStockResearch}
              onPlanTrade={(sym) => openTradePlanner(sym)}
              onOpenSeasonality={() => navigateTo({ view: 'seasonality', plannedLabel: null })}
              onSymbolChange={(sym) => navigateTo({ view: 'chart-studio', studioSymbol: sym })}
            />
          )}

          {activeView === 'seasonality' && (
            <SeasonalityView
              store={store}
              onSelectStock={openStockResearch}
            />
          )}

          {activeView === 'screener' && (
            <ScreenerView
              store={store}
              initialSector={screenerSector}
              onSelectStock={openStockResearch}
              onPromoteToStrategy={(payload) => {
                setEditingStrategy(null);
                setBuilderSeed(payload);
                navigateTo({ view: 'strategy-builder', plannedLabel: null });
              }}
            />
          )}

          {activeView === 'chartink-screener' && (
            <ChartinkScreenerView
              store={store}
              onSelectStock={openStockResearch}
              onOpenChartStudio={openChartStudio}
              onPlanTrade={openTradePlanner}
            />
          )}

          {activeView === 'index-rebalance' && (
            <IndexRebalanceView
              store={store}
              onSelectStock={openStockResearch}
              onOpenChartStudio={openChartStudio}
            />
          )}

          {activeView === 'strategy-playbook' && <StrategyPlaybookView />}

          {activeView === 'strategy-library' && (
            <StrategyLibraryView
              store={store}
              onCreateNew={() => {
                setEditingStrategy(null);
                setBuilderSeed(null);
                navigateTo({ view: 'strategy-builder', plannedLabel: null });
              }}
              onEditStrategy={(strat) => {
                setEditingStrategy(strat);
                setBuilderSeed(null);
                navigateTo({ view: 'strategy-builder', plannedLabel: null });
              }}
              onRunSingleStrategy={(id) => {
                store.executeScan([id]);
                navigateTo({ view: 'strategy-scanner', plannedLabel: null });
              }}
            />
          )}

          {activeView === 'strategy-builder' && (
            <StrategyBuilderView
              key={editingStrategy?.id ?? (builderSeed ? 'from-screener' : 'new')}
              store={store}
              editingStrategy={editingStrategy}
              initialFromScreener={builderSeed}
              onSaved={() => {
                setEditingStrategy(null);
                setBuilderSeed(null);
                navigateTo({ view: 'strategy-library', plannedLabel: null });
              }}
              onSelectStock={openStockResearch}
            />
          )}

          {activeView === 'strategy-scanner' && (
            <StrategyScannerView
              store={store}
              onSelectStock={openStockResearch}
              onPlanTrade={openTradePlanner}
            />
          )}

          {activeView === 'backtesting' && (
            <BacktestingView store={store} onInspectChart={openStockResearch} />
          )}

          {activeView === 'watchlists' && (
            <WatchlistsView
              store={store}
              onSelectStock={openStockResearch}
              onPlanTrade={(sym) => openTradePlanner(sym)}
            />
          )}

          {activeView === 'trade-planner' && (
            <TradePlannerView
              store={store}
              initialSymbol={plannerContext.symbol}
              initialStrategyName={plannerContext.strategyName}
              onInspectChart={openStockResearch}
              onLaunchPaperTrade={() => navigateTo({ view: 'paper-trades', plannedLabel: null })}
            />
          )}

          {activeView === 'paper-trades' && (
            <PaperTradesView store={store} onInspectChart={openStockResearch} />
          )}

          {activeView === 'alerts' && (
            <AlertsView store={store} onInspectChart={openStockResearch} />
          )}

          {activeView === 'journal' && (
            <ResearchJournalView store={store} onInspectChart={openStockResearch} />
          )}

          {activeView === 'reports-fno' && (
            <ReportsAndFnOView store={store} onSelectStock={openStockResearch} />
          )}

          {activeView === 'documents' && <DocumentsPdfView store={store} />}

          {activeView === 'data-sources' && (
            <DataSourcesView store={store} onSelectStock={openStockResearch} />
          )}

          {activeView === 'settings' && <SettingsView store={store} />}

          {activeView === 'planned-roadmap' && (
            <PlannedRoadmapView selectedLabel={activePlannedLabel} />
          )}
        </main>
      </div>

      {/* Toast Notification Stack */}
      {store.toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
        >
          {store.toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 text-xs font-medium ${
                t.tone === 'success'
                  ? 'bg-surface border-success text-success'
                  : t.tone === 'danger'
                    ? 'bg-surface border-danger text-danger-ink'
                    : t.tone === 'warning'
                      ? 'bg-surface border-warning text-warning-ink'
                      : 'bg-surface border-primary text-ink'
              }`}
            >
              <span className="leading-relaxed">{t.message}</span>
              <button
                type="button"
                onClick={() => store.dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
    </LicenseGate>
  );
}
