import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTimeframeCandles,
  DEMO_BENCHMARK_INDICES,
  generateDemoDailyCandles,
  INITIAL_NSE_INSTRUMENTS,
} from '../data/nseInstruments';
import { computeTechnicalSnapshot } from '../engine/indicators';
import { DEFAULT_RISK_SETTINGS } from '../engine/risk';
import {
  computeStockScore,
  DEFAULT_SCORE_WEIGHTS,
  PREDEFINED_STRATEGIES,
  runStrategyScan,
} from '../engine/strategies';
import { runHistoricalBacktest } from '../engine/backtest';
import { getPreferredHistoryRange } from '../engine/userChartConfig';
import {
  buildBaselineIndexSnapshots,
  INITIAL_INDEX_CHANGE_HISTORY,
} from '../data/indexRebalance';
import { clearPageState, PAGE_STATE_STORAGE_KEY } from '../engine/pageState';
import {
  AlertChannelConfig,
  AlertLogItem,
  BacktestConfig,
  BacktestResult,
  BenchmarkIndex,
  ChartHistoryRange,
  compareHistoryRangeDepth,
  DarkPaletteId,
  DEFAULT_HISTORY_RANGE,
  ExchangeId,
  IndexChangeEvent,
  IndexConstituentItem,
  Instrument,
  JournalEntry,
  OHLCVCandle,
  PaperExitReason,
  PaperTrade,
  PriceAlert,
  RefreshIntervalSec,
  ResearchNote,
  RiskDefaults,
  ScanRun,
  ScoreBreakdown,
  ScoreWeights,
  ScreenerPreset,
  Strategy,
  StrategyConfig,
  TableDensity,
  TechnicalSnapshot,
  ThemePreference,
  Timeframe,
  TrackedNiftyIndexId,
  TradePlan,
  TradeSetupStatus,
  UniverseId,
  Watchlist,
  WorkspaceDefaults,
} from '../types/tradeforge';

interface LiveChartPayload {
  meta: {
    symbol: string;
    upstreamTicker: string;
    requestedExchange: ExchangeId;
    resolvedExchange: ExchangeId;
    companyName: string | null;
    currency: string;
    price: number;
    previousClose: number;
    change: number;
    changePct: number;
    fiftyTwoWeekHigh: number | null;
    fiftyTwoWeekLow: number | null;
    marketTimeUtc: string;
    fetchedAtUtc: string;
  };
  timeframe: Timeframe;
  range?: ChartHistoryRange;
  candles: OHLCVCandle[];
}

interface LiveTickItem {
  symbol: string;
  upstreamTicker: string;
  resolvedExchange: ExchangeId;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  change: number;
  changePct: number;
  volume: number;
  marketTimeSec: number;
  marketTimeUtc: string;
}

interface LiveTickSnapshotPayload {
  exchange: ExchangeId;
  fetchedAtUtc: string;
  latencyMs: number;
  indices: Array<{
    code: string;
    name: string;
    exchange: ExchangeId;
    value: number;
    change: number;
    changePct: number;
    marketTimeUtc: string;
  }>;
  ticks: Record<string, LiveTickItem>;
}

const STORAGE_KEYS = {
  theme: 'tradeforge_theme',
  darkPalette: 'tradeforge_dark_palette_v1',
  density: 'tradeforge_density',
  exchange: 'tradeforge_exchange_v1',
  autoRefresh: 'tradeforge_auto_refresh_v1',
  refreshInterval: 'tradeforge_refresh_interval_v1',
  strategies: 'tradeforge_strategies_v1',
  watchlists: 'tradeforge_watchlists_v1',
  tradePlans: 'tradeforge_trade_plans_v1',
  paperTrades: 'tradeforge_paper_trades_v1',
  alerts: 'tradeforge_alerts_v1',
  alertLogs: 'tradeforge_alert_logs_v1',
  alertChannels: 'tradeforge_alert_channels_v1',
  journal: 'tradeforge_journal_v1',
  backtests: 'tradeforge_backtests_v1',
  notes: 'tradeforge_notes_v1',
  presets: 'tradeforge_screener_presets_v1',
  scoreWeights: 'tradeforge_score_weights_v1',
  riskDefaults: 'tradeforge_risk_defaults_v1',
  scanRuns: 'tradeforge_scan_runs_v1',
  customCandles: 'tradeforge_custom_candles_v1',
  customInstruments: 'tradeforge_custom_instruments_v1',
  workspaceDefaults: 'tradeforge_workspace_defaults_v1',
  indexSnapshots: 'tradeforge_index_snapshots_v1',
  indexChanges: 'tradeforge_index_changes_v1',
  indexLastSync: 'tradeforge_index_last_sync_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

const DEFAULT_WATCHLISTS: Watchlist[] = [
  {
    id: 'wl-momentum-breakouts',
    name: 'Momentum Breakouts',
    description: 'Auto-populated by Swing Momentum Breakout scans.',
    isSmart: true,
    linkedStrategyIds: ['strat-swing-momentum-breakout'],
    expirationDays: 14,
    alertsEnabled: true,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-swing-opportunities',
    name: 'Swing Opportunities',
    description: 'Constructive pullbacks in primary uptrends.',
    isSmart: true,
    linkedStrategyIds: ['strat-ema-pullback'],
    expirationDays: 10,
    alertsEnabled: true,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-volume-breakouts',
    name: 'Volume Breakouts',
    description: 'Elevated relative volume with bullish trend alignment.',
    isSmart: true,
    linkedStrategyIds: ['strat-volume-breakout'],
    expirationDays: 7,
    alertsEnabled: true,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-confirmed-breakouts',
    name: 'Confirmed Breakouts',
    description: 'Stocks near 52-week highs with confirmed trend strength.',
    isSmart: true,
    linkedStrategyIds: ['strat-52w-high-momentum'],
    expirationDays: 14,
    alertsEnabled: true,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-bullish-reversals',
    name: 'Bullish Reversals',
    description: 'Oversold mean-reversion setups turning constructive.',
    isSmart: true,
    linkedStrategyIds: ['strat-rsi-reversal'],
    expirationDays: 10,
    alertsEnabled: false,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-pattern-forming',
    name: 'Pattern Forming',
    description: 'Volatility squeezes and consolidation ranges.',
    isSmart: true,
    linkedStrategyIds: ['strat-bollinger-squeeze'],
    expirationDays: 14,
    alertsEnabled: false,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-fundamental-opps',
    name: 'Fundamental Opportunities',
    description: 'Low-debt, high-ROCE businesses aligned with trend.',
    isSmart: true,
    linkedStrategyIds: ['strat-low-debt-high-roce'],
    expirationDays: 30,
    alertsEnabled: false,
    items: [],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-high-score',
    name: 'High Technical Score',
    description: 'Top rule-alignment setups tracked manually or via trend scans.',
    isSmart: true,
    linkedStrategyIds: ['strat-golden-cross'],
    expirationDays: null,
    alertsEnabled: false,
    items: [
      {
        symbol: 'RELIANCE',
        addedAtUtc: '2026-12-08T09:30:00.000Z',
        source: 'manual',
        isPinned: true,
        status: 'Active',
        notes: 'Monitoring daily breakout above consolidation ceiling.',
        tags: ['Nifty 50', 'Breakout'],
      },
    ],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'wl-personal',
    name: 'Personal Watchlist',
    description: 'Hand-picked NSE candidates under active manual review.',
    isSmart: false,
    linkedStrategyIds: [],
    expirationDays: null,
    alertsEnabled: false,
    items: [
      {
        symbol: 'ICICIBANK',
        addedAtUtc: '2026-12-07T09:00:00.000Z',
        source: 'manual',
        isPinned: true,
        status: 'Active',
        notes: 'Leading private bank relative strength.',
        tags: ['Banking', 'Core'],
      },
      {
        symbol: 'TCS',
        addedAtUtc: '2026-12-07T09:15:00.000Z',
        source: 'manual',
        isPinned: false,
        status: 'Active',
        notes: 'Watching EMA 20 pullback stabilization.',
        tags: ['IT', 'Pullback'],
      },
    ],
    updatedAtUtc: '2026-12-08T10:00:00.000Z',
  },
];

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

const VALID_DARK_PALETTES: DarkPaletteId[] = [
  'pastel-green',
  'midnight-lavender',
  'obsidian-amber',
  'nordic-ocean',
  'graphite-rose',
];

const DEFAULT_ALERT_CHANNELS: AlertChannelConfig = {
  inAppEnabled: true,
  telegramEnabled: false,
  telegramChatLabel: '@tradeforge_research_bot',
  emailEnabled: false,
  emailAddress: 'research@example.com',
  defaultCooldownMinutes: 60,
};

export const DEFAULT_WORKSPACE_DEFAULTS: WorkspaceDefaults = {
  chartink: {
    defaultUniverse: 'NIFTY_50',
    defaultTimeframe: '1D',
    defaultPromptId: '',
    crossoverLookback: 3,
    autoRescanSec: 0,
    defaultSortBy: 'changePct',
    defaultSortAsc: false,
    confluenceOnly: false,
    hoverPreviewEnabled: true,
    targetWatchlistId: '',
  },
  scanner: {
    screenerUniverse: 'NIFTY_500',
    screenerLogic: 'AND',
    screenerSortKey: 'score',
    scannerUniverse: 'NIFTY_500',
    defaultWatchlistId: '',
  },
  backtest: {
    mode: 'universe',
    universe: 'NIFTY_50',
    maxOpenPositions: 5,
    maxHoldingBars: 25,
    brokeragePerOrder: 20,
    conservativeSameBarSlFirst: true,
    walkForwardTrainRatio: 0.7,
  },
  general: {
    startupView: 'dashboard',
    defaultSymbol: 'RELIANCE',
    plannerTimeframe: '1D',
    plannerEntryMethod: 'Current available price',
    plannerStopLossMethod: 'Recent confirmed swing low',
    plannerTargetMethod: 'Fixed Risk/Reward Ratio',
    seasonalityTarget: 'NIFTY 50',
    seasonalityStartYear: 2000,
    seasonalityColorMode: 'classic',
    seasonalitySortOrder: 'asc',
  },
};

function mergeWorkspaceDefaults(raw: Partial<WorkspaceDefaults> | null | undefined): WorkspaceDefaults {
  return {
    chartink: { ...DEFAULT_WORKSPACE_DEFAULTS.chartink, ...(raw?.chartink ?? {}) },
    scanner: { ...DEFAULT_WORKSPACE_DEFAULTS.scanner, ...(raw?.scanner ?? {}) },
    backtest: { ...DEFAULT_WORKSPACE_DEFAULTS.backtest, ...(raw?.backtest ?? {}) },
    general: { ...DEFAULT_WORKSPACE_DEFAULTS.general, ...(raw?.general ?? {}) },
  };
}

export function useTradeForgeStore() {
  const [theme, setThemeState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });
  const [darkPalette, setDarkPaletteState] = useState<DarkPaletteId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.darkPalette) as DarkPaletteId | null;
    return saved && VALID_DARK_PALETTES.includes(saved) ? saved : 'pastel-green';
  });
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const [tableDensity, setTableDensityState] = useState<TableDensity>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.density);
    return saved === 'compact' || saved === 'comfortable' ? saved : 'compact';
  });

  const [activeExchange, setActiveExchangeState] = useState<ExchangeId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.exchange);
    return saved === 'BSE' ? 'BSE' : 'NSE';
  });
  const [autoRefreshEnabled, setAutoRefreshEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.autoRefresh);
    return saved === null ? true : saved === 'true';
  });
  const [refreshIntervalSec, setRefreshIntervalSecState] = useState<RefreshIntervalSec>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.refreshInterval));
    return saved === 3 || saved === 5 || saved === 10 || saved === 30 ? saved : 3;
  });

  const [liveIndices, setLiveIndices] = useState<BenchmarkIndex[]>(DEMO_BENCHMARK_INDICES);
  const [liveDailyBySymbol, setLiveDailyBySymbol] = useState<Record<string, LiveChartPayload>>({});
  const [liveTimeframeCandles, setLiveTimeframeCandles] = useState<Record<string, OHLCVCandle[]>>({});
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const [isStreamConnected, setIsStreamConnected] = useState(false);
  const [lastTickLatencyMs, setLastTickLatencyMs] = useState<number | null>(null);
  const [isFetchingSymbolChart, setIsFetchingSymbolChart] = useState(false);
  const [lastLiveSyncUtc, setLastLiveSyncUtc] = useState<string | null>(null);
  const [liveSyncError, setLiveSyncError] = useState<string | null>(null);

  const [customInstruments, setCustomInstruments] = useState<Instrument[]>(() =>
    loadJson(STORAGE_KEYS.customInstruments, [])
  );
  const [customCandlesBySymbol, setCustomCandlesBySymbol] = useState<Record<string, OHLCVCandle[]>>(
    () => loadJson(STORAGE_KEYS.customCandles, {})
  );

  const [strategies, setStrategies] = useState<Strategy[]>(() => {
    const saved = loadJson<Strategy[]>(STORAGE_KEYS.strategies, PREDEFINED_STRATEGIES);
    const maPreset = PREDEFINED_STRATEGIES.find((s) => s.id === 'strat-ma-crossover-9-21');
    if (maPreset && !saved.some((s) => s.id === maPreset.id)) {
      return [maPreset, ...saved];
    }
    return saved;
  });
  const [watchlists, setWatchlists] = useState<Watchlist[]>(() =>
    loadJson(STORAGE_KEYS.watchlists, DEFAULT_WATCHLISTS)
  );
  const [tradePlans, setTradePlans] = useState<TradePlan[]>(() =>
    loadJson(STORAGE_KEYS.tradePlans, [])
  );
  const [notes, setNotes] = useState<ResearchNote[]>(() =>
    loadJson(STORAGE_KEYS.notes, [
      {
        id: 'note-1',
        symbol: 'RELIANCE',
        content: 'Demonstration research note: Watching completed daily close above resistance with >1.5x RVOL before planning Groww delivery entry.',
        createdAtUtc: '2026-12-08T08:45:00.000Z',
      },
    ])
  );
  const [screenerPresets, setScreenerPresets] = useState<ScreenerPreset[]>(() =>
    loadJson(STORAGE_KEYS.presets, [
      {
        id: 'preset-high-momentum',
        name: 'Nifty 500 Momentum Leaders',
        logic: 'AND',
        universe: 'NIFTY_500',
        sector: 'ALL',
        rules: [
          { id: 'pr1', leftType: 'indicator', leftField: 'RSI', leftPeriod: 14, operator: 'between', rightType: 'range', rightMin: 55, rightMax: 74 },
          { id: 'pr2', leftType: 'indicator', leftField: 'RVOL', leftPeriod: 20, operator: 'greater_than', rightType: 'number', rightValue: 1.3 },
        ],
        createdAtUtc: '2026-12-01T06:00:00.000Z',
      },
      {
        id: 'preset-quality-roce',
        name: 'Quality High-ROCE Low-Debt',
        logic: 'AND',
        universe: 'NIFTY_500',
        sector: 'ALL',
        rules: [
          { id: 'pr3', leftType: 'indicator', leftField: 'ROCE', operator: 'greater_than', rightType: 'number', rightValue: 22 },
          { id: 'pr4', leftType: 'indicator', leftField: 'DEBT_TO_EQUITY', operator: 'less_than', rightType: 'number', rightValue: 0.25 },
        ],
        createdAtUtc: '2026-12-02T06:00:00.000Z',
      },
    ])
  );
  const [scoreWeights, setScoreWeightsState] = useState<ScoreWeights>(() =>
    loadJson(STORAGE_KEYS.scoreWeights, DEFAULT_SCORE_WEIGHTS)
  );
  const [riskDefaults, setRiskDefaultsState] = useState<RiskDefaults>(() =>
    loadJson(STORAGE_KEYS.riskDefaults, DEFAULT_RISK_SETTINGS)
  );
  const [scanRuns, setScanRuns] = useState<ScanRun[]>(() =>
    loadJson(STORAGE_KEYS.scanRuns, [])
  );
  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>(() =>
    loadJson(STORAGE_KEYS.paperTrades, [])
  );
  const [alerts, setAlerts] = useState<PriceAlert[]>(() => loadJson(STORAGE_KEYS.alerts, []));
  const [alertLogs, setAlertLogs] = useState<AlertLogItem[]>(() =>
    loadJson(STORAGE_KEYS.alertLogs, [])
  );
  const [alertChannels, setAlertChannelsState] = useState<AlertChannelConfig>(() =>
    loadJson(STORAGE_KEYS.alertChannels, DEFAULT_ALERT_CHANNELS)
  );
  const [workspaceDefaults, setWorkspaceDefaultsState] = useState<WorkspaceDefaults>(() =>
    mergeWorkspaceDefaults(
      loadJson<Partial<WorkspaceDefaults>>(STORAGE_KEYS.workspaceDefaults, {})
    )
  );
  const [indexSnapshots, setIndexSnapshotsState] = useState<
    Record<TrackedNiftyIndexId, IndexConstituentItem[]>
  >(() => {
    const baseline = buildBaselineIndexSnapshots();
    const saved = loadJson<Partial<Record<TrackedNiftyIndexId, IndexConstituentItem[]>>>(
      STORAGE_KEYS.indexSnapshots,
      {}
    );
    return {
      NIFTY_50: saved.NIFTY_50?.length ? saved.NIFTY_50 : baseline.NIFTY_50,
      NIFTY_100: saved.NIFTY_100?.length ? saved.NIFTY_100 : baseline.NIFTY_100,
      NIFTY_200: saved.NIFTY_200?.length ? saved.NIFTY_200 : baseline.NIFTY_200,
      NIFTY_500: saved.NIFTY_500?.length ? saved.NIFTY_500 : baseline.NIFTY_500,
    };
  });
  const [indexChanges, setIndexChangesState] = useState<IndexChangeEvent[]>(() =>
    loadJson<IndexChangeEvent[]>(STORAGE_KEYS.indexChanges, INITIAL_INDEX_CHANGE_HISTORY)
  );
  const [lastIndexSyncUtc, setLastIndexSyncUtc] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.indexLastSync)
  );
  const [isSyncingIndexConstituents, setIsSyncingIndexConstituents] = useState(false);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() =>
    loadJson(STORAGE_KEYS.journal, [
      {
        id: 'jrn-demo-1',
        symbol: 'RELIANCE',
        title: 'Daily consolidation breakout watch — volume confirmation needed',
        category: 'Pre-Trade Thesis',
        bias: 'Bullish',
        disciplineScore: 4,
        tags: ['Breakout', 'Nifty 50', 'RVOL'],
        body: 'Price holding cleanly above EMA 20 and EMA 50 on daily timeframe. Waiting for completed daily close above overhead resistance with RVOL > 1.4x before executing manually via Groww.',
        linkedPlanId: 'plan-demo-reliance',
        linkedPaperTradeId: null,
        createdAtUtc: '2026-12-07T10:20:00.000Z',
        updatedAtUtc: '2026-12-07T10:20:00.000Z',
      },
      {
        id: 'jrn-demo-2',
        symbol: 'MARKET',
        title: 'Weekly Nifty 500 breadth & sector rotation review',
        category: 'Market Regime',
        bias: 'Bullish',
        disciplineScore: 5,
        tags: ['Breadth', 'Banking', 'IT', 'Weekly'],
        body: 'Large-cap banks and IT showing steady relative strength while mid-cap momentum pockets remain selective. Keeping position risk capped at 1% per setup and avoiding chasing extended candles > 2 ATR above EMA 20.',
        linkedPlanId: null,
        linkedPaperTradeId: null,
        createdAtUtc: '2026-12-06T12:00:00.000Z',
        updatedAtUtc: '2026-12-06T12:00:00.000Z',
      },
    ])
  );
  const [backtestHistory, setBacktestHistory] = useState<BacktestResult[]>(() =>
    loadJson(STORAGE_KEYS.backtests, [])
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isScanning, setIsScanning] = useState(false);

  const notify = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Theme & Dark Color Palette application
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      setResolvedTheme(dark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-dark-palette', darkPalette);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    localStorage.setItem(STORAGE_KEYS.darkPalette, darkPalette);
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme, darkPalette]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
  }, []);

  const setDarkPalette = useCallback((next: DarkPaletteId, activateDarkIfLight = false) => {
    setDarkPaletteState(next);
    if (activateDarkIfLight) {
      setThemeState('dark');
    }
  }, []);

  const setTableDensity = useCallback((next: TableDensity) => {
    setTableDensityState(next);
    localStorage.setItem(STORAGE_KEYS.density, next);
  }, []);

  // Live exchange & polling preference setters
  const setAutoRefreshEnabled = useCallback((enabled: boolean) => {
    setAutoRefreshEnabledState(enabled);
    localStorage.setItem(STORAGE_KEYS.autoRefresh, String(enabled));
  }, []);

  const setRefreshIntervalSec = useCallback((sec: RefreshIntervalSec) => {
    setRefreshIntervalSecState(sec);
    localStorage.setItem(STORAGE_KEYS.refreshInterval, String(sec));
  }, []);

  // All tracked symbols across built-in universe + user-added symbols
  const allTrackedSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const inst of INITIAL_NSE_INSTRUMENTS) set.add(inst.symbol);
    for (const inst of customInstruments) set.add(inst.symbol);
    return Array.from(set);
  }, [customInstruments]);

  const allTrackedSymbolsRef = useRef<string[]>(allTrackedSymbols);
  allTrackedSymbolsRef.current = allTrackedSymbols;

  const activeExchangeRef = useRef<ExchangeId>(activeExchange);
  activeExchangeRef.current = activeExchange;

  const syncRequestIdRef = useRef(0);
  const syncAbortRef = useRef<AbortController | null>(null);

  const syncLiveMarketData = useCallback(
    async (options?: { exchange?: ExchangeId; forceRefresh?: boolean; silent?: boolean }) => {
      const targetExchange = options?.exchange ?? activeExchangeRef.current;
      const force = Boolean(options?.forceRefresh);
      const isExchangeSwitch = Boolean(options?.exchange && options.exchange !== activeExchange);

      if (import.meta.env.VITE_STATIC_PAGES === 'true') {
        return false;
      }

      // Cancel any stale in-flight sync so switching NSE <-> BSE is never dropped or overwritten
      if (syncAbortRef.current) {
        syncAbortRef.current.abort();
      }
      const controller = new AbortController();
      syncAbortRef.current = controller;
      const requestId = ++syncRequestIdRef.current;

      setIsSyncingLive(true);
      setLiveSyncError(null);

      const symbols = allTrackedSymbolsRef.current.slice(0, 50);

      try {
        const [idxRes, batchRes] = await Promise.all([
          fetch(`/api/market/indices${force ? '?refresh=1' : ''}`, { signal: controller.signal }),
          fetch('/api/market/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              symbols,
              exchange: targetExchange,
              refresh: force,
            }),
          }),
        ]);

        // Discard if a newer sync or exchange switch has superseded this request
        if (requestId !== syncRequestIdRef.current || targetExchange !== activeExchangeRef.current) {
          return false;
        }

        let updatedIndices = false;
        if (idxRes.ok) {
          const idxData = (await idxRes.json()) as {
            indices?: Array<{
              code: string;
              name: string;
              exchange: ExchangeId;
              value: number;
              change: number;
              changePct: number;
              marketTimeUtc: string;
            }>;
          };
          if (idxData.indices && idxData.indices.length > 0) {
            setLiveIndices(
              idxData.indices.map((ix) => ({
                code: ix.code,
                name: ix.name,
                exchange: ix.exchange,
                value: ix.value,
                change: ix.change,
                changePct: ix.changePct,
                marketTimeUtc: ix.marketTimeUtc,
                isLive: true,
              }))
            );
            updatedIndices = true;
          }
        }

        let liveCount = 0;
        if (batchRes.ok) {
          const batchData = (await batchRes.json()) as {
            fetchedAtUtc: string;
            results: Record<string, LiveChartPayload>;
            failedSymbols: string[];
          };
          if (requestId !== syncRequestIdRef.current || targetExchange !== activeExchangeRef.current) {
            return false;
          }
          const resultEntries = Object.entries(batchData.results ?? {});
          liveCount = resultEntries.length;
          if (liveCount > 0) {
            setLiveDailyBySymbol((prev) => {
              const next: Record<string, LiveChartPayload> = isExchangeSwitch ? {} : { ...prev };
              for (const [sym, payload] of resultEntries) {
                next[sym] = payload;
              }
              return next;
            });
            setLastLiveSyncUtc(batchData.fetchedAtUtc ?? new Date().toISOString());
          }
        }

        if (liveCount === 0 && !updatedIndices) {
          const msg = `Live ${targetExchange} market feed unreachable — showing fallback dataset.`;
          setLiveSyncError(msg);
          if (!options?.silent) notify(msg, 'warning');
          return false;
        }

        if (!options?.silent) {
          notify(
            `Live ${targetExchange} sync complete: updated ${liveCount}/${symbols.length} stocks & benchmark indices.`,
            'success'
          );
        }
        return true;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return false;
        }
        if (requestId !== syncRequestIdRef.current) {
          return false;
        }
        const msg = `Live ${targetExchange} feed temporarily unavailable — using cached/fallback candles.`;
        setLiveSyncError(msg);
        if (!options?.silent) notify(msg, 'warning');
        return false;
      } finally {
        if (requestId === syncRequestIdRef.current) {
          syncAbortRef.current = null;
          setIsSyncingLive(false);
        }
      }
    },
    [activeExchange, notify]
  );

  const [chartRangeByKey, setChartRangeByKey] = useState<Record<string, ChartHistoryRange>>({});
  const chartRangeByKeyRef = useRef<Record<string, ChartHistoryRange>>(chartRangeByKey);
  chartRangeByKeyRef.current = chartRangeByKey;

  const setActiveExchange = useCallback(
    (nextExchange: ExchangeId) => {
      if (nextExchange === activeExchangeRef.current) return;
      activeExchangeRef.current = nextExchange;
      setActiveExchangeState(nextExchange);
      localStorage.setItem(STORAGE_KEYS.exchange, nextExchange);
      setLiveTimeframeCandles({});
      setChartRangeByKey({});
      void syncLiveMarketData({ exchange: nextExchange, forceRefresh: true, silent: false });
    },
    [syncLiveMarketData]
  );

  const customCandlesBySymbolRef = useRef(customCandlesBySymbol);
  customCandlesBySymbolRef.current = customCandlesBySymbol;
  const liveTimeframeCandlesRef = useRef(liveTimeframeCandles);
  liveTimeframeCandlesRef.current = liveTimeframeCandles;
  const liveDailyBySymbolRef = useRef(liveDailyBySymbol);
  liveDailyBySymbolRef.current = liveDailyBySymbol;
  const inFlightChartFetchRef = useRef<Map<string, Promise<OHLCVCandle[] | null>>>(new Map());

  const fetchLiveChartForSymbol = useCallback(
    async (
      symbolRaw: string,
      timeframe: Timeframe,
      forceRefresh = false,
      rangeOverride?: ChartHistoryRange
    ) => {
      const symbol = symbolRaw.trim().toUpperCase();
      if (!symbol) return null;
      // Don't overwrite explicit user CSV uploads on 1D
      if (timeframe === '1D' && customCandlesBySymbolRef.current[symbol]) return null;

      const requestedExchange = activeExchangeRef.current;
      const tfKey = `${requestedExchange}:${symbol}:${timeframe}`;
      const loadedRange = chartRangeByKeyRef.current[tfKey] ?? DEFAULT_HISTORY_RANGE[timeframe];
      const preferredRange = getPreferredHistoryRange(timeframe);
      const targetRange =
        rangeOverride ??
        (chartRangeByKeyRef.current[tfKey]
          ? compareHistoryRangeDepth(timeframe, loadedRange, preferredRange) >= 0
            ? loadedRange
            : preferredRange
          : preferredRange);

      if (!forceRefresh) {
        const hasLoadedRange =
          compareHistoryRangeDepth(timeframe, loadedRange, targetRange) === 0;
        if (hasLoadedRange) {
          if (timeframe === '1D') {
            const existingDaily = liveDailyBySymbolRef.current[symbol];
            if (
              existingDaily &&
              existingDaily.meta.requestedExchange === requestedExchange &&
              existingDaily.candles.length >= 15
            ) {
              return existingDaily.candles;
            }
          } else if (liveTimeframeCandlesRef.current[tfKey]) {
            return liveTimeframeCandlesRef.current[tfKey];
          }
        }
      }

      const fetchKey = `${tfKey}:${targetRange}`;
      const inFlight = inFlightChartFetchRef.current.get(fetchKey);
      if (inFlight && !forceRefresh) {
        return inFlight;
      }

      const run = (async (): Promise<OHLCVCandle[] | null> => {
        setIsFetchingSymbolChart(true);
        try {
          const res = await fetch(
            `/api/market/chart?symbol=${encodeURIComponent(symbol)}&exchange=${requestedExchange}&timeframe=${encodeURIComponent(
              timeframe
            )}&range=${encodeURIComponent(targetRange)}${forceRefresh ? '&refresh=1' : ''}`
          );
          if (!res.ok) return null;
          const payload = (await res.json()) as LiveChartPayload;
          if (!payload?.candles || payload.candles.length < 15) return null;
          if (requestedExchange !== activeExchangeRef.current) return null;

          const resolvedRange = payload.range ?? targetRange;
          setChartRangeByKey((prev) =>
            prev[tfKey] === resolvedRange ? prev : { ...prev, [tfKey]: resolvedRange }
          );

          if (timeframe === '1D') {
            setLiveDailyBySymbol((prev) => ({ ...prev, [symbol]: payload }));
            setLastLiveSyncUtc(payload.meta.fetchedAtUtc);
          } else {
            setLiveTimeframeCandles((prev) => ({ ...prev, [tfKey]: payload.candles }));
          }
          return payload.candles;
        } catch {
          return null;
        } finally {
          inFlightChartFetchRef.current.delete(fetchKey);
          setIsFetchingSymbolChart(false);
        }
      })();

      inFlightChartFetchRef.current.set(fetchKey, run);
      return run;
    },
    []
  );

  const getChartHistoryRange = useCallback(
    (symbol: string, timeframe: Timeframe): ChartHistoryRange => {
      const tfKey = `${activeExchange}:${symbol.trim().toUpperCase()}:${timeframe}`;
      return chartRangeByKey[tfKey] ?? getPreferredHistoryRange(timeframe);
    },
    [activeExchange, chartRangeByKey]
  );

  const addLiveInstrument = useCallback(
    async (symbolRaw: string, exchangeOverride?: ExchangeId, sectorInput?: string) => {
      const symbol = symbolRaw.trim().toUpperCase().replace(/\.(NS|BO)$/i, '').replace(/[^A-Z0-9&-]/g, '');
      const targetExchange = exchangeOverride ?? activeExchangeRef.current;
      if (!symbol) {
        notify('Enter a valid NSE or BSE ticker symbol (e.g., TITAN, ASIANPAINT, BAJAJ-AUTO).', 'warning');
        return null;
      }

      try {
        const res = await fetch(
          `/api/market/chart?symbol=${encodeURIComponent(symbol)}&exchange=${targetExchange}&timeframe=1D&refresh=1`
        );
        const data = await res.json();
        if (!res.ok || !data?.candles || data.candles.length < 20) {
          notify(data?.error || `Could not fetch live ${targetExchange} data for "${symbol}".`, 'danger');
          return null;
        }
        const payload = data as LiveChartPayload;

        setLiveDailyBySymbol((prev) => ({ ...prev, [symbol]: payload }));
        setLastLiveSyncUtc(payload.meta.fetchedAtUtc);

        const alreadyBuiltIn = INITIAL_NSE_INSTRUMENTS.some((i) => i.symbol === symbol);
        if (!alreadyBuiltIn) {
          const resolvedEx = payload.meta.resolvedExchange;
          const newInst: Instrument = {
            symbol,
            companyName: payload.meta.companyName || `${symbol} (${resolvedEx})`,
            exchange: resolvedEx,
            sector: sectorInput?.trim() || 'NSE/BSE Live',
            industry: `${resolvedEx} Listed Equity`,
            marketCapCr: 0,
            indexes: ['NIFTY_500'],
            dataSource: resolvedEx === 'BSE' ? 'Live BSE' : 'Live NSE',
            updatedAtUtc: payload.meta.marketTimeUtc,
            upstreamTicker: payload.meta.upstreamTicker,
            basePrice: payload.meta.price,
            seed: symbol.split('').reduce((a, c) => a + c.charCodeAt(0), 700),
            fundamentals: {
              pe: null,
              pb: null,
              roe: null,
              roce: null,
              debtToEquity: null,
              operatingMargin: null,
              revenueGrowthYoY: null,
              profitGrowthYoY: null,
              promoterHolding: null,
              promoterPledge: null,
              dividendYield: null,
              publishedDate: 'N/A',
              sourceLabel: `Live ${resolvedEx} Price Feed (OHLCV)`,
            },
          };
          setCustomInstruments((prev) => {
            const filtered = prev.filter((i) => i.symbol !== symbol);
            const next = [newInst, ...filtered];
            saveJson(STORAGE_KEYS.customInstruments, next);
            return next;
          });
        }

        notify(
          `Loaded live ${payload.meta.resolvedExchange} data for ${symbol} (${payload.candles.length} daily bars · ₹${payload.meta.price.toFixed(2)}).`,
          'success'
        );
        return symbol;
      } catch {
        notify(`Network error while looking up ${symbol} on ${targetExchange}.`, 'danger');
        return null;
      }
    },
    [notify]
  );

  // Apply incoming zero-delay live tick snapshot directly onto indices + latest daily & intraday candles
  const applyLiveTickSnapshot = useCallback((snapshot: LiveTickSnapshotPayload) => {
    if (snapshot.indices && snapshot.indices.length > 0) {
      setLiveIndices(
        snapshot.indices.map((ix) => ({
          code: ix.code,
          name: ix.name,
          exchange: ix.exchange,
          value: ix.value,
          change: ix.change,
          changePct: ix.changePct,
          marketTimeUtc: ix.marketTimeUtc,
          isLive: true,
        }))
      );
    }

    // Strict exchange isolation: never let an in-flight tick from the previously selected exchange overwrite current exchange data
    if (snapshot.exchange !== activeExchangeRef.current) {
      return;
    }

    const tickEntries = Object.entries(snapshot.ticks ?? {});
    if (tickEntries.length > 0) {
      setLiveDailyBySymbol((prev) => {
        let changed = false;
        const next: Record<string, LiveChartPayload> = { ...prev };

        for (const [sym, tick] of tickEntries) {
          const existing = prev[sym];
          if (!existing || existing.candles.length === 0) continue;

          const lastIdx = existing.candles.length - 1;
          const lastBar = existing.candles[lastIdx];

          // Check if the live tick belongs to the same calendar day (IST) as the last bar or starts a new session
          const lastDayKey = new Date((lastBar.time + 19_800) * 1000).toISOString().slice(0, 10);
          const tickDayKey = new Date((tick.marketTimeSec + 19_800) * 1000).toISOString().slice(0, 10);

          const updatedCandles = existing.candles.slice();
          if (tickDayKey === lastDayKey) {
            updatedCandles[lastIdx] = {
              time: lastBar.time,
              open: tick.open > 0 ? tick.open : lastBar.open,
              high: Math.max(lastBar.high, tick.high, tick.price),
              low: Math.min(lastBar.low, tick.low, tick.price),
              close: tick.price,
              volume: tick.volume > 0 ? Math.max(lastBar.volume, tick.volume) : lastBar.volume,
            };
          } else if (tick.marketTimeSec > lastBar.time) {
            updatedCandles.push({
              time: tick.marketTimeSec,
              open: tick.open,
              high: Math.max(tick.high, tick.price),
              low: Math.min(tick.low, tick.price),
              close: tick.price,
              volume: tick.volume,
            });
          }

          next[sym] = {
            ...existing,
            meta: {
              ...existing.meta,
              requestedExchange: snapshot.exchange,
              upstreamTicker: tick.upstreamTicker,
              resolvedExchange: tick.resolvedExchange,
              price: tick.price,
              previousClose: tick.previousClose,
              change: tick.change,
              changePct: tick.changePct,
              marketTimeUtc: tick.marketTimeUtc,
              fetchedAtUtc: snapshot.fetchedAtUtc,
            },
            candles: updatedCandles,
          };
          changed = true;
        }
        return changed ? next : prev;
      });

      // Also patch any loaded intraday/weekly timeframe charts so active candlesticks tick live
      setLiveTimeframeCandles((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        let changed = false;
        const next: Record<string, OHLCVCandle[]> = { ...prev };

        for (const key of keys) {
          const [ex, sym, tf] = key.split(':');
          if (ex !== snapshot.exchange) continue;
          const tick = snapshot.ticks[sym];
          const bars = prev[key];
          if (!tick || !bars || bars.length === 0) continue;

          const lastIdx = bars.length - 1;
          const lastBar = bars[lastIdx];
          const barWindowSec =
            tf === '5m' ? 300 : tf === '15m' ? 900 : tf === '1H' ? 3600 : 604800;
          const updatedBars = bars.slice();

          const istTickDate = new Date((tick.marketTimeSec + 19_800) * 1000);
          const istMinutes = istTickDate.getUTCHours() * 60 + istTickDate.getUTCMinutes();
          const lastDayKey = new Date((lastBar.time + 19_800) * 1000).toISOString().slice(0, 10);
          const tickDayKey = istTickDate.toISOString().slice(0, 10);
          const isPostCloseSameDay =
            tf !== '1W' && tickDayKey === lastDayKey && istMinutes > 15 * 60 + 30;

          if (tick.marketTimeSec - lastBar.time < barWindowSec || isPostCloseSameDay) {
            updatedBars[lastIdx] = {
              ...lastBar,
              high: Math.max(lastBar.high, tick.price),
              low: Math.min(lastBar.low, tick.price),
              close: tick.price,
            };
          } else {
            const offsetSec = tf === '1H' ? 2700 : 0; // NSE 1H bars open at :15 IST (:45 UTC)
            const alignedTime =
              Math.floor((tick.marketTimeSec - offsetSec) / barWindowSec) * barWindowSec + offsetSec;
            if (alignedTime > lastBar.time) {
              updatedBars.push({
                time: alignedTime,
                open: lastBar.close,
                high: Math.max(lastBar.close, tick.price),
                low: Math.min(lastBar.close, tick.price),
                close: tick.price,
                volume: 0,
              });
            }
          }
          next[key] = updatedBars;
          changed = true;
        }
        return changed ? next : prev;
      });
    }

    setLastLiveSyncUtc(snapshot.fetchedAtUtc);
    setLastTickLatencyMs(snapshot.latencyMs);
    setLiveSyncError(null);
  }, []);

  // Fast on-demand tick refresh when clicking Refresh once history is already loaded
  const syncLiveTicksNow = useCallback(async () => {
    const targetExchange = activeExchangeRef.current;
    // If history hasn't been bootstrapped yet for this exchange, run full history bootstrap
    if (Object.keys(liveDailyBySymbol).length === 0) {
      await syncLiveMarketData({ exchange: targetExchange, forceRefresh: true });
      return;
    }
    setIsSyncingLive(true);
    try {
      const res = await fetch('/api/market/ticks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbols: allTrackedSymbolsRef.current.slice(0, 50),
          exchange: targetExchange,
        }),
      });
      if (!res.ok) throw new Error('Tick fetch failed');
      const snapshot = (await res.json()) as LiveTickSnapshotPayload;
      applyLiveTickSnapshot(snapshot);
      notify(
        `Updated live ${targetExchange} ticks in ${snapshot.latencyMs}ms.`,
        'success'
      );
    } catch {
      notify(`Unable to refresh live ${targetExchange} ticks right now.`, 'warning');
    } finally {
      setIsSyncingLive(false);
    }
  }, [applyLiveTickSnapshot, liveDailyBySymbol, notify, syncLiveMarketData]);

  // Automatic initial live NSE/BSE 1-year history bootstrap on mount
  useEffect(() => {
    void syncLiveMarketData({ exchange: activeExchangeRef.current, silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time Server-Sent Events (SSE) tick stream (pauses when browser tab is hidden, resumes immediately when visible)
  const trackedSymbolsParam = useMemo(
    () => allTrackedSymbols.slice(0, 50).join(','),
    [allTrackedSymbols]
  );

  useEffect(() => {
    if (import.meta.env.VITE_STATIC_PAGES === 'true' || !autoRefreshEnabled || !trackedSymbolsParam) {
      setIsStreamConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let disposed = false;
    const streamExchange = activeExchange;

    const connect = () => {
      if (disposed || document.hidden) return;
      if (es) {
        es.close();
        es = null;
      }
      const streamUrl = `/api/market/stream?exchange=${encodeURIComponent(
        streamExchange
      )}&interval=${refreshIntervalSec}&symbols=${encodeURIComponent(trackedSymbolsParam)}`;

      const source = new EventSource(streamUrl);
      es = source;

      source.addEventListener('connected', () => {
        if (!disposed) setIsStreamConnected(true);
      });

      source.addEventListener('tick', (event) => {
        if (disposed || streamExchange !== activeExchangeRef.current) return;
        try {
          const payload = JSON.parse((event as MessageEvent).data) as LiveTickSnapshotPayload;
          setIsStreamConnected(true);
          applyLiveTickSnapshot(payload);
        } catch {
          // Ignore malformed event frame
        }
      });

      source.onerror = () => {
        if (!disposed) setIsStreamConnected(false);
      };
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (es) {
          es.close();
          es = null;
        }
        setIsStreamConnected(false);
      } else {
        connect();
      }
    };

    connect();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (es) {
        es.close();
        es = null;
      }
      setIsStreamConnected(false);
    };
  }, [activeExchange, autoRefreshEnabled, refreshIntervalSec, trackedSymbolsParam, applyLiveTickSnapshot]);

  // Merge built-in instruments + live NSE/BSE feed metadata + CSV-imported instruments
  const instruments = useMemo<Instrument[]>(() => {
    const bySymbol = new Map<string, Instrument>();
    for (const inst of INITIAL_NSE_INSTRUMENTS) {
      const hasCsv = Boolean(customCandlesBySymbol[inst.symbol]);
      const live = liveDailyBySymbol[inst.symbol];
      if (hasCsv) {
        bySymbol.set(inst.symbol, {
          ...inst,
          dataSource: 'CSV Import',
          updatedAtUtc: new Date().toISOString(),
        });
      } else if (live) {
        bySymbol.set(inst.symbol, {
          ...inst,
          exchange: live.meta.resolvedExchange,
          dataSource: live.meta.resolvedExchange === 'BSE' ? 'Live BSE' : 'Live NSE',
          updatedAtUtc: live.meta.marketTimeUtc,
          upstreamTicker: live.meta.upstreamTicker,
          basePrice: live.meta.price,
        });
      } else {
        bySymbol.set(inst.symbol, inst);
      }
    }
    for (const custom of customInstruments) {
      const hasCsv = Boolean(customCandlesBySymbol[custom.symbol]);
      const live = liveDailyBySymbol[custom.symbol];
      if (hasCsv) {
        bySymbol.set(custom.symbol, { ...custom, dataSource: 'CSV Import' });
      } else if (live) {
        bySymbol.set(custom.symbol, {
          ...custom,
          exchange: live.meta.resolvedExchange,
          companyName: live.meta.companyName || custom.companyName,
          dataSource: live.meta.resolvedExchange === 'BSE' ? 'Live BSE' : 'Live NSE',
          updatedAtUtc: live.meta.marketTimeUtc,
          upstreamTicker: live.meta.upstreamTicker,
          basePrice: live.meta.price,
        });
      } else {
        bySymbol.set(custom.symbol, custom);
      }
    }
    return Array.from(bySymbol.values());
  }, [customInstruments, customCandlesBySymbol, liveDailyBySymbol]);

  const liveUpdatedCount = useMemo(
    () =>
      instruments.filter((i) => i.dataSource === 'Live NSE' || i.dataSource === 'Live BSE').length,
    [instruments]
  );

  // Daily candle map: priority CSV Import > Live NSE/BSE > Demo fallback
  const dailyCandlesBySymbol = useMemo<Record<string, OHLCVCandle[]>>(() => {
    const map: Record<string, OHLCVCandle[]> = {};
    for (const inst of instruments) {
      map[inst.symbol] =
        customCandlesBySymbol[inst.symbol] ??
        liveDailyBySymbol[inst.symbol]?.candles ??
        generateDemoDailyCandles(inst);
    }
    return map;
  }, [instruments, customCandlesBySymbol, liveDailyBySymbol]);

  // Compute daily technical snapshot ONCE per instrument (compute-once architecture)
  const dailySnapshotsBySymbol = useMemo<Record<string, TechnicalSnapshot>>(() => {
    const map: Record<string, TechnicalSnapshot> = {};
    for (const inst of instruments) {
      const candles = dailyCandlesBySymbol[inst.symbol];
      if (candles && candles.length >= 20) {
        const snap = computeTechnicalSnapshot(inst.symbol, '1D', candles);
        const live = !customCandlesBySymbol[inst.symbol] ? liveDailyBySymbol[inst.symbol] : undefined;
        if (live && live.meta.price > 0) {
          map[inst.symbol] = {
            ...snap,
            close: live.meta.price,
            prevClose: live.meta.previousClose,
            change: live.meta.change,
            changePct: live.meta.changePct,
          };
        } else {
          map[inst.symbol] = snap;
        }
      }
    }
    return map;
  }, [instruments, dailyCandlesBySymbol, customCandlesBySymbol, liveDailyBySymbol]);

  const sectorStats = useMemo(() => {
    const grouped: Record<string, { changes: number[]; count: number; adv: number; dec: number }> = {};
    for (const inst of instruments) {
      const snap = dailySnapshotsBySymbol[inst.symbol];
      if (!snap) continue;
      if (!grouped[inst.sector]) {
        grouped[inst.sector] = { changes: [], count: 0, adv: 0, dec: 0 };
      }
      grouped[inst.sector].changes.push(snap.changePct);
      grouped[inst.sector].count += 1;
      if (snap.changePct >= 0) grouped[inst.sector].adv += 1;
      else grouped[inst.sector].dec += 1;
    }

    const avgMap: Record<string, number> = {};
    const list = Object.entries(grouped)
      .map(([sector, data]) => {
        const avg =
          data.changes.length > 0
            ? Math.round((data.changes.reduce((a, b) => a + b, 0) / data.changes.length) * 100) / 100
            : 0;
        avgMap[sector] = avg;
        return { sector, avgChangePct: avg, count: data.count, adv: data.adv, dec: data.dec };
      })
      .sort((a, b) => b.avgChangePct - a.avgChangePct);

    return { avgMap, list };
  }, [instruments, dailySnapshotsBySymbol]);

  const scoresBySymbol = useMemo<Record<string, ScoreBreakdown>>(() => {
    const map: Record<string, ScoreBreakdown> = {};
    for (const inst of instruments) {
      const snap = dailySnapshotsBySymbol[inst.symbol];
      if (!snap) continue;
      map[inst.symbol] = computeStockScore(snap, sectorStats.avgMap[inst.sector] ?? 0, scoreWeights);
    }
    return map;
  }, [instruments, dailySnapshotsBySymbol, sectorStats.avgMap, scoreWeights]);

  const getSnapshotForTimeframe = useCallback(
    (symbol: string, timeframe: Timeframe): TechnicalSnapshot | null => {
      if (timeframe === '1D') return dailySnapshotsBySymbol[symbol] ?? null;

      // Prefer real live intraday/weekly NSE/BSE candles when fetched
      const tfKey = `${activeExchange}:${symbol}:${timeframe}`;
      const liveTf = liveTimeframeCandles[tfKey];
      if (liveTf && liveTf.length >= 15) {
        return computeTechnicalSnapshot(symbol, timeframe, liveTf);
      }

      const inst = instruments.find((i) => i.symbol === symbol);
      const daily = dailyCandlesBySymbol[symbol];
      if (!inst || !daily || daily.length < 15) return null;
      const tfCandles = buildTimeframeCandles(daily, timeframe, inst.seed);
      return computeTechnicalSnapshot(symbol, timeframe, tfCandles);
    },
    [activeExchange, liveTimeframeCandles, dailySnapshotsBySymbol, dailyCandlesBySymbol, instruments]
  );

  // Sync smart watchlists when a scan finishes (deduplicated & preserving pinned stocks)
  const syncSmartWatchlistsFromRun = useCallback((run: ScanRun) => {
    setWatchlists((prev) => {
      const updated = prev.map((wl) => {
        if (!wl.isSmart || wl.linkedStrategyIds.length === 0) return wl;
        const relevantMatches = run.matches.filter((m) =>
          wl.linkedStrategyIds.includes(m.strategyId)
        );
        const matchedSymbols = new Set(relevantMatches.map((m) => m.symbol));

        // Keep manual/pinned items intact; mark unmatched auto items as Invalidated
        const nextItems = wl.items.map((item) => {
          if (item.source === 'manual' || item.isPinned) return item;
          return {
            ...item,
            status: (matchedSymbols.has(item.symbol) ? 'Active' : 'Invalidated') as 'Active' | 'Invalidated',
          };
        });

        const existingSymbols = new Set(nextItems.map((i) => i.symbol));
        for (const m of relevantMatches) {
          if (!existingSymbols.has(m.symbol)) {
            existingSymbols.add(m.symbol);
            nextItems.unshift({
              symbol: m.symbol,
              addedAtUtc: run.completedAtUtc,
              source: 'strategy',
              sourceStrategyName: m.strategyName,
              isPinned: false,
              status: 'Active',
              notes: `Auto-matched ${m.strategyName} (v${m.strategyVersion}) · Score ${m.score.total}/100`,
              tags: [m.setupType, m.strategyName.split(' ')[0]],
            });
          }
        }

        return {
          ...wl,
          items: nextItems,
          updatedAtUtc: run.completedAtUtc,
        };
      });
      saveJson(STORAGE_KEYS.watchlists, updated);
      return updated;
    });
  }, []);

  // Execute strategy scan
  const executeScan = useCallback(
    (strategyIds?: string[], universeOverride?: UniverseId) => {
      setIsScanning(true);
      const selected = strategyIds
        ? strategies.filter((s) => strategyIds.includes(s.id))
        : strategies.filter((s) => s.status === 'active');

      if (selected.length === 0) {
        setIsScanning(false);
        notify('Activate at least one strategy before running the scanner.', 'warning');
        return null;
      }

      const run = runStrategyScan(
        selected,
        instruments,
        dailySnapshotsBySymbol,
        sectorStats.avgMap,
        scoreWeights,
        universeOverride
      );

      setScanRuns((prev) => {
        const next = [run, ...prev].slice(0, 20);
        saveJson(STORAGE_KEYS.scanRuns, next);
        return next;
      });
      syncSmartWatchlistsFromRun(run);
      setIsScanning(false);
      notify(
        `Scan complete: ${run.matchingCount} matches across ${run.processedStocks} stocks in ${run.durationMs}ms.`,
        'success'
      );
      return run;
    },
    [
      strategies,
      instruments,
      dailySnapshotsBySymbol,
      sectorStats.avgMap,
      scoreWeights,
      syncSmartWatchlistsFromRun,
      notify,
    ]
  );

  // Seed initial baseline scan & illustrative demo trade plan once if store is fresh
  useEffect(() => {
    if (scanRuns.length === 0 && Object.keys(dailySnapshotsBySymbol).length > 0) {
      const active = strategies.filter((s) => s.status === 'active');
      if (active.length > 0) {
        const initialRun = runStrategyScan(
          active,
          instruments,
          dailySnapshotsBySymbol,
          sectorStats.avgMap,
          scoreWeights
        );
        setScanRuns([initialRun]);
        saveJson(STORAGE_KEYS.scanRuns, [initialRun]);
        syncSmartWatchlistsFromRun(initialRun);
      }
    }
    if (tradePlans.length === 0 && dailySnapshotsBySymbol['RELIANCE']) {
      const snap = dailySnapshotsBySymbol['RELIANCE'];
      const entry = snap.close;
      const sl = Math.round((snap.swingLow - (snap.atr14 ?? entry * 0.02) * 0.4) * 100) / 100;
      const risk = Math.max(1, entry - sl);
      const qty = Math.floor(1000 / risk);
      const samplePlan: TradePlan = {
        id: 'plan-demo-reliance',
        symbol: 'RELIANCE',
        direction: 'bullish',
        timeframe: '1D',
        strategyName: 'Swing Momentum Breakout',
        status: 'Waiting for Entry',
        entryMethod: 'Confirmed breakout level',
        stopLossMethod: 'Recent confirmed swing low + ATR buffer',
        targetMethod: 'Fixed Risk/Reward Multiples',
        calculatedEntry: entry,
        entryPrice: entry,
        calculatedStopLoss: sl,
        stopLossPrice: sl,
        targets: [
          { index: 1, price: Math.round((entry + risk * 2) * 100) / 100, rrRatio: 2, rewardAmount: Math.round(qty * risk * 2) },
          { index: 2, price: Math.round((entry + risk * 3) * 100) / 100, rrRatio: 3, rewardAmount: Math.round(qty * risk * 3) },
          { index: 3, price: Math.round((entry + risk * 4) * 100) / 100, rrRatio: 4, rewardAmount: Math.round(qty * risk * 4) },
        ],
        virtualCapital: 100000,
        riskPercent: 1,
        positionSize: qty,
        capitalRequired: Math.round(qty * entry * 100) / 100,
        potentialRiskAmount: Math.round(qty * risk * 100) / 100,
        estimatedChargesAndSlippage: Math.round(qty * entry * 0.0074 + 40),
        explanation: 'Demonstration research plan illustrating breakout risk/reward structure.',
        invalidationCondition: `Daily close below ₹${sl.toFixed(2)} invalidates breakout thesis.`,
        createdAtUtc: '2026-12-08T09:15:00.000Z',
        updatedAtUtc: '2026-12-08T09:15:00.000Z',
        events: [
          {
            timestampUtc: '2026-12-08T09:15:00.000Z',
            fromStatus: null,
            toStatus: 'Waiting for Entry',
            note: 'Created sample research trade plan from Swing Momentum Breakout scan.',
          },
        ],
      };
      setTradePlans([samplePlan]);
      saveJson(STORAGE_KEYS.tradePlans, [samplePlan]);
    }
    if (paperTrades.length === 0 && dailySnapshotsBySymbol['ICICIBANK'] && dailySnapshotsBySymbol['TCS']) {
      const icici = dailySnapshotsBySymbol['ICICIBANK'];
      const tcs = dailySnapshotsBySymbol['TCS'];
      const iciciEntry = Math.round(icici.close * 0.978 * 100) / 100;
      const iciciSl = Math.round(iciciEntry * 0.965 * 100) / 100;
      const iciciT1 = Math.round((iciciEntry + (iciciEntry - iciciSl) * 2) * 100) / 100;

      const tcsEntry = Math.round(tcs.close * 0.955 * 100) / 100;
      const tcsSl = Math.round(tcsEntry * 0.97 * 100) / 100;
      const tcsT1 = Math.round((tcsEntry + (tcsEntry - tcsSl) * 2) * 100) / 100;
      const tcsExit = Math.round(tcsT1 * 100) / 100;

      const demoPaperTrades: PaperTrade[] = [
        {
          id: 'pt-demo-icicibank',
          symbol: 'ICICIBANK',
          direction: 'bullish',
          timeframe: '1D',
          strategyName: 'EMA 20 Trend Pullback',
          linkedPlanId: null,
          status: 'Open',
          entryPrice: iciciEntry,
          stopLossPrice: iciciSl,
          target1Price: iciciT1,
          target2Price: Math.round((iciciEntry + (iciciEntry - iciciSl) * 3) * 100) / 100,
          quantity: Math.max(5, Math.floor(1000 / Math.max(1, iciciEntry - iciciSl))),
          chargesAndSlippage: 145,
          openedAtUtc: '2026-12-03T04:00:00.000Z',
          closedAtUtc: null,
          exitPrice: null,
          exitReason: null,
          highestPriceSeen: Math.round(Math.max(icici.high, iciciEntry * 1.032) * 100) / 100,
          lowestPriceSeen: Math.round(Math.min(icici.low, iciciEntry * 0.992) * 100) / 100,
          entryNotes: 'Demonstration hypothetical entry on EMA 20 support bounce with steady banking sector breadth.',
          exitNotes: '',
        },
        {
          id: 'pt-demo-tcs',
          symbol: 'TCS',
          direction: 'bullish',
          timeframe: '1D',
          strategyName: 'Swing Momentum Breakout',
          linkedPlanId: null,
          status: 'Closed',
          entryPrice: tcsEntry,
          stopLossPrice: tcsSl,
          target1Price: tcsT1,
          target2Price: Math.round((tcsEntry + (tcsEntry - tcsSl) * 3) * 100) / 100,
          quantity: Math.max(2, Math.floor(1000 / Math.max(1, tcsEntry - tcsSl))),
          chargesAndSlippage: 162,
          openedAtUtc: '2026-11-24T04:15:00.000Z',
          closedAtUtc: '2026-12-04T09:30:00.000Z',
          exitPrice: tcsExit,
          exitReason: 'Target 1 Reached',
          highestPriceSeen: Math.round(tcsExit * 1.008 * 100) / 100,
          lowestPriceSeen: Math.round(tcsEntry * 0.988 * 100) / 100,
          entryNotes: 'Completed daily breakout above multi-week range with RVOL > 1.5x.',
          exitNotes: 'Booked full hypothetical target at 2R cleanly without chasing.',
        },
      ];
      setPaperTrades(demoPaperTrades);
      saveJson(STORAGE_KEYS.paperTrades, demoPaperTrades);
    }
    if (alerts.length === 0 && dailySnapshotsBySymbol['RELIANCE'] && dailySnapshotsBySymbol['INFY']) {
      const rel = dailySnapshotsBySymbol['RELIANCE'];
      const infy = dailySnapshotsBySymbol['INFY'];
      const demoAlerts: PriceAlert[] = [
        {
          id: 'al-demo-rel',
          symbol: 'RELIANCE',
          conditionType: 'price_above',
          thresholdValue: Math.round(rel.close * 0.995 * 100) / 100,
          referenceNote: 'Breakout level watch above short-term resistance',
          cooldownMinutes: 60,
          status: 'Active',
          channels: { inApp: true, telegram: true, email: false },
          createdAtUtc: '2026-12-07T09:00:00.000Z',
          lastTriggeredAtUtc: null,
          triggerCount: 0,
          lastEvaluatedValue: rel.close,
        },
        {
          id: 'al-demo-infy',
          symbol: 'INFY',
          conditionType: 'rsi_above',
          thresholdValue: 55,
          referenceNote: 'Momentum confirmation on daily RSI(14)',
          cooldownMinutes: 120,
          status: 'Active',
          channels: { inApp: true, telegram: false, email: true },
          createdAtUtc: '2026-12-07T10:30:00.000Z',
          lastTriggeredAtUtc: null,
          triggerCount: 0,
          lastEvaluatedValue: infy.rsi14,
        },
        {
          id: 'al-demo-rel-sl',
          symbol: 'RELIANCE',
          conditionType: 'pattern_invalidation',
          thresholdValue: Math.round(rel.swingLow * 100) / 100,
          referenceNote: 'Invalidation alert if daily close breaks recent swing low',
          cooldownMinutes: 60,
          status: 'Active',
          channels: { inApp: true, telegram: true, email: true },
          createdAtUtc: '2026-12-08T04:00:00.000Z',
          lastTriggeredAtUtc: null,
          triggerCount: 0,
          lastEvaluatedValue: rel.close,
        },
      ];
      setAlerts(demoAlerts);
      saveJson(STORAGE_KEYS.alerts, demoAlerts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Strategy CRUD with immutable versioning
  const saveStrategy = useCallback(
    (payload: {
      id?: string;
      name: string;
      category: Strategy['category'];
      description: string;
      status: Strategy['status'];
      linkedWatchlistId: string | null;
      alertsEnabled: boolean;
      config: StrategyConfig;
      changeSummary: string;
    }) => {
      const now = new Date().toISOString();
      let savedId = payload.id ?? `strat-${Date.now()}`;

      setStrategies((prev) => {
        const existing = payload.id ? prev.find((s) => s.id === payload.id) : undefined;
        let next: Strategy[];
        if (existing) {
          const nextVer = existing.versions.length + 1;
          const updated: Strategy = {
            ...existing,
            name: payload.name,
            category: payload.category,
            description: payload.description,
            status: payload.status,
            linkedWatchlistId: payload.linkedWatchlistId,
            alertsEnabled: payload.alertsEnabled,
            activeVersion: nextVer,
            updatedAtUtc: now,
            versions: [
              ...existing.versions,
              {
                versionNumber: nextVer,
                createdAtUtc: now,
                changeSummary: payload.changeSummary || `Updated to v${nextVer}`,
                parentVersion: existing.activeVersion,
                config: payload.config,
              },
            ],
          };
          next = prev.map((s) => (s.id === existing.id ? updated : s));
        } else {
          const created: Strategy = {
            id: savedId,
            name: payload.name,
            category: payload.category,
            description: payload.description,
            status: payload.status,
            isTemplate: false,
            linkedWatchlistId: payload.linkedWatchlistId,
            alertsEnabled: payload.alertsEnabled,
            activeVersion: 1,
            createdAtUtc: now,
            updatedAtUtc: now,
            versions: [
              {
                versionNumber: 1,
                createdAtUtc: now,
                changeSummary: payload.changeSummary || 'Initial version',
                parentVersion: null,
                config: payload.config,
              },
            ],
          };
          next = [created, ...prev];
        }
        saveJson(STORAGE_KEYS.strategies, next);
        return next;
      });
      notify(`Saved strategy "${payload.name}" (immutable version recorded).`, 'success');
      return savedId;
    },
    [notify]
  );

  const rollbackStrategyVersion = useCallback(
    (strategyId: string, targetVersionNumber: number) => {
      const now = new Date().toISOString();
      setStrategies((prev) => {
        const next = prev.map((s) => {
          if (s.id !== strategyId) return s;
          const target = s.versions.find((v) => v.versionNumber === targetVersionNumber);
          if (!target) return s;
          const nextVer = s.versions.length + 1;
          return {
            ...s,
            activeVersion: nextVer,
            updatedAtUtc: now,
            versions: [
              ...s.versions,
              {
                versionNumber: nextVer,
                createdAtUtc: now,
                changeSummary: `Rolled back from v${s.activeVersion} to v${targetVersionNumber}`,
                parentVersion: s.activeVersion,
                config: JSON.parse(JSON.stringify(target.config)),
              },
            ],
          };
        });
        saveJson(STORAGE_KEYS.strategies, next);
        return next;
      });
      notify(`Created new rollback version from v${targetVersionNumber}.`, 'info');
    },
    [notify]
  );

  const cloneStrategy = useCallback(
    (strategyId: string) => {
      const src = strategies.find((s) => s.id === strategyId);
      if (!src) return;
      const activeVer =
        src.versions.find((v) => v.versionNumber === src.activeVersion) ??
        src.versions[src.versions.length - 1];
      saveStrategy({
        name: `${src.name} (Copy)`,
        category: src.category,
        description: src.description,
        status: 'draft',
        linkedWatchlistId: src.linkedWatchlistId,
        alertsEnabled: false,
        config: JSON.parse(JSON.stringify(activeVer.config)),
        changeSummary: `Cloned from ${src.name} v${activeVer.versionNumber}`,
      });
    },
    [strategies, saveStrategy]
  );

  const updateStrategyStatus = useCallback(
    (strategyId: string, status: Strategy['status']) => {
      setStrategies((prev) => {
        const next = prev.map((s) =>
          s.id === strategyId ? { ...s, status, updatedAtUtc: new Date().toISOString() } : s
        );
        saveJson(STORAGE_KEYS.strategies, next);
        return next;
      });
      notify(`Strategy status updated to ${status}.`, 'info');
    },
    [notify]
  );

  const deleteDraftStrategy = useCallback(
    (strategyId: string) => {
      setStrategies((prev) => {
        const target = prev.find((s) => s.id === strategyId);
        if (!target || target.status !== 'draft') {
          notify('Only unused drafts can be deleted; archive published strategies to preserve history.', 'warning');
          return prev;
        }
        const next = prev.filter((s) => s.id !== strategyId);
        saveJson(STORAGE_KEYS.strategies, next);
        notify(`Deleted draft strategy "${target.name}".`, 'info');
        return next;
      });
    },
    [notify]
  );

  // Watchlist mutations
  const createWatchlist = useCallback(
    (name: string, description: string, isSmart: boolean, linkedStrategyIds: string[]) => {
      const id = `wl-${Date.now()}`;
      const wl: Watchlist = {
        id,
        name: name.trim(),
        description: description.trim(),
        isSmart,
        linkedStrategyIds,
        expirationDays: isSmart ? 14 : null,
        alertsEnabled: false,
        items: [],
        updatedAtUtc: new Date().toISOString(),
      };
      setWatchlists((prev) => {
        const next = [wl, ...prev];
        saveJson(STORAGE_KEYS.watchlists, next);
        return next;
      });
      notify(`Created watchlist "${wl.name}".`, 'success');
      return id;
    },
    [notify]
  );

  const deleteWatchlist = useCallback(
    (id: string) => {
      setWatchlists((prev) => {
        const next = prev.filter((w) => w.id !== id);
        saveJson(STORAGE_KEYS.watchlists, next);
        return next;
      });
      notify('Watchlist removed.', 'info');
    },
    [notify]
  );

  const addSymbolToWatchlist = useCallback(
    (watchlistId: string, symbol: string, note = '') => {
      let alreadyExists = false;
      setWatchlists((prev) => {
        const next = prev.map((wl) => {
          if (wl.id !== watchlistId) return wl;
          if (wl.items.some((i) => i.symbol === symbol)) {
            alreadyExists = true;
            return wl;
          }
          return {
            ...wl,
            updatedAtUtc: new Date().toISOString(),
            items: [
              {
                symbol,
                addedAtUtc: new Date().toISOString(),
                source: 'manual' as const,
                isPinned: false,
                status: 'Active' as const,
                notes: note,
                tags: ['Manual'],
              },
              ...wl.items,
            ],
          };
        });
        saveJson(STORAGE_KEYS.watchlists, next);
        return next;
      });
      if (alreadyExists) {
        notify(`${symbol} is already in that watchlist (duplicates prevented).`, 'warning');
      } else {
        notify(`Added ${symbol} to watchlist.`, 'success');
      }
    },
    [notify]
  );

  const removeSymbolFromWatchlist = useCallback(
    (watchlistId: string, symbol: string) => {
      setWatchlists((prev) => {
        const next = prev.map((wl) =>
          wl.id === watchlistId
            ? { ...wl, items: wl.items.filter((i) => i.symbol !== symbol), updatedAtUtc: new Date().toISOString() }
            : wl
        );
        saveJson(STORAGE_KEYS.watchlists, next);
        return next;
      });
      notify(`Removed ${symbol} from watchlist.`, 'info');
    },
    [notify]
  );

  const togglePinWatchlistItem = useCallback((watchlistId: string, symbol: string) => {
    setWatchlists((prev) => {
      const next = prev.map((wl) =>
        wl.id === watchlistId
          ? {
              ...wl,
              items: wl.items.map((i) =>
                i.symbol === symbol ? { ...i, isPinned: !i.isPinned } : i
              ),
            }
          : wl
      );
      saveJson(STORAGE_KEYS.watchlists, next);
      return next;
    });
  }, []);

  const updateWatchlistItemNotes = useCallback(
    (watchlistId: string, symbol: string, notesText: string, tags: string[]) => {
      setWatchlists((prev) => {
        const next = prev.map((wl) =>
          wl.id === watchlistId
            ? {
                ...wl,
                items: wl.items.map((i) =>
                  i.symbol === symbol ? { ...i, notes: notesText, tags } : i
                ),
              }
            : wl
        );
        saveJson(STORAGE_KEYS.watchlists, next);
        return next;
      });
    },
    []
  );

  // Trade Plan mutations
  const saveTradePlan = useCallback(
    (plan: TradePlan) => {
      setTradePlans((prev) => {
        const exists = prev.some((p) => p.id === plan.id);
        const next = exists ? prev.map((p) => (p.id === plan.id ? plan : p)) : [plan, ...prev];
        saveJson(STORAGE_KEYS.tradePlans, next);
        return next;
      });
      notify(`Saved trade research plan for ${plan.symbol}.`, 'success');
    },
    [notify]
  );

  const updateTradePlanStatus = useCallback(
    (planId: string, newStatus: TradeSetupStatus, note: string) => {
      const now = new Date().toISOString();
      setTradePlans((prev) => {
        const next = prev.map((p) => {
          if (p.id !== planId) return p;
          return {
            ...p,
            status: newStatus,
            updatedAtUtc: now,
            events: [
              {
                timestampUtc: now,
                fromStatus: p.status,
                toStatus: newStatus,
                note: note || `Status updated to ${newStatus}`,
              },
              ...p.events,
            ],
          };
        });
        saveJson(STORAGE_KEYS.tradePlans, next);
        return next;
      });
      notify(`Trade plan status updated to "${newStatus}".`, 'info');
    },
    [notify]
  );

  const deleteTradePlan = useCallback(
    (planId: string) => {
      setTradePlans((prev) => {
        const next = prev.filter((p) => p.id !== planId);
        saveJson(STORAGE_KEYS.tradePlans, next);
        return next;
      });
      notify('Trade plan removed.', 'info');
    },
    [notify]
  );

  // Notes & Screener Presets
  const addResearchNote = useCallback(
    (symbol: string, content: string) => {
      const note: ResearchNote = {
        id: `note-${Date.now()}`,
        symbol,
        content: content.trim(),
        createdAtUtc: new Date().toISOString(),
      };
      setNotes((prev) => {
        const next = [note, ...prev];
        saveJson(STORAGE_KEYS.notes, next);
        return next;
      });
      notify(`Saved research note for ${symbol}.`, 'success');
    },
    [notify]
  );

  const deleteResearchNote = useCallback((noteId: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId);
      saveJson(STORAGE_KEYS.notes, next);
      return next;
    });
  }, []);

  const saveScreenerPreset = useCallback(
    (preset: Omit<ScreenerPreset, 'id' | 'createdAtUtc'>) => {
      const full: ScreenerPreset = {
        ...preset,
        id: `preset-${Date.now()}`,
        createdAtUtc: new Date().toISOString(),
      };
      setScreenerPresets((prev) => {
        const next = [full, ...prev];
        saveJson(STORAGE_KEYS.presets, next);
        return next;
      });
      notify(`Saved screener preset "${full.name}".`, 'success');
    },
    [notify]
  );

  const deleteScreenerPreset = useCallback((id: string) => {
    setScreenerPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveJson(STORAGE_KEYS.presets, next);
      return next;
    });
  }, []);

  // Settings
  const updateScoreWeights = useCallback(
    (next: ScoreWeights) => {
      const sum =
        next.trend + next.momentum + next.volume + next.pattern + next.riskReward + next.sector;
      if (sum !== 100) {
        notify(`Scoring weights must sum to 100% (currently ${sum}%).`, 'danger');
        return false;
      }
      setScoreWeightsState(next);
      saveJson(STORAGE_KEYS.scoreWeights, next);
      notify('Updated global 0–100 scoring weights.', 'success');
      return true;
    },
    [notify]
  );

  const updateRiskDefaults = useCallback(
    (next: RiskDefaults) => {
      setRiskDefaultsState(next);
      saveJson(STORAGE_KEYS.riskDefaults, next);
      notify('Saved Trade Planner risk defaults.', 'success');
    },
    [notify]
  );

  // CSV Import
  const importCsvCandles = useCallback(
    (symbolRaw: string, companyName: string, sector: string, candles: OHLCVCandle[]) => {
      const symbol = symbolRaw.trim().toUpperCase().replace(/[^A-Z0-9&-]/g, '');
      if (!symbol) return;

      setCustomCandlesBySymbol((prev) => {
        const next = { ...prev, [symbol]: candles };
        saveJson(STORAGE_KEYS.customCandles, next);
        return next;
      });

      const alreadyInBuiltIn = INITIAL_NSE_INSTRUMENTS.some((i) => i.symbol === symbol);
      if (!alreadyInBuiltIn) {
        const newInst: Instrument = {
          symbol,
          companyName: companyName.trim() || `${symbol} (CSV Imported)`,
          exchange: 'NSE',
          sector: sector || 'Custom',
          industry: 'CSV Imported Equity',
          marketCapCr: 0,
          indexes: ['NIFTY_500'],
          dataSource: 'CSV Import',
          updatedAtUtc: new Date().toISOString(),
          basePrice: candles[candles.length - 1]?.close ?? 100,
          seed: symbol.split('').reduce((a, c) => a + c.charCodeAt(0), 500),
          fundamentals: {
            pe: null,
            pb: null,
            roe: null,
            roce: null,
            debtToEquity: null,
            operatingMargin: null,
            revenueGrowthYoY: null,
            profitGrowthYoY: null,
            promoterHolding: null,
            promoterPledge: null,
            dividendYield: null,
            publishedDate: 'N/A',
            sourceLabel: 'Unavailable (CSV OHLCV Only)',
          },
        };
        setCustomInstruments((prev) => {
          const filtered = prev.filter((i) => i.symbol !== symbol);
          const next = [newInst, ...filtered];
          saveJson(STORAGE_KEYS.customInstruments, next);
          return next;
        });
      }

      notify(`Imported ${candles.length} validated OHLCV candles for ${symbol}.`, 'success');
    },
    [notify]
  );

  // ================= PHASE 5: PAPER TRADES =================
  const openPaperTrade = useCallback(
    (payload: Omit<PaperTrade, 'id' | 'status' | 'openedAtUtc' | 'closedAtUtc' | 'exitPrice' | 'exitReason' | 'highestPriceSeen' | 'lowestPriceSeen' | 'exitNotes'>) => {
      const snap = dailySnapshotsBySymbol[payload.symbol];
      const now = new Date().toISOString();
      const trade: PaperTrade = {
        ...payload,
        id: `pt-${Date.now()}`,
        status: 'Open',
        openedAtUtc: now,
        closedAtUtc: null,
        exitPrice: null,
        exitReason: null,
        highestPriceSeen: Math.max(payload.entryPrice, snap?.high ?? payload.entryPrice),
        lowestPriceSeen: Math.min(payload.entryPrice, snap?.low ?? payload.entryPrice),
        exitNotes: '',
      };
      setPaperTrades((prev) => {
        const next = [trade, ...prev];
        saveJson(STORAGE_KEYS.paperTrades, next);
        return next;
      });
      notify(`Opened hypothetical paper trade for ${trade.symbol} (${trade.quantity} shares).`, 'success');
      return trade.id;
    },
    [dailySnapshotsBySymbol, notify]
  );

  const openPaperTradeFromPlan = useCallback(
    (plan: TradePlan) => {
      return openPaperTrade({
        symbol: plan.symbol,
        direction: plan.direction,
        timeframe: plan.timeframe,
        strategyName: plan.strategyName,
        linkedPlanId: plan.id,
        entryPrice: plan.entryPrice,
        stopLossPrice: plan.stopLossPrice,
        target1Price: plan.targets[0]?.price ?? plan.entryPrice * (plan.direction === 'bullish' ? 1.05 : 0.95),
        target2Price: plan.targets[1]?.price ?? null,
        quantity: Math.max(1, plan.positionSize),
        chargesAndSlippage: plan.estimatedChargesAndSlippage,
        entryNotes: plan.explanation || `Launched from saved trade plan (${plan.strategyName}).`,
      });
    },
    [openPaperTrade]
  );

  const closePaperTrade = useCallback(
    (tradeId: string, exitPrice: number, exitReason: PaperExitReason, exitNotes = '') => {
      const now = new Date().toISOString();
      setPaperTrades((prev) => {
        const next = prev.map((t) => {
          if (t.id !== tradeId) return t;
          return {
            ...t,
            status: 'Closed' as const,
            exitPrice,
            exitReason,
            exitNotes: exitNotes.trim(),
            closedAtUtc: now,
            highestPriceSeen: Math.max(t.highestPriceSeen, exitPrice),
            lowestPriceSeen: Math.min(t.lowestPriceSeen, exitPrice),
          };
        });
        saveJson(STORAGE_KEYS.paperTrades, next);
        return next;
      });
      notify(`Closed paper trade (${exitReason}).`, 'info');
    },
    [notify]
  );

  const updatePaperTradeExcursion = useCallback(
    (tradeId: string, highestPriceSeen: number, lowestPriceSeen: number) => {
      setPaperTrades((prev) => {
        const next = prev.map((t) =>
          t.id === tradeId ? { ...t, highestPriceSeen, lowestPriceSeen } : t
        );
        saveJson(STORAGE_KEYS.paperTrades, next);
        return next;
      });
    },
    []
  );

  const deletePaperTrade = useCallback(
    (tradeId: string) => {
      setPaperTrades((prev) => {
        const next = prev.filter((t) => t.id !== tradeId);
        saveJson(STORAGE_KEYS.paperTrades, next);
        return next;
      });
      notify('Paper trade removed.', 'info');
    },
    [notify]
  );

  // ================= PHASE 5: ALERTS & CHANNELS =================
  const createAlert = useCallback(
    (payload: Omit<PriceAlert, 'id' | 'status' | 'createdAtUtc' | 'lastTriggeredAtUtc' | 'triggerCount' | 'lastEvaluatedValue'>) => {
      const snap = dailySnapshotsBySymbol[payload.symbol];
      const alert: PriceAlert = {
        ...payload,
        id: `al-${Date.now()}`,
        status: 'Active',
        createdAtUtc: new Date().toISOString(),
        lastTriggeredAtUtc: null,
        triggerCount: 0,
        lastEvaluatedValue: snap?.close ?? null,
      };
      setAlerts((prev) => {
        const next = [alert, ...prev];
        saveJson(STORAGE_KEYS.alerts, next);
        return next;
      });
      notify(`Created alert for ${alert.symbol}.`, 'success');
    },
    [dailySnapshotsBySymbol, notify]
  );

  const toggleAlertStatus = useCallback((alertId: string, status: PriceAlert['status']) => {
    setAlerts((prev) => {
      const next = prev.map((a) => (a.id === alertId ? { ...a, status } : a));
      saveJson(STORAGE_KEYS.alerts, next);
      return next;
    });
  }, []);

  const deleteAlert = useCallback(
    (alertId: string) => {
      setAlerts((prev) => {
        const next = prev.filter((a) => a.id !== alertId);
        saveJson(STORAGE_KEYS.alerts, next);
        return next;
      });
      notify('Alert removed.', 'info');
    },
    [notify]
  );

  const updateAlertChannels = useCallback(
    (next: AlertChannelConfig) => {
      setAlertChannelsState(next);
      saveJson(STORAGE_KEYS.alertChannels, next);
      notify('Saved alert delivery channel preferences.', 'success');
    },
    [notify]
  );

  const evaluateAllAlerts = useCallback(() => {
    const now = new Date();
    const nowIso = now.toISOString();
    const newLogs: AlertLogItem[] = [];
    let skippedCooldown = 0;

    setAlerts((prev) => {
      const updated = prev.map((al) => {
        if (al.status === 'Snoozed') return al;
        const snap = dailySnapshotsBySymbol[al.symbol];
        if (!snap) return al;

        let observed = snap.close;
        let conditionMet = false;
        let reasonText = '';

        if (al.conditionType === 'price_above') {
          observed = snap.close;
          conditionMet = snap.close >= al.thresholdValue;
          reasonText = `Close ₹${snap.close.toFixed(2)} >= ₹${al.thresholdValue.toFixed(2)}`;
        } else if (al.conditionType === 'price_below' || al.conditionType === 'pattern_invalidation') {
          observed = snap.close;
          conditionMet = snap.close <= al.thresholdValue;
          reasonText =
            al.conditionType === 'pattern_invalidation'
              ? `Invalidation breached: ₹${snap.close.toFixed(2)} <= ₹${al.thresholdValue.toFixed(2)}`
              : `Close ₹${snap.close.toFixed(2)} <= ₹${al.thresholdValue.toFixed(2)}`;
        } else if (al.conditionType === 'proximity_pct') {
          const distPct = Math.abs((snap.close - al.thresholdValue) / Math.max(1, al.thresholdValue)) * 100;
          observed = Math.round(distPct * 100) / 100;
          conditionMet = distPct <= 1.5;
          reasonText = `Within ${distPct.toFixed(2)}% of ₹${al.thresholdValue.toFixed(2)}`;
        } else if (al.conditionType === 'rsi_above') {
          observed = snap.rsi14 ?? 0;
          conditionMet = snap.rsi14 !== null && snap.rsi14 >= al.thresholdValue;
          reasonText = `RSI(14) ${observed.toFixed(1)} >= ${al.thresholdValue}`;
        } else if (al.conditionType === 'rsi_below') {
          observed = snap.rsi14 ?? 100;
          conditionMet = snap.rsi14 !== null && snap.rsi14 <= al.thresholdValue;
          reasonText = `RSI(14) ${observed.toFixed(1)} <= ${al.thresholdValue}`;
        } else if (al.conditionType === 'rvol_above') {
          observed = snap.rvol;
          conditionMet = snap.rvol >= al.thresholdValue;
          reasonText = `RVOL ${snap.rvol.toFixed(2)}x >= ${al.thresholdValue}x`;
        } else if (
          al.conditionType === 'supertrend_up' ||
          al.conditionType === 'supertrend_down' ||
          al.conditionType === 'supertrend_change'
        ) {
          const stSeries = snap.series.supertrendDir;
          const curDirStr = stSeries[stSeries.length - 1] ?? snap.supertrendDir;
          const prevDirStr = stSeries[stSeries.length - 2] ?? curDirStr;
          const curDir = curDirStr === 'bullish' ? -1 : 1;
          const prevDir = prevDirStr === 'bullish' ? -1 : 1;
          observed = snap.supertrend ?? snap.close;
          if (al.conditionType === 'supertrend_up') {
            conditionMet = prevDir > curDir;
            reasonText = `The Supertrend value switched from Downtrend to Uptrend (₹${observed.toFixed(2)})`;
          } else if (al.conditionType === 'supertrend_down') {
            conditionMet = prevDir < curDir;
            reasonText = `The Supertrend value switched from Uptrend to Downtrend (₹${observed.toFixed(2)})`;
          } else {
            conditionMet = prevDir !== curDir;
            reasonText = `The Supertrend value switched from ${
              curDir < 0 ? 'Downtrend to Uptrend' : 'Uptrend to Downtrend'
            } (₹${observed.toFixed(2)})`;
          }
        }

        if (!conditionMet) {
          return { ...al, lastEvaluatedValue: observed };
        }

        // Cooldown deduplication check
        if (al.lastTriggeredAtUtc) {
          const elapsedMin = (now.getTime() - new Date(al.lastTriggeredAtUtc).getTime()) / 60000;
          if (elapsedMin < al.cooldownMinutes) {
            skippedCooldown += 1;
            return { ...al, lastEvaluatedValue: observed };
          }
        }

        const dispatched: string[] = [];
        if (al.channels.inApp && alertChannels.inAppEnabled) dispatched.push('In-App');
        if (al.channels.telegram && alertChannels.telegramEnabled) dispatched.push('Telegram (Queued)');
        if (al.channels.email && alertChannels.emailEnabled) dispatched.push('Email (Queued)');
        if (dispatched.length === 0) dispatched.push('In-App');

        newLogs.push({
          id: `alog-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          alertId: al.id,
          symbol: al.symbol,
          message: `${al.symbol}: ${reasonText}${al.referenceNote ? ` — ${al.referenceNote}` : ''}`,
          triggeredAtUtc: nowIso,
          observedValue: observed,
          channelsDispatched: dispatched,
        });

        return {
          ...al,
          status: 'Triggered' as const,
          lastTriggeredAtUtc: nowIso,
          triggerCount: al.triggerCount + 1,
          lastEvaluatedValue: observed,
        };
      });
      saveJson(STORAGE_KEYS.alerts, updated);
      return updated;
    });

    if (newLogs.length > 0) {
      setAlertLogs((prev) => {
        const next = [...newLogs, ...prev].slice(0, 60);
        saveJson(STORAGE_KEYS.alertLogs, next);
        return next;
      });
      notify(
        `${newLogs.length} alert${newLogs.length > 1 ? 's' : ''} triggered${
          skippedCooldown > 0 ? ` (${skippedCooldown} suppressed by cooldown)` : ''
        }.`,
        'warning'
      );
    } else if (skippedCooldown > 0) {
      notify(`Evaluation complete: ${skippedCooldown} matching alert(s) suppressed by cooldown deduplication.`, 'info');
    } else {
      notify('Evaluation complete: no new alerts triggered against current candle snapshot.', 'info');
    }
  }, [dailySnapshotsBySymbol, alertChannels, notify]);

  const clearAlertLogs = useCallback(() => {
    setAlertLogs([]);
    saveJson(STORAGE_KEYS.alertLogs, []);
    notify('Cleared alert trigger history.', 'info');
  }, [notify]);

  // ================= PHASE 5: RESEARCH JOURNAL =================
  const saveJournalEntry = useCallback(
    (
      payload: Omit<JournalEntry, 'id' | 'createdAtUtc' | 'updatedAtUtc'> & { id?: string }
    ) => {
      const now = new Date().toISOString();
      setJournalEntries((prev) => {
        const existing = payload.id ? prev.find((j) => j.id === payload.id) : undefined;
        let next: JournalEntry[];
        if (existing) {
          next = prev.map((j) =>
            j.id === existing.id ? { ...existing, ...payload, id: existing.id, updatedAtUtc: now } : j
          );
        } else {
          const entry: JournalEntry = {
            ...payload,
            id: `jrn-${Date.now()}`,
            createdAtUtc: now,
            updatedAtUtc: now,
          };
          next = [entry, ...prev];
        }
        saveJson(STORAGE_KEYS.journal, next);
        return next;
      });
      notify(`Saved journal entry "${payload.title}".`, 'success');
    },
    [notify]
  );

  const deleteJournalEntry = useCallback(
    (id: string) => {
      setJournalEntries((prev) => {
        const next = prev.filter((j) => j.id !== id);
        saveJson(STORAGE_KEYS.journal, next);
        return next;
      });
      notify('Deleted journal entry.', 'info');
    },
    [notify]
  );

  // ================= PHASE 6: HISTORICAL BACKTESTING =================
  const executeBacktest = useCallback(
    (config: BacktestConfig): BacktestResult | null => {
      const strategy = strategies.find((s) => s.id === config.strategyId);
      if (!strategy) {
        notify('Select a valid strategy before running a backtest.', 'danger');
        return null;
      }
      const result = runHistoricalBacktest(strategy, config, instruments, dailySnapshotsBySymbol);
      setBacktestHistory((prev) => {
        const next = [result, ...prev].slice(0, 12);
        saveJson(STORAGE_KEYS.backtests, next);
        return next;
      });
      notify(
        `Backtest complete: ${result.totalTrades} trades · Net ${result.netReturnPct >= 0 ? '+' : ''}${result.netReturnPct}% in ${result.durationMs}ms.`,
        result.netReturnPct >= 0 ? 'success' : 'warning'
      );
      return result;
    },
    [strategies, instruments, dailySnapshotsBySymbol, notify]
  );

  const deleteBacktestResult = useCallback((id: string) => {
    setBacktestHistory((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveJson(STORAGE_KEYS.backtests, next);
      return next;
    });
  }, []);

  const clearScanRuns = useCallback(() => {
    setScanRuns([]);
    saveJson(STORAGE_KEYS.scanRuns, []);
    notify('Cleared saved strategy scan history.', 'info');
  }, [notify]);

  const clearBacktestHistory = useCallback(() => {
    setBacktestHistory([]);
    saveJson(STORAGE_KEYS.backtests, []);
    notify('Cleared saved backtest runs.', 'info');
  }, [notify]);

  const exportWorkspaceBackup = useCallback(() => {
    const entries: Record<string, string> = {};
    const extraKeys = [
      'tradeforge_user_chart_config_v1',
      'tradeforge_user_chart_templates_v1',
      'tradeforge_user_active_template_v1',
      'tradeforge_chart_indicators_v1',
      'tradeforge_chartink_prompts_v2',
      'tradeforge_custom_universe_v1',
      PAGE_STATE_STORAGE_KEY,
    ];
    const allKeys = [...Object.values(STORAGE_KEYS), ...extraKeys];
    for (const key of allKeys) {
      try {
        const val = localStorage.getItem(key);
        if (val !== null) entries[key] = val;
      } catch {
        // Ignore read error
      }
    }
    return {
      app: 'TradeForge',
      schemaVersion: 1,
      exportedAtUtc: new Date().toISOString(),
      summary: {
        strategies: strategies.length,
        watchlists: watchlists.length,
        tradePlans: tradePlans.length,
        paperTrades: paperTrades.length,
        alerts: alerts.length,
        journalEntries: journalEntries.length,
        screenerPresets: screenerPresets.length,
        backtests: backtestHistory.length,
        customCsvSymbols: Object.keys(customCandlesBySymbol).length,
      },
      storage: entries,
    };
  }, [
    strategies.length,
    watchlists.length,
    tradePlans.length,
    paperTrades.length,
    alerts.length,
    journalEntries.length,
    screenerPresets.length,
    backtestHistory.length,
    customCandlesBySymbol,
  ]);

  const importWorkspaceBackup = useCallback(
    (payload: unknown): { ok: boolean; error?: string; restoredKeys?: number } => {
      if (!payload || typeof payload !== 'object') {
        return { ok: false, error: 'Backup file is not a valid JSON object.' };
      }
      const record = payload as { app?: string; storage?: Record<string, unknown> };
      if (record.app !== 'TradeForge' || !record.storage || typeof record.storage !== 'object') {
        return { ok: false, error: 'Unrecognized backup format. Please select a TradeForge JSON backup.' };
      }
      const allowedKeys = new Set<string>([
        ...Object.values(STORAGE_KEYS),
        'tradeforge_user_chart_config_v1',
        'tradeforge_user_chart_templates_v1',
        'tradeforge_user_active_template_v1',
        'tradeforge_chart_indicators_v1',
        'tradeforge_chartink_prompts_v2',
        'tradeforge_custom_universe_v1',
        PAGE_STATE_STORAGE_KEY,
      ]);
      let count = 0;
      for (const [k, v] of Object.entries(record.storage)) {
        if (!allowedKeys.has(k) || typeof v !== 'string') continue;
        try {
          localStorage.setItem(k, v);
          count += 1;
        } catch {
          return { ok: false, error: 'Browser storage quota exceeded while restoring backup.' };
        }
      }
      if (count === 0) {
        return { ok: false, error: 'No recognizable TradeForge settings were found in this backup.' };
      }
      notify(`Restored ${count} workspace records. Reloading...`, 'success');
      window.setTimeout(() => window.location.reload(), 450);
      return { ok: true, restoredKeys: count };
    },
    [notify]
  );

  const updateWorkspaceDefaults = useCallback(
    (
      patch: {
        chartink?: Partial<WorkspaceDefaults['chartink']>;
        scanner?: Partial<WorkspaceDefaults['scanner']>;
        backtest?: Partial<WorkspaceDefaults['backtest']>;
        general?: Partial<WorkspaceDefaults['general']>;
      },
      toastLabel?: string
    ) => {
      setWorkspaceDefaultsState((prev) => {
        const next: WorkspaceDefaults = {
          chartink: { ...prev.chartink, ...(patch.chartink ?? {}) },
          scanner: { ...prev.scanner, ...(patch.scanner ?? {}) },
          backtest: { ...prev.backtest, ...(patch.backtest ?? {}) },
          general: { ...prev.general, ...(patch.general ?? {}) },
        };
        saveJson(STORAGE_KEYS.workspaceDefaults, next);
        return next;
      });
      if (toastLabel) {
        notify(toastLabel, 'success');
      }
    },
    [notify]
  );

  const resetWorkspaceDefaultsSection = useCallback(
    (section: keyof WorkspaceDefaults | 'all') => {
      setWorkspaceDefaultsState((prev) => {
        const next: WorkspaceDefaults =
          section === 'all'
            ? mergeWorkspaceDefaults({})
            : {
                ...prev,
                [section]: { ...DEFAULT_WORKSPACE_DEFAULTS[section] },
              };
        saveJson(STORAGE_KEYS.workspaceDefaults, next);
        return next;
      });
      notify(
        section === 'chartink'
          ? 'Restored Chartink Screener defaults.'
          : section === 'all'
            ? 'Restored all workspace default settings.'
            : `Restored ${section} default settings.`,
        'info'
      );
    },
    [notify]
  );

  const indexSnapshotsRef = useRef(indexSnapshots);
  indexSnapshotsRef.current = indexSnapshots;

  const applyConstituentListDiff = useCallback(
    (
      indexId: TrackedNiftyIndexId,
      nextList: IndexConstituentItem[],
      source: IndexChangeEvent['source'],
      notePrefix?: string
    ) => {
      const prevList = indexSnapshotsRef.current[indexId] ?? [];
      const prevMap = new Map<string, IndexConstituentItem>(
        prevList.map((item) => [item.symbol.toUpperCase(), item])
      );
      const nextMap = new Map<string, IndexConstituentItem>();
      const cleanedNext: IndexConstituentItem[] = [];
      for (const item of nextList) {
        const sym = item.symbol.trim().toUpperCase();
        if (!sym || nextMap.has(sym)) continue;
        const normalized: IndexConstituentItem = {
          symbol: sym,
          companyName: item.companyName?.trim() || sym,
          sector: item.sector?.trim() || 'NSE Equity',
          isin: item.isin,
        };
        nextMap.set(sym, normalized);
        cleanedNext.push(normalized);
      }

      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const newEvents: IndexChangeEvent[] = [];

      for (const [sym, item] of nextMap.entries()) {
        if (!prevMap.has(sym)) {
          newEvents.push({
            id: `idx-${indexId}-add-${sym}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            indexId,
            symbol: sym,
            companyName: item.companyName,
            sector: item.sector,
            action: 'ADDED',
            effectiveDate: today,
            detectedAtUtc: nowIso,
            source,
            note: notePrefix
              ? `${notePrefix}: added to ${indexId.replace('_', ' ')}`
              : `Added to ${indexId.replace('_', ' ')}`,
          });
        }
      }

      for (const [sym, item] of prevMap.entries()) {
        if (!nextMap.has(sym)) {
          newEvents.push({
            id: `idx-${indexId}-rem-${sym}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            indexId,
            symbol: sym,
            companyName: item.companyName,
            sector: item.sector,
            action: 'REMOVED',
            effectiveDate: today,
            detectedAtUtc: nowIso,
            source,
            note: notePrefix
              ? `${notePrefix}: removed from ${indexId.replace('_', ' ')}`
              : `Removed from ${indexId.replace('_', ' ')}`,
          });
        }
      }

      setIndexSnapshotsState((prev) => {
        const updated = { ...prev, [indexId]: cleanedNext };
        saveJson(STORAGE_KEYS.indexSnapshots, updated);
        return updated;
      });

      if (newEvents.length > 0) {
        setIndexChangesState((prev) => {
          const updated = [...newEvents, ...prev].slice(0, 500);
          saveJson(STORAGE_KEYS.indexChanges, updated);
          return updated;
        });
      }

      return {
        added: newEvents.filter((e) => e.action === 'ADDED').length,
        removed: newEvents.filter((e) => e.action === 'REMOVED').length,
      };
    },
    []
  );

  const addConstituentToIndex = useCallback(
    (
      indexId: TrackedNiftyIndexId,
      symbolRaw: string,
      companyName?: string,
      sector?: string,
      note?: string
    ) => {
      const symbol = symbolRaw.trim().toUpperCase().replace(/[^A-Z0-9&-]/g, '');
      if (!symbol) return false;
      const current = indexSnapshotsRef.current[indexId] ?? [];
      if (current.some((c) => c.symbol === symbol)) {
        notify(`${symbol} is already in ${indexId.replace('_', ' ')}.`, 'warning');
        return false;
      }
      const nextItem: IndexConstituentItem = {
        symbol,
        companyName: companyName?.trim() || symbol,
        sector: sector?.trim() || 'NSE Equity',
      };
      const updatedList = [nextItem, ...current];
      setIndexSnapshotsState((prev) => {
        const next = { ...prev, [indexId]: updatedList };
        saveJson(STORAGE_KEYS.indexSnapshots, next);
        return next;
      });
      const nowIso = new Date().toISOString();
      const ev: IndexChangeEvent = {
        id: `idx-${indexId}-add-${symbol}-${Date.now()}`,
        indexId,
        symbol,
        companyName: nextItem.companyName,
        sector: nextItem.sector,
        action: 'ADDED',
        effectiveDate: nowIso.slice(0, 10),
        detectedAtUtc: nowIso,
        source: 'Manual',
        note: note?.trim() || `Added to ${indexId.replace('_', ' ')}`,
      };
      setIndexChangesState((prev) => {
        const next = [ev, ...prev].slice(0, 500);
        saveJson(STORAGE_KEYS.indexChanges, next);
        return next;
      });
      notify(`Recorded addition: ${symbol} → ${indexId.replace('_', ' ')}.`, 'success');
      return true;
    },
    [notify]
  );

  const removeConstituentFromIndex = useCallback(
    (indexId: TrackedNiftyIndexId, symbolRaw: string, note?: string) => {
      const symbol = symbolRaw.trim().toUpperCase();
      const current = indexSnapshotsRef.current[indexId] ?? [];
      const existing = current.find((c) => c.symbol === symbol);
      if (!existing) return false;
      const updatedList = current.filter((c) => c.symbol !== symbol);
      setIndexSnapshotsState((prev) => {
        const next = { ...prev, [indexId]: updatedList };
        saveJson(STORAGE_KEYS.indexSnapshots, next);
        return next;
      });
      const nowIso = new Date().toISOString();
      const ev: IndexChangeEvent = {
        id: `idx-${indexId}-rem-${symbol}-${Date.now()}`,
        indexId,
        symbol: existing.symbol,
        companyName: existing.companyName,
        sector: existing.sector,
        action: 'REMOVED',
        effectiveDate: nowIso.slice(0, 10),
        detectedAtUtc: nowIso,
        source: 'Manual',
        note: note?.trim() || `Removed from ${indexId.replace('_', ' ')}`,
      };
      setIndexChangesState((prev) => {
        const next = [ev, ...prev].slice(0, 500);
        saveJson(STORAGE_KEYS.indexChanges, next);
        return next;
      });
      notify(`Recorded removal: ${symbol} removed from ${indexId.replace('_', ' ')}.`, 'info');
      return true;
    },
    [notify]
  );

  const deleteIndexChangeEvent = useCallback((id: string) => {
    setIndexChangesState((prev) => {
      const next = prev.filter((e) => e.id !== id);
      saveJson(STORAGE_KEYS.indexChanges, next);
      return next;
    });
  }, []);

  const syncLiveIndexConstituents = useCallback(
    async (forceRefresh = true) => {
      if (import.meta.env.VITE_STATIC_PAGES === 'true') {
        notify(
          'Live NSE CSV sync requires the backend server (e.g. Render.com). You can still log or compare index lists below.',
          'warning'
        );
        return { ok: false, totalAdded: 0, totalRemoved: 0 };
      }

      setIsSyncingIndexConstituents(true);
      try {
        const res = await fetch(
          `/api/market/index-constituents?index=ALL${forceRefresh ? '&refresh=1' : ''}`
        );
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          notify(
            errJson.error || 'Could not reach official NSE Indices CSV feed right now.',
            'warning'
          );
          return { ok: false, totalAdded: 0, totalRemoved: 0 };
        }
        const data = (await res.json()) as {
          fetchedAtUtc: string;
          indices: Partial<
            Record<
              TrackedNiftyIndexId,
              {
                indexId: TrackedNiftyIndexId;
                source: string;
                fetchedAtUtc: string;
                constituents: IndexConstituentItem[];
              }
            >
          >;
          failedIndices: TrackedNiftyIndexId[];
        };

        let totalAdded = 0;
        let totalRemoved = 0;
        const syncedCount = Object.keys(data.indices ?? {}).length;

        const order: TrackedNiftyIndexId[] = ['NIFTY_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500'];
        for (const id of order) {
          const entry = data.indices?.[id];
          if (!entry || !Array.isArray(entry.constituents) || entry.constituents.length === 0) {
            continue;
          }
          const diff = applyConstituentListDiff(
            id,
            entry.constituents,
            'Live NSE Sync',
            `Live sync (${entry.source})`
          );
          totalAdded += diff.added;
          totalRemoved += diff.removed;
        }

        const stamp = data.fetchedAtUtc || new Date().toISOString();
        setLastIndexSyncUtc(stamp);
        localStorage.setItem(STORAGE_KEYS.indexLastSync, stamp);

        if (totalAdded > 0 || totalRemoved > 0) {
          notify(
            `NSE Index Sync complete (${syncedCount}/4 indices): detected +${totalAdded} added and -${totalRemoved} removed stocks.`,
            'success'
          );
        } else {
          notify(
            `NSE Index Sync complete (${syncedCount}/4 indices): all constituents are up to date with no new changes.`,
            'info'
          );
        }
        return { ok: true, totalAdded, totalRemoved };
      } catch {
        notify('Network error while syncing live NSE constituent lists.', 'warning');
        return { ok: false, totalAdded: 0, totalRemoved: 0 };
      } finally {
        setIsSyncingIndexConstituents(false);
      }
    },
    [applyConstituentListDiff, notify]
  );

  const resetIndexTracking = useCallback(() => {
    const baseline = buildBaselineIndexSnapshots();
    setIndexSnapshotsState(baseline);
    saveJson(STORAGE_KEYS.indexSnapshots, baseline);
    setIndexChangesState(INITIAL_INDEX_CHANGE_HISTORY);
    saveJson(STORAGE_KEYS.indexChanges, INITIAL_INDEX_CHANGE_HISTORY);
    setLastIndexSyncUtc(null);
    localStorage.removeItem(STORAGE_KEYS.indexLastSync);
    notify('Restored baseline Nifty 50/100/200/500 snapshots & rebalance log.', 'info');
  }, [notify]);

  const resetAllLocalData = useCallback(() => {
    const extraKeys = [
      'tradeforge_user_chart_config_v1',
      'tradeforge_user_chart_templates_v1',
      'tradeforge_user_active_template_v1',
      'tradeforge_chart_indicators_v1',
      'tradeforge_chartink_prompts_v2',
      'tradeforge_custom_universe_v1',
      PAGE_STATE_STORAGE_KEY,
    ];
    [...Object.values(STORAGE_KEYS), ...extraKeys].forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  }, []);

  return {
    theme,
    resolvedTheme,
    setTheme,
    darkPalette,
    setDarkPalette,
    tableDensity,
    setTableDensity,
    activeExchange,
    setActiveExchange,
    autoRefreshEnabled,
    setAutoRefreshEnabled,
    refreshIntervalSec,
    setRefreshIntervalSec,
    liveIndices,
    isSyncingLive,
    isStreamConnected,
    lastTickLatencyMs,
    isFetchingSymbolChart,
    lastLiveSyncUtc,
    liveSyncError,
    liveUpdatedCount,
    syncLiveMarketData,
    syncLiveTicksNow,
    fetchLiveChartForSymbol,
    getChartHistoryRange,
    addLiveInstrument,
    instruments,
    dailySnapshotsBySymbol,
    scoresBySymbol,
    sectorStats,
    getSnapshotForTimeframe,
    strategies,
    saveStrategy,
    rollbackStrategyVersion,
    cloneStrategy,
    updateStrategyStatus,
    deleteDraftStrategy,
    scanRuns,
    isScanning,
    executeScan,
    clearScanRuns,
    watchlists,
    createWatchlist,
    deleteWatchlist,
    addSymbolToWatchlist,
    removeSymbolFromWatchlist,
    togglePinWatchlistItem,
    updateWatchlistItemNotes,
    tradePlans,
    saveTradePlan,
    updateTradePlanStatus,
    deleteTradePlan,
    paperTrades,
    openPaperTrade,
    openPaperTradeFromPlan,
    closePaperTrade,
    updatePaperTradeExcursion,
    deletePaperTrade,
    alerts,
    alertLogs,
    alertChannels,
    createAlert,
    toggleAlertStatus,
    deleteAlert,
    updateAlertChannels,
    evaluateAllAlerts,
    clearAlertLogs,
    journalEntries,
    saveJournalEntry,
    deleteJournalEntry,
    backtestHistory,
    executeBacktest,
    deleteBacktestResult,
    clearBacktestHistory,
    notes,
    addResearchNote,
    deleteResearchNote,
    screenerPresets,
    saveScreenerPreset,
    deleteScreenerPreset,
    scoreWeights,
    updateScoreWeights,
    riskDefaults,
    updateRiskDefaults,
    workspaceDefaults,
    updateWorkspaceDefaults,
    resetWorkspaceDefaultsSection,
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
    importCsvCandles,
    customCandlesBySymbol,
    exportWorkspaceBackup,
    importWorkspaceBackup,
    resetAllLocalData,
    toasts,
    notify,
    dismissToast,
  };
}

export type TradeForgeStore = ReturnType<typeof useTradeForgeStore>;
