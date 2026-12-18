import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  Logical,
  LogicalRange,
  SeriesMarker,
  TickMarkType,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import {
  ArrowDownRight,
  ArrowDownToLine,
  ArrowUpRight,
  ArrowUpToLine,
  BookmarkCheck,
  Calendar,
  Camera,
  CandlestickChart,
  Check,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  Layers,
  Loader2,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Pause,
  Percent,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Rewind,
  RotateCcw,
  Ruler,
  Save,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Target,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import {
  AutoDrawingConfig,
  ChartAnchorPoint,
  ChartDrawing,
  computeAnchoredVwapSeries,
  computeAutoFibonacci,
  computeAutoParallelChannel,
  computeAutoSupportResistance,
  computeAutoTrendlines,
  computeBarsPatternProjection,
  computeGhostFeedProjection,
  computePriceForecast,
  computeVolumeProfile,
  createPositionAnchors,
  defaultColorForTool,
  DRAWING_PALETTE,
  DrawingKind,
  DrawingToolId,
  FIB_LEVELS,
  ForecastModelType,
  formatChartDateLabel,
  formatForecastDuration,
  generateFutureBarTimestamps,
  loadManualDrawings,
  requiredClicksForTool,
  resolveAnchorLogical,
  resolveLogicalTimestamp,
  saveManualDrawings,
  snapPointToCandle,
  toolHintText,
} from '../engine/chartDrawings';
import {
  ChartIndicatorInstance,
  ChartIndicatorType,
  computeChartIndicator,
  ComputedIndicatorResult,
  createIndicatorInstance,
  formatIndicatorTitle,
  getDefaultIndicators,
  getThemeIndicatorColors,
  INDICATOR_CATALOG_MAP,
  IndicatorLineStyle,
  IndicatorLineWidth,
  saveIndicators,
} from '../engine/chartIndicators';
import { computeMACrossoverStrategy } from '../engine/indicators';
import { formatCompactNumber, formatINR, formatIST } from '../engine/risk';
import {
  CHART_CONFIG_UPDATED_EVENT,
  clearUserDefaultChartConfig,
  deleteChartTemplate,
  getActiveTemplateId,
  getDefaultUserChartConfig,
  getFactoryDefaultUserChartConfig,
  hasUserDefaultChartConfig,
  IndicatorPanelPosition,
  loadSavedChartTemplates,
  loadUserChartConfig,
  loadUserDefaultChartConfig,
  saveChartTemplate,
  SavedChartTemplate,
  savePreferredDateRangePreset,
  savePreferredHistoryRange,
  saveUserChartConfig,
  saveUserDefaultChartConfig,
  setActiveTemplateId,
  UserChartConfig,
} from '../engine/userChartConfig';
import {
  CandlestickInputKey,
  CHART_DATE_RANGE_MAP,
  CHART_DATE_RANGE_PRESETS,
  ChartDateRangePreset,
  ChartHistoryRange,
  compareHistoryRangeDepth,
  DEFAULT_HISTORY_RANGE,
  getNextHistoryRange,
  MACrossoverConfig,
  MovingAverageType,
  TechnicalSnapshot,
  Timeframe,
  TradePlan,
} from '../types/tradeforge';
import { IndicatorLibraryModal } from './IndicatorLibraryModal';
import { PositionToolEditorBar } from './PositionToolEditorBar';
import { TradingViewDrawingRail } from './TradingViewDrawingRail';

interface LightweightChartPanelProps {
  snapshot: TechnicalSnapshot;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  historyRange?: ChartHistoryRange;
  isLoadingMoreHistory?: boolean;
  onChangeHistoryRange?: (range: ChartHistoryRange) => void;
  resolvedTheme: 'light' | 'dark';
  darkPalette?: string;
  activeTradePlan?: TradePlan | null;
  titleLabel?: string;
  headerSlot?: React.ReactNode;
  priceFormatter?: (val: number) => string;
  studioMode?: boolean;
  onOpenStudio?: () => void;
  onQuickTrade?: (side: 'BUY' | 'SELL', price: number) => void;
  onOpenSeasonality?: () => void;
}

interface OverlayToggles {
  maCrossover: boolean;
  candlestickPatterns: boolean;
  chartPatterns: boolean;
  tradePlanLines: boolean;
}

const mapLineStyle = (style?: 'solid' | 'dashed' | 'dotted'): LineStyle => {
  if (style === 'dashed') return LineStyle.Dashed;
  if (style === 'dotted') return LineStyle.Dotted;
  return LineStyle.Solid;
};

interface SubPaneHandle {
  chart: IChartApi;
  futureTimelineSeries: ISeriesApi<'Line'>;
  lineSeriesMap: Map<string, ISeriesApi<'Line'>>;
  histSeries: ISeriesApi<'Histogram'> | null;
  refLines: IPriceLine[];
}

const FUTURE_TIMELINE_BARS = 120;

const QUICK_INDICATOR_BUTTONS: { type: ChartIndicatorType; label: string }[] = [
  { type: 'vwap', label: 'VWAP' },
  { type: 'supertrend', label: 'Supertrend' },
  { type: 'volma', label: 'Vol Avg' },
  { type: 'bb', label: 'BB' },
  { type: 'rsi', label: 'RSI' },
  { type: 'macd', label: 'MACD' },
];

type CandleInputState = Record<CandlestickInputKey, boolean>;
type ChartPatternInputState = Record<string, boolean>;
type PatternDirectionFilter = 'all' | 'bullish' | 'bearish';

const CANDLE_INPUT_META: {
  key: CandlestickInputKey;
  label: string;
  tag: string;
  group: 'Single' | 'Double' | 'Triple';
}[] = [
  { key: 'marubozu', label: 'Marubozu', tag: 'MaruB', group: 'Single' },
  { key: 'doji', label: 'Doji', tag: 'Doji', group: 'Single' },
  { key: 'hammer', label: 'Hammer', tag: 'Hammer', group: 'Single' },
  { key: 'hangingMan', label: 'Hanging Man', tag: 'HangMan', group: 'Single' },
  { key: 'invHammer', label: 'Inverted Hammer', tag: 'InvHam', group: 'Single' },
  { key: 'shootingStar', label: 'Shooting Star', tag: 'ShootnStar', group: 'Single' },
  { key: 'engulfing', label: 'Engulfing (Bull/Bear)', tag: 'Engulf', group: 'Double' },
  { key: 'harami', label: 'Harami (Bull/Bear)', tag: 'Harami', group: 'Double' },
  { key: 'morningStar', label: 'Morning Star', tag: 'M-Star', group: 'Triple' },
  { key: 'eveningStar', label: 'Evening Star', tag: 'E-Star', group: 'Triple' },
];

const DEFAULT_CANDLE_INPUTS: CandleInputState = {
  marubozu: true,
  doji: true,
  hammer: true,
  hangingMan: true,
  invHammer: true,
  shootingStar: true,
  engulfing: true,
  harami: true,
  morningStar: true,
  eveningStar: true,
};

const CHART_PATTERN_META: {
  key: string;
  label: string;
  group: 'Breakout & Range' | 'Reversal' | 'Triangles & Wedges';
}[] = [
  { key: 'Resistance Breakout', label: 'Resistance Breakout', group: 'Breakout & Range' },
  { key: 'Support Breakdown', label: 'Support Breakdown', group: 'Breakout & Range' },
  { key: 'Rectangle Consolidation', label: 'Rectangle Consolidation', group: 'Breakout & Range' },
  { key: 'Double Bottom', label: 'Double Bottom', group: 'Reversal' },
  { key: 'Double Top', label: 'Double Top', group: 'Reversal' },
  { key: 'Head & Shoulders', label: 'Head & Shoulders', group: 'Reversal' },
  { key: 'Inverse Head & Shoulders', label: 'Inverse Head & Shoulders', group: 'Reversal' },
  { key: 'Cup & Handle', label: 'Cup & Handle', group: 'Reversal' },
  { key: 'Ascending Triangle', label: 'Ascending Triangle', group: 'Triangles & Wedges' },
  { key: 'Descending Triangle', label: 'Descending Triangle', group: 'Triangles & Wedges' },
  { key: 'Symmetrical Triangle', label: 'Symmetrical Triangle', group: 'Triangles & Wedges' },
  { key: 'Rising Wedge', label: 'Rising Wedge', group: 'Triangles & Wedges' },
  { key: 'Falling Wedge', label: 'Falling Wedge', group: 'Triangles & Wedges' },
];

const DEFAULT_CHART_PATTERN_INPUTS: ChartPatternInputState = Object.fromEntries(
  CHART_PATTERN_META.map((item) => [item.key, true])
);


const CANDLE_STORAGE_KEY = 'tradeforge_candle_inputs_v1';
const CHART_PATTERN_STORAGE_KEY = 'tradeforge_chart_pattern_inputs_v1';
const PATTERN_DIR_STORAGE_KEY = 'tradeforge_pattern_dir_v1';
const MA_CROSSOVER_STORAGE_KEY = 'tradeforge_ma_crossover_v1';

const DEFAULT_MA_CROSSOVER_CONFIG: MACrossoverConfig = {
  fastLength: 9,
  slowLength: 21,
  maType: 'SMA',
};

const MA_TYPE_OPTIONS: MovingAverageType[] = ['SMA', 'EMA', 'WMA', 'VWMA'];

type AutoToggleKey = 'autoSR' | 'autoChannel' | 'autoTrendlines' | 'autoFib';

interface FrozenAutoSnapshot {
  sr: ChartDrawing[] | null;
  channel: ChartDrawing[] | null;
  trendlines: ChartDrawing[] | null;
  fib: ChartDrawing[] | null;
  refreshedAt: string | null;
}

const formatAutoClock = () =>
  new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

const computeAutoSlot = (
  key: AutoToggleKey,
  candles: TechnicalSnapshot['candles'],
  lookback: AutoDrawingConfig['lookback']
): ChartDrawing[] => {
  if (key === 'autoSR') return computeAutoSupportResistance(candles, lookback);
  if (key === 'autoChannel') {
    const ch = computeAutoParallelChannel(candles, lookback);
    return ch ? [ch] : [];
  }
  if (key === 'autoTrendlines') return computeAutoTrendlines(candles, lookback);
  const fib = computeAutoFibonacci(candles, lookback);
  return fib ? [fib] : [];
};

export function LightweightChartPanel({
  snapshot,
  timeframe,
  onChangeTimeframe,
  historyRange,
  isLoadingMoreHistory = false,
  onChangeHistoryRange,
  resolvedTheme,
  darkPalette,
  activeTradePlan,
  titleLabel,
  headerSlot,
  priceFormatter = formatINR,
  studioMode = false,
  onOpenStudio,
  onQuickTrade,
  onOpenSeasonality,
}: LightweightChartPanelProps) {
  const mainContainerRef = useRef<HTMLDivElement>(null);
  const subPaneContainerMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const mainChartApiRef = useRef<IChartApi | null>(null);
  const mainSeriesApiRef = useRef<ISeriesApi<'Candlestick' | 'Line'> | null>(null);
  const rafRedrawRef = useRef<number | null>(null);
  const candleMapRef = useRef<Map<number, TechnicalSnapshot['candles'][number]>>(new Map());
  const savedVisibleRangeRef = useRef<{ key: string; range: LogicalRange } | null>(null);
  const effectiveHistoryRange = historyRange ?? DEFAULT_HISTORY_RANGE[timeframe];
  const historyRangeRef = useRef<ChartHistoryRange>(effectiveHistoryRange);
  historyRangeRef.current = effectiveHistoryRange;
  const isLoadingMoreHistoryRef = useRef<boolean>(isLoadingMoreHistory);
  isLoadingMoreHistoryRef.current = isLoadingMoreHistory;
  const onChangeHistoryRangeRef = useRef(onChangeHistoryRange);
  onChangeHistoryRangeRef.current = onChangeHistoryRange;
  const lastAutoExpandAtRef = useRef<number>(0);
  const pendingFitAfterRangeClickRef = useRef<boolean>(false);
  const chartHandlesRef = useRef<{
    mainChart: IChartApi;
    mainSeries: ISeriesApi<'Candlestick' | 'Line'>;
    futureTimelineSeries: ISeriesApi<'Line'>;
    volSeries: ISeriesApi<'Histogram'>;
    maFastSeries: ISeriesApi<'Line'>;
    maSlowSeries: ISeriesApi<'Line'>;
    dynamicOverlaySeries: Map<string, ISeriesApi<'Line'>>;
    markersPlugin: ISeriesMarkersPluginApi<Time>;
    tradePlanLines: IPriceLine[];
    subPaneHandles: Map<string, SubPaneHandle>;
    colors: {
      isDark: boolean;
      upColor: string;
      downColor: string;
      primaryColor: string;
      secondaryColor: string;
      warningColor: string;
    };
    chartKey: string;
    hasInitialData: boolean;
    isApplyingRange: boolean;
    firstCandleTime: number | null;
  } | null>(null);

  // Hydrate complete saved user chart configuration once on mount so changing stocks or views never resets user settings
  const initialConfigRef = useRef<UserChartConfig | null>(null);
  if (initialConfigRef.current === null) {
    initialConfigRef.current = loadUserChartConfig(studioMode);
  }
  const initialCfg = initialConfigRef.current;

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chartType, setChartType] = useState<'candlestick' | 'line'>(initialCfg.chartType);
  const [showDrawingRail, setShowDrawingRail] = useState(initialCfg.showDrawingRail);
  const [showDrawingsDrawer, setShowDrawingsDrawer] = useState(initialCfg.showDrawingsDrawer);
  const [indicatorPanelPosition, setIndicatorPanelPosition] = useState<IndicatorPanelPosition>(
    initialCfg.indicatorPanelPosition
  );
  const [rightPanelTab, setRightPanelTab] = useState<'indicators' | 'drawings'>('drawings');
  const [showAutoMenu, setShowAutoMenu] = useState(false);
  const [showMACrossoverPanel, setShowMACrossoverPanel] = useState(false);
  const [showIndicatorsModal, setShowIndicatorsModal] = useState(false);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [activeDateRangePreset, setActiveDateRangePreset] = useState<ChartDateRangePreset>(
    initialCfg.defaultRangePreset
  );
  const pendingDateRangePresetRef = useRef<ChartDateRangePreset | null>(
    initialCfg.defaultRangePreset
  );
  const lastLocalBroadcastAtRef = useRef<number>(0);
  const [hasCustomDefault, setHasCustomDefault] = useState<boolean>(() =>
    hasUserDefaultChartConfig()
  );
  const [customDefaultSummary, setCustomDefaultSummary] = useState<UserChartConfig | null>(() =>
    loadUserDefaultChartConfig(studioMode)
  );
  const [savedTemplates, setSavedTemplates] = useState<SavedChartTemplate[]>(() =>
    loadSavedChartTemplates()
  );
  const [activeTemplateId, setActiveTemplateIdState] = useState<string | null>(() =>
    getActiveTemplateId()
  );
  const [newTemplateName, setNewTemplateName] = useState('');
  const [configSavedNotice, setConfigSavedNotice] = useState<string | null>(null);
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [activeIndicators, setActiveIndicators] = useState<ChartIndicatorInstance[]>(
    initialCfg.activeIndicators
  );

  const [maCrossoverConfig, setMaCrossoverConfig] = useState<MACrossoverConfig>(
    initialCfg.maCrossoverConfig
  );

  const [maCrossoverShowLabels, setMaCrossoverShowLabels] = useState<boolean>(
    initialCfg.maCrossoverShowLabels
  );

  const [overlays, setOverlays] = useState<OverlayToggles>(initialCfg.overlays);

  // Auto Drawings Configuration (Auto S/R, Auto Parallel Channel, Auto Trendlines, Auto Fib)
  const [autoConfig, setAutoConfig] = useState<AutoDrawingConfig>(initialCfg.autoConfig);

  // Frozen Auto Drawings Snapshot — never recalculates automatically on live ticks;
  // refreshes only when user explicitly clicks a toggle, Lookback, or Refresh Auto.
  const candlesRef = useRef(snapshot.candles);
  candlesRef.current = snapshot.candles;
  const autoConfigRef = useRef(autoConfig);
  autoConfigRef.current = autoConfig;
  const hydratedAutoKeyRef = useRef<string | null>(
    snapshot.candles.length > 0
      ? `${snapshot.symbol}|${timeframe}|${initialCfg.autoConfig.lookback}`
      : null
  );

  const [frozenAuto, setFrozenAuto] = useState<FrozenAutoSnapshot>(() => {
    if (snapshot.candles.length === 0) {
      return { sr: null, channel: null, trendlines: null, fib: null, refreshedAt: null };
    }
    const cfg = initialCfg.autoConfig;
    return {
      sr: cfg.autoSR ? computeAutoSlot('autoSR', snapshot.candles, cfg.lookback) : null,
      channel: cfg.autoChannel ? computeAutoSlot('autoChannel', snapshot.candles, cfg.lookback) : null,
      trendlines: cfg.autoTrendlines
        ? computeAutoSlot('autoTrendlines', snapshot.candles, cfg.lookback)
        : null,
      fib: cfg.autoFib ? computeAutoSlot('autoFib', snapshot.candles, cfg.lookback) : null,
      refreshedAt: formatAutoClock(),
    };
  });

  // Manual TradingView Drawing State
  const [activeTool, setActiveTool] = useState<DrawingToolId>('cursor');
  const [magnetEnabled, setMagnetEnabled] = useState<boolean>(initialCfg.magnetEnabled);
  const [manualDrawings, setManualDrawings] = useState<ChartDrawing[]>(() =>
    loadManualDrawings(snapshot.symbol, timeframe)
  );
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<ChartAnchorPoint[]>([]);
  const [cursorAnchor, setCursorAnchor] = useState<ChartAnchorPoint | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<{
    drawingId: string;
    pointIndex: number;
  } | null>(null);
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number }>({
    width: 0,
    height: studioMode ? 520 : 390,
  });
  const [renderTick, setRenderTick] = useState(0);

  const [showCandleSettings, setShowCandleSettings] = useState(false);
  const patternBtnRef = useRef<HTMLButtonElement | null>(null);
  const patternDropdownRef = useRef<HTMLDivElement | null>(null);
  const [patternDropdownPos, setPatternDropdownPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({ top: 96, left: 16, maxHeight: 440 });
  const [patternSearch, setPatternSearch] = useState('');
  const [showDetectedPatternsOnly, setShowDetectedPatternsOnly] = useState(false);
  const [patternDirection, setPatternDirection] = useState<PatternDirectionFilter>(
    initialCfg.patternDirection
  );
  const [candleInputs, setCandleInputs] = useState<CandleInputState>(initialCfg.candleInputs);
  const [chartPatternInputs, setChartPatternInputs] = useState<ChartPatternInputState>(
    initialCfg.chartPatternInputs
  );

  // Position floating Patterns dropdown under toolbar button & dismiss on outside click / Escape
  useEffect(() => {
    if (!showCandleSettings) return;
    const updatePosition = () => {
      const btn = patternBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const dropdownWidth = Math.min(340, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - dropdownWidth - 12));
      const top = Math.min(rect.bottom + 6, window.innerHeight - 220);
      const maxHeight = Math.max(240, Math.min(500, window.innerHeight - top - 16));
      setPatternDropdownPos({ top, left, maxHeight });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        patternDropdownRef.current?.contains(target) ||
        patternBtnRef.current?.contains(target)
      ) {
        return;
      }
      setShowCandleSettings(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCandleSettings(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCandleSettings]);

  const [hoveredBar, setHoveredBar] = useState<{
    index: number;
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  } | null>(null);

  // TradingView-style UI states: collapsible on-chart legend, BUY/SELL buttons, drawing lock/hide, redo stack, Bar Replay, IST clock
  const [legendExpanded, setLegendExpanded] = useState(true);
  const [showBuySellBar, setShowBuySellBar] = useState(true);
  const [drawingsHidden, setDrawingsHidden] = useState(false);
  const [drawingTextHidden, setDrawingTextHidden] = useState(false);
  const [drawingsLocked, setDrawingsLocked] = useState(false);
  const [redoDrawings, setRedoDrawings] = useState<ChartDrawing[]>([]);
  const [replayActive, setReplayActive] = useState(false);
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeedMs, setReplaySpeedMs] = useState<number>(450);
  const [nowClockMs, setNowClockMs] = useState<number>(() => Date.now());

  // TradingView-style Auto Price Forecast Cone state (persisted across stock switches)
  const [showAutoForecast, setShowAutoForecast] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tradeforge_auto_forecast_on_v1') === '1';
    } catch {
      return false;
    }
  });
  const [forecastHorizon, setForecastHorizon] = useState<10 | 20 | 30 | 40>(() => {
    try {
      const v = Number(localStorage.getItem('tradeforge_auto_forecast_horizon_v1'));
      return v === 10 || v === 20 || v === 30 || v === 40 ? v : 20;
    } catch {
      return 20;
    }
  });
  const [forecastModel, setForecastModel] = useState<ForecastModelType>(() => {
    try {
      const v = localStorage.getItem('tradeforge_auto_forecast_model_v1');
      return v === 'momentum' ? 'momentum' : 'linear';
    } catch {
      return 'linear';
    }
  });
  const [showForecastMenu, setShowForecastMenu] = useState(false);
  const forecastBtnRef = useRef<HTMLDivElement | null>(null);
  const forecastMenuRef = useRef<HTMLDivElement | null>(null);
  const [forecastMenuPos, setForecastMenuPos] = useState<{ top: number; left: number }>({
    top: 96,
    left: 200,
  });

  useEffect(() => {
    try {
      localStorage.setItem('tradeforge_auto_forecast_on_v1', showAutoForecast ? '1' : '0');
      localStorage.setItem('tradeforge_auto_forecast_horizon_v1', String(forecastHorizon));
      localStorage.setItem('tradeforge_auto_forecast_model_v1', forecastModel);
    } catch {
      // ignore storage errors
    }
  }, [showAutoForecast, forecastHorizon, forecastModel]);

  useEffect(() => {
    if (!showForecastMenu) return;
    const updatePos = () => {
      const el = forecastBtnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuW = 290;
      setForecastMenuPos({
        top: Math.min(rect.bottom + 6, window.innerHeight - 240),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - menuW - 12)),
      });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (forecastMenuRef.current?.contains(t) || forecastBtnRef.current?.contains(t)) return;
      setShowForecastMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowForecastMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showForecastMenu]);

  // Reset Bar Replay cleanly when symbol or timeframe changes
  useEffect(() => {
    setReplayActive(false);
    setReplayPlaying(false);
    setReplayCount(null);
    setRedoDrawings([]);
  }, [snapshot.symbol, timeframe]);

  // Live IST clock & intraday candle countdown ticker (1s)
  useEffect(() => {
    const id = window.setInterval(() => setNowClockMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Bar Replay playback interval
  useEffect(() => {
    if (!replayActive || !replayPlaying) return;
    const total = snapshot.candles.length;
    const id = window.setInterval(() => {
      setReplayCount((cur) => {
        const next = (cur ?? total) + 1;
        if (next >= total) {
          setReplayPlaying(false);
          return total;
        }
        return next;
      });
    }, replaySpeedMs);
    return () => window.clearInterval(id);
  }, [replayActive, replayPlaying, replaySpeedMs, snapshot.candles.length]);

  const displayCandles = useMemo(() => {
    if (!replayActive || replayCount === null) return snapshot.candles;
    const clamped = Math.max(15, Math.min(snapshot.candles.length, replayCount));
    return snapshot.candles.slice(0, clamped);
  }, [snapshot.candles, replayActive, replayCount]);

  // Precomputed future trading-session timestamps (IST, skipping weekends & after-hours)
  // used to populate future dates directly on the chart timeline and forecast labels.
  const futureTimestamps = useMemo(() => {
    const last = displayCandles[displayCandles.length - 1];
    if (!last) return [];
    return generateFutureBarTimestamps(last.time, timeframe, FUTURE_TIMELINE_BARS);
  }, [displayCandles, timeframe]);

  const formatLogicalDate = useCallback(
    (logical: number, includeYear = true): string => {
      const ts = resolveLogicalTimestamp(logical, displayCandles, timeframe, futureTimestamps);
      return formatChartDateLabel(ts, timeframe, includeYear);
    },
    [displayCandles, timeframe, futureTimestamps]
  );

  const handleToggleReplay = () => {
    if (replayActive) {
      setReplayActive(false);
      setReplayPlaying(false);
      setReplayCount(null);
      return;
    }
    const total = snapshot.candles.length;
    if (total < 25) return;
    setReplayActive(true);
    setReplayPlaying(false);
    setReplayCount(Math.max(20, Math.floor(total * 0.65)));
  };

  const handleScreenshot = () => {
    const chart = mainChartApiRef.current;
    if (!chart) return;
    try {
      const canvas = chart.takeScreenshot();
      const link = document.createElement('a');
      link.download = `${snapshot.symbol}_${timeframe}_TradeForge.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      flashConfigNotice('Screenshot saved');
    } catch {
      flashConfigNotice('Screenshot unavailable');
    }
  };

  // Auto-persist every user chart configuration change so switching stocks or views keeps exact settings
  const didMountUserConfigRef = useRef(false);
  useEffect(() => {
    if (!didMountUserConfigRef.current) {
      didMountUserConfigRef.current = true;
      return;
    }
    saveUserChartConfig(
      {
        chartType,
        timeframe,
        defaultRangePreset: activeDateRangePreset,
        overlays,
        maCrossoverConfig,
        maCrossoverShowLabels,
        autoConfig,
        activeIndicators,
        patternDirection,
        candleInputs,
        chartPatternInputs,
        magnetEnabled,
        showDrawingRail,
        showDrawingsDrawer,
        indicatorPanelPosition,
      },
      studioMode,
      false
    );
  }, [
    chartType,
    timeframe,
    activeDateRangePreset,
    overlays,
    maCrossoverConfig,
    maCrossoverShowLabels,
    autoConfig,
    activeIndicators,
    patternDirection,
    candleInputs,
    chartPatternInputs,
    magnetEnabled,
    showDrawingRail,
    showDrawingsDrawer,
    indicatorPanelPosition,
    studioMode,
  ]);

  const computeLogicalRangeForDatePreset = useCallback(
    (
      candles: TechnicalSnapshot['candles'],
      preset: ChartDateRangePreset,
      futureMargin: number
    ): LogicalRange | null => {
      if (candles.length === 0) return null;
      if (preset === 'MAX') {
        return {
          from: -2 as Logical,
          to: (candles.length - 1 + futureMargin) as Logical,
        };
      }
      const lastTime = candles[candles.length - 1].time;
      const IST_OFFSET = 19_800;
      let cutoffSec: number;
      if (preset === '1D') {
        cutoffSec = Math.floor((lastTime + IST_OFFSET) / 86_400) * 86_400 - IST_OFFSET;
      } else if (preset === 'YTD') {
        const d = new Date((lastTime + IST_OFFSET) * 1000);
        cutoffSec = Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1) / 1000) - IST_OFFSET;
      } else {
        const days = CHART_DATE_RANGE_MAP[preset].lookbackDays ?? 366;
        cutoffSec = lastTime - days * 86_400;
      }

      let startIdx = candles.findIndex((c) => c.time >= cutoffSec);
      if (startIdx < 0) startIdx = 0;
      const visibleBars = candles.length - startIdx;
      if (visibleBars < 8) {
        startIdx = Math.max(0, candles.length - Math.min(candles.length, 15));
      }
      const spanBars = Math.max(1, candles.length - startIdx);
      const rightPad = Math.min(futureMargin, Math.max(4, Math.round(spanBars * 0.12)));
      return {
        from: Math.max(-2, startIdx - 1) as Logical,
        to: (candles.length - 1 + rightPad) as Logical,
      };
    },
    []
  );

  // Listen for live Chart Defaults updates from Settings view or other chart instances
  useEffect(() => {
    const onExternalConfigUpdate = (ev: Event) => {
      if (Date.now() - lastLocalBroadcastAtRef.current < 150) return;
      const detail = (ev as CustomEvent<UserChartConfig>).detail;
      if (!detail) return;
      setChartType(detail.chartType);
      setOverlays(detail.overlays);
      setMaCrossoverConfig(detail.maCrossoverConfig);
      setMaCrossoverShowLabels(detail.maCrossoverShowLabels);
      setAutoConfig(detail.autoConfig);
      setActiveIndicators(detail.activeIndicators);
      setPatternDirection(detail.patternDirection);
      setCandleInputs(detail.candleInputs);
      setChartPatternInputs(detail.chartPatternInputs);
      setMagnetEnabled(detail.magnetEnabled);
      setShowDrawingRail(detail.showDrawingRail);
      setShowDrawingsDrawer(detail.showDrawingsDrawer);
      setIndicatorPanelPosition(detail.indicatorPanelPosition);
      setActiveDateRangePreset(detail.defaultRangePreset);
      setHasCustomDefault(hasUserDefaultChartConfig());
      setCustomDefaultSummary(loadUserDefaultChartConfig(studioMode));

      const spec = CHART_DATE_RANGE_MAP[detail.defaultRangePreset];
      pendingDateRangePresetRef.current = detail.defaultRangePreset;
      pendingFitAfterRangeClickRef.current = true;
      if (detail.timeframe !== timeframe) {
        onChangeTimeframe(detail.timeframe);
      } else if (
        spec &&
        onChangeHistoryRange &&
        compareHistoryRangeDepth(timeframe, historyRangeRef.current, spec.historyRange) < 0
      ) {
        onChangeHistoryRange(spec.historyRange);
      } else if (chartHandlesRef.current && candlesRef.current.length > 0) {
        const h = chartHandlesRef.current;
        const margin = Math.max(18, showAutoForecast ? forecastHorizon + 8 : 20);
        const target = computeLogicalRangeForDatePreset(
          candlesRef.current,
          detail.defaultRangePreset,
          margin
        );
        if (target) {
          h.mainChart.timeScale().setVisibleLogicalRange(target);
          h.subPaneHandles.forEach((pane) => {
            pane.chart.timeScale().setVisibleLogicalRange(target);
          });
          savedVisibleRangeRef.current = { key: h.chartKey, range: target };
          pendingDateRangePresetRef.current = null;
          pendingFitAfterRangeClickRef.current = false;
        }
      }
    };
    window.addEventListener(CHART_CONFIG_UPDATED_EVENT, onExternalConfigUpdate);
    return () => window.removeEventListener(CHART_CONFIG_UPDATED_EVENT, onExternalConfigUpdate);
  }, [
    studioMode,
    timeframe,
    onChangeTimeframe,
    onChangeHistoryRange,
    showAutoForecast,
    forecastHorizon,
    computeLogicalRangeForDatePreset,
  ]);

  const handleShiftIndicatorPosition = useCallback((nextPos: IndicatorPanelPosition) => {
    setIndicatorPanelPosition(nextPos);
    setLegendExpanded(true);
  }, []);

  const flashConfigNotice = useCallback((msg: string) => {
    setConfigSavedNotice(msg);
    window.setTimeout(() => {
      setConfigSavedNotice((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const handleSelectDateRangePreset = useCallback(
    (preset: ChartDateRangePreset) => {
      const spec = CHART_DATE_RANGE_MAP[preset];
      setActiveDateRangePreset(preset);
      savePreferredDateRangePreset(preset);
      pendingDateRangePresetRef.current = preset;
      pendingFitAfterRangeClickRef.current = true;

      if (spec.timeframe !== timeframe) {
        savePreferredHistoryRange(spec.timeframe, spec.historyRange);
        onChangeTimeframe(spec.timeframe);
        return;
      }

      const needsDeeperHistory =
        compareHistoryRangeDepth(timeframe, effectiveHistoryRange, spec.historyRange) < 0;
      if (needsDeeperHistory && onChangeHistoryRange) {
        savePreferredHistoryRange(timeframe, spec.historyRange);
        onChangeHistoryRange(spec.historyRange);
        return;
      }

      // Current candles already cover the requested range — zoom immediately
      const h = chartHandlesRef.current;
      const candles = candlesRef.current;
      if (h && candles.length > 0) {
        const margin = Math.max(18, showAutoForecast ? forecastHorizon + 8 : 20);
        const target = computeLogicalRangeForDatePreset(candles, preset, margin);
        if (target) {
          h.mainChart.timeScale().setVisibleLogicalRange(target);
          h.subPaneHandles.forEach((pane) => {
            pane.chart.timeScale().setVisibleLogicalRange(target);
          });
          savedVisibleRangeRef.current = { key: h.chartKey, range: target };
          pendingDateRangePresetRef.current = null;
          pendingFitAfterRangeClickRef.current = false;
        }
      }
    },
    [
      timeframe,
      effectiveHistoryRange,
      onChangeTimeframe,
      onChangeHistoryRange,
      showAutoForecast,
      forecastHorizon,
      computeLogicalRangeForDatePreset,
    ]
  );

  const buildCurrentUserConfig = useCallback((): UserChartConfig => {
    const existing = loadUserChartConfig(studioMode);
    return {
      chartType,
      timeframe,
      defaultRangePreset: activeDateRangePreset,
      preferredRangeByTimeframe: {
        ...existing.preferredRangeByTimeframe,
        [timeframe]: effectiveHistoryRange,
      },
      overlays,
      maCrossoverConfig,
      maCrossoverShowLabels,
      autoConfig,
      activeIndicators,
      patternDirection,
      candleInputs,
      chartPatternInputs,
      magnetEnabled,
      showDrawingRail,
      showDrawingsDrawer,
      indicatorPanelPosition,
    };
  }, [
    studioMode,
    chartType,
    timeframe,
    activeDateRangePreset,
    effectiveHistoryRange,
    overlays,
    maCrossoverConfig,
    maCrossoverShowLabels,
    autoConfig,
    activeIndicators,
    patternDirection,
    candleInputs,
    chartPatternInputs,
    magnetEnabled,
    showDrawingRail,
    showDrawingsDrawer,
    indicatorPanelPosition,
  ]);

  const handleSetAsDefault = useCallback(() => {
    const cfg = buildCurrentUserConfig();
    lastLocalBroadcastAtRef.current = Date.now();
    const saved = saveUserDefaultChartConfig(cfg, studioMode, true);
    setHasCustomDefault(true);
    setCustomDefaultSummary(saved);
    flashConfigNotice('Saved as My Default');
  }, [buildCurrentUserConfig, studioMode, flashConfigNotice]);

  const handleSaveNewTemplate = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const cfg = buildCurrentUserConfig();
      lastLocalBroadcastAtRef.current = Date.now();
      saveUserChartConfig(cfg, studioMode, true);
      const { templates, saved } = saveChartTemplate(newTemplateName, cfg);
      setSavedTemplates(templates);
      setActiveTemplateIdState(saved.id);
      setNewTemplateName('');
      flashConfigNotice(`Saved preset "${saved.name}"`);
    },
    [buildCurrentUserConfig, studioMode, newTemplateName, flashConfigNotice]
  );

  const handleOverwriteTemplate = useCallback(
    (tpl: SavedChartTemplate) => {
      const cfg = buildCurrentUserConfig();
      lastLocalBroadcastAtRef.current = Date.now();
      saveUserChartConfig(cfg, studioMode, true);
      const { templates } = saveChartTemplate(tpl.name, cfg, tpl.id);
      setSavedTemplates(templates);
      setActiveTemplateIdState(tpl.id);
      flashConfigNotice(`Updated "${tpl.name}"`);
    },
    [buildCurrentUserConfig, studioMode, flashConfigNotice]
  );

  const handleApplyConfig = useCallback(
    (cfg: UserChartConfig, templateId: string | null, label: string) => {
      setChartType(cfg.chartType);
      setOverlays(cfg.overlays);
      setMaCrossoverConfig(cfg.maCrossoverConfig);
      setMaCrossoverShowLabels(cfg.maCrossoverShowLabels);
      setAutoConfig(cfg.autoConfig);
      setActiveIndicators(cfg.activeIndicators);
      setPatternDirection(cfg.patternDirection);
      setCandleInputs(cfg.candleInputs);
      setChartPatternInputs(cfg.chartPatternInputs);
      setMagnetEnabled(cfg.magnetEnabled);
      setShowDrawingRail(cfg.showDrawingRail);
      setShowDrawingsDrawer(cfg.showDrawingsDrawer);
      setIndicatorPanelPosition(cfg.indicatorPanelPosition);
      setActiveDateRangePreset(cfg.defaultRangePreset);

      // Recompute frozen Auto drawings immediately using the newly applied Auto settings
      const candles = candlesRef.current;
      if (candles.length > 0) {
        hydratedAutoKeyRef.current = `${snapshot.symbol}|${cfg.timeframe}|${cfg.autoConfig.lookback}`;
        setFrozenAuto({
          sr: cfg.autoConfig.autoSR
            ? computeAutoSlot('autoSR', candles, cfg.autoConfig.lookback)
            : null,
          channel: cfg.autoConfig.autoChannel
            ? computeAutoSlot('autoChannel', candles, cfg.autoConfig.lookback)
            : null,
          trendlines: cfg.autoConfig.autoTrendlines
            ? computeAutoSlot('autoTrendlines', candles, cfg.autoConfig.lookback)
            : null,
          fib: cfg.autoConfig.autoFib
            ? computeAutoSlot('autoFib', candles, cfg.autoConfig.lookback)
            : null,
          refreshedAt: formatAutoClock(),
        });
      }

      lastLocalBroadcastAtRef.current = Date.now();
      saveUserChartConfig(cfg, studioMode, true);
      setActiveTemplateId(templateId);
      setActiveTemplateIdState(templateId);

      const presetSpec = CHART_DATE_RANGE_MAP[cfg.defaultRangePreset];
      const targetRange =
        cfg.preferredRangeByTimeframe?.[cfg.timeframe] ??
        (presetSpec.timeframe === cfg.timeframe
          ? presetSpec.historyRange
          : DEFAULT_HISTORY_RANGE[cfg.timeframe]);

      pendingDateRangePresetRef.current = cfg.defaultRangePreset;
      pendingFitAfterRangeClickRef.current = true;
      savePreferredHistoryRange(cfg.timeframe, targetRange);

      if (cfg.timeframe !== timeframe) {
        onChangeTimeframe(cfg.timeframe);
      } else if (
        onChangeHistoryRange &&
        compareHistoryRangeDepth(cfg.timeframe, effectiveHistoryRange, targetRange) < 0
      ) {
        onChangeHistoryRange(targetRange);
      } else if (chartHandlesRef.current && candles.length > 0) {
        const h = chartHandlesRef.current;
        const margin = Math.max(18, showAutoForecast ? forecastHorizon + 8 : 20);
        const target = computeLogicalRangeForDatePreset(candles, cfg.defaultRangePreset, margin);
        if (target) {
          h.mainChart.timeScale().setVisibleLogicalRange(target);
          h.subPaneHandles.forEach((pane) => {
            pane.chart.timeScale().setVisibleLogicalRange(target);
          });
          savedVisibleRangeRef.current = { key: h.chartKey, range: target };
          pendingDateRangePresetRef.current = null;
          pendingFitAfterRangeClickRef.current = false;
        }
      }
      flashConfigNotice(`Applied "${label}"`);
    },
    [
      snapshot.symbol,
      timeframe,
      effectiveHistoryRange,
      studioMode,
      onChangeTimeframe,
      onChangeHistoryRange,
      showAutoForecast,
      forecastHorizon,
      computeLogicalRangeForDatePreset,
      flashConfigNotice,
    ]
  );

  const handleDeleteTemplate = useCallback((id: string) => {
    const next = deleteChartTemplate(id);
    setSavedTemplates(next);
    setActiveTemplateIdState((cur) => (cur === id ? null : cur));
  }, []);

  const handleApplyMyDefault = useCallback(() => {
    const custom = loadUserDefaultChartConfig(studioMode);
    const target = custom ?? getDefaultUserChartConfig(studioMode);
    handleApplyConfig(target, null, custom ? 'My Default' : 'Default Config');
  }, [studioMode, handleApplyConfig]);

  const handleFactoryReset = useCallback(() => {
    lastLocalBroadcastAtRef.current = Date.now();
    const factory = clearUserDefaultChartConfig(studioMode, true);
    setHasCustomDefault(false);
    setCustomDefaultSummary(null);
    handleApplyConfig(factory, null, 'Factory Default');
  }, [studioMode, handleApplyConfig]);

  const activeTemplateName = useMemo(
    () => savedTemplates.find((t) => t.id === activeTemplateId)?.name ?? null,
    [savedTemplates, activeTemplateId]
  );

  // Reload saved manual drawings when switching symbol or timeframe
  useEffect(() => {
    setManualDrawings(loadManualDrawings(snapshot.symbol, timeframe));
    setSelectedDrawingId(null);
    setDraftPoints([]);
    setCursorAnchor(null);
    setActiveTool('cursor');
  }, [snapshot.symbol, timeframe]);

  // Persist manual drawings cleanly
  const updateManualDrawings = useCallback(
    (updater: (prev: ChartDrawing[]) => ChartDrawing[]) => {
      setManualDrawings((prev) => {
        const next = updater(prev);
        saveManualDrawings(snapshot.symbol, timeframe, next);
        return next;
      });
    },
    [snapshot.symbol, timeframe]
  );

  const scheduleOverlayRedraw = useCallback(() => {
    if (rafRedrawRef.current !== null) return;
    rafRedrawRef.current = window.requestAnimationFrame(() => {
      rafRedrawRef.current = null;
      setRenderTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRedrawRef.current !== null) {
        window.cancelAnimationFrame(rafRedrawRef.current);
      }
    };
  }, []);

  // Build candle timestamp -> bar index map for accurate coordinate anchoring
  const timeToIndex = useMemo(() => {
    const map = new Map<number, number>();
    displayCandles.forEach((c, idx) => map.set(c.time, idx));
    return map;
  }, [displayCandles]);

  // Hydrate Auto drawings once per symbol/timeframe/lookback when candles first arrive;
  // subsequent live candle ticks do NOT auto-refresh locked Auto structures.
  const hasCandles = snapshot.candles.length > 0;
  useEffect(() => {
    const targetKey = `${snapshot.symbol}|${timeframe}|${autoConfig.lookback}`;
    if (hydratedAutoKeyRef.current === targetKey) return;
    const candles = candlesRef.current;
    if (candles.length === 0) return;

    hydratedAutoKeyRef.current = targetKey;
    const cfg = autoConfigRef.current;
    setFrozenAuto({
      sr: cfg.autoSR ? computeAutoSlot('autoSR', candles, cfg.lookback) : null,
      channel: cfg.autoChannel ? computeAutoSlot('autoChannel', candles, cfg.lookback) : null,
      trendlines: cfg.autoTrendlines
        ? computeAutoSlot('autoTrendlines', candles, cfg.lookback)
        : null,
      fib: cfg.autoFib ? computeAutoSlot('autoFib', candles, cfg.lookback) : null,
      refreshedAt: formatAutoClock(),
    });
  }, [snapshot.symbol, timeframe, autoConfig.lookback, hasCandles]);

  // Toggle a single Auto structure on click without recalculating other locked Auto structures
  const toggleAutoStructure = useCallback(
    (key: AutoToggleKey) => {
      const slotKey: keyof Omit<FrozenAutoSnapshot, 'refreshedAt'> =
        key === 'autoSR'
          ? 'sr'
          : key === 'autoChannel'
            ? 'channel'
            : key === 'autoTrendlines'
              ? 'trendlines'
              : 'fib';
      const nextEnabled = !autoConfigRef.current[key];
      setAutoConfig((prev) => ({ ...prev, [key]: nextEnabled }));

      if (nextEnabled) {
        const candles = candlesRef.current;
        const lookback = autoConfigRef.current.lookback;
        setFrozenAuto((prev) => ({
          ...prev,
          [slotKey]: computeAutoSlot(key, candles, lookback),
          refreshedAt: formatAutoClock(),
        }));
        scheduleOverlayRedraw();
      }
    },
    [scheduleOverlayRedraw]
  );

  // Explicit click-only refresh for all currently enabled Auto structures
  const handleRefreshAuto = useCallback(() => {
    const candles = candlesRef.current;
    const cfg = autoConfigRef.current;
    hydratedAutoKeyRef.current = `${snapshot.symbol}|${timeframe}|${cfg.lookback}`;
    setFrozenAuto({
      sr: cfg.autoSR ? computeAutoSlot('autoSR', candles, cfg.lookback) : null,
      channel: cfg.autoChannel ? computeAutoSlot('autoChannel', candles, cfg.lookback) : null,
      trendlines: cfg.autoTrendlines
        ? computeAutoSlot('autoTrendlines', candles, cfg.lookback)
        : null,
      fib: cfg.autoFib ? computeAutoSlot('autoFib', candles, cfg.lookback) : null,
      refreshedAt: formatAutoClock(),
    });
    scheduleOverlayRedraw();
  }, [snapshot.symbol, timeframe, scheduleOverlayRedraw]);

  // Assemble visible Auto Drawings from frozen state (zero dependency on live snapshot.candles)
  const autoDrawings = useMemo<ChartDrawing[]>(() => {
    const out: ChartDrawing[] = [];
    if (autoConfig.autoSR && frozenAuto.sr) out.push(...frozenAuto.sr);
    if (autoConfig.autoChannel && frozenAuto.channel) out.push(...frozenAuto.channel);
    if (autoConfig.autoTrendlines && frozenAuto.trendlines) out.push(...frozenAuto.trendlines);
    if (autoConfig.autoFib && frozenAuto.fib) out.push(...frozenAuto.fib);
    return out;
  }, [autoConfig, frozenAuto]);

  // Keyboard shortcuts: Esc cancels active drawing / exits full screen; Delete removes selected manual drawing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (draftPoints.length > 0 || activeTool !== 'cursor') {
          setDraftPoints([]);
          setCursorAnchor(null);
          setActiveTool('cursor');
        } else if (selectedDrawingId) {
          setSelectedDrawingId(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        e.preventDefault();
        updateManualDrawings((prev) => prev.filter((d) => d.id !== selectedDrawingId));
        setSelectedDrawingId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draftPoints.length, activeTool, selectedDrawingId, isFullscreen, updateManualDrawings]);

  // Lock background page scroll in Full Screen
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  const toggle = (key: keyof OverlayToggles) =>
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));

  // Persist Moving Average Crossover Strategy inputs
  const updateMACrossoverConfig = useCallback(
    (patch: Partial<MACrossoverConfig>, nextShowLabels?: boolean) => {
      setMaCrossoverConfig((prev) => {
        const next: MACrossoverConfig = {
          fastLength:
            patch.fastLength !== undefined
              ? Math.max(1, Math.min(300, Math.floor(patch.fastLength)))
              : prev.fastLength,
          slowLength:
            patch.slowLength !== undefined
              ? Math.max(1, Math.min(500, Math.floor(patch.slowLength)))
              : prev.slowLength,
          maType: patch.maType ?? prev.maType,
        };
        const labels = nextShowLabels ?? maCrossoverShowLabels;
        try {
          localStorage.setItem(
            MA_CROSSOVER_STORAGE_KEY,
            JSON.stringify({ ...next, showLabels: labels })
          );
        } catch {
          // Ignore storage error
        }
        return next;
      });
      if (nextShowLabels !== undefined) {
        setMaCrossoverShowLabels(nextShowLabels);
      }
    },
    [maCrossoverShowLabels]
  );

  // Pine Script v5 Moving Average Crossover Strategy computation
  const maCrossoverResult = useMemo(
    () => computeMACrossoverStrategy(displayCandles, maCrossoverConfig),
    [displayCandles, maCrossoverConfig]
  );

  const updateCandleInput = (key: CandlestickInputKey, nextVal: boolean) => {
    setCandleInputs((prev) => {
      const next = { ...prev, [key]: nextVal };
      try {
        localStorage.setItem(CANDLE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const setAllCandleInputs = (value: boolean) => {
    const next = Object.fromEntries(
      CANDLE_INPUT_META.map((m) => [m.key, value])
    ) as CandleInputState;
    setCandleInputs(next);
    try {
      localStorage.setItem(CANDLE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const updateChartPatternInput = (key: string, nextVal: boolean) => {
    setChartPatternInputs((prev) => {
      const next = { ...prev, [key]: nextVal };
      try {
        localStorage.setItem(CHART_PATTERN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const setAllChartPatternInputs = (value: boolean) => {
    const dynamicKeys = snapshot.chartPatterns.map((p) => p.patternType);
    const allKeys = Array.from(new Set([...CHART_PATTERN_META.map((m) => m.key), ...dynamicKeys]));
    const next = Object.fromEntries(allKeys.map((k) => [k, value])) as ChartPatternInputState;
    setChartPatternInputs(next);
    try {
      localStorage.setItem(CHART_PATTERN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const updatePatternDirection = (dir: PatternDirectionFilter) => {
    setPatternDirection(dir);
    try {
      localStorage.setItem(PATTERN_DIR_STORAGE_KEY, dir);
    } catch {
      // Ignore
    }
  };

  const selectOnlyDetectedPatterns = () => {
    const detectedCandleKeys = new Set(snapshot.candlestickSignals.map((s) => s.inputKey));
    const nextCandles = Object.fromEntries(
      CANDLE_INPUT_META.map((m) => [m.key, detectedCandleKeys.has(m.key)])
    ) as CandleInputState;
    setCandleInputs(nextCandles);

    const detectedChartKeys = new Set(snapshot.chartPatterns.map((p) => p.patternType));
    const allChartKeys = Array.from(
      new Set([...CHART_PATTERN_META.map((m) => m.key), ...detectedChartKeys])
    );
    const nextChart = Object.fromEntries(
      allChartKeys.map((k) => [k, detectedChartKeys.has(k)])
    ) as ChartPatternInputState;
    setChartPatternInputs(nextChart);

    setOverlays((prev) => ({
      ...prev,
      candlestickPatterns: detectedCandleKeys.size > 0 || prev.candlestickPatterns,
      chartPatterns: detectedChartKeys.size > 0 || prev.chartPatterns,
    }));

    try {
      localStorage.setItem(CANDLE_STORAGE_KEY, JSON.stringify(nextCandles));
      localStorage.setItem(CHART_PATTERN_STORAGE_KEY, JSON.stringify(nextChart));
    } catch {
      // Ignore
    }
  };

  // TradingView-style active indicator mutations (persisted in localStorage)
  const commitIndicators = useCallback(
    (updater: (prev: ChartIndicatorInstance[]) => ChartIndicatorInstance[]) => {
      setActiveIndicators((prev) => {
        const next = updater(prev);
        saveIndicators(next);
        return next;
      });
    },
    []
  );

  const themeIndicatorColorGroup = useMemo(
    () => getThemeIndicatorColors(resolvedTheme, darkPalette),
    [resolvedTheme, darkPalette]
  );

  const themeAutoPalette = useMemo(
    () => [
      ...themeIndicatorColorGroup.themeColors.map((c) => c.hex),
      ...themeIndicatorColorGroup.standardColors.map((c) => c.hex),
    ],
    [themeIndicatorColorGroup]
  );

  const handleAddIndicator = useCallback(
    (type: ChartIndicatorType) => {
      commitIndicators((prev) => {
        const meta = INDICATOR_CATALOG_MAP[type];
        if (!meta.allowMultiple) {
          const existing = prev.find((x) => x.type === type);
          if (existing) {
            return prev.map((x) => (x.id === existing.id ? { ...x, visible: true } : x));
          }
        }
        return [...prev, createIndicatorInstance(type, prev, undefined, themeAutoPalette)];
      });
    },
    [commitIndicators, themeAutoPalette]
  );

  const handleToggleQuickIndicator = useCallback(
    (type: ChartIndicatorType) => {
      commitIndicators((prev) => {
        const existing = prev.find((x) => x.type === type);
        if (!existing) {
          return [...prev, createIndicatorInstance(type, prev, undefined, themeAutoPalette)];
        }
        if (existing.visible) {
          setEditingIndicatorId((cur) => (cur === existing.id ? null : cur));
          return prev.filter((x) => x.id !== existing.id);
        }
        return prev.map((x) => (x.id === existing.id ? { ...x, visible: true } : x));
      });
    },
    [commitIndicators, themeAutoPalette]
  );

  const handleRemoveIndicator = useCallback(
    (id: string) => {
      setEditingIndicatorId((cur) => (cur === id ? null : cur));
      commitIndicators((prev) => prev.filter((x) => x.id !== id));
    },
    [commitIndicators]
  );

  const handleRemoveIndicatorByType = useCallback(
    (type: ChartIndicatorType) => {
      commitIndicators((prev) => {
        const removedIds = new Set(prev.filter((x) => x.type === type).map((x) => x.id));
        setEditingIndicatorId((cur) => (cur && removedIds.has(cur) ? null : cur));
        return prev.filter((x) => x.type !== type);
      });
    },
    [commitIndicators]
  );

  const handleToggleIndicatorVisible = useCallback(
    (id: string) => {
      commitIndicators((prev) =>
        prev.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x))
      );
    },
    [commitIndicators]
  );

  const handleUpdateIndicatorParam = useCallback(
    (id: string, key: string, value: number | boolean | string) => {
      commitIndicators((prev) =>
        prev.map((x) => (x.id === id ? { ...x, params: { ...x.params, [key]: value } } : x))
      );
    },
    [commitIndicators]
  );

  const handleUpdateIndicatorColor = useCallback(
    (id: string, color: string) => {
      commitIndicators((prev) => prev.map((x) => (x.id === id ? { ...x, color } : x)));
    },
    [commitIndicators]
  );

  const handleUpdateIndicatorStyle = useCallback(
    (id: string, updates: { lineWidth?: IndicatorLineWidth; lineStyle?: IndicatorLineStyle }) => {
      commitIndicators((prev) =>
        prev.map((x) => (x.id === id ? { ...x, ...updates } : x))
      );
    },
    [commitIndicators]
  );

  const handleResetIndicator = useCallback(
    (id: string) => {
      commitIndicators((prev) =>
        prev.map((x) => {
          if (x.id !== id) return x;
          const meta = INDICATOR_CATALOG_MAP[x.type];
          return {
            ...x,
            color: meta.defaultColor,
            lineWidth: undefined,
            lineStyle: undefined,
            params: { ...meta.defaultParams },
          };
        })
      );
    },
    [commitIndicators]
  );

  const handleClearIndicators = useCallback(() => {
    setEditingIndicatorId(null);
    commitIndicators(() => []);
  }, [commitIndicators]);

  const handleResetIndicators = useCallback(() => {
    setEditingIndicatorId(null);
    commitIndicators(() => getDefaultIndicators(studioMode));
  }, [commitIndicators, studioMode]);

  const overlayIndicators = useMemo(
    () =>
      activeIndicators.filter(
        (ind) => INDICATOR_CATALOG_MAP[ind.type].pane === 'overlay' || !ind.visible
      ),
    [activeIndicators]
  );

  const strictOverlayIndicators = useMemo(
    () => activeIndicators.filter((ind) => INDICATOR_CATALOG_MAP[ind.type].pane === 'overlay'),
    [activeIndicators]
  );

  const allSubPaneIndicators = useMemo(
    () => activeIndicators.filter((ind) => INDICATOR_CATALOG_MAP[ind.type].pane === 'subpane'),
    [activeIndicators]
  );

  const visibleSubPaneIndicators = useMemo(
    () =>
      activeIndicators.filter(
        (ind) => ind.visible && INDICATOR_CATALOG_MAP[ind.type].pane === 'subpane'
      ),
    [activeIndicators]
  );

  const subPaneLayoutKey = useMemo(
    () => visibleSubPaneIndicators.map((ind) => ind.id).join('|'),
    [visibleSubPaneIndicators]
  );

  const computedIndicators = useMemo(() => {
    const isDark = resolvedTheme === 'dark';
    const themeColors = {
      isDark,
      upColor: '#089981',
      downColor: '#F23645',
    };
    const map = new Map<string, ComputedIndicatorResult>();
    activeIndicators.forEach((ind) => {
      if (!ind.visible) return;
      map.set(ind.id, computeChartIndicator(ind, displayCandles, timeframe, themeColors));
    });
    return map;
  }, [activeIndicators, displayCandles, timeframe, resolvedTheme]);

  const editingIndicator = useMemo(
    () => activeIndicators.find((i) => i.id === editingIndicatorId) ?? null,
    [activeIndicators, editingIndicatorId]
  );

  const handleFitContent = () => {
    const h = chartHandlesRef.current;
    const chart = mainChartApiRef.current;
    if (!chart) return;
    if (h) h.isApplyingRange = true;
    const futureMargin = Math.max(18, showAutoForecast ? forecastHorizon + 8 : 20);
    if (displayCandles.length > 0) {
      chart.timeScale().setVisibleLogicalRange({
        from: -2 as Logical,
        to: (displayCandles.length - 1 + futureMargin) as Logical,
      });
    } else {
      chart.timeScale().fitContent();
    }
    const fitted = chart.timeScale().getVisibleLogicalRange();
    if (fitted) {
      savedVisibleRangeRef.current = {
        key: `${snapshot.symbol}|${timeframe}`,
        range: fitted,
      };
      h?.subPaneHandles.forEach((pane) => {
        pane.chart.timeScale().setVisibleLogicalRange(fitted);
      });
    }
    if (h) h.isApplyingRange = false;
    scheduleOverlayRedraw();
  };

  const matchesPatternDir = useCallback(
    (dir: 'bullish' | 'bearish' | 'neutral') => {
      if (patternDirection === 'all') return true;
      return dir === patternDirection;
    },
    [patternDirection]
  );

  const activeChartPatterns = useMemo(
    () =>
      overlays.chartPatterns
        ? snapshot.chartPatterns.filter(
            (p) => (chartPatternInputs[p.patternType] ?? true) && matchesPatternDir(p.direction)
          )
        : [],
    [overlays.chartPatterns, snapshot.chartPatterns, chartPatternInputs, matchesPatternDir]
  );

  const activeCandleSignals = useMemo(
    () =>
      overlays.candlestickPatterns
        ? snapshot.candlestickSignals.filter(
            (s) => candleInputs[s.inputKey] && matchesPatternDir(s.direction)
          )
        : [],
    [overlays.candlestickPatterns, snapshot.candlestickSignals, candleInputs, matchesPatternDir]
  );

  const totalPlottedPatterns = activeChartPatterns.length + activeCandleSignals.length;
  const anyPatternsEnabled = overlays.candlestickPatterns || overlays.chartPatterns;

  const chartPatternCatalog = useMemo(() => {
    const known = new Set(CHART_PATTERN_META.map((m) => m.key));
    const extras = snapshot.chartPatterns
      .filter((p) => !known.has(p.patternType))
      .map((p) => ({
        key: p.patternType,
        label: p.patternType,
        group: 'Breakout & Range' as const,
      }));
    const uniqueExtras = Array.from(new Map(extras.map((e) => [e.key, e])).values());
    return [...CHART_PATTERN_META, ...uniqueExtras];
  }, [snapshot.chartPatterns]);

  const selectedCandleCount = CANDLE_INPUT_META.filter((m) => candleInputs[m.key]).length;
  const selectedChartPatternCount = chartPatternCatalog.filter(
    (m) => chartPatternInputs[m.key] ?? true
  ).length;
  const totalSelectedPatternTypes = selectedCandleCount + selectedChartPatternCount;
  const totalAvailablePatternTypes = CANDLE_INPUT_META.length + chartPatternCatalog.length;
  const isPatternSelectionFiltered =
    totalSelectedPatternTypes < totalAvailablePatternTypes || patternDirection !== 'all';

  // Effect 1: Mount & maintain TradingView Lightweight Charts v5 layout lifecycle.
  // Does NOT tear down on live candle ticks or indicator/drawer toggles so zoom/pan stays intact.
  useEffect(() => {
    const mainEl = mainContainerRef.current;
    if (!mainEl) return;

    const chartKey = `${snapshot.symbol}|${timeframe}`;
    const isDark = resolvedTheme === 'dark';
    const styles = getComputedStyle(document.documentElement);
    const readVar = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;

    const bgColor = readVar('--surface', isDark ? '#131722' : '#FFFFFF');
    const textColor = readVar('--text-secondary', isDark ? '#9AA9BF' : '#5B6B82');
    const borderColor = readVar('--border', isDark ? '#2A2E39' : '#E0E3EB');
    const gridColor = isDark ? 'rgba(54, 60, 78, 0.35)' : 'rgba(224, 227, 235, 0.55)';
    const upColor = '#089981';
    const downColor = '#F23645';
    const primaryColor = readVar('--primary', isDark ? '#2962FF' : '#2962FF');
    const secondaryColor = readVar('--secondary', isDark ? '#A3B9ED' : '#5C7EC7');
    const warningColor = readVar('--warning', isDark ? '#F59E0B' : '#D97706');

    const subPaneIds = subPaneLayoutKey ? subPaneLayoutKey.split('|') : [];
    const subPaneCount = subPaneIds.length;
    const SUB_PANE_HEIGHT = 122;

    const computePaneHeights = () => {
      if (!isFullscreen) {
        return { mainH: studioMode ? 570 : 410, subH: SUB_PANE_HEIGHT };
      }
      const totalH = canvasAreaRef.current?.clientHeight ?? Math.max(540, window.innerHeight - 140);
      const subReserve = subPaneCount * (SUB_PANE_HEIGHT + 28);
      const mainH = Math.max(280, totalH - subReserve);
      return { mainH, subH: SUB_PANE_HEIGHT };
    };

    const { mainH, subH } = computePaneHeights();
    const charts: IChartApi[] = [];

    const isIntraday = timeframe === '5m' || timeframe === '15m' || timeframe === '1H';
    const IST_OFFSET_SEC = 19_800; // UTC+5:30 (India Standard Time, no DST)
    const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const toIstDate = (time: Time): Date | null => {
      if (typeof time === 'number') {
        return new Date((time + IST_OFFSET_SEC) * 1000);
      }
      if (typeof time === 'object' && time !== null && 'year' in time) {
        return new Date(Date.UTC(time.year, time.month - 1, time.day));
      }
      if (typeof time === 'string') {
        const parsed = Date.parse(time);
        return Number.isFinite(parsed) ? new Date(parsed + IST_OFFSET_SEC * 1000) : null;
      }
      return null;
    };

    const formatIstCrosshairTime = (time: Time): string => {
      const d = toIstDate(time);
      if (!d) return String(time);
      const dow = DAYS_SHORT[d.getUTCDay()];
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mon = MONTHS_SHORT[d.getUTCMonth()];
      const yy = String(d.getUTCFullYear()).slice(-2);
      if (isIntraday) {
        const hh = String(d.getUTCHours()).padStart(2, '0');
        const mm = String(d.getUTCMinutes()).padStart(2, '0');
        return `${dow} ${dd} ${mon} '${yy} ${hh}:${mm}`;
      }
      return `${dow} ${dd} ${mon} '${yy}`;
    };

    const formatIstTickMark = (time: Time, tickMarkType: TickMarkType): string => {
      const d = toIstDate(time);
      if (!d) return '';
      const yyyy = String(d.getUTCFullYear());
      const mon = MONTHS_SHORT[d.getUTCMonth()];
      const dd = String(d.getUTCDate());
      const hh = String(d.getUTCHours()).padStart(2, '0');
      const mm = String(d.getUTCMinutes()).padStart(2, '0');
      const ss = String(d.getUTCSeconds()).padStart(2, '0');
      switch (tickMarkType) {
        case TickMarkType.Year:
          return yyyy;
        case TickMarkType.Month:
          return mon;
        case TickMarkType.DayOfMonth:
          return isIntraday ? `${dd} ${mon}` : dd;
        case TickMarkType.Time:
          return `${hh}:${mm}`;
        case TickMarkType.TimeWithSeconds:
          return `${hh}:${mm}:${ss}`;
        default:
          return isIntraday ? `${hh}:${mm}` : `${dd} ${mon}`;
      }
    };

    const baseChartOptions = (height: number, showTimeAxis: boolean) => ({
      height,
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: {
        timeFormatter: formatIstCrosshairTime,
      },
      grid: {
        vertLines: { color: gridColor, style: LineStyle.Dotted },
        horzLines: { color: gridColor, style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? '#787B86' : '#9598A1',
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#2A2E39' : '#131722',
        },
        horzLine: {
          color: isDark ? '#787B86' : '#9598A1',
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#2A2E39' : '#131722',
        },
      },
      rightPriceScale: {
        borderColor,
        minimumWidth: 72,
      },
      timeScale: {
        borderColor,
        visible: showTimeAxis,
        timeVisible: isIntraday,
        secondsVisible: false,
        rightOffset: 6,
        tickMarkFormatter: formatIstTickMark,
      },
    });

    const mainChart = createChart(mainEl, {
      width: mainEl.clientWidth,
      ...baseChartOptions(mainH, subPaneCount === 0),
    });
    mainChartApiRef.current = mainChart;
    charts.push(mainChart);

    // Invisible whitespace series extending future trading dates onto the timeline axis
    const futureTimelineSeries = mainChart.addSeries(LineSeries, {
      color: 'rgba(0,0,0,0)',
      priceScaleId: '',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const mainSeries =
      chartType === 'candlestick'
        ? mainChart.addSeries(CandlestickSeries, {
            upColor,
            downColor,
            borderUpColor: upColor,
            borderDownColor: downColor,
            wickUpColor: upColor,
            wickDownColor: downColor,
          })
        : mainChart.addSeries(LineSeries, {
            color: primaryColor,
            lineWidth: 2,
          });
    mainSeriesApiRef.current = mainSeries;

    const volSeries = mainChart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    mainChart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
    });

    const createOverlaySeries = (
      color: string,
      lineWidth: 1 | 2 = 1,
      lineStyle: LineStyle = LineStyle.Solid,
      showAxisLabel = true
    ) =>
      mainChart.addSeries(LineSeries, {
        color,
        lineWidth,
        lineStyle,
        priceLineVisible: false,
        lastValueVisible: showAxisLabel,
        crosshairMarkerVisible: false,
      });

    const maFastSeries = createOverlaySeries(isDark ? '#3B82F6' : '#2563EB', 2, LineStyle.Solid, true);
    const maSlowSeries = createOverlaySeries(isDark ? '#EF4444' : '#DC2626', 2, LineStyle.Solid, true);
    const dynamicOverlaySeries = new Map<string, ISeriesApi<'Line'>>();

    const markersPlugin = createSeriesMarkers(mainSeries, []);

    // Crosshair hover OHLCV readout reads from live candleMapRef + index lookup
    mainChart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredBar((prev) => (prev === null ? prev : null));
        return;
      }
      const ts = Number(param.time);
      const found = candleMapRef.current.get(ts);
      if (found) {
        const idx = typeof param.logical === 'number' ? Math.round(param.logical) : -1;
        setHoveredBar((prev) =>
          prev &&
          prev.time === found.time &&
          prev.open === found.open &&
          prev.high === found.high &&
          prev.low === found.low &&
          prev.close === found.close &&
          prev.volume === found.volume
            ? prev
            : {
                index: idx,
                time: found.time,
                open: found.open,
                high: found.high,
                low: found.low,
                close: found.close,
                volume: found.volume,
              }
        );
      }
    });

    // Dynamic synchronized oscillator / volume sub-panes (RSI, MACD, Stoch, ADX, ATR, OBV)
    const subPaneHandles = new Map<string, SubPaneHandle>();
    subPaneIds.forEach((paneId, idx) => {
      const el = subPaneContainerMapRef.current.get(paneId);
      if (!el) return;
      const isLastPane = idx === subPaneIds.length - 1;
      const subChart = createChart(el, {
        width: el.clientWidth || mainEl.clientWidth,
        ...baseChartOptions(subH, isLastPane),
      });
      charts.push(subChart);
      const subFutureTimelineSeries = subChart.addSeries(LineSeries, {
        color: 'rgba(0,0,0,0)',
        priceScaleId: '',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      subPaneHandles.set(paneId, {
        chart: subChart,
        futureTimelineSeries: subFutureTimelineSeries,
        lineSeriesMap: new Map(),
        histSeries: null,
        refLines: [],
      });
    });

    const handles = {
      mainChart,
      mainSeries,
      futureTimelineSeries,
      volSeries,
      maFastSeries,
      maSlowSeries,
      dynamicOverlaySeries,
      markersPlugin,
      tradePlanLines: [] as IPriceLine[],
      subPaneHandles,
      colors: {
        isDark,
        upColor,
        downColor,
        primaryColor,
        secondaryColor,
        warningColor,
      },
      chartKey,
      hasInitialData: false,
      isApplyingRange: false,
      firstCandleTime: null as number | null,
    };
    chartHandlesRef.current = handles;

    // Synchronize visible logical range across panes, persist user zoom/pan,
    // auto-load deeper multi-year history when zooming out past the left edge, and redraw drawings
    let isSyncing = false;
    charts.forEach((sourceChart) => {
      sourceChart.timeScale().subscribeVisibleLogicalRangeChange((range: LogicalRange | null) => {
        scheduleOverlayRedraw();
        if (!range || isSyncing) return;
        if (
          !handles.isApplyingRange &&
          handles.hasInitialData &&
          Number.isFinite(range.from) &&
          Number.isFinite(range.to) &&
          range.to > range.from
        ) {
          savedVisibleRangeRef.current = { key: chartKey, range };

          // Zoom-out / scroll-left dynamic history expansion (e.g., 1D: 1Y -> 2Y -> 5Y -> 10Y -> MAX)
          if (
            sourceChart === mainChart &&
            range.from < 8 &&
            onChangeHistoryRangeRef.current &&
            !isLoadingMoreHistoryRef.current &&
            Date.now() - lastAutoExpandAtRef.current > 650
          ) {
            const nextRange = getNextHistoryRange(timeframe, historyRangeRef.current);
            if (nextRange) {
              lastAutoExpandAtRef.current = Date.now();
              pendingFitAfterRangeClickRef.current = false;
              onChangeHistoryRangeRef.current(nextRange);
            }
          }
        }
        isSyncing = true;
        charts.forEach((target) => {
          if (target !== sourceChart) {
            target.timeScale().setVisibleLogicalRange(range);
          }
        });
        isSyncing = false;
      });
    });

    let lastMeasuredW = mainEl.clientWidth;
    let lastMeasuredH = mainH;
    const commitOverlaySize = (width: number, height: number) => {
      setOverlaySize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };

    commitOverlaySize(lastMeasuredW, lastMeasuredH);

    const applyResize = () => {
      const w = mainEl.clientWidth;
      if (w <= 0) return;
      const nextHeights = computePaneHeights();
      if (w === lastMeasuredW && nextHeights.mainH === lastMeasuredH) return;
      lastMeasuredW = w;
      lastMeasuredH = nextHeights.mainH;
      mainChart.applyOptions({ width: w, height: nextHeights.mainH });
      subPaneHandles.forEach((pane) => {
        pane.chart.applyOptions({ width: w, height: nextHeights.subH });
      });
      commitOverlaySize(w, nextHeights.mainH);
      scheduleOverlayRedraw();
    };

    const resizeObserver = new ResizeObserver(applyResize);
    resizeObserver.observe(mainEl);
    if (isFullscreen && canvasAreaRef.current) {
      resizeObserver.observe(canvasAreaRef.current);
    }

    // Keep SVG overlay synced during vertical price-axis dragging or wheel zoom
    const onPointerOrWheel = () => scheduleOverlayRedraw();
    mainEl.addEventListener('wheel', onPointerOrWheel, { passive: true });
    mainEl.addEventListener('pointermove', onPointerOrWheel, { passive: true });

    return () => {
      // Preserve latest zoomed timeline range before tearing down on layout/theme/pane switch
      if (handles.hasInitialData) {
        const finalRange = mainChart.timeScale().getVisibleLogicalRange();
        if (
          finalRange &&
          Number.isFinite(finalRange.from) &&
          Number.isFinite(finalRange.to) &&
          finalRange.to > finalRange.from
        ) {
          savedVisibleRangeRef.current = { key: chartKey, range: finalRange };
        }
      }
      mainEl.removeEventListener('wheel', onPointerOrWheel);
      mainEl.removeEventListener('pointermove', onPointerOrWheel);
      chartHandlesRef.current = null;
      mainChartApiRef.current = null;
      mainSeriesApiRef.current = null;
      resizeObserver.disconnect();
      charts.forEach((c) => c.remove());
    };
  }, [
    snapshot.symbol,
    timeframe,
    resolvedTheme,
    darkPalette,
    chartType,
    subPaneLayoutKey,
    isFullscreen,
    studioMode,
    scheduleOverlayRedraw,
  ]);

  // Effect 2: Update live candles, indicator lines, markers, trade-plan lines, RSI & MACD
  // IN-PLACE without recreating the chart or resetting the user's timeline zoom/pan.
  useEffect(() => {
    const h = chartHandlesRef.current;
    if (!h) return;

    const { isDark, upColor, downColor, primaryColor, warningColor } = h.colors;

    // Capture current visible range & earliest candle timestamp before setData
    // so zoom/pan never jumps or resets — and older prepended bars shift seamlessly to the left.
    const prevFirstTime = h.firstCandleTime;
    const nextFirstTime = displayCandles.length > 0 ? displayCandles[0].time : null;
    let prependedBars = 0;
    if (
      h.hasInitialData &&
      prevFirstTime !== null &&
      nextFirstTime !== null &&
      nextFirstTime < prevFirstTime
    ) {
      const idx = displayCandles.findIndex((c) => c.time >= prevFirstTime);
      if (idx > 0) prependedBars = idx;
    }

    const rawPriorRange: LogicalRange | null = h.hasInitialData
      ? h.mainChart.timeScale().getVisibleLogicalRange() ??
        (savedVisibleRangeRef.current?.key === h.chartKey
          ? savedVisibleRangeRef.current.range
          : null)
      : savedVisibleRangeRef.current?.key === h.chartKey
        ? savedVisibleRangeRef.current.range
        : null;

    const priorRange: LogicalRange | null =
      rawPriorRange && prependedBars > 0
        ? {
            from: (rawPriorRange.from + prependedBars) as Logical,
            to: (rawPriorRange.to + prependedBars) as Logical,
          }
        : rawPriorRange;

    const historySpanChanged =
      prevFirstTime !== null && nextFirstTime !== null && nextFirstTime !== prevFirstTime;

    h.firstCandleTime = nextFirstTime;
    h.isApplyingRange = true;

    const nextMap = new Map<number, (typeof displayCandles)[number]>();
    displayCandles.forEach((c) => nextMap.set(c.time, c));
    candleMapRef.current = nextMap;

    const futureWhitespaceData = [
      ...displayCandles.map((c) => ({ time: c.time as UTCTimestamp })),
      ...futureTimestamps.map((ts) => ({ time: ts as UTCTimestamp })),
    ];
    h.futureTimelineSeries.setData(futureWhitespaceData);

    if (chartType === 'candlestick') {
      h.mainSeries.setData(
        displayCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else {
      h.mainSeries.setData(
        displayCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
    }

    const hasVolume = displayCandles.some((c) => c.volume > 0);
    h.volSeries.setData(
      hasVolume
        ? displayCandles.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.volume,
            color:
              c.close >= c.open
                ? isDark
                  ? 'rgba(8, 153, 129, 0.42)'
                  : 'rgba(8, 153, 129, 0.45)'
                : isDark
                  ? 'rgba(242, 54, 69, 0.42)'
                  : 'rgba(242, 54, 69, 0.45)',
          }))
        : []
    );

    const buildLineData = (
      enabled: boolean,
      values: (number | null)[],
      segmentColors?: (string | null)[]
    ) => {
      if (!enabled) return [];
      const out: { time: UTCTimestamp; value: number; color?: string }[] = [];
      for (let idx = 0; idx < displayCandles.length; idx++) {
        const val = values[idx];
        if (val === null || val === undefined) continue;
        const cVal = segmentColors?.[idx];
        out.push(
          cVal
            ? { time: displayCandles[idx].time as UTCTimestamp, value: val, color: cVal }
            : { time: displayCandles[idx].time as UTCTimestamp, value: val }
        );
      }
      return out;
    };

    h.maFastSeries.setData(buildLineData(overlays.maCrossover, maCrossoverResult.fastMA));
    h.maSlowSeries.setData(buildLineData(overlays.maCrossover, maCrossoverResult.slowMA));

    // Sync dynamic TradingView overlay indicators (VWAP, Supertrend, BB, EMA/SMA/WMA/VWMA, Keltner, Donchian, Ichimoku, PSAR, Vol Avg) in-place
    const neededOverlayKeys = new Set<string>();
    const overlayRenderQueue: {
      seriesKey: string;
      color: string;
      lineWidth: IndicatorLineWidth;
      lineStyle: LineStyle;
      pointOnly: boolean;
      showAxisLabel: boolean;
      priceScaleId?: string;
      priceFormat?: 'price' | 'volume';
      values: (number | null)[];
      segmentColors?: (string | null)[];
    }[] = [];

    computedIndicators.forEach((res) => {
      if (res.pane !== 'overlay') return;
      res.lines.forEach((line) => {
        const lw = line.lineWidth ?? 1;
        const ls = mapLineStyle(line.lineStyle);
        const pointOnly = Boolean(line.pointOnly);
        const showAxisLabel =
          !pointOnly &&
          line.priceScaleId !== 'volume' &&
          (res.type === 'supertrend' ||
            res.type === 'ema' ||
            res.type === 'sma' ||
            res.type === 'wma' ||
            res.type === 'vwma' ||
            (res.type === 'vwap' && line.key === 'vwap'));
        const seriesKey = `${res.instanceId}|${line.key}|${line.color}|${lw}|${ls}|${pointOnly ? '1' : '0'}|${showAxisLabel ? '1' : '0'}|${line.priceScaleId ?? 'right'}|${line.priceFormat ?? 'price'}`;
        neededOverlayKeys.add(seriesKey);
        overlayRenderQueue.push({
          seriesKey,
          color: line.color,
          lineWidth: lw,
          lineStyle: ls,
          pointOnly,
          showAxisLabel,
          priceScaleId: line.priceScaleId,
          priceFormat: line.priceFormat,
          values: line.values,
          segmentColors: line.segmentColors,
        });
      });
    });

    h.dynamicOverlaySeries.forEach((series, key) => {
      if (!neededOverlayKeys.has(key)) {
        try {
          h.mainChart.removeSeries(series);
        } catch {
          // Ignore if already removed
        }
        h.dynamicOverlaySeries.delete(key);
      }
    });

    overlayRenderQueue.forEach((item) => {
      let series = h.dynamicOverlaySeries.get(item.seriesKey);
      if (!series) {
        series = h.mainChart.addSeries(LineSeries, {
          color: item.color,
          lineWidth: item.lineWidth,
          lineStyle: item.lineStyle,
          lineVisible: !item.pointOnly,
          pointMarkersVisible: item.pointOnly,
          pointMarkersRadius: item.pointOnly ? 2.5 : undefined,
          ...(item.priceScaleId ? { priceScaleId: item.priceScaleId } : {}),
          ...(item.priceFormat === 'volume'
            ? { priceFormat: { type: 'volume' as const } }
            : {}),
          priceLineVisible: false,
          lastValueVisible: item.showAxisLabel,
          crosshairMarkerVisible: false,
        });
        h.dynamicOverlaySeries.set(item.seriesKey, series);
      }
      series.setData(buildLineData(true, item.values, item.segmentColors));
    });

    // Sync Active Trade Plan price lines cleanly in-place
    h.tradePlanLines.forEach((line) => {
      try {
        h.mainSeries.removePriceLine(line);
      } catch {
        // Ignore if already removed
      }
    });
    h.tradePlanLines = [];
    if (overlays.tradePlanLines && activeTradePlan) {
      h.tradePlanLines.push(
        h.mainSeries.createPriceLine({
          price: activeTradePlan.entryPrice,
          color: primaryColor,
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'ENTRY',
        }),
        h.mainSeries.createPriceLine({
          price: activeTradePlan.stopLossPrice,
          color: downColor,
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'SL',
        })
      );
      activeTradePlan.targets.forEach((t) => {
        h.tradePlanLines.push(
          h.mainSeries.createPriceLine({
            price: t.price,
            color: upColor,
            lineWidth: 1,
            lineStyle: LineStyle.LargeDashed,
            axisLabelVisible: true,
            title: `T${t.index}`,
          })
        );
      });
    }

    // Sync selected chart & candlestick pattern markers in-place (clipped to active replay cutoff)
    const maxCandleTime =
      displayCandles.length > 0 ? displayCandles[displayCandles.length - 1].time : Infinity;
    const markers: SeriesMarker<Time>[] = [];
    activeChartPatterns.forEach((pat) => {
      if (pat.detectedTime > maxCandleTime) return;
      markers.push({
        time: pat.detectedTime as UTCTimestamp,
        position: pat.direction === 'bearish' ? 'aboveBar' : 'belowBar',
        color:
          pat.direction === 'bearish'
            ? downColor
            : pat.direction === 'bullish'
              ? upColor
              : warningColor,
        shape: pat.direction === 'bearish' ? 'arrowDown' : 'arrowUp',
        text: pat.patternType,
      });
    });

    const neutralMarkerColor = isDark ? '#9AA9BF' : '#64748B';
    activeCandleSignals.forEach((sig) => {
      if (sig.time > maxCandleTime) return;
      markers.push({
        time: sig.time as UTCTimestamp,
        position: sig.location,
        color:
          sig.direction === 'bullish'
            ? upColor
            : sig.direction === 'bearish'
              ? downColor
              : neutralMarkerColor,
        shape: sig.shape,
        text: sig.shortLabel,
      });
    });

    // Pine Script MA Crossover Buy / Sell Labels
    if (overlays.maCrossover && maCrossoverShowLabels) {
      maCrossoverResult.signals.forEach((sig) => {
        if (sig.time > maxCandleTime) return;
        markers.push({
          time: sig.time as UTCTimestamp,
          position: sig.type === 'buy' ? 'belowBar' : 'aboveBar',
          color: sig.type === 'buy' ? '#089981' : '#F23645',
          shape: sig.type === 'buy' ? 'arrowUp' : 'arrowDown',
          text: sig.label,
        });
      });
    }

    // Dynamic Indicator Signal Markers (e.g., Supertrend Flip Buy / Sell)
    computedIndicators.forEach((res) => {
      if (!res.signals || res.signals.length === 0) return;
      res.signals.forEach((sig) => {
        if (sig.time > maxCandleTime) return;
        markers.push({
          time: sig.time as UTCTimestamp,
          position: sig.type === 'buy' ? 'belowBar' : 'aboveBar',
          color:
            res.type === 'supertrend'
              ? sig.type === 'buy'
                ? '#22C55E'
                : '#EF4444'
              : sig.type === 'buy'
                ? '#089981'
                : '#F23645',
          shape: sig.type === 'buy' ? 'arrowUp' : 'arrowDown',
          text: sig.text,
        });
      });
    });

    markers.sort((a, b) => Number(a.time) - Number(b.time));
    h.markersPlugin.setMarkers(markers);

    // Sync dynamic oscillator / volume sub-panes in-place
    h.subPaneHandles.forEach((pane, paneId) => {
      pane.futureTimelineSeries.setData(futureWhitespaceData);
      const res = computedIndicators.get(paneId);
      if (!res) return;

      // Sync optional histogram (e.g. MACD histogram)
      if (res.histogram) {
        if (!pane.histSeries) {
          pane.histSeries = pane.chart.addSeries(HistogramSeries, {
            priceLineVisible: false,
            lastValueVisible: false,
          });
        }
        pane.histSeries.setData(
          displayCandles
            .map((c, idx) => {
              const item = res.histogram!.values[idx];
              if (!item || item.value === null) return null;
              return {
                time: c.time as UTCTimestamp,
                value: item.value,
                color: item.color ?? upColor,
              };
            })
            .filter((x): x is { time: UTCTimestamp; value: number; color: string } => x !== null)
        );
      } else if (pane.histSeries) {
        try {
          pane.chart.removeSeries(pane.histSeries);
        } catch {
          // Ignore
        }
        pane.histSeries = null;
      }

      // Sync sub-pane line series
      const neededSubKeys = new Set<string>();
      res.lines.forEach((line) => {
        const lw = line.lineWidth ?? 1;
        const ls = mapLineStyle(line.lineStyle);
        const sKey = `${line.key}|${line.color}|${lw}|${ls}`;
        neededSubKeys.add(sKey);
      });

      pane.lineSeriesMap.forEach((series, key) => {
        if (!neededSubKeys.has(key)) {
          try {
            pane.chart.removeSeries(series);
          } catch {
            // Ignore
          }
          pane.lineSeriesMap.delete(key);
        }
      });

      let firstLineSeries: ISeriesApi<'Line'> | null = null;
      res.lines.forEach((line) => {
        const lw = line.lineWidth ?? 1;
        const ls = mapLineStyle(line.lineStyle);
        const sKey = `${line.key}|${line.color}|${lw}|${ls}`;
        let series = pane.lineSeriesMap.get(sKey);
        if (!series) {
          series = pane.chart.addSeries(LineSeries, {
            color: line.color,
            lineWidth: lw,
            lineStyle: ls,
            priceLineVisible: false,
          });
          pane.lineSeriesMap.set(sKey, series);
        }
        if (!firstLineSeries) firstLineSeries = series;
        series.setData(buildLineData(true, line.values));
      });

      // Sync reference lines (RSI 70/30, Stoch 80/20, ADX 25)
      if (firstLineSeries) {
        const targetSeries: ISeriesApi<'Line'> = firstLineSeries;
        pane.refLines.forEach((rl) => {
          try {
            targetSeries.removePriceLine(rl);
          } catch {
            // Ignore
          }
        });
        pane.refLines = [];
        (res.referenceLines ?? []).forEach((ref) => {
          pane.refLines.push(
            targetSeries.createPriceLine({
              price: ref.price,
              color: ref.color,
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: ref.label,
            })
          );
        });
      }
    });

    // Apply initial fitContent ONLY once per new symbol/timeframe or explicit range-button click;
    // when zooming out auto-prepends older bars, shift logical range by +prependedBars so dates stay locked!
    const syncSubPaneRanges = (r: LogicalRange) => {
      h.subPaneHandles.forEach((pane) => {
        pane.chart.timeScale().setVisibleLogicalRange(r);
      });
    };

    const defaultFutureMargin = Math.max(18, showAutoForecast ? forecastHorizon + 8 : 20);
    const fitCandlesAndFuture = (presetOverride?: ChartDateRangePreset | null) => {
      if (displayCandles.length > 0) {
        const presetRange = presetOverride
          ? computeLogicalRangeForDatePreset(displayCandles, presetOverride, defaultFutureMargin)
          : null;
        h.mainChart.timeScale().setVisibleLogicalRange(
          presetRange ?? {
            from: -2 as Logical,
            to: (displayCandles.length - 1 + defaultFutureMargin) as Logical,
          }
        );
      } else {
        h.mainChart.timeScale().fitContent();
      }
    };

    const pendingPreset = pendingDateRangePresetRef.current;
    const pendingPresetSpec = pendingPreset ? CHART_DATE_RANGE_MAP[pendingPreset] : null;
    const pendingSatisfied =
      !pendingPresetSpec ||
      (pendingPresetSpec.timeframe === timeframe &&
        compareHistoryRangeDepth(timeframe, effectiveHistoryRange, pendingPresetSpec.historyRange) >= 0);

    if (!h.hasInitialData) {
      h.hasInitialData = true;
      if (priorRange && !pendingFitAfterRangeClickRef.current && !pendingPreset) {
        h.mainChart.timeScale().setVisibleLogicalRange(priorRange);
        syncSubPaneRanges(priorRange);
      } else {
        fitCandlesAndFuture(pendingPreset);
        if (pendingSatisfied) {
          pendingDateRangePresetRef.current = null;
          pendingFitAfterRangeClickRef.current = false;
        }
        const fitted = h.mainChart.timeScale().getVisibleLogicalRange();
        if (fitted) {
          savedVisibleRangeRef.current = { key: h.chartKey, range: fitted };
          syncSubPaneRanges(fitted);
        }
      }
    } else if (
      (pendingFitAfterRangeClickRef.current || pendingPreset !== null) &&
      (historySpanChanged || pendingSatisfied)
    ) {
      fitCandlesAndFuture(pendingPreset);
      if (pendingSatisfied) {
        pendingDateRangePresetRef.current = null;
        pendingFitAfterRangeClickRef.current = false;
      }
      const fitted = h.mainChart.timeScale().getVisibleLogicalRange();
      if (fitted) {
        savedVisibleRangeRef.current = { key: h.chartKey, range: fitted };
        syncSubPaneRanges(fitted);
      }
    } else if (priorRange) {
      h.mainChart.timeScale().setVisibleLogicalRange(priorRange);
      syncSubPaneRanges(priorRange);
      if (prependedBars > 0) {
        savedVisibleRangeRef.current = { key: h.chartKey, range: priorRange };
      }
    }

    h.isApplyingRange = false;
    scheduleOverlayRedraw();
  }, [
    snapshot,
    displayCandles,
    futureTimestamps,
    chartType,
    overlays.maCrossover,
    overlays.tradePlanLines,
    computedIndicators,
    subPaneLayoutKey,
    maCrossoverResult,
    maCrossoverShowLabels,
    activeTradePlan,
    activeChartPatterns,
    activeCandleSignals,
    resolvedTheme,
    darkPalette,
    isFullscreen,
    studioMode,
    scheduleOverlayRedraw,
  ]);

  // Convert local overlay pixel coordinates to snapped ChartAnchorPoint
  const pixelToAnchor = useCallback(
    (localX: number, localY: number): ChartAnchorPoint | null => {
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series) return null;
      const logical = chart.timeScale().coordinateToLogical(localX);
      const price = series.coordinateToPrice(localY);
      if (logical === null || price === null || !Number.isFinite(price)) return null;
      return snapPointToCandle(Number(logical), Number(price), displayCandles, magnetEnabled);
    },
    [displayCandles, magnetEnabled]
  );

  // Convert a ChartAnchorPoint to pixel coordinates (x, y) inside the primary chart canvas
  const anchorToPixel = useCallback(
    (pt: ChartAnchorPoint): { x: number; y: number } | null => {
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series) return null;
      const logical = resolveAnchorLogical(pt, timeToIndex);
      const x = chart.timeScale().logicalToCoordinate(logical as Logical);
      const y = series.priceToCoordinate(pt.price);
      if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { x: Number(x), y: Number(y) };
    },
    [timeToIndex]
  );

  // Auto Price Forecast statistical projection extending into future right margin
  const autoForecastProjection = useMemo(
    () => (showAutoForecast ? computePriceForecast(displayCandles, forecastHorizon, forecastModel) : null),
    [showAutoForecast, displayCandles, forecastHorizon, forecastModel]
  );

  const autoForecastTargetDate = useMemo(() => {
    if (!autoForecastProjection) return '';
    return formatLogicalDate(
      autoForecastProjection.startLogical + autoForecastProjection.horizon,
      true
    );
  }, [autoForecastProjection, formatLogicalDate]);

  // Gently pan right if Auto Forecast cone extends past the current visible right edge
  useEffect(() => {
    const h = chartHandlesRef.current;
    if (!h || !showAutoForecast || displayCandles.length === 0) return;
    const curRange = h.mainChart.timeScale().getVisibleLogicalRange();
    const neededRight = displayCandles.length - 1 + forecastHorizon + 8;
    if (curRange && curRange.to < neededRight) {
      const shift = neededRight - curRange.to;
      const nextRange: LogicalRange = {
        from: (curRange.from + shift) as Logical,
        to: neededRight as Logical,
      };
      h.isApplyingRange = true;
      h.mainChart.timeScale().setVisibleLogicalRange(nextRange);
      h.subPaneHandles.forEach((pane) => {
        pane.chart.timeScale().setVisibleLogicalRange(nextRange);
      });
      h.isApplyingRange = false;
    }
    scheduleOverlayRedraw();
  }, [showAutoForecast, forecastHorizon, displayCandles.length, scheduleOverlayRedraw]);

  // Commit a completed manual drawing
  const commitDrawing = useCallback(
    (kind: DrawingKind, points: ChartAnchorPoint[]) => {
      const countOfKind = manualDrawings.filter((d) => d.kind === kind).length + 1;
      const labelMap: Record<DrawingKind, string> = {
        support: `Support #${countOfKind}`,
        resistance: `Resistance #${countOfKind}`,
        trendline: `Trendline #${countOfKind}`,
        channel: `Channel #${countOfKind}`,
        zone: `S/R Zone #${countOfKind}`,
        fib: `Fib #${countOfKind}`,
        longPosition: `Long Position #${countOfKind}`,
        shortPosition: `Short Position #${countOfKind}`,
        forecast: `Forecast #${countOfKind}`,
        barsPattern: `Bars Pattern #${countOfKind}`,
        ghostFeed: `Ghost Feed #${countOfKind}`,
        anchoredVwap: `Anchored VWAP #${countOfKind}`,
        fixedVolumeProfile: `Fixed Vol Profile #${countOfKind}`,
        anchoredVolumeProfile: `Anchored Vol Profile #${countOfKind}`,
        priceRange: `Price Range #${countOfKind}`,
        dateRange: `Date Range #${countOfKind}`,
        measure: `Date & Price Range #${countOfKind}`,
      };
      const resolvedPoints =
        kind === 'longPosition' && points.length === 1
          ? createPositionAnchors(points[0], 'long', displayCandles)
          : kind === 'shortPosition' && points.length === 1
            ? createPositionAnchors(points[0], 'short', displayCandles)
            : points;
      const newDrawing: ChartDrawing = {
        id: `man-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind,
        source: 'manual',
        label: labelMap[kind],
        color: defaultColorForTool(kind),
        visible: true,
        extendRight: kind === 'trendline' || kind === 'channel',
        points: resolvedPoints,
        ...(kind === 'longPosition' || kind === 'shortPosition'
          ? { meta: { accountSize: 100000, riskPct: 1 } }
          : {}),
      };
      updateManualDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId(newDrawing.id);
      setDraftPoints([]);
      setCursorAnchor(null);
      setActiveTool('cursor');
    },
    [manualDrawings, updateManualDrawings, displayCandles]
  );

  // Pointer handlers for active manual drawing placement & handle dragging
  const handleOverlayPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const pt = pixelToAnchor(localX, localY);
    if (!pt) return;

    if (draggingHandle) {
      if (drawingsLocked) return;
      updateManualDrawings((prev) =>
        prev.map((d) => {
          if (d.id !== draggingHandle.drawingId) return d;
          const nextPts = d.points.slice();
          if (
            (d.kind === 'longPosition' || d.kind === 'shortPosition') &&
            nextPts.length >= 3
          ) {
            const isLong = d.kind === 'longPosition';
            const idx = draggingHandle.pointIndex;
            const entry = nextPts[0];
            if (idx === 0) {
              // Moving entry shifts entry price & start bar (clamped inside target/stop bounds)
              const hiBound = isLong ? nextPts[1].price : nextPts[2].price;
              const loBound = isLong ? nextPts[2].price : nextPts[1].price;
              const clampedPrice = Math.max(
                loBound + 0.05,
                Math.min(hiBound - 0.05, pt.price)
              );
              const dLogical = pt.logical - entry.logical;
              nextPts[0] = { ...pt, price: Math.round(clampedPrice * 100) / 100 };
              if (Number.isFinite(dLogical)) {
                const minRight = nextPts[0].logical + 3;
                if (nextPts[1].logical < minRight) {
                  nextPts[1] = { ...nextPts[1], time: null, logical: minRight };
                  nextPts[2] = { ...nextPts[2], time: null, logical: minRight };
                }
              }
            } else if (idx === 1 || idx === 2) {
              const rightLogical = Math.max(entry.logical + 3, pt.logical);
              const otherIdx = idx === 1 ? 2 : 1;
              let nextPrice = pt.price;
              if (idx === 1) {
                // Target must stay above entry for Long, below entry for Short
                nextPrice = isLong
                  ? Math.max(entry.price + 0.05, pt.price)
                  : Math.min(entry.price - 0.05, pt.price);
              } else {
                // Stop must stay below entry for Long, above entry for Short
                nextPrice = isLong
                  ? Math.min(entry.price - 0.05, pt.price)
                  : Math.max(entry.price + 0.05, pt.price);
              }
              nextPts[idx] = {
                ...pt,
                logical: rightLogical,
                price: Math.round(Math.max(0.05, nextPrice) * 100) / 100,
              };
              nextPts[otherIdx] = {
                ...nextPts[otherIdx],
                time: pt.time,
                logical: rightLogical,
              };
            } else if (idx === 3) {
              // Horizontal-only right-edge resize handle (keeps Target & Stop prices untouched)
              const rightLogical = Math.max(entry.logical + 3, pt.logical);
              nextPts[1] = { ...nextPts[1], time: pt.time, logical: rightLogical };
              nextPts[2] = { ...nextPts[2], time: pt.time, logical: rightLogical };
            }
            return { ...d, points: nextPts };
          }
          nextPts[draggingHandle.pointIndex] = pt;
          return { ...d, points: nextPts };
        })
      );
      return;
    }

    if (activeTool !== 'cursor') {
      setCursorAnchor(pt);
    }
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || draggingHandle) return;
    if (activeTool === 'cursor') return;

    e.preventDefault();
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const pt = pixelToAnchor(localX, localY);
    if (!pt) return;

    const needed = requiredClicksForTool(activeTool);
    const nextDraft = [...draftPoints, pt];
    if (nextDraft.length >= needed) {
      setRedoDrawings([]);
      commitDrawing(activeTool, nextDraft);
    } else {
      setDraftPoints(nextDraft);
      setCursorAnchor(pt);
    }
  };

  const handleOverlayPointerUp = () => {
    if (draggingHandle) {
      setDraggingHandle(null);
    }
  };

  // Promote any Auto drawing (Auto Channel, Auto S/R, Auto Trendline, Auto Fib) into an editable Manual drawing
  const handlePromoteAutoToManual = (autoDrawing: ChartDrawing) => {
    const promoted: ChartDrawing = {
      ...autoDrawing,
      id: `man-${autoDrawing.kind}-${Date.now()}`,
      source: 'manual',
      label: autoDrawing.label.replace(/^Auto\s+/i, 'Saved '),
      points: autoDrawing.points.map((p) => ({ ...p })),
    };
    setRedoDrawings([]);
    updateManualDrawings((prev) => [...prev, promoted]);
    setSelectedDrawingId(promoted.id);
  };

  const handleUndoManual = () => {
    if (manualDrawings.length === 0) return;
    const popped = manualDrawings[manualDrawings.length - 1];
    setRedoDrawings((r) => [popped, ...r]);
    updateManualDrawings((prev) => prev.slice(0, -1));
    setSelectedDrawingId(null);
  };

  const handleRedoManual = () => {
    if (redoDrawings.length === 0) return;
    const [restored, ...rest] = redoDrawings;
    setRedoDrawings(rest);
    updateManualDrawings((prev) => [...prev, restored]);
    setSelectedDrawingId(restored.id);
  };

  const handleClearManual = () => {
    if (manualDrawings.length > 0) {
      setRedoDrawings((r) => [...manualDrawings.slice().reverse(), ...r].slice(0, 20));
    }
    updateManualDrawings(() => []);
    setSelectedDrawingId(null);
    setDraftPoints([]);
  };

  // Render TradingView-style shaded indicator clouds (Supertrend green/red ribbon, BB, Keltner, Donchian, Ichimoku)
  const renderIndicatorCloudsSvg = () => {
    const chart = mainChartApiRef.current;
    const series = mainSeriesApiRef.current;
    if (!chart || !series || displayCandles.length < 2) return null;

    const vis = chart.timeScale().getVisibleLogicalRange();
    const startIdx = vis ? Math.max(0, Math.floor(vis.from) - 2) : 0;
    const endIdx = vis
      ? Math.min(displayCandles.length - 1, Math.ceil(vis.to) + 2)
      : displayCandles.length - 1;
    if (endIdx <= startIdx) return null;

    const isDark = resolvedTheme === 'dark';
    const elements: React.ReactNode[] = [];

    const buildBandPolygon = (
      key: string,
      topVals: (number | null)[],
      botVals: (number | null)[],
      fill: string,
      fillOpacity: number
    ) => {
      let runTop: string[] = [];
      let runBot: string[] = [];
      let segCount = 0;

      const flush = () => {
        if (runTop.length >= 2) {
          const pts = [...runTop, ...runBot.reverse()].join(' ');
          elements.push(
            <polygon
              key={`${key}-${segCount++}`}
              points={pts}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke="none"
            />
          );
        }
        runTop = [];
        runBot = [];
      };

      for (let i = startIdx; i <= endIdx; i++) {
        const tv = topVals[i];
        const bv = botVals[i];
        if (tv === null || tv === undefined || bv === null || bv === undefined) {
          flush();
          continue;
        }
        const x = chart.timeScale().logicalToCoordinate(i as Logical);
        const yTop = series.priceToCoordinate(tv);
        const yBot = series.priceToCoordinate(bv);
        if (x === null || yTop === null || yBot === null) {
          flush();
          continue;
        }
        runTop.push(`${Number(x).toFixed(1)},${Number(yTop).toFixed(1)}`);
        runBot.push(`${Number(x).toFixed(1)},${Number(yBot).toFixed(1)}`);
      }
      flush();
    };

    computedIndicators.forEach((res) => {
      if (res.pane !== 'overlay') return;
      if (res.type === 'supertrend') {
        const stLine = res.lines[0];
        const upTrendLine: (number | null)[] | undefined = stLine
          ? stLine.values.map((v, idx) =>
              stLine.pointColors?.[idx] === '#22C55E' ? v : null
            )
          : undefined;
        const downTrendLine: (number | null)[] | undefined = stLine
          ? stLine.values.map((v, idx) =>
              stLine.pointColors?.[idx] === '#EF4444' ? v : null
            )
          : undefined;
        // Exact TradingView Pine Script: bodyMiddle = barstate.isfirst ? na : (open + close) / 2
        const bodyMiddle: (number | null)[] = displayCandles.map((c, idx) =>
          idx === 0 ? null : (c.open + c.close) / 2
        );
        // fill(bodyMiddle, upTrend, color = color.new(color.green, 90), fillgaps = false)
        if (upTrendLine) {
          buildBandPolygon(
            `${res.instanceId}-st-bull`,
            bodyMiddle,
            upTrendLine,
            '#22C55E',
            isDark ? 0.13 : 0.1
          );
          for (let i = startIdx; i <= endIdx; i++) {
            const v = upTrendLine[i];
            if (v === null || v === undefined) continue;
            const prevNull = i === 0 || upTrendLine[i - 1] === null;
            const nextNull = i === displayCandles.length - 1 || upTrendLine[i + 1] === null;
            if (prevNull && nextNull) {
              const x = chart.timeScale().logicalToCoordinate(i as Logical);
              const y = series.priceToCoordinate(v);
              if (x !== null && y !== null) {
                elements.push(
                  <circle
                    key={`${res.instanceId}-st-bull-dot-${i}`}
                    cx={Number(x)}
                    cy={Number(y)}
                    r={2.5}
                    fill="#22C55E"
                  />
                );
              }
            }
          }
        }
        // fill(bodyMiddle, downTrend, color = color.new(color.red, 90), fillgaps = false)
        if (downTrendLine) {
          buildBandPolygon(
            `${res.instanceId}-st-bear`,
            downTrendLine,
            bodyMiddle,
            '#EF4444',
            isDark ? 0.13 : 0.1
          );
          for (let i = startIdx; i <= endIdx; i++) {
            const v = downTrendLine[i];
            if (v === null || v === undefined) continue;
            const prevNull = i === 0 || downTrendLine[i - 1] === null;
            const nextNull = i === displayCandles.length - 1 || downTrendLine[i + 1] === null;
            if (prevNull && nextNull) {
              const x = chart.timeScale().logicalToCoordinate(i as Logical);
              const y = series.priceToCoordinate(v);
              if (x !== null && y !== null) {
                elements.push(
                  <circle
                    key={`${res.instanceId}-st-bear-dot-${i}`}
                    cx={Number(x)}
                    cy={Number(y)}
                    r={2.5}
                    fill="#EF4444"
                  />
                );
              }
            }
          }
        }
      } else if (res.type === 'bb' || res.type === 'keltner' || res.type === 'donchian') {
        const upper = res.lines.find((l) => l.key === 'upper')?.values;
        const lower = res.lines.find((l) => l.key === 'lower')?.values;
        const color = res.lines[0]?.color ?? '#2962FF';
        if (upper && lower) {
          buildBandPolygon(`${res.instanceId}-band`, upper, lower, color, isDark ? 0.08 : 0.06);
        }
      } else if (res.type === 'ichimoku') {
        const spanA = res.lines.find((l) => l.key === 'spanA')?.values;
        const spanB = res.lines.find((l) => l.key === 'spanB')?.values;
        if (spanA && spanB) {
          const bullA = spanA.map((a, i) => (a !== null && spanB[i] !== null && a >= spanB[i]! ? a : null));
          const bullB = spanB.map((b, i) => (b !== null && spanA[i] !== null && spanA[i]! >= b ? b : null));
          const bearA = spanA.map((a, i) => (a !== null && spanB[i] !== null && a < spanB[i]! ? a : null));
          const bearB = spanB.map((b, i) => (b !== null && spanA[i] !== null && spanA[i]! < b ? b : null));
          buildBandPolygon(`${res.instanceId}-ichi-bull`, bullA, bullB, '#089981', isDark ? 0.12 : 0.1);
          buildBandPolygon(`${res.instanceId}-ichi-bear`, bearA, bearB, '#F23645', isDark ? 0.12 : 0.1);
        }
      }
    });

    return elements;
  };

  // Helper to project a line ray (x1,y1)->(x2,y2) to the right canvas edge
  const projectRightEdge = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    canvasWidth: number
  ): { x: number; y: number } => {
    const dx = x2 - x1;
    if (Math.abs(dx) < 0.5 || x2 >= canvasWidth) return { x: x2, y: y2 };
    const targetX = canvasWidth - 58; // Stop cleanly before price scale
    if (dx > 0 && targetX > x2) {
      const t = (targetX - x1) / dx;
      return { x: targetX, y: y1 + (y2 - y1) * t };
    }
    return { x: x2, y: y2 };
  };

  // Build renderable SVG elements for all Auto + Manual + Live Draft drawings
  const renderDrawingSvg = (drawing: ChartDrawing, isPreview = false) => {
    if (!drawing.visible) return null;
    const isSelected = !isPreview && drawing.id === selectedDrawingId;
    const isManual = drawing.source === 'manual';
    const showText = !drawingTextHidden && !drawing.hideText;
    const plotRight = Math.max(80, overlaySize.width - 58);

    const selectDrawing = (e: React.MouseEvent) => {
      if (activeTool !== 'cursor' || isPreview) return;
      e.stopPropagation();
      setSelectedDrawingId(drawing.id);
    };

    const hitProps =
      activeTool === 'cursor' && !isPreview
        ? {
            className: 'pointer-events-auto cursor-pointer',
            onClick: selectDrawing,
          }
        : {};

    // 1. Horizontal Support / Resistance Line
    if (drawing.kind === 'support' || drawing.kind === 'resistance') {
      const pt = drawing.points[0];
      const series = mainSeriesApiRef.current;
      if (!pt || !series) return null;
      const y = series.priceToCoordinate(pt.price);
      if (y === null || !Number.isFinite(y)) return null;
      const yNum = Number(y);
      const strokeDash = drawing.source === 'auto' ? '6 4' : isPreview ? '4 4' : undefined;

      return (
        <g key={drawing.id} opacity={isPreview ? 0.78 : 1}>
          {/* Invisible fat hit line for easy clicking */}
          <line
            x1={0}
            y1={yNum}
            x2={plotRight}
            y2={yNum}
            stroke="transparent"
            strokeWidth={12}
            {...hitProps}
          />
          <line
            x1={0}
            y1={yNum}
            x2={plotRight}
            y2={yNum}
            stroke={drawing.color}
            strokeWidth={isSelected ? 2.5 : 1.6}
            strokeDasharray={strokeDash}
          />
          {/* Price & Label Tag (Translucent) */}
          {showText && (
            <g transform={`translate(8, ${Math.max(12, yNum - 18)})`}>
              <rect
                x={0}
                y={0}
                width={Math.min(200, (drawing.label.length + priceFormatter(pt.price).length) * 6.5 + 22)}
                height={17}
                rx={4}
                fill={drawing.color}
                fillOpacity={resolvedTheme === 'dark' ? 0.24 : 0.14}
                stroke={drawing.color}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={6}
                y={12}
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={resolvedTheme === 'dark' ? '#F8FAFC' : '#0F172A'}
              >
                {drawing.label} · {priceFormatter(pt.price)}
              </text>
            </g>
          )}
          {/* Draggable vertical anchor handle when selected */}
          {isSelected && isManual && (
            <circle
              cx={Math.min(plotRight - 40, Math.max(80, overlaySize.width * 0.48))}
              cy={yNum}
              r={5.5}
              fill="#FFFFFF"
              stroke={drawing.color}
              strokeWidth={2.5}
              className="pointer-events-auto cursor-ns-resize"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingHandle({ drawingId: drawing.id, pointIndex: 0 });
              }}
            />
          )}
        </g>
      );
    }

    // 2. Trendline
    if (drawing.kind === 'trendline' && drawing.points.length >= 2) {
      const p1 = anchorToPixel(drawing.points[0]);
      const p2 = anchorToPixel(drawing.points[1]);
      if (!p1 || !p2) return null;
      const endPt = drawing.extendRight
        ? projectRightEdge(p1.x, p1.y, p2.x, p2.y, overlaySize.width)
        : p2;

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={endPt.x}
            y2={endPt.y}
            stroke="transparent"
            strokeWidth={12}
            {...hitProps}
          />
          <line
            x1={p1.x}
            y1={p1.y}
            x2={endPt.x}
            y2={endPt.y}
            stroke={drawing.color}
            strokeWidth={isSelected ? 2.6 : 1.9}
            strokeDasharray={drawing.source === 'auto' ? '6 3' : isPreview ? '4 4' : undefined}
          />
          {showText && (
            <text
              x={p2.x + 6}
              y={p2.y - 6}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fill={drawing.color}
            >
              {drawing.label}
            </text>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={drawing.color}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 3. Parallel Channel (2-point base preview or full 3-point parallel rails + midline + fill)
    if (drawing.kind === 'channel' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      if (drawing.points.length === 2) {
        return (
          <g key={drawing.id} opacity={0.85}>
            <line
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={drawing.color}
              strokeWidth={2}
              strokeDasharray="4 4"
            />
            <circle cx={p1.x} cy={p1.y} r={4.5} fill="#FFFFFF" stroke={drawing.color} strokeWidth={2} />
            <circle cx={p2.x} cy={p2.y} r={4.5} fill="#FFFFFF" stroke={drawing.color} strokeWidth={2} />
          </g>
        );
      }

      const a3 = drawing.points[2];
      const l1 = resolveAnchorLogical(a1, timeToIndex);
      const l2 = resolveAnchorLogical(a2, timeToIndex);
      const l3 = resolveAnchorLogical(a3, timeToIndex);
      const slopePrice = Math.abs(l2 - l1) > 1e-6 ? (a2.price - a1.price) / (l2 - l1) : 0;
      const basePriceAt3 = a1.price + slopePrice * (l3 - l1);
      const channelDeltaPrice = a3.price - basePriceAt3;

      const q1 = anchorToPixel({
        time: a1.time,
        logical: l1,
        price: a1.price + channelDeltaPrice,
      });
      const q2 = anchorToPixel({
        time: a2.time,
        logical: l2,
        price: a2.price + channelDeltaPrice,
      });
      const m1 = anchorToPixel({
        time: a1.time,
        logical: l1,
        price: a1.price + channelDeltaPrice / 2,
      });
      const m2 = anchorToPixel({
        time: a2.time,
        logical: l2,
        price: a2.price + channelDeltaPrice / 2,
      });
      const p3 = anchorToPixel(a3);
      if (!q1 || !q2 || !m1 || !m2) return null;

      const baseEnd = drawing.extendRight
        ? projectRightEdge(p1.x, p1.y, p2.x, p2.y, overlaySize.width)
        : p2;
      const upperEnd = drawing.extendRight
        ? projectRightEdge(q1.x, q1.y, q2.x, q2.y, overlaySize.width)
        : q2;
      const midEnd = drawing.extendRight
        ? projectRightEdge(m1.x, m1.y, m2.x, m2.y, overlaySize.width)
        : m2;

      const polyPoints = `${p1.x},${p1.y} ${baseEnd.x},${baseEnd.y} ${upperEnd.x},${upperEnd.y} ${q1.x},${q1.y}`;

      return (
        <g key={drawing.id} opacity={isPreview ? 0.82 : 1}>
          <polygon
            points={polyPoints}
            fill={drawing.color}
            fillOpacity={isSelected ? 0.16 : 0.1}
            {...hitProps}
          />
          {/* Base rail */}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={baseEnd.x}
            y2={baseEnd.y}
            stroke={drawing.color}
            strokeWidth={isSelected ? 2.4 : 1.8}
          />
          {/* Parallel rail */}
          <line
            x1={q1.x}
            y1={q1.y}
            x2={upperEnd.x}
            y2={upperEnd.y}
            stroke={drawing.color}
            strokeWidth={isSelected ? 2.4 : 1.8}
          />
          {/* Dashed Midline */}
          <line
            x1={m1.x}
            y1={m1.y}
            x2={midEnd.x}
            y2={midEnd.y}
            stroke={drawing.color}
            strokeWidth={1.2}
            strokeDasharray="5 4"
            strokeOpacity={0.85}
          />
          {/* Channel Label */}
          {showText && (
            <text
              x={Math.min(p1.x, q1.x) + 6}
              y={Math.min(p1.y, q1.y) - 6}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fill={drawing.color}
            >
              {drawing.label}
            </text>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2, p3 ?? q1].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={drawing.color}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 4. Support / Resistance Zone Rectangle
    if (drawing.kind === 'zone' && drawing.points.length >= 2) {
      const p1 = anchorToPixel(drawing.points[0]);
      const p2 = anchorToPixel(drawing.points[1]);
      if (!p1 || !p2) return null;
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.max(4, Math.abs(p2.x - p1.x));
      const h = Math.max(4, Math.abs(p2.y - p1.y));
      const highP = Math.max(drawing.points[0].price, drawing.points[1].price);
      const lowP = Math.min(drawing.points[0].price, drawing.points[1].price);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={drawing.color}
            fillOpacity={isSelected ? 0.22 : 0.14}
            stroke={drawing.color}
            strokeWidth={isSelected ? 2 : 1.3}
            strokeDasharray={isPreview ? '4 4' : undefined}
            {...hitProps}
          />
          {showText && (
            <text
              x={x + 6}
              y={y + 13}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fill={drawing.color}
            >
              {drawing.label} ({priceFormatter(lowP)}–{priceFormatter(highP)})
            </text>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={drawing.color}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 5. Fibonacci Retracement (0% - 100%)
    if (drawing.kind === 'fib' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      const series = mainSeriesApiRef.current;
      if (!p1 || !p2 || !series) return null;

      const xLeft = Math.min(p1.x, p2.x);
      const xRight = Math.min(plotRight, Math.max(p1.x, p2.x, xLeft + 140));
      const diff = a2.price - a1.price;

      const y382 = series.priceToCoordinate(a2.price - diff * 0.382);
      const y618 = series.priceToCoordinate(a2.price - diff * 0.618);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.82 : 1}>
          {/* Golden pocket shaded band (38.2% - 61.8%) */}
          {y382 !== null && y618 !== null && (
            <rect
              x={xLeft}
              y={Math.min(Number(y382), Number(y618))}
              width={Math.max(10, xRight - xLeft)}
              height={Math.abs(Number(y618) - Number(y382))}
              fill={drawing.color}
              fillOpacity={0.09}
              {...hitProps}
            />
          )}
          {/* Diagonal anchor spine */}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={drawing.color}
            strokeWidth={1}
            strokeDasharray="3 3"
            strokeOpacity={0.6}
          />
          {FIB_LEVELS.map((ratio) => {
            const levelPrice = a2.price - diff * ratio;
            const ly = series.priceToCoordinate(levelPrice);
            if (ly === null || !Number.isFinite(ly)) return null;
            const yNum = Number(ly);
            const isKey = ratio === 0.382 || ratio === 0.5 || ratio === 0.618;
            return (
              <g key={ratio}>
                <line
                  x1={xLeft}
                  y1={yNum}
                  x2={xRight}
                  y2={yNum}
                  stroke={drawing.color}
                  strokeWidth={isKey ? 1.5 : 1}
                  strokeOpacity={isKey ? 0.95 : 0.65}
                  {...hitProps}
                />
                {showText && (
                  <text
                    x={xLeft + 4}
                    y={yNum - 3}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={isKey ? '700' : '500'}
                    fill={drawing.color}
                  >
                    {(ratio * 100).toFixed(1)}% ({priceFormatter(levelPrice)})
                  </text>
                )}
              </g>
            );
          })}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={drawing.color}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 6. Date and Price Range Measure Tool
    if (drawing.kind === 'measure' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      const l1 = Math.round(resolveAnchorLogical(a1, timeToIndex));
      const l2 = Math.round(resolveAnchorLogical(a2, timeToIndex));
      const startIdx = Math.max(0, Math.min(displayCandles.length - 1, Math.min(l1, l2)));
      const endIdx = Math.max(startIdx, Math.min(displayCandles.length - 1, Math.max(l1, l2)));
      let sumVol = 0;
      for (let i = startIdx; i <= endIdx; i++) {
        sumVol += displayCandles[i]?.volume ?? 0;
      }

      const delta = a2.price - a1.price;
      const pct = a1.price > 0 ? (delta / a1.price) * 100 : 0;
      const bars = Math.abs(l2 - l1);
      const duration = formatForecastDuration(bars, timeframe);
      const tone = delta >= 0 ? '#089981' : '#F23645';
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.max(4, Math.abs(p2.x - p1.x));
      const h = Math.max(4, Math.abs(p2.y - p1.y));
      const startDateStr = formatLogicalDate(Math.min(l1, l2), false);
      const endDateStr = formatLogicalDate(Math.max(l1, l2), true);
      const dateSpanText =
        startDateStr && endDateStr ? ` · ${startDateStr} → ${endDateStr}` : '';
      const topText = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} (${delta >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      const subText = `${bars} bars (${duration})${dateSpanText}${sumVol > 0 ? ` · Vol ${formatCompactNumber(sumVol)}` : ''}`;
      const tagW = Math.max(168, Math.max(topText.length, subText.length) * 6.2 + 18);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.85 : 1}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={tone}
            fillOpacity={0.14}
            stroke={tone}
            strokeWidth={1.3}
            {...hitProps}
          />
          {/* Crosshair arrows inside Date & Price Range box */}
          <line
            x1={x + w / 2}
            y1={p1.y}
            x2={x + w / 2}
            y2={p2.y}
            stroke={tone}
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
          <line
            x1={p1.x}
            y1={y + h / 2}
            x2={p2.x}
            y2={y + h / 2}
            stroke={tone}
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
          {showText && (
            <g transform={`translate(${Math.min(plotRight - tagW, Math.max(6, x + w / 2 - tagW / 2))}, ${Math.max(8, y - 36)})`}>
              <rect
                x={0}
                y={0}
                width={tagW}
                height={32}
                rx={5}
                fill={tone}
                fillOpacity={resolvedTheme === 'dark' ? 0.26 : 0.15}
                stroke={tone}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={tagW / 2}
                y={13}
                textAnchor="middle"
                fontSize="9.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={delta >= 0 ? (resolvedTheme === 'dark' ? '#34D399' : '#065F46') : (resolvedTheme === 'dark' ? '#FDA4AF' : '#9F1239')}
              >
                {topText}
              </text>
              <text
                x={tagW / 2}
                y={25.5}
                textAnchor="middle"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={resolvedTheme === 'dark' ? '#E2E8F0' : '#1E293B'}
              >
                {subText}
              </text>
            </g>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={tone}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 7. TradingView Forecast Target Projection Tool (2-Click, supports future bars)
    if (drawing.kind === 'forecast' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      const l1 = resolveAnchorLogical(a1, timeToIndex);
      const l2 = resolveAnchorLogical(a2, timeToIndex);
      const delta = a2.price - a1.price;
      const pct = a1.price > 0 ? (delta / a1.price) * 100 : 0;
      const isBullish = delta >= 0;
      const bars = Math.max(1, Math.abs(Math.round(l2 - l1)));
      const durationLabel = formatForecastDuration(bars, timeframe);

      // Auto-evaluate forecast outcome against subsequent historical bars
      const startIdx = Math.max(0, Math.round(Math.min(l1, l2)));
      const endIdx = Math.round(Math.max(l1, l2));
      const lastCandleIdx = displayCandles.length - 1;
      let status: 'OPEN' | 'SUCCESS' | 'FAILURE' = 'OPEN';
      let hit = false;
      for (let i = startIdx + 1; i <= Math.min(endIdx, lastCandleIdx); i++) {
        const bar = displayCandles[i];
        if (!bar) continue;
        if (isBullish ? bar.high >= a2.price : bar.low <= a2.price) {
          hit = true;
          break;
        }
      }
      if (hit) {
        status = 'SUCCESS';
      } else if (endIdx <= lastCandleIdx) {
        status = 'FAILURE';
      }

      const tone =
        status === 'SUCCESS'
          ? '#089981'
          : status === 'FAILURE'
            ? '#F23645'
            : isBullish
              ? '#089981'
              : '#F23645';

      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.max(6, Math.abs(p2.x - p1.x));
      const h = Math.max(6, Math.abs(p2.y - p1.y));

      // Compute arrowhead points at p2
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const headLen = 9;
      const ah1x = p2.x - headLen * Math.cos(angle - Math.PI / 6);
      const ah1y = p2.y - headLen * Math.sin(angle - Math.PI / 6);
      const ah2x = p2.x - headLen * Math.cos(angle + Math.PI / 6);
      const ah2y = p2.y - headLen * Math.sin(angle + Math.PI / 6);

      const startDateStr = formatLogicalDate(l1, false);
      const endDateStr = formatLogicalDate(l2, true);
      const dateSpan =
        startDateStr && endDateStr ? ` · ${startDateStr} → ${endDateStr}` : endDateStr ? ` · ${endDateStr}` : '';
      const topText = `${status} · Target ${priceFormatter(a2.price)} (${delta >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      const subText = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} · ${bars}b (${durationLabel})${dateSpan}`;
      const pillW = Math.max(190, Math.max(topText.length, subText.length) * 6.2 + 18);
      const pillX = Math.max(6, Math.min(plotRight - pillW - 6, x + w / 2 - pillW / 2));
      const pillY = isBullish ? Math.max(6, y - 38) : Math.min(overlaySize.height - 62, y + h + 6);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.85 : 1}>
          {/* Shaded Forecast Area */}
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={tone}
            fillOpacity={isSelected ? 0.18 : 0.12}
            stroke={tone}
            strokeWidth={isSelected ? 1.8 : 1.2}
            strokeDasharray="4 3"
            {...hitProps}
          />
          {/* Target Date Vertical Guide to Timeline */}
          <line
            x1={p2.x}
            y1={p2.y}
            x2={p2.x}
            y2={Math.max(p2.y, overlaySize.height - 26)}
            stroke={tone}
            strokeOpacity={0.35}
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          {/* Horizontal Start & Target Dashed Guides */}
          <line
            x1={x}
            y1={p2.y}
            x2={x + w}
            y2={p2.y}
            stroke={tone}
            strokeWidth={1.6}
          />
          {/* Diagonal Forecast Trajectory Arrow */}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={tone}
            strokeWidth={isSelected ? 2.4 : 2}
            strokeDasharray={isPreview ? '4 4' : undefined}
            {...hitProps}
          />
          <polygon points={`${p2.x},${p2.y} ${ah1x},${ah1y} ${ah2x},${ah2y}`} fill={tone} />

          {/* TradingView Forecast Status & Delta Pill (Translucent) */}
          {showText && (
            <g transform={`translate(${pillX}, ${pillY})`} {...hitProps}>
              <rect
                x={0}
                y={0}
                width={pillW}
                height={34}
                rx={5}
                fill={tone}
                fillOpacity={resolvedTheme === 'dark' ? 0.26 : 0.15}
                stroke={tone}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={pillW / 2}
                y={13}
                textAnchor="middle"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={tone === '#089981' ? (resolvedTheme === 'dark' ? '#34D399' : '#065F46') : (resolvedTheme === 'dark' ? '#FDA4AF' : '#9F1239')}
              >
                {topText}
              </text>
              <text
                x={pillW / 2}
                y={26}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={resolvedTheme === 'dark' ? '#E2E8F0' : '#1E293B'}
              >
                {subText}
              </text>
            </g>
          )}

          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={tone}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 8. TradingView Long & Short Position (Risk/Reward Box with Draggable Target, Entry & Stop)
    if (
      (drawing.kind === 'longPosition' || drawing.kind === 'shortPosition') &&
      drawing.points.length >= 3
    ) {
      const aEntry = drawing.points[0];
      const aTarget = drawing.points[1];
      const aStop = drawing.points[2];
      const pEntry = anchorToPixel(aEntry);
      const pTarget = anchorToPixel(aTarget);
      const pStop = anchorToPixel(aStop);
      if (!pEntry || !pTarget || !pStop) return null;

      const isLong = drawing.kind === 'longPosition';
      const xLeft = Math.min(pEntry.x, pTarget.x);
      const xRight = Math.max(pEntry.x, pTarget.x, xLeft + 36);
      const width = xRight - xLeft;

      const rewardAbs = Math.abs(aTarget.price - aEntry.price);
      const riskAbs = Math.max(0.01, Math.abs(aEntry.price - aStop.price));
      const rr = rewardAbs / riskAbs;
      const targetPct = aEntry.price > 0 ? (rewardAbs / aEntry.price) * 100 : 0;
      const stopPct = aEntry.price > 0 ? (riskAbs / aEntry.price) * 100 : 0;

      const lStart = Math.round(resolveAnchorLogical(aEntry, timeToIndex));
      const lEnd = Math.round(resolveAnchorLogical(aTarget, timeToIndex));
      const barsSpan = Math.max(1, Math.abs(lEnd - lStart));

      // Evaluate trade outcome against candles after entry
      let tradeStatus: 'OPEN' | 'TARGET HIT' | 'STOPPED' = 'OPEN';
      for (let i = Math.max(0, lStart + 1); i <= Math.min(lEnd, displayCandles.length - 1); i++) {
        const bar = displayCandles[i];
        if (!bar) continue;
        if (isLong) {
          if (bar.low <= aStop.price) {
            tradeStatus = 'STOPPED';
            break;
          }
          if (bar.high >= aTarget.price) {
            tradeStatus = 'TARGET HIT';
            break;
          }
        } else {
          if (bar.high >= aStop.price) {
            tradeStatus = 'STOPPED';
            break;
          }
          if (bar.low <= aTarget.price) {
            tradeStatus = 'TARGET HIT';
            break;
          }
        }
      }

      const profitY = Math.min(pEntry.y, pTarget.y);
      const profitH = Math.max(2, Math.abs(pTarget.y - pEntry.y));
      const riskY = Math.min(pEntry.y, pStop.y);
      const riskH = Math.max(2, Math.abs(pStop.y - pEntry.y));

      const accountSize = drawing.meta?.accountSize ?? 100000;
      const riskPctCfg = drawing.meta?.riskPct ?? 1;
      const posQty = Math.max(1, Math.floor(((accountSize * riskPctCfg) / 100) / riskAbs));
      const estProfitInr = Math.round(posQty * rewardAbs);
      const estLossInr = Math.round(posQty * riskAbs);

      const targetLabel = `Target: ${priceFormatter(aTarget.price)} (${isLong ? '+' : '-'}${rewardAbs.toFixed(2)} / ${targetPct.toFixed(2)}%) · +₹${estProfitInr.toLocaleString('en-IN')}`;
      const rrLabel = `${isLong ? 'LONG' : 'SHORT'} · R:R ${rr.toFixed(2)} · Qty ${posQty} · Entry ${priceFormatter(aEntry.price)} · ${tradeStatus}`;
      const stopLabel = `Stop: ${priceFormatter(aStop.price)} (${isLong ? '-' : '+'}${riskAbs.toFixed(2)} / ${stopPct.toFixed(2)}%) · -₹${estLossInr.toLocaleString('en-IN')}`;

      const targetPillW = Math.max(170, targetLabel.length * 6.0 + 14);
      const rrPillW = Math.max(210, rrLabel.length * 6.0 + 16);
      const stopPillW = Math.max(165, stopLabel.length * 6.0 + 14);
      const midX = xLeft + width / 2;

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          {/* Profit Zone (Teal Green) */}
          <rect
            x={xLeft}
            y={profitY}
            width={width}
            height={profitH}
            fill="#089981"
            fillOpacity={isSelected ? 0.24 : 0.16}
            stroke="#089981"
            strokeWidth={isSelected ? 1.5 : 1}
            {...hitProps}
          />
          {/* Stop / Risk Zone (Coral Red) */}
          <rect
            x={xLeft}
            y={riskY}
            width={width}
            height={riskH}
            fill="#F23645"
            fillOpacity={isSelected ? 0.24 : 0.16}
            stroke="#F23645"
            strokeWidth={isSelected ? 1.5 : 1}
            {...hitProps}
          />
          {/* Entry Divider Line */}
          <line
            x1={xLeft}
            y1={pEntry.y}
            x2={xRight}
            y2={pEntry.y}
            stroke={resolvedTheme === 'dark' ? '#D1D4DC' : '#131722'}
            strokeWidth={1.6}
            strokeDasharray="4 3"
            {...hitProps}
          />

          {/* Target, Center R:R & Stop Labels (Toggleable via Hide Text) */}
          {showText && (
            <>
              {/* Target Floating Label (Ultra-Transparent) */}
              <g
                transform={`translate(${Math.max(6, Math.min(plotRight - targetPillW - 6, midX - targetPillW / 2))}, ${
                  isLong ? Math.max(4, pTarget.y - 20) : Math.min(overlaySize.height - 46, pTarget.y + 4)
                })`}
                {...hitProps}
              >
                <rect
                  x={0}
                  y={0}
                  width={targetPillW}
                  height={17}
                  rx={4}
                  fill="#089981"
                  fillOpacity={resolvedTheme === 'dark' ? 0.12 : 0.08}
                  stroke="#089981"
                  strokeOpacity={0.4}
                  strokeWidth={0.9}
                />
                <text
                  x={targetPillW / 2}
                  y={12}
                  textAnchor="middle"
                  fontSize="9.3"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={resolvedTheme === 'dark' ? '#34D399' : '#065F46'}
                  paintOrder="stroke"
                  stroke={resolvedTheme === 'dark' ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={2.4}
                  strokeOpacity={0.65}
                >
                  {targetLabel}
                </text>
              </g>

              {/* Center Risk/Reward Ratio Label (Transparent so background candles stay clearly visible) */}
              <g
                transform={`translate(${Math.max(6, Math.min(plotRight - rrPillW - 6, midX - rrPillW / 2))}, ${
                  pEntry.y - 9
                })`}
                {...hitProps}
              >
                <rect
                  x={0}
                  y={0}
                  width={rrPillW}
                  height={18}
                  rx={4}
                  fill={
                    tradeStatus === 'TARGET HIT'
                      ? '#089981'
                      : tradeStatus === 'STOPPED'
                        ? '#F23645'
                        : resolvedTheme === 'dark'
                          ? '#1E293B'
                          : '#FFFFFF'
                  }
                  fillOpacity={resolvedTheme === 'dark' ? 0.14 : 0.1}
                  stroke={
                    tradeStatus === 'TARGET HIT'
                      ? '#089981'
                      : tradeStatus === 'STOPPED'
                        ? '#F23645'
                        : resolvedTheme === 'dark'
                          ? '#94A3B8'
                          : '#64748B'
                  }
                  strokeOpacity={0.35}
                  strokeWidth={0.9}
                />
                <text
                  x={rrPillW / 2}
                  y={12.5}
                  textAnchor="middle"
                  fontSize="9.3"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={
                    tradeStatus === 'TARGET HIT'
                      ? resolvedTheme === 'dark'
                        ? '#34D399'
                        : '#065F46'
                      : tradeStatus === 'STOPPED'
                        ? resolvedTheme === 'dark'
                          ? '#FDA4AF'
                          : '#9F1239'
                        : resolvedTheme === 'dark'
                          ? '#F8FAFC'
                          : '#0F172A'
                  }
                  paintOrder="stroke"
                  stroke={resolvedTheme === 'dark' ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={2.6}
                  strokeOpacity={0.7}
                >
                  {rrLabel} ({barsSpan}b)
                </text>
              </g>

              {/* Stop Floating Label (Ultra-Transparent) */}
              <g
                transform={`translate(${Math.max(6, Math.min(plotRight - stopPillW - 6, midX - stopPillW / 2))}, ${
                  isLong ? Math.min(overlaySize.height - 46, pStop.y + 4) : Math.max(4, pStop.y - 20)
                })`}
                {...hitProps}
              >
                <rect
                  x={0}
                  y={0}
                  width={stopPillW}
                  height={17}
                  rx={4}
                  fill="#F23645"
                  fillOpacity={resolvedTheme === 'dark' ? 0.12 : 0.08}
                  stroke="#F23645"
                  strokeOpacity={0.4}
                  strokeWidth={0.9}
                />
                <text
                  x={stopPillW / 2}
                  y={12}
                  textAnchor="middle"
                  fontSize="9.3"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={resolvedTheme === 'dark' ? '#FDA4AF' : '#9F1239'}
                  paintOrder="stroke"
                  stroke={resolvedTheme === 'dark' ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={2.4}
                  strokeOpacity={0.65}
                >
                  {stopLabel}
                </text>
              </g>
            </>
          )}

          {/* Draggable Handles: Entry (Left), Target (Right), Stop (Right), Width (Right Middle) */}
          {(isSelected || isPreview) && isManual && (
            <>
              <circle
                cx={pEntry.x}
                cy={pEntry.y}
                r={5.5}
                fill="#FFFFFF"
                stroke={resolvedTheme === 'dark' ? '#D1D4DC' : '#131722'}
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: 0 });
                }}
              />
              <circle
                cx={xRight}
                cy={pTarget.y}
                r={5.5}
                fill="#FFFFFF"
                stroke="#089981"
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-ns-resize'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: 1 });
                }}
              />
              <circle
                cx={xRight}
                cy={pStop.y}
                r={5.5}
                fill="#FFFFFF"
                stroke="#F23645"
                strokeWidth={2.5}
                className={isPreview ? '' : 'pointer-events-auto cursor-ns-resize'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: 2 });
                }}
              />
              <circle
                cx={xRight}
                cy={pEntry.y}
                r={4.8}
                fill="#FFFFFF"
                stroke="#2962FF"
                strokeWidth={2.2}
                className={isPreview ? '' : 'pointer-events-auto cursor-ew-resize'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: 3 });
                }}
              />
            </>
          )}
        </g>
      );
    }

    // 9. TradingView Price Range Measurer (Vertical Δ & %)
    if (drawing.kind === 'priceRange' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      const delta = a2.price - a1.price;
      const pct = a1.price > 0 ? (delta / a1.price) * 100 : 0;
      const tone = delta >= 0 ? '#089981' : '#F23645';
      const x = Math.min(p1.x, p2.x);
      const w = Math.max(36, Math.abs(p2.x - p1.x));
      const y = Math.min(p1.y, p2.y);
      const h = Math.max(4, Math.abs(p2.y - p1.y));
      const midX = x + w / 2;
      const arrowDir = p2.y < p1.y ? -1 : 1;
      const label = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} (${delta >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      const tagW = Math.max(135, label.length * 6.4 + 16);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.85 : 1}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={tone}
            fillOpacity={0.14}
            stroke="none"
            {...hitProps}
          />
          <line x1={x} y1={p1.y} x2={x + w} y2={p1.y} stroke={tone} strokeWidth={1.6} {...hitProps} />
          <line x1={x} y1={p2.y} x2={x + w} y2={p2.y} stroke={tone} strokeWidth={1.6} {...hitProps} />
          <line x1={midX} y1={p1.y} x2={midX} y2={p2.y} stroke={tone} strokeWidth={1.5} {...hitProps} />
          <polygon
            points={`${midX},${p2.y} ${midX - 4.5},${p2.y - arrowDir * 7} ${midX + 4.5},${p2.y - arrowDir * 7}`}
            fill={tone}
          />
          {showText && (
            <g transform={`translate(${Math.min(plotRight - tagW, Math.max(6, midX - tagW / 2))}, ${delta >= 0 ? Math.max(6, y - 24) : Math.min(overlaySize.height - 46, y + h + 5)})`}>
              <rect
                x={0}
                y={0}
                width={tagW}
                height={19}
                rx={4}
                fill={tone}
                fillOpacity={resolvedTheme === 'dark' ? 0.25 : 0.14}
                stroke={tone}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={tagW / 2}
                y={13}
                textAnchor="middle"
                fontSize="9.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={delta >= 0 ? (resolvedTheme === 'dark' ? '#34D399' : '#065F46') : (resolvedTheme === 'dark' ? '#FDA4AF' : '#9F1239')}
              >
                {label}
              </text>
            </g>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.2}
                fill="#FFFFFF"
                stroke={tone}
                strokeWidth={2.4}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 10. TradingView Date Range Measurer (Horizontal Bars, Duration & Volume)
    if (drawing.kind === 'dateRange' && drawing.points.length >= 2) {
      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      const l1 = Math.round(resolveAnchorLogical(a1, timeToIndex));
      const l2 = Math.round(resolveAnchorLogical(a2, timeToIndex));
      const bars = Math.abs(l2 - l1);
      const duration = formatForecastDuration(bars, timeframe);
      const sIdx = Math.max(0, Math.min(displayCandles.length - 1, Math.min(l1, l2)));
      const eIdx = Math.max(sIdx, Math.min(displayCandles.length - 1, Math.max(l1, l2)));
      let sumVol = 0;
      for (let i = sIdx; i <= eIdx; i++) sumVol += displayCandles[i]?.volume ?? 0;

      const tone = '#2962FF';
      const x = Math.min(p1.x, p2.x);
      const w = Math.max(6, Math.abs(p2.x - p1.x));
      const y = Math.min(p1.y, p2.y);
      const h = Math.max(44, Math.abs(p2.y - p1.y));
      const midY = y + h / 2;
      const arrowDir = p2.x >= p1.x ? 1 : -1;
      const startDateStr = formatLogicalDate(Math.min(l1, l2), false);
      const endDateStr = formatLogicalDate(Math.max(l1, l2), true);
      const dateSpanText = startDateStr && endDateStr ? ` · ${startDateStr} → ${endDateStr}` : '';
      const label = `${bars} bars (${duration})${dateSpanText}${sumVol > 0 ? ` · Vol ${formatCompactNumber(sumVol)}` : ''}`;
      const tagW = Math.max(155, label.length * 6.0 + 16);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.85 : 1}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={tone}
            fillOpacity={0.13}
            stroke="none"
            {...hitProps}
          />
          <line x1={p1.x} y1={y} x2={p1.x} y2={y + h} stroke={tone} strokeWidth={1.6} {...hitProps} />
          <line x1={p2.x} y1={y} x2={p2.x} y2={y + h} stroke={tone} strokeWidth={1.6} {...hitProps} />
          <line x1={p1.x} y1={midY} x2={p2.x} y2={midY} stroke={tone} strokeWidth={1.5} {...hitProps} />
          <polygon
            points={`${p2.x},${midY} ${p2.x - arrowDir * 7},${midY - 4.5} ${p2.x - arrowDir * 7},${midY + 4.5}`}
            fill={tone}
          />
          {showText && (
            <g transform={`translate(${Math.min(plotRight - tagW, Math.max(6, x + w / 2 - tagW / 2))}, ${Math.min(overlaySize.height - 48, y + h + 5)})`}>
              <rect
                x={0}
                y={0}
                width={tagW}
                height={19}
                rx={4}
                fill={tone}
                fillOpacity={resolvedTheme === 'dark' ? 0.25 : 0.14}
                stroke={tone}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={tagW / 2}
                y={13}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={resolvedTheme === 'dark' ? '#93C5FD' : '#1E40AF'}
              >
                {label}
              </text>
            </g>
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.2}
                fill="#FFFFFF"
                stroke={tone}
                strokeWidth={2.4}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    // 11. Anchored VWAP (1-Click Cumulative VWAP + ±1σ Band from Anchor Bar)
    if (drawing.kind === 'anchoredVwap' && drawing.points.length >= 1) {
      const a0 = drawing.points[0];
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series) return null;

      const startLogical = resolveAnchorLogical(a0, timeToIndex);
      const res = computeAnchoredVwapSeries(displayCandles, startLogical);
      if (!res || res.points.length === 0) return null;

      const vwapCoords: string[] = [];
      const upperCoords: string[] = [];
      const lowerCoords: string[] = [];
      let firstPt: { x: number; y: number } | null = null;
      let lastPt: { x: number; y: number } | null = null;

      for (const p of res.points) {
        const x = chart.timeScale().logicalToCoordinate(p.logical as Logical);
        const yV = series.priceToCoordinate(p.vwap);
        const yU = series.priceToCoordinate(p.upper);
        const yL = series.priceToCoordinate(p.lower);
        if (x === null || yV === null) continue;
        const xn = Number(x);
        const yVn = Number(yV);
        vwapCoords.push(`${xn.toFixed(1)},${yVn.toFixed(1)}`);
        if (!firstPt) firstPt = { x: xn, y: yVn };
        lastPt = { x: xn, y: yVn };
        if (yU !== null && yL !== null) {
          upperCoords.push(`${xn.toFixed(1)},${Number(yU).toFixed(1)}`);
          lowerCoords.push(`${xn.toFixed(1)},${Number(yL).toFixed(1)}`);
        }
      }

      if (vwapCoords.length === 0 || !firstPt || !lastPt) return null;
      const bandPolygon =
        upperCoords.length >= 2 && lowerCoords.length >= 2
          ? [...upperCoords, ...lowerCoords.slice().reverse()].join(' ')
          : null;
      const lineColor = drawing.color || '#2962FF';
      const tagText = `AVWAP ${priceFormatter(res.latestVwap)}`;
      const tagW = Math.max(92, tagText.length * 6.3 + 12);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          {bandPolygon && (
            <polygon points={bandPolygon} fill={lineColor} fillOpacity={0.08} stroke="none" />
          )}
          <polyline
            points={vwapCoords.join(' ')}
            fill="none"
            stroke={lineColor}
            strokeWidth={isSelected ? 2.6 : 2}
            strokeLinejoin="round"
            {...hitProps}
          />
          {/* Anchor marker */}
          <circle
            cx={firstPt.x}
            cy={firstPt.y}
            r={isSelected ? 5.8 : 4.2}
            fill="#FFFFFF"
            stroke={lineColor}
            strokeWidth={2.4}
            className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
            onClick={selectDrawing}
            onPointerDown={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              setDraggingHandle({ drawingId: drawing.id, pointIndex: 0 });
            }}
          />
          {showText && (
            <g transform={`translate(${Math.min(plotRight - tagW - 4, lastPt.x + 6)}, ${Math.max(6, Math.min(overlaySize.height - 46, lastPt.y - 9))})`}>
              <rect
                x={0}
                y={0}
                width={tagW}
                height={17}
                rx={4}
                fill={lineColor}
                fillOpacity={resolvedTheme === 'dark' ? 0.25 : 0.14}
                stroke={lineColor}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={tagW / 2}
                y={11.8}
                textAnchor="middle"
                fontSize="9.3"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={resolvedTheme === 'dark' ? '#93C5FD' : '#1E40AF'}
              >
                {tagText}
              </text>
            </g>
          )}
        </g>
      );
    }

    // 12. Fixed Range Volume Profile (2-Click) & Anchored Volume Profile (1-Click)
    if (
      (drawing.kind === 'fixedVolumeProfile' && drawing.points.length >= 2) ||
      (drawing.kind === 'anchoredVolumeProfile' && drawing.points.length >= 1)
    ) {
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series || displayCandles.length === 0) return null;

      const isAnchored = drawing.kind === 'anchoredVolumeProfile';
      const l1 = resolveAnchorLogical(drawing.points[0], timeToIndex);
      const l2 = isAnchored
        ? displayCandles.length - 1
        : resolveAnchorLogical(drawing.points[1], timeToIndex);
      const vp = computeVolumeProfile(displayCandles, l1, l2, 24);
      if (!vp) return null;

      const xStartRaw = chart.timeScale().logicalToCoordinate(vp.startIdx as Logical);
      const xEndRaw = chart.timeScale().logicalToCoordinate(vp.endIdx as Logical);
      const yTopRaw = series.priceToCoordinate(vp.maxPrice);
      const yBotRaw = series.priceToCoordinate(vp.minPrice);
      const yPocRaw = series.priceToCoordinate(vp.pocPrice);
      const yVahRaw = series.priceToCoordinate(vp.vah);
      const yValRaw = series.priceToCoordinate(vp.val);
      if (xStartRaw === null || xEndRaw === null || yTopRaw === null || yBotRaw === null) {
        return null;
      }

      const xLeft = Math.min(Number(xStartRaw), Number(xEndRaw));
      const xRight = Math.max(Number(xStartRaw), Number(xEndRaw), xLeft + 36);
      const rangeW = xRight - xLeft;
      const maxBarW = Math.min(Math.max(42, rangeW * 0.42), 180);
      const yTop = Math.min(Number(yTopRaw), Number(yBotRaw));
      const yBot = Math.max(Number(yTopRaw), Number(yBotRaw));
      const accent = isAnchored ? '#7C3AED' : '#2962FF';

      const pocTag = `POC ${priceFormatter(vp.pocPrice)}`;
      const pocTagW = Math.max(82, pocTag.length * 6.1 + 12);

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          {/* Subtle Range Container & Vertical Boundary Lines */}
          <rect
            x={xLeft}
            y={yTop}
            width={rangeW}
            height={Math.max(4, yBot - yTop)}
            fill={accent}
            fillOpacity={0.04}
            stroke="none"
            {...hitProps}
          />
          <line
            x1={xLeft}
            y1={yTop}
            x2={xLeft}
            y2={yBot}
            stroke={accent}
            strokeWidth={1.2}
            strokeDasharray="3 3"
            strokeOpacity={0.7}
            {...hitProps}
          />
          {!isAnchored && (
            <line
              x1={xRight}
              y1={yTop}
              x2={xRight}
              y2={yBot}
              stroke={accent}
              strokeWidth={1.2}
              strokeDasharray="3 3"
              strokeOpacity={0.7}
              {...hitProps}
            />
          )}

          {/* Horizontal Volume Histogram Rows (Up = Teal Green, Down = Coral Red) */}
          {vp.rows.map((row, rIdx) => {
            const rTop = series.priceToCoordinate(row.high);
            const rBot = series.priceToCoordinate(row.low);
            if (rTop === null || rBot === null || row.totalVol <= 0) return null;
            const ry = Math.min(Number(rTop), Number(rBot)) + 0.5;
            const rh = Math.max(1.5, Math.abs(Number(rBot) - Number(rTop)) - 1);
            const totalW = (row.totalVol / vp.maxRowVol) * maxBarW;
            const buyW = (row.buyVol / row.totalVol) * totalW;
            const sellW = Math.max(0, totalW - buyW);
            const isPoc = rIdx === vp.pocIdx;
            const baseOpacity = isPoc ? 0.72 : row.inValueArea ? 0.48 : 0.2;
            return (
              <g key={rIdx} {...hitProps}>
                {buyW > 0.5 && (
                  <rect
                    x={xLeft}
                    y={ry}
                    width={buyW}
                    height={rh}
                    fill="#089981"
                    fillOpacity={baseOpacity}
                  />
                )}
                {sellW > 0.5 && (
                  <rect
                    x={xLeft + buyW}
                    y={ry}
                    width={sellW}
                    height={rh}
                    fill="#F23645"
                    fillOpacity={baseOpacity}
                  />
                )}
              </g>
            );
          })}

          {/* Value Area High (VAH) & Value Area Low (VAL) */}
          {yVahRaw !== null && (
            <line
              x1={xLeft}
              y1={Number(yVahRaw)}
              x2={xRight}
              y2={Number(yVahRaw)}
              stroke="#64748B"
              strokeWidth={1}
              strokeDasharray="4 3"
              strokeOpacity={0.75}
            />
          )}
          {yValRaw !== null && (
            <line
              x1={xLeft}
              y1={Number(yValRaw)}
              x2={xRight}
              y2={Number(yValRaw)}
              stroke="#64748B"
              strokeWidth={1}
              strokeDasharray="4 3"
              strokeOpacity={0.75}
            />
          )}

          {/* Point of Control (POC) Bold Line + Tag */}
          {yPocRaw !== null && (
            <>
              <line
                x1={xLeft}
                y1={Number(yPocRaw)}
                x2={xRight}
                y2={Number(yPocRaw)}
                stroke="#F59E0B"
                strokeWidth={1.8}
                {...hitProps}
              />
              {showText && (
                <g
                  transform={`translate(${Math.min(plotRight - pocTagW - 4, xRight + 4)}, ${Math.max(6, Math.min(overlaySize.height - 46, Number(yPocRaw) - 8.5))})`}
                  {...hitProps}
                >
                  <rect
                    x={0}
                    y={0}
                    width={pocTagW}
                    height={17}
                    rx={4}
                    fill="#D97706"
                    fillOpacity={resolvedTheme === 'dark' ? 0.26 : 0.15}
                    stroke="#D97706"
                    strokeOpacity={0.6}
                    strokeWidth={1}
                  />
                  <text
                    x={pocTagW / 2}
                    y={11.8}
                    textAnchor="middle"
                    fontSize="9.2"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                    fill={resolvedTheme === 'dark' ? '#FCD34D' : '#92400E'}
                  >
                    {pocTag}
                  </text>
                </g>
              )}
            </>
          )}

          {/* Draggable Range Handles */}
          {(isSelected || isPreview) &&
            isManual &&
            drawing.points.map((pt, idx) => {
              const px = anchorToPixel(pt);
              if (!px) return null;
              return (
                <circle
                  key={idx}
                  cx={px.x}
                  cy={px.y}
                  r={5.2}
                  fill="#FFFFFF"
                  stroke={accent}
                  strokeWidth={2.4}
                  className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                  onPointerDown={(e) => {
                    if (isPreview) return;
                    e.stopPropagation();
                    setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                  }}
                />
              );
            })}
        </g>
      );
    }

    // 13. TradingView Bars Pattern (Copy Historical Range -> Project Onto Future Anchor)
    if (drawing.kind === 'barsPattern' && drawing.points.length >= 2) {
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series) return null;

      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      const l1 = resolveAnchorLogical(a1, timeToIndex);
      const l2 = resolveAnchorLogical(a2, timeToIndex);

      const aDest = drawing.points[2] ?? null;
      const pDest = aDest ? anchorToPixel(aDest) : null;
      const ghostBars = aDest
        ? computeBarsPatternProjection(
            displayCandles,
            l1,
            l2,
            resolveAnchorLogical(aDest, timeToIndex),
            aDest.price
          )
        : [];

      const barSpacingPx = (() => {
        const xA = chart.timeScale().logicalToCoordinate(0 as Logical);
        const xB = chart.timeScale().logicalToCoordinate(1 as Logical);
        if (xA !== null && xB !== null) return Math.max(3, Math.min(14, Math.abs(Number(xB) - Number(xA)) * 0.62));
        return 6;
      })();

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          {/* Source Selection Bracket */}
          {p1 && p2 && (isSelected || isPreview || !aDest) && (
            <rect
              x={Math.min(p1.x, p2.x)}
              y={Math.min(p1.y, p2.y)}
              width={Math.max(8, Math.abs(p2.x - p1.x))}
              height={Math.max(24, Math.abs(p2.y - p1.y))}
              fill="#2962FF"
              fillOpacity={0.09}
              stroke="#2962FF"
              strokeWidth={1.2}
              strokeDasharray="4 3"
              {...hitProps}
            />
          )}

          {/* Projected Ghost Candlesticks */}
          {ghostBars.map((bar, idx) => {
            const bx = chart.timeScale().logicalToCoordinate(bar.logical as Logical);
            const yO = series.priceToCoordinate(bar.open);
            const yH = series.priceToCoordinate(bar.high);
            const yL = series.priceToCoordinate(bar.low);
            const yC = series.priceToCoordinate(bar.close);
            if (bx === null || yO === null || yH === null || yL === null || yC === null) return null;
            const x = Number(bx);
            const up = bar.close >= bar.open;
            const col = up ? '#089981' : '#F23645';
            const bodyY = Math.min(Number(yO), Number(yC));
            const bodyH = Math.max(1.5, Math.abs(Number(yC) - Number(yO)));
            return (
              <g key={idx} opacity={0.62} {...hitProps}>
                <line x1={x} y1={Number(yH)} x2={x} y2={Number(yL)} stroke={col} strokeWidth={1.2} />
                <rect
                  x={x - barSpacingPx / 2}
                  y={bodyY}
                  width={barSpacingPx}
                  height={bodyH}
                  fill={col}
                  fillOpacity={0.55}
                  stroke={col}
                  strokeWidth={0.8}
                />
              </g>
            );
          })}

          {/* Draggable Handles */}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2, pDest].map((pt, idx) =>
              pt ? (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={5.2}
                  fill="#FFFFFF"
                  stroke={idx === 2 ? '#089981' : '#2962FF'}
                  strokeWidth={2.4}
                  className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                  onPointerDown={(e) => {
                    if (isPreview) return;
                    e.stopPropagation();
                    setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                  }}
                />
              ) : null
            )}
        </g>
      );
    }

    // 14. TradingView Ghost Feed (Synthetic Projected Candles from Click 1 -> Click 2)
    if (drawing.kind === 'ghostFeed' && drawing.points.length >= 2) {
      const chart = mainChartApiRef.current;
      const series = mainSeriesApiRef.current;
      if (!chart || !series) return null;

      const a1 = drawing.points[0];
      const a2 = drawing.points[1];
      const p1 = anchorToPixel(a1);
      const p2 = anchorToPixel(a2);
      if (!p1 || !p2) return null;

      const l1 = resolveAnchorLogical(a1, timeToIndex);
      const l2 = resolveAnchorLogical(a2, timeToIndex);
      const ghostBars = computeGhostFeedProjection(
        displayCandles,
        l1,
        a1.price,
        l2,
        a2.price,
        drawing.id
      );

      const barSpacingPx = (() => {
        const xA = chart.timeScale().logicalToCoordinate(0 as Logical);
        const xB = chart.timeScale().logicalToCoordinate(1 as Logical);
        if (xA !== null && xB !== null) return Math.max(3, Math.min(14, Math.abs(Number(xB) - Number(xA)) * 0.62));
        return 6;
      })();

      return (
        <g key={drawing.id} opacity={isPreview ? 0.8 : 1}>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="#64748B"
            strokeWidth={1}
            strokeDasharray="3 3"
            strokeOpacity={0.6}
            {...hitProps}
          />
          {ghostBars.map((bar, idx) => {
            const bx = chart.timeScale().logicalToCoordinate(bar.logical as Logical);
            const yO = series.priceToCoordinate(bar.open);
            const yH = series.priceToCoordinate(bar.high);
            const yL = series.priceToCoordinate(bar.low);
            const yC = series.priceToCoordinate(bar.close);
            if (bx === null || yO === null || yH === null || yL === null || yC === null) return null;
            const x = Number(bx);
            const up = bar.close >= bar.open;
            const col = up ? '#089981' : '#F23645';
            const bodyY = Math.min(Number(yO), Number(yC));
            const bodyH = Math.max(1.5, Math.abs(Number(yC) - Number(yO)));
            return (
              <g key={idx} opacity={0.6} {...hitProps}>
                <line x1={x} y1={Number(yH)} x2={x} y2={Number(yL)} stroke={col} strokeWidth={1.2} />
                <rect
                  x={x - barSpacingPx / 2}
                  y={bodyY}
                  width={barSpacingPx}
                  height={bodyH}
                  fill={col}
                  fillOpacity={0.5}
                  stroke={col}
                  strokeWidth={0.8}
                />
              </g>
            );
          })}
          {showText && (
            (() => {
              const endDateStr = formatLogicalDate(l2, true);
              const ghostLabel = `Ghost ${priceFormatter(a2.price)}${endDateStr ? ` · ${endDateStr}` : ''}`;
              const gTagW = Math.max(125, ghostLabel.length * 6.0 + 14);
              const gTagX = Math.max(6, Math.min(plotRight - gTagW - 4, p2.x - gTagW / 2));
              const gTagY = Math.max(6, p2.y - 24);
              return (
                <g transform={`translate(${gTagX}, ${gTagY})`} {...hitProps}>
                  <rect
                    x={0}
                    y={0}
                    width={gTagW}
                    height={18}
                    rx={4}
                    fill="#089981"
                    fillOpacity={resolvedTheme === 'dark' ? 0.24 : 0.14}
                    stroke="#089981"
                    strokeOpacity={0.5}
                    strokeWidth={1}
                  />
                  <text
                    x={gTagW / 2}
                    y={12.5}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={resolvedTheme === 'dark' ? '#34D399' : '#065F46'}
                  >
                    {ghostLabel}
                  </text>
                </g>
              );
            })()
          )}
          {(isSelected || isPreview) &&
            isManual &&
            [p1, p2].map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={5.2}
                fill="#FFFFFF"
                stroke="#089981"
                strokeWidth={2.4}
                className={isPreview ? '' : 'pointer-events-auto cursor-grab'}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  e.stopPropagation();
                  setDraggingHandle({ drawingId: drawing.id, pointIndex: idx });
                }}
              />
            ))}
        </g>
      );
    }

    return null;
  };

  // Render TradingView-style Auto Price Forecast Cone extending into future right margin
  const renderAutoForecastSvg = () => {
    if (!showAutoForecast || !autoForecastProjection) return null;
    const chart = mainChartApiRef.current;
    const series = mainSeriesApiRef.current;
    if (!chart || !series) return null;

    const proj = autoForecastProjection;
    const tone =
      proj.direction === 'bullish'
        ? '#089981'
        : proj.direction === 'bearish'
          ? '#F23645'
          : '#2962FF';

    const mapped = proj.points
      .map((pt) => {
        const x = chart.timeScale().logicalToCoordinate(pt.logical as Logical);
        const yMid = series.priceToCoordinate(pt.mid);
        const yU1 = series.priceToCoordinate(pt.upper1);
        const yL1 = series.priceToCoordinate(pt.lower1);
        const yU2 = series.priceToCoordinate(pt.upper2);
        const yL2 = series.priceToCoordinate(pt.lower2);
        if (
          x === null ||
          yMid === null ||
          yU1 === null ||
          yL1 === null ||
          yU2 === null ||
          yL2 === null
        ) {
          return null;
        }
        return {
          x: Number(x),
          yMid: Number(yMid),
          yU1: Number(yU1),
          yL1: Number(yL1),
          yU2: Number(yU2),
          yL2: Number(yL2),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    if (mapped.length < 2) return null;

    const poly2 = [
      ...mapped.map((p) => `${p.x.toFixed(1)},${p.yU2.toFixed(1)}`),
      ...mapped
        .slice()
        .reverse()
        .map((p) => `${p.x.toFixed(1)},${p.yL2.toFixed(1)}`),
    ].join(' ');

    const poly1 = [
      ...mapped.map((p) => `${p.x.toFixed(1)},${p.yU1.toFixed(1)}`),
      ...mapped
        .slice()
        .reverse()
        .map((p) => `${p.x.toFixed(1)},${p.yL1.toFixed(1)}`),
    ].join(' ');

    const midLine = mapped.map((p) => `${p.x.toFixed(1)},${p.yMid.toFixed(1)}`).join(' ');
    const upper1Line = mapped.map((p) => `${p.x.toFixed(1)},${p.yU1.toFixed(1)}`).join(' ');
    const lower1Line = mapped.map((p) => `${p.x.toFixed(1)},${p.yL1.toFixed(1)}`).join(' ');
    const startPt = mapped[0];
    const endPt = mapped[mapped.length - 1];
    const plotRight = Math.max(80, overlaySize.width - 64);

    const midTag = `Forecast ${priceFormatter(proj.endMid)} (${proj.changePct >= 0 ? '+' : ''}${proj.changePct.toFixed(2)}%)`;
    const dateSubTag = `${autoForecastTargetDate ? `By ${autoForecastTargetDate} · ` : ''}+${proj.horizon}b (${formatForecastDuration(proj.horizon, timeframe)})`;
    const tagW = Math.max(152, Math.max(midTag.length, dateSubTag.length) * 6.0 + 16);
    const tagX = Math.max(6, Math.min(plotRight - tagW - 4, endPt.x - tagW / 2));

    return (
      <g className="pointer-events-none">
        {/* Outer ±2σ Volatility Cone */}
        <polygon points={poly2} fill={tone} fillOpacity={0.07} />
        {/* Inner ±1σ Volatility Cone */}
        <polygon points={poly1} fill={tone} fillOpacity={0.14} />
        {/* ±1σ Boundary Guides */}
        <polyline
          points={upper1Line}
          fill="none"
          stroke={tone}
          strokeWidth={1}
          strokeOpacity={0.5}
          strokeDasharray="3 3"
        />
        <polyline
          points={lower1Line}
          fill="none"
          stroke={tone}
          strokeWidth={1}
          strokeOpacity={0.5}
          strokeDasharray="3 3"
        />
        {/* Vertical Target Date Guide down to Timeline */}
        <line
          x1={endPt.x}
          y1={endPt.yMid}
          x2={endPt.x}
          y2={Math.max(endPt.yMid, overlaySize.height - 26)}
          stroke={tone}
          strokeOpacity={0.38}
          strokeWidth={1}
          strokeDasharray="2 3"
        />
        {/* Central Projected Price Path */}
        <polyline
          points={midLine}
          fill="none"
          stroke={tone}
          strokeWidth={2}
          strokeDasharray="6 4"
        />
        {/* Start & End Markers */}
        <circle cx={startPt.x} cy={startPt.yMid} r={3.5} fill={tone} />
        <circle cx={endPt.x} cy={endPt.yMid} r={4} fill="#FFFFFF" stroke={tone} strokeWidth={2} />

        {/* +1σ Bullish Band Label */}
        <text
          x={Math.min(plotRight - 6, endPt.x + 6)}
          y={endPt.yU1 + 3}
          textAnchor={endPt.x + 70 > plotRight ? 'end' : 'start'}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
          fill="#089981"
        >
          +1σ {priceFormatter(proj.endUpper1)}
        </text>
        {/* -1σ Bearish Band Label */}
        <text
          x={Math.min(plotRight - 6, endPt.x + 6)}
          y={endPt.yL1 + 3}
          textAnchor={endPt.x + 70 > plotRight ? 'end' : 'start'}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
          fill="#F23645"
        >
          -1σ {priceFormatter(proj.endLower1)}
        </text>

        {/* Central Target & Date Readout Pill (Translucent) */}
        <g transform={`translate(${tagX}, ${Math.max(6, endPt.yMid - 38)})`}>
          <rect
            x={0}
            y={0}
            width={tagW}
            height={32}
            rx={4}
            fill={tone}
            fillOpacity={resolvedTheme === 'dark' ? 0.26 : 0.15}
            stroke={tone}
            strokeOpacity={0.55}
            strokeWidth={1}
          />
          <text
            x={tagW / 2}
            y={12.5}
            textAnchor="middle"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fill={tone === '#089981' ? (resolvedTheme === 'dark' ? '#34D399' : '#065F46') : (resolvedTheme === 'dark' ? '#FDA4AF' : '#9F1239')}
          >
            {midTag}
          </text>
          <text
            x={tagW / 2}
            y={25}
            textAnchor="middle"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            fill={resolvedTheme === 'dark' ? '#E2E8F0' : '#1E293B'}
          >
            {dateSubTag}
          </text>
        </g>
      </g>
    );
  };

  // Construct live in-progress preview drawing when a tool is active
  const previewDrawing: ChartDrawing | null = useMemo(() => {
    if (activeTool === 'cursor' || !cursorAnchor) return null;
    const pts =
      activeTool === 'longPosition'
        ? createPositionAnchors(cursorAnchor, 'long', displayCandles)
        : activeTool === 'shortPosition'
          ? createPositionAnchors(cursorAnchor, 'short', displayCandles)
          : [...draftPoints, cursorAnchor];
    return {
      id: '__preview__',
      kind: activeTool,
      source: 'manual',
      label:
        activeTool === 'support'
          ? 'Support'
          : activeTool === 'resistance'
            ? 'Resistance'
            : activeTool === 'longPosition'
              ? 'Long Position'
              : activeTool === 'shortPosition'
                ? 'Short Position'
                : activeTool === 'forecast'
                  ? 'Forecast'
                  : 'Draft',
      color: defaultColorForTool(activeTool),
      visible: true,
      extendRight: activeTool === 'trendline' || activeTool === 'channel',
      points: pts,
    };
  }, [activeTool, draftPoints, cursorAnchor, displayCandles]);

  const activeAutoCount =
    (autoConfig.autoSR ? 1 : 0) +
    (autoConfig.autoChannel ? 1 : 0) +
    (autoConfig.autoTrendlines ? 1 : 0) +
    (autoConfig.autoFib ? 1 : 0);

  const latestCandle = displayCandles[displayCandles.length - 1];
  const activeBarIndex =
    hoveredBar && hoveredBar.index >= 0 && hoveredBar.index < displayCandles.length
      ? hoveredBar.index
      : Math.max(0, displayCandles.length - 1);

  const activeBar = hoveredBar ?? {
    index: Math.max(0, displayCandles.length - 1),
    time: latestCandle?.time ?? 0,
    open: latestCandle?.open ?? snapshot.open,
    high: latestCandle?.high ?? snapshot.high,
    low: latestCandle?.low ?? snapshot.low,
    close: latestCandle?.close ?? snapshot.close,
    volume: latestCandle?.volume ?? snapshot.volume,
  };

  const prevBarClose =
    activeBarIndex > 0 ? displayCandles[activeBarIndex - 1]?.close ?? activeBar.open : activeBar.open;
  const activeBarChange = activeBar.close - prevBarClose;
  const activeBarChangePct = prevBarClose > 0 ? (activeBarChange / prevBarClose) * 100 : 0;
  const activeBarUp = activeBar.close >= activeBar.open;

  // Live IST clock & intraday candle countdown
  const istClockLabel = useMemo(() => {
    const d = new Date(nowClockMs);
    return (
      d.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }) + ' (UTC+5:30)'
    );
  }, [nowClockMs]);

  const barCountdownLabel = useMemo(() => {
    if (timeframe !== '5m' && timeframe !== '15m' && timeframe !== '1H') return null;
    const periodSec = timeframe === '5m' ? 300 : timeframe === '15m' ? 900 : 3600;
    const offsetSec = timeframe === '1H' ? 2700 : 0; // NSE 1H candles start at :15 IST (:45 UTC)
    const nowSec = Math.floor(nowClockMs / 1000);
    const elapsed = (((nowSec - offsetSec) % periodSec) + periodSec) % periodSec;
    const rem = periodSec - elapsed;
    const mins = Math.floor(rem / 60);
    const secs = rem % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [nowClockMs, timeframe]);

  // Reference renderTick so React recalculates SVG pixel projections on every pan/zoom frame
  void renderTick;

  const renderOnChartIndicatorLegend = () => (
    <div className="w-fit min-w-[224px] max-w-full flex flex-col items-stretch gap-1 max-h-full">
      {/* Controls bar: Collapse/Expand + Switch Left/Right on chart (same aligned order on both sides) */}
      <div className="pointer-events-auto flex items-center justify-between gap-2 w-full shrink-0">
        <button
          type="button"
          onClick={() => setLegendExpanded((v) => !v)}
          title={legendExpanded ? 'Collapse indicators' : 'Expand indicators'}
          aria-label={legendExpanded ? 'Collapse indicators' : 'Expand indicators'}
          className="h-5 px-1.5 rounded border border-line/80 bg-surface/90 hover:bg-surface text-[10px] font-medium text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer shadow-2xs backdrop-blur-xs whitespace-nowrap"
        >
          <span>Indicators ({activeIndicators.length})</span>
          {legendExpanded ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            handleShiftIndicatorPosition(
              indicatorPanelPosition === 'right' ? 'left' : 'right'
            )
          }
          title={
            indicatorPanelPosition === 'right'
              ? 'Move indicators to left side of chart'
              : 'Move indicators to right side of chart'
          }
          className="h-5 px-1.5 rounded border border-line/80 bg-surface/90 hover:bg-surface hover:border-primary text-[10px] font-medium text-ink-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer shadow-2xs backdrop-blur-xs whitespace-nowrap"
        >
          {indicatorPanelPosition === 'right' ? (
            <>
              <PanelLeft className="h-2.5 w-2.5" />
              <span>Left</span>
            </>
          ) : (
            <>
              <PanelRight className="h-2.5 w-2.5" />
              <span>Right</span>
            </>
          )}
        </button>
      </div>

      {legendExpanded && (
        <div className="pointer-events-auto flex flex-col items-stretch gap-1 text-[11px] leading-snug w-full overflow-y-auto pr-0.5">
          {/* Auto Price Forecast Legend Row */}
          {showAutoForecast && autoForecastProjection && (
            <div className="group flex items-center justify-between gap-2.5 w-full rounded-md border border-line/65 bg-surface/90 backdrop-blur-xs px-2 py-0.5 shadow-2xs hover:bg-surface transition-colors text-ink">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 rounded-xs shrink-0 bg-primary" />
                <span className="font-medium whitespace-nowrap truncate">
                  Forecast ({forecastHorizon}b{' '}
                  {forecastModel === 'momentum' ? 'EMA' : 'Lin'})
                </span>
              </div>
              <div className="flex items-center justify-end gap-1.5 shrink-0">
                <span
                  className="font-mono tabular-nums font-medium whitespace-nowrap"
                  style={{
                    color:
                      autoForecastProjection.changePct >= 0 ? '#089981' : '#F23645',
                  }}
                >
                  {priceFormatter(autoForecastProjection.endMid)} (
                  {autoForecastProjection.changePct >= 0 ? '+' : ''}
                  {autoForecastProjection.changePct.toFixed(2)}%)
                  {autoForecastTargetDate ? ` · ${autoForecastTargetDate}` : ''}
                </span>
                <span className="inline-flex items-center justify-end gap-1 w-[44px] shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowForecastMenu((v) => !v)}
                    title="Configure Auto Forecast"
                    aria-label="Configure Auto Forecast"
                    className="text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <Settings className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAutoForecast(false)}
                    title="Hide Auto Forecast"
                    aria-label="Hide Auto Forecast"
                    className="text-ink-muted hover:text-danger-ink cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              </div>
            </div>
          )}

          {/* Candlestick Patterns Legend Row */}
          <div
            className={`group flex items-center justify-between gap-2.5 w-full rounded-md border border-line/65 bg-surface/90 backdrop-blur-xs px-2 py-0.5 shadow-2xs hover:bg-surface transition-colors ${
              anyPatternsEnabled ? 'text-ink' : 'text-ink-muted/70'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`h-2 w-2 rounded-xs shrink-0 ${
                  anyPatternsEnabled ? 'bg-primary/80' : 'bg-ink-muted/40'
                }`}
              />
              <span className="font-medium whitespace-nowrap truncate">
                Types of Candlesticks
              </span>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              {anyPatternsEnabled && (
                <span className="font-mono tabular-nums text-[10.5px] text-ink-muted whitespace-nowrap">
                  ({totalPlottedPatterns})
                </span>
              )}
              <span className="inline-flex items-center justify-end gap-1 w-[44px] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const nextOn = !anyPatternsEnabled;
                    setOverlays((prev) => ({
                      ...prev,
                      candlestickPatterns: nextOn,
                      chartPatterns: nextOn,
                    }));
                  }}
                  title={
                    anyPatternsEnabled
                      ? 'Hide candlestick & chart patterns'
                      : 'Show candlestick & chart patterns'
                  }
                  aria-label="Toggle candlestick patterns visibility"
                  className="text-ink-muted hover:text-ink cursor-pointer"
                >
                  {anyPatternsEnabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCandleSettings((s) => !s)}
                  title="Select specific candlestick & chart patterns"
                  aria-label="Select candlestick patterns"
                  className="opacity-65 group-hover:opacity-100 text-ink-muted hover:text-primary cursor-pointer transition-opacity"
                >
                  <Settings className="h-3 w-3" />
                </button>
              </span>
            </div>
          </div>

          {/* MA Crossover Strategy Legend Row */}
          {overlays.maCrossover && (
            <div className="group flex items-center justify-between gap-2.5 w-full rounded-md border border-line/65 bg-surface/90 backdrop-blur-xs px-2 py-0.5 shadow-2xs hover:bg-surface transition-colors">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 rounded-xs shrink-0 bg-[#2563EB]" />
                <span className="font-medium text-ink whitespace-nowrap truncate">
                  MA Cross {maCrossoverConfig.fastLength}/{maCrossoverConfig.slowLength}{' '}
                  {maCrossoverConfig.maType}
                </span>
              </div>
              <div className="flex items-center justify-end gap-1.5 shrink-0">
                {maCrossoverResult.fastMA[activeBarIndex] !== null && (
                  <span className="font-mono tabular-nums font-semibold text-[#2563EB] whitespace-nowrap">
                    {maCrossoverResult.fastMA[activeBarIndex]!.toFixed(2)}
                  </span>
                )}
                {maCrossoverResult.slowMA[activeBarIndex] !== null && (
                  <span className="font-mono tabular-nums font-semibold text-[#DC2626] whitespace-nowrap">
                    {maCrossoverResult.slowMA[activeBarIndex]!.toFixed(2)}
                  </span>
                )}
                <span className="inline-flex items-center justify-end gap-1 w-[44px] shrink-0">
                  <button
                    type="button"
                    onClick={() => toggle('maCrossover')}
                    title="Hide MA Crossover Strategy"
                    aria-label="Hide MA Crossover Strategy"
                    className="opacity-65 group-hover:opacity-100 text-ink-muted hover:text-ink cursor-pointer transition-opacity"
                  >
                    <Eye className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMACrossoverPanel((v) => !v)}
                    title="Configure MA Crossover Strategy"
                    aria-label="Configure MA Crossover Strategy"
                    className="opacity-65 group-hover:opacity-100 text-ink-muted hover:text-primary cursor-pointer transition-opacity"
                  >
                    <Settings className="h-3 w-3" />
                  </button>
                </span>
              </div>
            </div>
          )}

          {/* Active & Hidden Overlay Indicators Stack */}
          {overlayIndicators.map((ind) => {
            const comp = computedIndicators.get(ind.id);
            const isEditing = editingIndicatorId === ind.id;
            const valueEntries = comp
              ? comp.lines
                  .map((l) => ({
                    key: l.key,
                    label: l.label,
                    val: activeBarIndex >= 0 ? l.values[activeBarIndex] ?? null : null,
                    color:
                      activeBarIndex >= 0 && l.pointColors?.[activeBarIndex]
                        ? l.pointColors[activeBarIndex]!
                        : l.color,
                  }))
                  .filter(
                    (x): x is { key: string; label: string; val: number; color: string } =>
                      x.val !== null
                  )
              : [];
            const isSupertrend = ind.type === 'supertrend';
            const stActiveEntry = isSupertrend ? valueEntries[0] ?? null : null;
            const swatchColor = isSupertrend && stActiveEntry ? stActiveEntry.color : ind.color;
            return (
              <div
                key={ind.id}
                className={`group flex items-center justify-between gap-2.5 w-full rounded-md border backdrop-blur-xs px-2 py-0.5 shadow-2xs transition-colors ${
                  isEditing
                    ? 'border-primary bg-primary-soft/90 text-ink'
                    : ind.visible
                      ? 'border-line/65 bg-surface/90 hover:bg-surface text-ink'
                      : 'border-line/45 bg-surface/70 text-ink-muted/65 hover:bg-surface/90'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setEditingIndicatorId((cur) => (cur === ind.id ? null : ind.id))}
                  title={`Edit ${formatIndicatorTitle(ind)} settings`}
                  className="flex items-center gap-1.5 min-w-0 text-left hover:text-primary cursor-pointer transition-colors"
                >
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{ backgroundColor: swatchColor }}
                  />
                  <span className="font-medium whitespace-nowrap truncate">
                    {formatIndicatorTitle(ind)}
                  </span>
                </button>
                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  {ind.visible && isSupertrend && stActiveEntry && (
                    <span
                      className="text-[10px] font-semibold whitespace-nowrap"
                      style={{ color: stActiveEntry.color }}
                    >
                      {stActiveEntry.color === '#22C55E' ? 'Up' : 'Down'}
                    </span>
                  )}
                  {ind.visible &&
                    valueEntries.slice(0, 3).map((entry) => (
                      <span
                        key={entry.key}
                        className="font-mono tabular-nums font-semibold whitespace-nowrap"
                        style={{ color: entry.color }}
                      >
                        {ind.type === 'volma'
                          ? formatCompactNumber(entry.val)
                          : entry.val.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                      </span>
                    ))}
                  <span className="inline-flex items-center justify-end gap-1 w-[44px] shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleIndicatorVisible(ind.id)}
                      title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                      aria-label={ind.visible ? 'Hide indicator' : 'Show indicator'}
                      className={`${
                        ind.visible ? 'opacity-65 group-hover:opacity-100' : 'opacity-100'
                      } text-ink-muted hover:text-ink cursor-pointer transition-opacity`}
                    >
                      {ind.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingIndicatorId((cur) => (cur === ind.id ? null : ind.id))
                      }
                      title="Indicator settings"
                      aria-label="Indicator settings"
                      className={`opacity-65 group-hover:opacity-100 cursor-pointer transition-opacity ${
                        isEditing ? 'opacity-100 text-primary' : 'text-ink-muted hover:text-primary'
                      }`}
                    >
                      <Settings className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveIndicator(ind.id)}
                      title="Remove indicator"
                      aria-label="Remove indicator"
                      className="opacity-55 group-hover:opacity-100 text-ink-muted hover:text-danger-ink cursor-pointer transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                </div>
              </div>
            );
          })}

          {/* Placed Chart Drawings & Trades Quick Toggle Rows */}
          {manualDrawings.map((d) => {
            const isPos = d.kind === 'longPosition' || d.kind === 'shortPosition';
            const isSel = d.id === selectedDrawingId;
            const rrQuick =
              isPos && d.points.length >= 3
                ? (
                    Math.abs(d.points[1].price - d.points[0].price) /
                    Math.max(0.01, Math.abs(d.points[0].price - d.points[2].price))
                  ).toFixed(2)
                : null;
            return (
              <div
                key={d.id}
                className={`group flex items-center justify-between gap-2.5 w-full rounded-md border backdrop-blur-xs px-2 py-0.5 shadow-2xs transition-colors ${
                  isSel
                    ? 'border-primary bg-primary-soft/90 text-ink'
                    : d.visible
                      ? 'border-line/65 bg-surface/90 hover:bg-surface text-ink'
                      : 'border-line/45 bg-surface/70 text-ink-muted/65 hover:bg-surface/90'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{
                      backgroundColor:
                        d.kind === 'longPosition'
                          ? '#089981'
                          : d.kind === 'shortPosition'
                            ? '#F23645'
                            : d.color || '#2962FF',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDrawingId(d.id)}
                    className="font-medium whitespace-nowrap truncate cursor-pointer hover:text-primary text-left"
                    title="Select drawing to edit"
                  >
                    {d.label}
                  </button>
                </div>
                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  {d.visible && rrQuick && (
                    <span
                      className="font-mono tabular-nums font-semibold whitespace-nowrap"
                      style={{ color: d.kind === 'longPosition' ? '#089981' : '#F23645' }}
                    >
                      R:R {rrQuick}
                    </span>
                  )}
                  <span className="inline-flex items-center justify-end gap-1 w-[44px] shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDrawings((prev) =>
                          prev.map((x) =>
                            x.id === d.id ? { ...x, visible: !x.visible } : x
                          )
                        )
                      }
                      title={d.visible ? `Hide ${d.label}` : `Show ${d.label}`}
                      aria-label={d.visible ? `Hide ${d.label}` : `Show ${d.label}`}
                      className={`${
                        d.visible ? 'opacity-65 group-hover:opacity-100' : 'opacity-100'
                      } text-ink-muted hover:text-ink cursor-pointer transition-opacity`}
                    >
                      {d.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDrawings((prev) =>
                          prev.map((x) =>
                            x.id === d.id ? { ...x, hideText: !x.hideText } : x
                          )
                        )
                      }
                      title={d.hideText ? `Show text on ${d.label}` : `Hide text on ${d.label}`}
                      aria-label={
                        d.hideText ? `Show text on ${d.label}` : `Hide text on ${d.label}`
                      }
                      className={`relative cursor-pointer transition-opacity ${
                        d.hideText
                          ? 'opacity-100 text-primary'
                          : 'opacity-65 group-hover:opacity-100 text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Type className="h-3 w-3" />
                      {d.hideText && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 w-3 h-[1.4px] bg-current rotate-45 -translate-y-1/2"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateManualDrawings((prev) => prev.filter((x) => x.id !== d.id));
                        if (selectedDrawingId === d.id) setSelectedDrawingId(null);
                      }}
                      title={`Delete ${d.label}`}
                      aria-label={`Delete ${d.label}`}
                      className="opacity-55 group-hover:opacity-100 text-ink-muted hover:text-danger-ink cursor-pointer transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-surface flex flex-col overflow-hidden'
          : 'rounded-xl border border-line bg-surface overflow-hidden'
      }
    >
      {/* Optional Top Header Slot */}
      {headerSlot ? (
        <div className="px-4 py-3 border-b border-line shrink-0">{headerSlot}</div>
      ) : (
        isFullscreen && (
          <div className="px-4 py-2.5 border-b border-line bg-surface-secondary/40 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-baseline gap-3 min-w-0">
              <span className="text-sm font-bold text-ink truncate">
                {titleLabel ?? snapshot.symbol}
              </span>
              <span className="font-mono tabular-nums text-sm font-semibold text-ink">
                {priceFormatter(snapshot.close)}
              </span>
              <span
                className={`font-mono tabular-nums text-xs font-semibold ${
                  snapshot.changePct >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {snapshot.changePct >= 0 ? '+' : ''}
                {snapshot.changePct.toFixed(2)}%
              </span>
              <span className="text-xs text-ink-muted hidden sm:inline">
                {timeframe} · Press Esc to exit full screen
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-ink text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Exit Full Screen</span>
            </button>
          </div>
        )
      )}

      {/* Primary TradingView-Style Single-Row Chart Toolbar */}
      <div className="px-2.5 py-1.5 border-b border-line bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Timeframes (5m/15m/1H/1D/1W), Chart Style, fx Indicators, Auto S/R, MA Cross, Replay, Undo/Redo */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setShowDrawingRail((v) => !v)}
            title={showDrawingRail ? 'Hide drawing rail' : 'Show drawing rail'}
            aria-label="Toggle drawing rail"
            className={`h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              showDrawingRail
                ? 'bg-primary-soft text-primary'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>

          <div className="h-4 w-px bg-line mx-0.5" />

          {/* Timeframes */}
          <div className="inline-flex items-center gap-0.5">
            {(['5m', '15m', '1H', '1D', '1W'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeTimeframe(tf)}
                className={`h-7 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-primary-soft text-primary font-semibold'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-line mx-0.5" />

          {/* Candle / Line Switcher */}
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setChartType('candlestick')}
              title="Candlestick chart"
              aria-label="Candlestick chart"
              className={`h-7 px-2 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'candlestick'
                  ? 'bg-surface-secondary text-ink font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <CandlestickChart className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              title="Line chart"
              aria-label="Line chart"
              className={`h-7 px-2 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'line'
                  ? 'bg-surface-secondary text-ink font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-line mx-0.5" />

          {/* fx Indicators Library */}
          <button
            type="button"
            onClick={() => setShowIndicatorsModal(true)}
            title="Indicators (VWAP, Supertrend, Bollinger Bands, EMA/SMA/WMA/VWMA, Ichimoku, Keltner, Donchian, Parabolic SAR, RSI, MACD, Stochastic, ADX, ATR, OBV)"
            className="h-7 px-2.5 rounded-md text-xs font-medium text-ink hover:bg-surface-secondary flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="font-mono italic font-semibold text-primary leading-none">fx</span>
            <span>Indicators</span>
          </button>

          {/* Quick Indicator Toggles (compact on large screens) */}
          <div className="hidden 2xl:inline-flex items-center gap-0.5">
            {QUICK_INDICATOR_BUTTONS.slice(0, 3).map(({ type, label }) => {
              const active = activeIndicators.some((ind) => ind.type === type && ind.visible);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleToggleQuickIndicator(type)}
                  title={`Quick toggle ${label}`}
                  className={`h-7 px-2 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-primary-soft text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="h-4 w-px bg-line mx-0.5" />

          {/* Auto S/R & Channels */}
          <button
            type="button"
            onClick={() => setShowAutoMenu((v) => !v)}
            title="Auto Support/Resistance, Parallel Channels, Trendlines & Fibonacci"
            className={`h-7 px-2 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              showAutoMenu || activeAutoCount > 0
                ? 'bg-primary-soft text-primary font-semibold'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Auto S/R{activeAutoCount > 0 ? ` (${activeAutoCount})` : ''}</span>
          </button>

          {activeAutoCount > 0 && (
            <button
              type="button"
              onClick={handleRefreshAuto}
              title={
                frozenAuto.refreshedAt
                  ? `Refresh Auto S/R, Channel, Trend & Fib (locked since ${frozenAuto.refreshedAt})`
                  : 'Refresh Auto S/R, Channel, Trend & Fib'
              }
              aria-label="Refresh Auto levels"
              className="h-7 w-7 rounded-md text-ink-muted hover:text-primary hover:bg-surface-secondary flex items-center justify-center transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}

          {/* MA Crossover Strategy */}
          <div className="inline-flex items-center">
            <button
              type="button"
              onClick={() => toggle('maCrossover')}
              title={`Toggle MA Crossover Strategy (${maCrossoverConfig.fastLength}/${maCrossoverConfig.slowLength} ${maCrossoverConfig.maType})`}
              className={`h-7 px-2 rounded-l-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                overlays.maCrossover
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              MA {maCrossoverConfig.fastLength}/{maCrossoverConfig.slowLength}
            </button>
            <button
              type="button"
              onClick={() => setShowMACrossoverPanel((v) => !v)}
              title="Configure MA Crossover Strategy & view simulated trades"
              aria-label="Configure MA Crossover strategy"
              className={`h-7 px-1.5 rounded-r-md transition-colors cursor-pointer ${
                showMACrossoverPanel
                  ? 'bg-primary text-white'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
            </button>
          </div>

          {/* Patterns Dropdown Trigger */}
          <button
            ref={patternBtnRef}
            type="button"
            onClick={() => setShowCandleSettings((s) => !s)}
            title="Select Candlestick & Chart Patterns"
            aria-expanded={showCandleSettings}
            aria-haspopup="listbox"
            className={`h-7 px-2 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              showCandleSettings || anyPatternsEnabled
                ? 'bg-primary-soft text-primary font-semibold'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            <span>
              Patterns{anyPatternsEnabled ? ` (${totalPlottedPatterns})` : ''}
            </span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${showCandleSettings ? 'rotate-180' : ''}`}
            />
          </button>

          <div className="h-4 w-px bg-line mx-0.5" />

          {/* TradingView Forecasting (Auto Price Projection Cone + Quick Draw Tools) */}
          <div ref={forecastBtnRef} className="inline-flex items-center">
            <button
              type="button"
              onClick={() => setShowAutoForecast((v) => !v)}
              title="Toggle Auto Price Forecast projection cone (Linear Trend / EMA Momentum + ATR volatility bands)"
              className={`h-7 px-2 rounded-l-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                showAutoForecast
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>Forecast</span>
            </button>
            <button
              type="button"
              onClick={() => setShowForecastMenu((v) => !v)}
              title="Forecasting settings & Long/Short/Forecast drawing tools"
              aria-label="Forecasting options"
              aria-expanded={showForecastMenu}
              className={`h-7 px-1.5 rounded-r-md transition-colors cursor-pointer ${
                showForecastMenu
                  ? 'bg-primary text-white'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showForecastMenu ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* TradingView Bar Replay */}
          <button
            type="button"
            onClick={handleToggleReplay}
            title={replayActive ? 'Exit Bar Replay mode' : 'Bar Replay — step through historical candles bar-by-bar'}
            className={`h-7 px-2 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              replayActive
                ? 'bg-primary text-white font-semibold'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            <Rewind className="h-3.5 w-3.5" />
            <span>Replay</span>
          </button>

          {/* Undo / Redo Drawings */}
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleUndoManual}
              disabled={manualDrawings.length === 0}
              title="Undo drawing"
              aria-label="Undo drawing"
              className="h-7 w-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-secondary disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedoManual}
              disabled={redoDrawings.length === 0}
              title="Redo drawing"
              aria-label="Redo drawing"
              className="h-7 w-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-secondary disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Saved Layout/Config Dropdown, Plan Lines, Drawings Drawer, Screenshot, Full Screen */}
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {activeTradePlan && (
            <button
              type="button"
              onClick={() => toggle('tradePlanLines')}
              className={`h-7 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                overlays.tradePlanLines
                  ? 'bg-success-soft text-success font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              Plan Lines
            </button>
          )}

          {/* TradingView-style Layout / Save Config Button */}
          <button
            type="button"
            onClick={() => setShowConfigPanel((v) => !v)}
            title="Save or load chart configuration presets (auto-applies across all stocks)"
            className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showConfigPanel || configSavedNotice
                ? 'bg-success-soft text-success font-semibold'
                : 'text-ink hover:bg-surface-secondary'
            }`}
          >
            {configSavedNotice ? (
              <Check className="h-3.5 w-3.5" />
            ) : activeTemplateName ? (
              <BookmarkCheck className="h-3.5 w-3.5 text-success" />
            ) : (
              <Save className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>
              {configSavedNotice
                ? configSavedNotice
                : activeTemplateName
                  ? activeTemplateName
                  : 'Save Config'}
            </span>
            <ChevronDown className="h-3 w-3 text-ink-muted" />
          </button>

          <div className="h-4 w-px bg-line mx-0.5" />

          <button
            type="button"
            onClick={() => setShowDrawingsDrawer((v) => !v)}
            title="Toggle Auto & Manual Drawings / Indicators side drawer"
            aria-label="Toggle right side drawer"
            className={`h-7 px-2 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showDrawingsDrawer
                ? 'bg-primary-soft text-primary font-semibold'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              Drawings{manualDrawings.length + autoDrawings.length > 0 ? ` (${manualDrawings.length + autoDrawings.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={handleScreenshot}
            title="Take chart snapshot (PNG)"
            aria-label="Take chart snapshot"
            className="h-7 w-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleFitContent}
            title="Fit chart to view"
            aria-label="Fit chart to view"
            className="h-7 w-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {onOpenStudio && !studioMode && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="h-7 px-2.5 rounded-md border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Chart Studio
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Full Screen Mode'}
            aria-label={isFullscreen ? 'Exit full screen' : 'Full screen mode'}
            className={`h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isFullscreen
                ? 'bg-primary text-white hover:opacity-95'
                : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible User Chart Config, Default Settings & Saved Presets Panel */}
      {showConfigPanel && (
        <div className="px-4 py-3 border-b border-line bg-surface-secondary/50 space-y-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">Default Chart Settings &amp; Presets</span>
              <span className="text-[11px] text-success font-medium">
                {hasCustomDefault && customDefaultSummary
                  ? `My Default: ${customDefaultSummary.defaultRangePreset} · ${customDefaultSummary.timeframe} · ${
                      customDefaultSummary.chartType === 'line' ? 'Line' : 'Candles'
                    } · ${customDefaultSummary.activeIndicators.length} ind`
                  : 'Auto-saved · stays applied across all charts'}
              </span>
              {configSavedNotice && (
                <span className="font-mono text-[11px] text-primary font-semibold">
                  · {configSavedNotice}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleSetAsDefault}
                title="Save current chart style, date range, timeframe, MA crossover, indicators, overlays & auto structures as your Default Chart Setting"
                className="px-2.5 py-1 rounded-md bg-primary text-white font-semibold hover:opacity-95 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Save className="h-3 w-3" />
                <span>Set as Default</span>
              </button>
              <button
                type="button"
                onClick={handleApplyMyDefault}
                title="Restore your saved Default Chart Settings onto this chart"
                className="px-2.5 py-1 rounded-md border border-primary/50 bg-primary-soft text-primary font-semibold hover:bg-primary hover:text-white transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <BookmarkCheck className="h-3 w-3" />
                <span>Apply My Default</span>
              </button>
              <button
                type="button"
                onClick={handleFactoryReset}
                title="Reset chart settings back to factory defaults"
                className="px-2 py-1 rounded-md border border-line bg-surface text-ink-muted hover:text-danger-ink hover:border-danger/50 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Factory Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setShowConfigPanel(false)}
                aria-label="Close saved config panel"
                className="text-ink-muted hover:text-ink cursor-pointer ml-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => handleSaveNewTemplate(e)}
              className="flex flex-wrap items-center gap-1.5"
            >
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Name preset (e.g. Intraday VWAP + ST)..."
                className="h-7 w-60 rounded-md border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                className="h-7 px-3 rounded-md border border-primary/60 bg-primary-soft text-primary hover:bg-primary hover:text-white text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Save as Preset
              </button>
            </form>
            <span className="text-[11px] text-ink-muted">
              Includes: {chartType === 'line' ? 'Line' : 'Candles'} · {activeDateRangePreset} ({timeframe}) ·{' '}
              {activeIndicators.length} indicators · MA Cross ({maCrossoverConfig.fastLength}/
              {maCrossoverConfig.slowLength} {maCrossoverConfig.maType}) · Auto ({activeAutoCount}) · Patterns
            </span>
          </div>

          {savedTemplates.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {savedTemplates.map((tpl) => {
                const isActive = tpl.id === activeTemplateId;
                return (
                  <div
                    key={tpl.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition-colors ${
                      isActive
                        ? 'border-primary bg-primary-soft/55'
                        : 'border-line bg-surface hover:border-primary/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyConfig(tpl.config, tpl.id, tpl.name)}
                      className="font-semibold text-ink hover:text-primary cursor-pointer"
                      title={`Apply preset "${tpl.name}" across all stocks`}
                    >
                      {tpl.name}
                    </button>
                    <span className="text-[10.5px] font-mono text-ink-muted">
                      ({tpl.config.defaultRangePreset ?? '1Y'} · {tpl.config.timeframe} ·{' '}
                      {tpl.config.activeIndicators.length} ind)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOverwriteTemplate(tpl)}
                      title={`Overwrite "${tpl.name}" with your current chart setup`}
                      className="text-[10.5px] text-primary hover:underline cursor-pointer ml-1"
                    >
                      Update
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      title={`Delete preset "${tpl.name}"`}
                      aria-label={`Delete preset ${tpl.name}`}
                      className="text-ink-muted hover:text-danger-ink cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Auto Detection Bar (Auto S/R, Auto Parallel Channel, Auto Trendlines, Auto Fib) */}
      {showAutoMenu && (
        <div className="px-4 py-2.5 border-b border-line bg-surface-secondary/50 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">Auto Technical Structures:</span>
            {(
              [
                ['autoSR', 'Auto Support & Resistance'],
                ['autoChannel', 'Auto Parallel Channel'],
                ['autoTrendlines', 'Auto Trendlines'],
                ['autoFib', 'Auto Fibonacci'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleAutoStructure(key)}
                className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  autoConfig[key]
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-ink-muted">Lookback:</span>
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5 font-mono">
              {([60, 120, 200] as const).map((lb) => (
                <button
                  key={lb}
                  type="button"
                  onClick={() => setAutoConfig((prev) => ({ ...prev, lookback: lb }))}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                    autoConfig.lookback === lb
                      ? 'bg-primary-soft text-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lb}b
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRefreshAuto}
              disabled={activeAutoCount === 0}
              title="Recalculate enabled Auto S/R, Channel, Trend & Fib from latest candles"
              className="px-2.5 py-1 rounded-md border border-primary/50 bg-surface text-primary hover:bg-primary-soft disabled:opacity-40 text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Refresh Auto</span>
            </button>

            {frozenAuto.refreshedAt && (
              <span className="text-[10.5px] font-mono tabular-nums text-ink-muted">
                Locked · {frozenAuto.refreshedAt}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Free-Floating Pattern Selection Dropdown (Vertical Checklist with Checkboxes) */}
      {showCandleSettings && (() => {
        const q = patternSearch.trim().toLowerCase();
        const filteredCandles = CANDLE_INPUT_META.filter((item) => {
          if (q && !item.label.toLowerCase().includes(q) && !item.group.toLowerCase().includes(q)) {
            return false;
          }
          if (showDetectedPatternsOnly) {
            return snapshot.candlestickSignals.some(
              (s) => s.inputKey === item.key && matchesPatternDir(s.direction)
            );
          }
          return true;
        });
        const filteredCharts = chartPatternCatalog.filter((item) => {
          if (q && !item.label.toLowerCase().includes(q) && !item.group.toLowerCase().includes(q)) {
            return false;
          }
          if (showDetectedPatternsOnly) {
            return snapshot.chartPatterns.some(
              (p) => p.patternType === item.key && matchesPatternDir(p.direction)
            );
          }
          return true;
        });

        return (
          <div
            ref={patternDropdownRef}
            style={{
              top: patternDropdownPos.top,
              left: patternDropdownPos.left,
              maxHeight: patternDropdownPos.maxHeight,
            }}
            className="fixed z-[70] w-[340px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            {/* Sticky Header + Search + Filters */}
            <div className="p-2.5 border-b border-line bg-surface-secondary/50 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="font-semibold text-ink text-xs">Patterns</span>
                  <span className="text-[10.5px] font-mono tabular-nums text-ink-muted truncate">
                    {totalPlottedPatterns} on {timeframe} · {totalSelectedPatternTypes}/{totalAvailablePatternTypes}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCandleSettings(false)}
                  aria-label="Close patterns dropdown"
                  className="h-5 w-5 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Search Input */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={patternSearch}
                  onChange={(e) => setPatternSearch(e.target.value)}
                  placeholder="Search candlestick & chart patterns..."
                  className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-6 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
                {patternSearch && (
                  <button
                    type="button"
                    onClick={() => setPatternSearch('')}
                    aria-label="Clear pattern search"
                    className="absolute right-2 top-2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Direction Filter + Detected Only */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-line bg-surface p-0.5 text-[11px]">
                  {(
                    [
                      ['all', 'All'],
                      ['bullish', 'Bullish'],
                      ['bearish', 'Bearish'],
                    ] as const
                  ).map(([dir, label]) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => updatePatternDirection(dir)}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                        patternDirection === dir
                          ? dir === 'bullish'
                            ? 'bg-success-soft text-success'
                            : dir === 'bearish'
                              ? 'bg-danger-soft text-danger-ink'
                              : 'bg-primary-soft text-primary'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted hover:text-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showDetectedPatternsOnly}
                    onChange={(e) => setShowDetectedPatternsOnly(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary cursor-pointer"
                  />
                  <span>Detected only</span>
                </label>
              </div>

              {/* Quick Bulk Actions */}
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setOverlays((prev) => ({
                      ...prev,
                      candlestickPatterns: true,
                      chartPatterns: true,
                    }));
                    setAllCandleInputs(true);
                    setAllChartPatternInputs(true);
                    updatePatternDirection('all');
                  }}
                  className="text-primary font-medium hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-ink-muted">·</span>
                <button
                  type="button"
                  onClick={selectOnlyDetectedPatterns}
                  className="text-primary font-medium hover:underline cursor-pointer"
                  title="Keep only patterns currently detected on this chart checked"
                >
                  Only Detected
                </button>
                <span className="text-ink-muted">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setAllCandleInputs(false);
                    setAllChartPatternInputs(false);
                  }}
                  className="text-ink-muted hover:text-ink cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            {/* Scrollable Vertical Pattern Checkbox List */}
            <div className="flex-1 overflow-y-auto divide-y divide-line/40">
              {/* Group 1: Candlestick Patterns */}
              <div>
                <div className="sticky top-0 z-10 px-3 py-1.5 bg-surface-secondary/95 backdrop-blur-sm border-b border-line/70 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-[11px] uppercase tracking-wide text-ink cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={overlays.candlestickPatterns}
                      onChange={() => toggle('candlestickPatterns')}
                      className="h-3.5 w-3.5 accent-primary cursor-pointer"
                    />
                    <span>
                      Candlestick Patterns ({selectedCandleCount}/{CANDLE_INPUT_META.length})
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (!overlays.candlestickPatterns) toggle('candlestickPatterns');
                        setAllCandleInputs(true);
                      }}
                      className="text-primary hover:underline cursor-pointer"
                    >
                      All
                    </button>
                    <span className="text-ink-muted">·</span>
                    <button
                      type="button"
                      onClick={() => setAllCandleInputs(false)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                </div>

                {filteredCandles.length > 0 ? (
                  <div className="py-1">
                    {filteredCandles.map((item) => {
                      const count = snapshot.candlestickSignals.filter(
                        (s) => s.inputKey === item.key && matchesPatternDir(s.direction)
                      ).length;
                      const isChecked = candleInputs[item.key];
                      const active = overlays.candlestickPatterns && isChecked;
                      return (
                        <label
                          key={item.key}
                          className={`flex items-center justify-between gap-2.5 px-3 py-1.5 cursor-pointer transition-colors select-none ${
                            active
                              ? 'bg-primary-soft/25 hover:bg-primary-soft/40'
                              : 'hover:bg-surface-secondary/60'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked && !overlays.candlestickPatterns) {
                                  toggle('candlestickPatterns');
                                }
                                updateCandleInput(item.key, e.target.checked);
                              }}
                              className="h-3.5 w-3.5 accent-primary cursor-pointer shrink-0"
                            />
                            <span className="truncate text-xs font-medium text-ink">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-ink-muted shrink-0">
                              {item.group}
                            </span>
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[11px] shrink-0 ${
                              count > 0 ? 'text-primary font-semibold' : 'text-ink-muted/50'
                            }`}
                          >
                            {count}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-3 py-2 text-[11px] text-ink-muted">
                    No matching candlestick patterns
                  </div>
                )}
              </div>

              {/* Group 2: Structural Chart Patterns */}
              <div>
                <div className="sticky top-0 z-10 px-3 py-1.5 bg-surface-secondary/95 backdrop-blur-sm border-b border-line/70 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-[11px] uppercase tracking-wide text-ink cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={overlays.chartPatterns}
                      onChange={() => toggle('chartPatterns')}
                      className="h-3.5 w-3.5 accent-primary cursor-pointer"
                    />
                    <span>
                      Chart Patterns ({selectedChartPatternCount}/{chartPatternCatalog.length})
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (!overlays.chartPatterns) toggle('chartPatterns');
                        setAllChartPatternInputs(true);
                      }}
                      className="text-primary hover:underline cursor-pointer"
                    >
                      All
                    </button>
                    <span className="text-ink-muted">·</span>
                    <button
                      type="button"
                      onClick={() => setAllChartPatternInputs(false)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                </div>

                {filteredCharts.length > 0 ? (
                  <div className="py-1">
                    {filteredCharts.map((item) => {
                      const count = snapshot.chartPatterns.filter(
                        (p) => p.patternType === item.key && matchesPatternDir(p.direction)
                      ).length;
                      const isChecked = chartPatternInputs[item.key] ?? true;
                      const active = overlays.chartPatterns && isChecked;
                      return (
                        <label
                          key={item.key}
                          className={`flex items-center justify-between gap-2.5 px-3 py-1.5 cursor-pointer transition-colors select-none ${
                            active
                              ? 'bg-primary-soft/25 hover:bg-primary-soft/40'
                              : 'hover:bg-surface-secondary/60'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked && !overlays.chartPatterns) {
                                  toggle('chartPatterns');
                                }
                                updateChartPatternInput(item.key, e.target.checked);
                              }}
                              className="h-3.5 w-3.5 accent-primary cursor-pointer shrink-0"
                            />
                            <span className="truncate text-xs font-medium text-ink">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-ink-muted shrink-0">
                              {item.group}
                            </span>
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[11px] shrink-0 ${
                              count > 0 ? 'text-primary font-semibold' : 'text-ink-muted/50'
                            }`}
                          >
                            {count}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-3 py-2 text-[11px] text-ink-muted">
                    No matching chart patterns
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-3 py-2 border-t border-line bg-surface-secondary/40 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[10.5px] text-ink-muted">
                Applies live & auto-saves
              </span>
              <button
                type="button"
                onClick={() => setShowCandleSettings(false)}
                className="px-2.5 py-1 rounded-md bg-primary text-white text-[11px] font-semibold hover:opacity-95 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        );
      })()}

      {/* Free-Floating Forecasting Options Dropdown (Auto Projection Cone + Manual Drawing Tools) */}
      {showForecastMenu && (
        <div
          ref={forecastMenuRef}
          style={{
            top: forecastMenuPos.top,
            left: forecastMenuPos.left,
          }}
          className="fixed z-[70] w-[290px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface shadow-2xl overflow-hidden text-xs"
        >
          <div className="px-3 py-2 border-b border-line bg-surface-secondary/50 flex items-center justify-between">
            <span className="font-semibold text-ink">Forecasting Tools</span>
            <button
              type="button"
              onClick={() => setShowForecastMenu(false)}
              aria-label="Close forecasting menu"
              className="h-5 w-5 rounded flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Section 1: Auto Price Projection Cone */}
          <div className="p-3 space-y-2.5 border-b border-line">
            <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
              <span className="font-semibold text-ink">Auto Price Forecast Cone</span>
              <input
                type="checkbox"
                checked={showAutoForecast}
                onChange={(e) => setShowAutoForecast(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary cursor-pointer"
              />
            </label>

            <div className="space-y-1">
              <div className="text-[10.5px] text-ink-muted">Projection Model</div>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-line bg-surface-secondary/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setForecastModel('linear');
                    if (!showAutoForecast) setShowAutoForecast(true);
                  }}
                  className={`py-1 rounded font-medium cursor-pointer transition-colors ${
                    forecastModel === 'linear'
                      ? 'bg-primary text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Linear + ATR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForecastModel('momentum');
                    if (!showAutoForecast) setShowAutoForecast(true);
                  }}
                  className={`py-1 rounded font-medium cursor-pointer transition-colors ${
                    forecastModel === 'momentum'
                      ? 'bg-primary text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  EMA Momentum
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-ink-muted">
                <span>Future Horizon</span>
                <span className="font-mono text-ink">
                  +{forecastHorizon} bars ({formatForecastDuration(forecastHorizon, timeframe)})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([10, 20, 30, 40] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => {
                      setForecastHorizon(h);
                      if (!showAutoForecast) setShowAutoForecast(true);
                    }}
                    className={`py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                      forecastHorizon === h
                        ? 'border-primary bg-primary-soft text-primary font-semibold'
                        : 'border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {h}b
                  </button>
                ))}
              </div>
            </div>

            {showAutoForecast && autoForecastProjection && (
              <div className="rounded-lg border border-line bg-surface-secondary/40 p-2 space-y-1 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Base Target</span>
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        autoForecastProjection.changePct >= 0 ? '#089981' : '#F23645',
                    }}
                  >
                    {priceFormatter(autoForecastProjection.endMid)} (
                    {autoForecastProjection.changePct >= 0 ? '+' : ''}
                    {autoForecastProjection.changePct.toFixed(2)}%)
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-ink-muted">±1σ Range</span>
                  <span className="text-ink">
                    {priceFormatter(autoForecastProjection.endLower1)} –{' '}
                    {priceFormatter(autoForecastProjection.endUpper1)}
                  </span>
                </div>
                {autoForecastTargetDate && (
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="text-ink-muted">Target Date</span>
                    <span className="text-ink font-semibold">{autoForecastTargetDate}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Manual TradingView Prediction & Measurement Tools */}
          <div className="p-2 space-y-0.5">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              Draw on Chart
            </div>
            {(
              [
                {
                  id: 'longPosition' as const,
                  label: 'Long Position (Risk / Reward)',
                  sub: 'Red/green stop loss & target ratio box',
                  icon: ArrowUpRight,
                },
                {
                  id: 'shortPosition' as const,
                  label: 'Short Position (Risk / Reward)',
                  sub: 'Bearish red/green R:R box',
                  icon: ArrowDownRight,
                },
                {
                  id: 'forecast' as const,
                  label: 'Position Forecast',
                  sub: '2-click arrow & outcome tracker',
                  icon: Target,
                },
                {
                  id: 'barsPattern' as const,
                  label: 'Bars Pattern',
                  sub: '3-click copy & project historical bars',
                  icon: CandlestickChart,
                },
                {
                  id: 'anchoredVwap' as const,
                  label: 'Anchored VWAP',
                  sub: '1-click cumulative VWAP from any candle',
                  icon: TrendingUp,
                },
                {
                  id: 'fixedVolumeProfile' as const,
                  label: 'Fixed Range Volume Profile',
                  sub: '2-click volume histogram, POC & Value Area',
                  icon: Layers,
                },
                {
                  id: 'measure' as const,
                  label: 'Date & Price Range',
                  sub: '2-click delta, %, bars & volume',
                  icon: Ruler,
                },
              ]
            ).map((tool) => {
              const Icon = tool.icon;
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    setDraftPoints([]);
                    setCursorAnchor(null);
                    setShowForecastMenu(false);
                  }}
                  className={`w-full px-2 py-1.5 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-primary-soft text-primary'
                      : 'hover:bg-surface-secondary text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{tool.label}</div>
                    <div className="text-[10px] text-ink-muted truncate">{tool.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Moving Average Crossover Strategy Panel (Pine Script v5 Port) */}
      {showMACrossoverPanel && (
        <div className="px-4 py-3 border-b border-line bg-surface-secondary/50 space-y-3 text-xs shrink-0 max-h-[340px] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={overlays.maCrossover}
                  onChange={() => toggle('maCrossover')}
                />
                <span>MA Crossover Strategy</span>
              </label>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <span className="h-2 w-2 rounded-full bg-blue-600 inline-block" />
                  Fast:
                </span>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={maCrossoverConfig.fastLength}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) {
                      updateMACrossoverConfig({ fastLength: v });
                    }
                  }}
                  aria-label="Fast MA Length"
                  className="h-6 w-14 rounded-md border border-line bg-surface px-1.5 text-xs font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <span className="h-2 w-2 rounded-full bg-red-600 inline-block" />
                  Slow:
                </span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maCrossoverConfig.slowLength}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) {
                      updateMACrossoverConfig({ slowLength: v });
                    }
                  }}
                  aria-label="Slow MA Length"
                  className="h-6 w-14 rounded-md border border-line bg-surface px-1.5 text-xs font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div className="inline-flex rounded-md border border-line bg-surface p-0.5 font-mono text-[11px]">
                {MA_TYPE_OPTIONS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => updateMACrossoverConfig({ maType: t })}
                    className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                      maCrossoverConfig.maType === t
                        ? 'bg-primary-soft text-primary'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={maCrossoverShowLabels}
                  onChange={(e) => updateMACrossoverConfig({}, e.target.checked)}
                />
                <span>Buy/Sell Labels</span>
              </label>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => updateMACrossoverConfig(DEFAULT_MA_CROSSOVER_CONFIG, true)}
                className="text-primary font-medium hover:underline cursor-pointer"
              >
                Reset 9/21 SMA
              </button>
              <button
                type="button"
                onClick={() => setShowMACrossoverPanel(false)}
                aria-label="Close MA Crossover panel"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Strategy Performance Summary across loaded bars */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono tabular-nums">
            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Position</div>
              <div
                className={`text-xs font-bold mt-0.5 ${
                  maCrossoverResult.openPosition ? 'text-success' : 'text-ink-muted'
                }`}
              >
                {maCrossoverResult.openPosition
                  ? `LONG (${maCrossoverResult.openPosition.returnPct >= 0 ? '+' : ''}${maCrossoverResult.openPosition.returnPct.toFixed(2)}%)`
                  : 'FLAT'}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Latest Signal</div>
              <div
                className={`text-xs font-bold mt-0.5 ${
                  maCrossoverResult.latestSignal?.type === 'buy'
                    ? 'text-success'
                    : maCrossoverResult.latestSignal?.type === 'sell'
                      ? 'text-danger-ink'
                      : 'text-ink-muted'
                }`}
              >
                {maCrossoverResult.latestSignal
                  ? `${maCrossoverResult.latestSignal.label} · ${priceFormatter(maCrossoverResult.latestSignal.close)}`
                  : 'None'}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Closed Trades</div>
              <div className="text-xs font-bold text-ink mt-0.5">
                {maCrossoverResult.closedTradesCount}{' '}
                <span className="text-[10.5px] font-normal text-ink-muted">
                  ({maCrossoverResult.signals.length} signals)
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Win Rate</div>
              <div className="text-xs font-bold text-ink mt-0.5">
                {maCrossoverResult.winRatePct !== null
                  ? `${maCrossoverResult.winRatePct.toFixed(1)}%`
                  : '—'}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Compounded Return</div>
              <div
                className={`text-xs font-bold mt-0.5 ${
                  maCrossoverResult.totalReturnPct >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {maCrossoverResult.totalReturnPct >= 0 ? '+' : ''}
                {maCrossoverResult.totalReturnPct.toFixed(2)}%
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
              <div className="font-sans text-[10.5px] text-ink-muted">Avg Closed Trade</div>
              <div
                className={`text-xs font-bold mt-0.5 ${
                  (maCrossoverResult.avgTradeReturnPct ?? 0) >= 0 ? 'text-success' : 'text-danger-ink'
                }`}
              >
                {maCrossoverResult.avgTradeReturnPct !== null
                  ? `${maCrossoverResult.avgTradeReturnPct >= 0 ? '+' : ''}${maCrossoverResult.avgTradeReturnPct.toFixed(2)}%`
                  : '—'}
              </div>
            </div>
          </div>

          {/* Recent Simulated Trades (Long Entry -> Close Long Entry) */}
          {(maCrossoverResult.openPosition || maCrossoverResult.trades.length > 0) && (
            <div className="rounded-lg border border-line bg-surface overflow-x-auto">
              <table className="w-full text-[11px] font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-line text-left text-ink-muted font-sans">
                    <th className="px-2.5 py-1.5 font-medium">#</th>
                    <th className="px-2.5 py-1.5 font-medium">Long Entry</th>
                    <th className="px-2.5 py-1.5 font-medium">Exit (Sell)</th>
                    <th className="px-2.5 py-1.5 font-medium text-right">Bars</th>
                    <th className="px-2.5 py-1.5 font-medium text-right">Return</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {[
                    ...(maCrossoverResult.openPosition ? [maCrossoverResult.openPosition] : []),
                    ...maCrossoverResult.trades.slice().reverse(),
                  ]
                    .slice(0, 6)
                    .map((tr) => (
                      <tr key={tr.id}>
                        <td className="px-2.5 py-1 text-ink-muted">#{tr.id}</td>
                        <td className="px-2.5 py-1 text-ink">
                          {formatIST(tr.entryTime, timeframe === '5m' || timeframe === '15m' || timeframe === '1H')} ·{' '}
                          <strong>{priceFormatter(tr.entryPrice)}</strong>
                        </td>
                        <td className="px-2.5 py-1 text-ink">
                          {tr.isOpen ? (
                            <span className="text-primary font-sans font-semibold">
                              Open · {priceFormatter(tr.exitPrice ?? tr.entryPrice)}
                            </span>
                          ) : (
                            <>
                              {formatIST(tr.exitTime!, timeframe === '5m' || timeframe === '15m' || timeframe === '1H')} ·{' '}
                              <strong>{priceFormatter(tr.exitPrice!)}</strong>
                            </>
                          )}
                        </td>
                        <td className="px-2.5 py-1 text-right text-ink-muted">{tr.barsHeld}</td>
                        <td
                          className={`px-2.5 py-1 text-right font-semibold ${
                            tr.returnPct >= 0 ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {tr.returnPct >= 0 ? '+' : ''}
                          {tr.returnPct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Inline Parameter & Theme Color Settings Bar for Selected Indicator */}
      {editingIndicator && (() => {
        const meta = INDICATOR_CATALOG_MAP[editingIndicator.type];
        const comp = computedIndicators.get(editingIndicator.id);
        const activeWidth: IndicatorLineWidth =
          editingIndicator.lineWidth ?? comp?.lines[0]?.lineWidth ?? 2;
        const activeStyle: IndicatorLineStyle =
          editingIndicator.lineStyle ?? comp?.lines[0]?.lineStyle ?? 'solid';
        const isSupertrendEdit = editingIndicator.type === 'supertrend';

        return (
          <div className="px-4 py-2.5 border-b border-line bg-primary-soft/20 flex flex-col gap-2 text-xs shrink-0">
            {/* Row 1: Parameters, Line Thickness, Line Style & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0 border border-black/15"
                    style={{ backgroundColor: editingIndicator.color }}
                  />
                  <span className="font-semibold text-ink">{meta.name}</span>
                </div>

                {meta.paramSpecs.map((spec) => (
                  <label
                    key={spec.key}
                    className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted"
                  >
                    <span>{spec.label}</span>
                    {spec.type === 'boolean' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(editingIndicator.params[spec.key])}
                        onChange={(e) =>
                          handleUpdateIndicatorParam(
                            editingIndicator.id,
                            spec.key,
                            e.target.checked
                          )
                        }
                        className="h-3.5 w-3.5 accent-primary cursor-pointer"
                      />
                    ) : spec.type === 'select' && spec.options ? (
                      <select
                        value={String(
                          editingIndicator.params[spec.key] ?? spec.options[0]?.value ?? ''
                        )}
                        onChange={(e) =>
                          handleUpdateIndicatorParam(editingIndicator.id, spec.key, e.target.value)
                        }
                        className="h-6 rounded-md border border-line bg-surface px-1.5 text-[11.5px] font-medium text-ink focus:outline-none focus:border-primary cursor-pointer"
                      >
                        {spec.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        min={spec.min}
                        max={spec.max}
                        step={spec.step ?? 1}
                        value={Number(editingIndicator.params[spec.key] ?? 0)}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) {
                            handleUpdateIndicatorParam(editingIndicator.id, spec.key, v);
                          }
                        }}
                        className="h-6 w-16 rounded-md border border-line bg-surface px-1.5 font-mono tabular-nums text-xs text-ink focus:outline-none focus:border-primary"
                      />
                    )}
                  </label>
                ))}

                {/* Line Width Controls */}
                <div className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <span>Width</span>
                  <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
                    {([1, 2, 3] as IndicatorLineWidth[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          handleUpdateIndicatorStyle(editingIndicator.id, { lineWidth: w })
                        }
                        title={`${w}px line width`}
                        className={`h-5 px-1.5 rounded text-[10.5px] font-mono cursor-pointer transition-colors ${
                          activeWidth === w
                            ? 'bg-primary text-white font-semibold'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {w}px
                      </button>
                    ))}
                  </div>
                </div>

                {/* Line Style Controls */}
                <div className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <span>Style</span>
                  <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
                    {(
                      [
                        { id: 'solid', label: 'Solid' },
                        { id: 'dashed', label: 'Dash' },
                        { id: 'dotted', label: 'Dot' },
                      ] as { id: IndicatorLineStyle; label: string }[]
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          handleUpdateIndicatorStyle(editingIndicator.id, { lineStyle: st.id })
                        }
                        className={`h-5 px-1.5 rounded text-[10.5px] cursor-pointer transition-colors ${
                          activeStyle === st.id
                            ? 'bg-primary text-white font-semibold'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right-side Quick Actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleIndicatorVisible(editingIndicator.id)}
                  title={editingIndicator.visible ? 'Hide indicator' : 'Show indicator'}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-line bg-surface text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  {editingIndicator.visible ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <EyeOff className="h-3 w-3" />
                  )}
                  <span>{editingIndicator.visible ? 'Visible' : 'Hidden'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleResetIndicator(editingIndicator.id)}
                  title="Reset indicator parameters and style to default"
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-line bg-surface text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveIndicator(editingIndicator.id)}
                  title="Remove indicator"
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-line bg-surface text-[11px] text-danger-ink hover:bg-danger-soft/40 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingIndicatorId(null)}
                  className="h-6 px-2.5 rounded-md bg-primary text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>

            {/* Row 2: Theme-Aware Color Palette + Full Spectrum + Custom Picker */}
            {!isSupertrendEdit && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-line/60">
                {/* Active Theme Swatches */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-medium text-ink-muted whitespace-nowrap">
                    {themeIndicatorColorGroup.themeName}:
                  </span>
                  <div className="flex items-center gap-1">
                    {themeIndicatorColorGroup.themeColors.map((sw) => {
                      const selected =
                        editingIndicator.color.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={`theme-${sw.hex}`}
                          type="button"
                          onClick={() => handleUpdateIndicatorColor(editingIndicator.id, sw.hex)}
                          title={`${sw.label} (${sw.hex})`}
                          aria-label={`Set color ${sw.label}`}
                          className={`h-4.5 w-4.5 rounded-full cursor-pointer border transition-transform flex items-center justify-center ${
                            selected
                              ? 'border-ink ring-2 ring-primary/50 scale-110'
                              : 'border-black/20 dark:border-white/20 opacity-85 hover:opacity-100 hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                <span className="h-3.5 w-px bg-line hidden sm:inline-block" />

                {/* Extended Chart Spectrum (Light / Dark Optimized) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-medium text-ink-muted whitespace-nowrap">
                    Chart Colors:
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {themeIndicatorColorGroup.standardColors.map((sw) => {
                      const selected =
                        editingIndicator.color.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={`std-${sw.hex}`}
                          type="button"
                          onClick={() => handleUpdateIndicatorColor(editingIndicator.id, sw.hex)}
                          title={`${sw.label} (${sw.hex})`}
                          aria-label={`Set color ${sw.label}`}
                          className={`h-4 w-4 rounded-full cursor-pointer border transition-transform ${
                            selected
                              ? 'border-ink ring-2 ring-primary/50 scale-110'
                              : 'border-black/20 dark:border-white/20 opacity-80 hover:opacity-100 hover:scale-105'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                <span className="h-3.5 w-px bg-line hidden sm:inline-block" />

                {/* Custom Color Picker */}
                <label
                  title="Pick any custom color"
                  className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-line bg-surface hover:border-primary/60 cursor-pointer text-[11px] text-ink-muted"
                >
                  <span>Custom</span>
                  <input
                    type="color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(editingIndicator.color)
                        ? editingIndicator.color
                        : '#F59E0B'
                    }
                    onChange={(e) =>
                      handleUpdateIndicatorColor(editingIndicator.id, e.target.value)
                    }
                    aria-label="Pick custom indicator color"
                    className="h-4 w-5 p-0 border-0 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-[10px] uppercase text-ink">
                    {editingIndicator.color}
                  </span>
                </label>
              </div>
            )}
          </div>
        );
      })()}

      {/* Floating Selected Drawing Editor Bar (Full R:R Editor for Long/Short Positions, Quick Hide/Text Bar for all other drawings) */}
      {(() => {
        const selectedDrawing = selectedDrawingId
          ? manualDrawings.find((d) => d.id === selectedDrawingId) ?? null
          : null;
        if (!selectedDrawing) return null;
        if (
          selectedDrawing.kind === 'longPosition' ||
          selectedDrawing.kind === 'shortPosition'
        ) {
          return (
            <PositionToolEditorBar
              drawing={selectedDrawing}
              priceFormatter={priceFormatter}
              onUpdate={(updater) =>
                updateManualDrawings((prev) =>
                  prev.map((d) => (d.id === selectedDrawing.id ? updater(d) : d))
                )
              }
              onDuplicate={() => {
                const cloned: ChartDrawing = {
                  ...selectedDrawing,
                  id: `man-${selectedDrawing.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  label: `${selectedDrawing.label} (Copy)`,
                  points: selectedDrawing.points.map((pt) => ({
                    ...pt,
                    time: null,
                    logical: pt.logical + 4,
                  })),
                };
                updateManualDrawings((prev) => [...prev, cloned]);
                setSelectedDrawingId(cloned.id);
              }}
              onDelete={() => {
                updateManualDrawings((prev) => prev.filter((d) => d.id !== selectedDrawing.id));
                setSelectedDrawingId(null);
              }}
              onClose={() => setSelectedDrawingId(null)}
              onSendToPlanner={onQuickTrade}
            />
          );
        }
        return (
          <div
            role="region"
            aria-label="Selected Drawing Controls"
            className="px-3 py-1.5 border-b border-line bg-surface-secondary/50 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                title="Cycle drawing color"
                onClick={() => {
                  const nextColor =
                    DRAWING_PALETTE[
                      (DRAWING_PALETTE.indexOf(
                        selectedDrawing.color as (typeof DRAWING_PALETTE)[number]
                      ) +
                        1) %
                        DRAWING_PALETTE.length
                    ];
                  updateManualDrawings((prev) =>
                    prev.map((d) =>
                      d.id === selectedDrawing.id ? { ...d, color: nextColor } : d
                    )
                  );
                }}
                className="h-3.5 w-3.5 rounded-full border border-black/20 shrink-0 cursor-pointer"
                style={{ backgroundColor: selectedDrawing.color }}
              />
              <span className="font-semibold text-ink truncate">{selectedDrawing.label}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  updateManualDrawings((prev) =>
                    prev.map((d) =>
                      d.id === selectedDrawing.id ? { ...d, hideText: !d.hideText } : d
                    )
                  )
                }
                title={selectedDrawing.hideText ? 'Show text labels' : 'Hide text labels'}
                className={`h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  selectedDrawing.hideText
                    ? 'bg-primary-soft text-primary'
                    : 'text-ink-muted hover:text-ink hover:bg-surface'
                }`}
              >
                <Type className="h-3 w-3" />
                <span>{selectedDrawing.hideText ? 'Show Text' : 'Hide Text'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  updateManualDrawings((prev) =>
                    prev.map((d) =>
                      d.id === selectedDrawing.id ? { ...d, visible: !d.visible } : d
                    )
                  )
                }
                title={selectedDrawing.visible ? 'Hide drawing from chart' : 'Show drawing on chart'}
                className={`h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  !selectedDrawing.visible
                    ? 'bg-primary-soft text-primary'
                    : 'text-ink-muted hover:text-ink hover:bg-surface'
                }`}
              >
                {selectedDrawing.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span>{selectedDrawing.visible ? 'Hide' : 'Show'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateManualDrawings((prev) => prev.filter((d) => d.id !== selectedDrawing.id));
                  setSelectedDrawingId(null);
                }}
                title="Delete drawing (Del)"
                aria-label="Delete drawing"
                className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:text-danger-ink hover:bg-surface cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDrawingId(null)}
                title="Deselect drawing"
                aria-label="Deselect drawing"
                className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Main Workspace Split: Left TradingView Rail + Chart Canvas + Optional Right Drawings Inspector */}
      <div className={isFullscreen ? 'flex flex-1 min-h-0' : 'flex min-w-0'}>
        {/* Left Vertical TradingView Grouped Drawing Toolbar with Flyout Menus */}
        {showDrawingRail && (
          <TradingViewDrawingRail
            activeTool={activeTool}
            onSelectTool={(tool) => {
              setActiveTool(tool);
              setDraftPoints([]);
              setCursorAnchor(null);
            }}
            magnetEnabled={magnetEnabled}
            onToggleMagnet={() => setMagnetEnabled((m) => !m)}
            drawingsLocked={drawingsLocked}
            onToggleLock={() => setDrawingsLocked((v) => !v)}
            drawingsHidden={drawingsHidden}
            onToggleHidden={() => setDrawingsHidden((v) => !v)}
            drawingTextHidden={drawingTextHidden}
            onToggleDrawingText={() => setDrawingTextHidden((v) => !v)}
            manualDrawingsCount={manualDrawings.length}
            onClearManual={handleClearManual}
          />
        )}

        {/* Center Chart Canvas + Shaded Clouds + Interactive SVG Drawing Layer + Floating TradingView Legend */}
        <div
          ref={canvasAreaRef}
          className={
            isFullscreen
              ? 'flex-1 min-w-0 min-h-0 flex flex-col'
              : 'flex-1 min-w-0 flex flex-col'
          }
        >
          <div className={isFullscreen ? 'relative w-full flex-1 min-h-[300px]' : 'relative w-full'}>
            <div ref={mainContainerRef} className="w-full h-full" />

            {/* Interactive SVG Layer: Shaded Indicator Clouds (Supertrend/BB/KC/Ichimoku) + Auto & Manual Drawings */}
            {overlaySize.width > 0 && overlaySize.height > 0 && (
              <svg
                width={overlaySize.width}
                height={overlaySize.height}
                viewBox={`0 0 ${overlaySize.width} ${overlaySize.height}`}
                onPointerMove={handleOverlayPointerMove}
                onPointerDown={handleOverlayPointerDown}
                onPointerUp={handleOverlayPointerUp}
                onPointerLeave={() => {
                  if (!draggingHandle) setCursorAnchor(null);
                }}
                className={`absolute inset-0 z-10 overflow-hidden select-none ${
                  draggingHandle
                    ? 'pointer-events-auto cursor-grabbing'
                    : activeTool !== 'cursor'
                      ? 'pointer-events-auto cursor-crosshair'
                      : 'pointer-events-none'
                }`}
              >
                <defs>
                  <clipPath id={`tf-plot-clip-${snapshot.symbol.replace(/[^A-Za-z0-9]/g, '')}`}>
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(40, overlaySize.width - 62)}
                      height={Math.max(40, overlaySize.height - 26)}
                    />
                  </clipPath>
                </defs>

                {/* Shaded Indicator Clouds + Auto Price Forecast Cone */}
                <g clipPath={`url(#tf-plot-clip-${snapshot.symbol.replace(/[^A-Za-z0-9]/g, '')})`}>
                  {renderIndicatorCloudsSvg()}
                  {renderAutoForecastSvg()}
                </g>

                {/* Auto & Manual Drawings (toggleable via Hide Drawings eye button) */}
                {!drawingsHidden && (
                  <>
                    {autoDrawings.map((d) => renderDrawingSvg(d, false))}
                    {manualDrawings.map((d) => renderDrawingSvg(d, false))}
                  </>
                )}

                {/* Live Rubber-Band Draft Preview */}
                {previewDrawing && renderDrawingSvg(previewDrawing, true)}
              </svg>
            )}

            {/* TradingView-Style On-Chart Header Overlay + Aligned Left/Right Indicator Legend */}
            <div className="absolute top-2 left-2.5 right-[82px] bottom-7 z-20 pointer-events-none flex items-start justify-between gap-3">
              {/* Top-Left Column: Symbol · OHLCV · Buy/Sell · Vol (+ Indicators inline when Left) */}
              <div className="flex flex-col items-start gap-1 max-w-[56%] max-h-full min-w-0">
                {/* Row 1: Symbol · Timeframe + Inline Colored OHLCV */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] leading-tight bg-surface/75 backdrop-blur-[2px] rounded px-1.5 py-0.5">
                  <span className="font-semibold text-ink">
                    {titleLabel ?? snapshot.symbol} · {timeframe}
                  </span>
                  {replayActive && (
                    <span className="font-mono text-[10.5px] font-semibold text-primary">
                      Replay {displayCandles.length}/{snapshot.candles.length}
                    </span>
                  )}
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                    <span className="text-ink-muted">
                      O{' '}
                      <span style={{ color: activeBarUp ? '#089981' : '#F23645' }}>
                        {priceFormatter(activeBar.open)}
                      </span>
                    </span>
                    <span className="text-ink-muted">
                      H{' '}
                      <span style={{ color: activeBarUp ? '#089981' : '#F23645' }}>
                        {priceFormatter(activeBar.high)}
                      </span>
                    </span>
                    <span className="text-ink-muted">
                      L{' '}
                      <span style={{ color: activeBarUp ? '#089981' : '#F23645' }}>
                        {priceFormatter(activeBar.low)}
                      </span>
                    </span>
                    <span className="text-ink-muted">
                      C{' '}
                      <span style={{ color: activeBarUp ? '#089981' : '#F23645' }}>
                        {priceFormatter(activeBar.close)}
                      </span>
                    </span>
                    <span
                      className="font-medium"
                      style={{ color: activeBarChange >= 0 ? '#089981' : '#F23645' }}
                    >
                      {activeBarChange >= 0 ? '+' : ''}
                      {activeBarChange.toFixed(2)} ({activeBarChange >= 0 ? '+' : ''}
                      {activeBarChangePct.toFixed(2)}%)
                    </span>
                  </div>
                </div>

                {/* Row 2: TradingView SELL / BUY Live Price Buttons (wired to Trade Planner) */}
                {onQuickTrade && showBuySellBar && (
                  <div className="pointer-events-auto inline-flex items-center gap-1.5 mt-0.5">
                    <button
                      type="button"
                      onClick={() => onQuickTrade('SELL', activeBar.close)}
                      title="Plan a Short / Sell trade at current price"
                      className="h-9 min-w-[74px] px-2 rounded border border-[#F23645]/75 bg-surface/90 hover:bg-[#F23645]/10 flex flex-col items-center justify-center leading-none cursor-pointer transition-colors"
                    >
                      <span className="font-mono tabular-nums text-[11px] font-bold text-[#F23645]">
                        {activeBar.close.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      <span className="text-[9px] font-semibold tracking-wide text-[#F23645]/85 mt-0.5">
                        SELL
                      </span>
                    </button>

                    <span className="font-mono tabular-nums text-[10px] text-ink-muted px-0.5">
                      0.00
                    </span>

                    <button
                      type="button"
                      onClick={() => onQuickTrade('BUY', activeBar.close)}
                      title="Plan a Long / Buy trade at current price"
                      className="h-9 min-w-[74px] px-2 rounded border border-[#2962FF]/75 bg-surface/90 hover:bg-[#2962FF]/10 flex flex-col items-center justify-center leading-none cursor-pointer transition-colors"
                    >
                      <span className="font-mono tabular-nums text-[11px] font-bold text-[#2962FF]">
                        {activeBar.close.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      <span className="text-[9px] font-semibold tracking-wide text-[#2962FF]/85 mt-0.5">
                        BUY
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowBuySellBar(false)}
                      title="Hide SELL / BUY quick buttons"
                      aria-label="Hide SELL and BUY quick buttons"
                      className="h-5 w-5 rounded flex items-center justify-center text-ink-muted/60 hover:text-ink hover:bg-surface/80 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {/* Row 3: Volume Live Readout */}
                {activeBar.volume > 0 && (() => {
                  const activeVolMa = overlayIndicators.find(
                    (ind) => ind.type === 'volma' && ind.visible
                  );
                  const activeVolMaComp = activeVolMa
                    ? computedIndicators.get(activeVolMa.id)
                    : undefined;
                  const activeVolMaVal =
                    activeVolMaComp && activeBarIndex >= 0
                      ? activeVolMaComp.lines[0]?.values[activeBarIndex] ?? null
                      : null;
                  const activeVolMaLen = activeVolMa ? Number(activeVolMa.params.length ?? 20) : 20;
                  const volRatio =
                    activeVolMaVal && activeVolMaVal > 0
                      ? activeBar.volume / activeVolMaVal
                      : null;

                  return (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-tight px-1">
                      <span className="text-ink-muted">Vol</span>
                      <span
                        className="font-mono tabular-nums font-medium"
                        style={{ color: activeBarUp ? '#089981' : '#F23645' }}
                      >
                        {formatCompactNumber(activeBar.volume)}
                      </span>
                      {activeVolMa && activeVolMaVal !== null && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <span className="font-sans text-ink-muted">
                            {String(activeVolMa.params.maType ?? 'sma') === 'ema' ? 'EMA' : 'Avg'}(
                            {activeVolMaLen})
                          </span>
                          <span className="font-medium" style={{ color: activeVolMa.color }}>
                            {formatCompactNumber(activeVolMaVal)}
                          </span>
                          {volRatio !== null && (
                            <span
                              className={`text-[10px] font-semibold ${
                                volRatio >= 1.5 ? 'text-profit-ink' : 'text-ink-muted'
                              }`}
                            >
                              ({volRatio.toFixed(2)}x)
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingIndicatorId((cur) =>
                                cur === activeVolMa.id ? null : activeVolMa.id
                              )
                            }
                            title="Edit Volume Moving Average settings & color"
                            aria-label="Edit Volume Moving Average settings"
                            className="pointer-events-auto ml-0.5 text-ink-muted hover:text-primary cursor-pointer"
                          >
                            <Settings className="h-3 w-3" />
                          </button>
                        </span>
                      )}
                      {onQuickTrade && !showBuySellBar && (
                        <button
                          type="button"
                          onClick={() => setShowBuySellBar(true)}
                          className="pointer-events-auto text-[10px] text-ink-muted hover:text-primary cursor-pointer ml-1"
                        >
                          Show Buy/Sell
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Left-Side On-Chart Indicator Stack (directly under Vol, same alignment as Right) */}
                {indicatorPanelPosition === 'left' && (
                  <div className="mt-0.5 max-w-full min-h-0 flex flex-col">
                    {renderOnChartIndicatorLegend()}
                  </div>
                )}
              </div>

              {/* Right-Side On-Chart Indicator Stack (aligned to Top-Left baseline & Right Price Axis) */}
              {indicatorPanelPosition === 'right' && (
                <div className="flex flex-col items-end max-w-[44%] max-h-full min-w-0">
                  {renderOnChartIndicatorLegend()}
                </div>
              )}
            </div>

            {/* Active Drawing Tool Hint Toast (Top-Center of canvas, away from Left OHLCV & Right Indicators) */}
            {activeTool !== 'cursor' && (
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-primary/50 bg-surface/95 backdrop-blur-xs px-3 py-1.5 shadow-sm flex items-center gap-2.5 text-xs">
                <span className="font-medium text-ink">
                  {toolHintText(activeTool, draftPoints.length)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftPoints([]);
                    setCursorAnchor(null);
                    setActiveTool('cursor');
                  }}
                  className="text-ink-muted hover:text-ink font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Floating TradingView Bar Replay Controls (Bottom-Center of Canvas) */}
            {replayActive && (
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-line bg-surface/95 backdrop-blur-xs px-3 py-1.5 shadow-md flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-primary flex items-center gap-1">
                  <Rewind className="h-3.5 w-3.5" />
                  <span>Replay</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayCount((c) => Math.max(15, (c ?? snapshot.candles.length) - 1));
                  }}
                  title="Step back 1 bar"
                  aria-label="Step back 1 bar"
                  className="h-7 w-7 rounded-md hover:bg-surface-secondary text-ink flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setReplayPlaying((p) => !p)}
                  title={replayPlaying ? 'Pause replay' : 'Play replay'}
                  aria-label={replayPlaying ? 'Pause replay' : 'Play replay'}
                  className="h-7 w-7 rounded-md bg-primary text-white hover:opacity-95 flex items-center justify-center cursor-pointer"
                >
                  {replayPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayCount((c) => Math.min(snapshot.candles.length, (c ?? 15) + 1));
                  }}
                  title="Step forward 1 bar"
                  aria-label="Step forward 1 bar"
                  className="h-7 w-7 rounded-md hover:bg-surface-secondary text-ink flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  aria-label="Replay bar position"
                  min={15}
                  max={Math.max(15, snapshot.candles.length)}
                  value={displayCandles.length}
                  onChange={(e) => {
                    setReplayPlaying(false);
                    setReplayCount(Number(e.target.value));
                  }}
                  className="w-28 accent-primary cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                  {displayCandles.length}/{snapshot.candles.length}
                </span>
                <select
                  aria-label="Replay playback speed"
                  value={replaySpeedMs}
                  onChange={(e) => setReplaySpeedMs(Number(e.target.value))}
                  className="h-6 rounded border border-line bg-surface-secondary px-1 text-[11px] font-mono text-ink cursor-pointer"
                >
                  <option value={800}>0.5x</option>
                  <option value={450}>1x</option>
                  <option value={220}>2x</option>
                  <option value={100}>4x</option>
                </select>
                <button
                  type="button"
                  onClick={handleToggleReplay}
                  className="h-7 px-2 rounded-md border border-line hover:border-danger text-[11px] font-medium text-ink-muted hover:text-danger-ink cursor-pointer"
                >
                  Exit
                </button>
              </div>
            )}
          </div>

          {visibleSubPaneIndicators.map((ind) => {
            const comp = computedIndicators.get(ind.id);
            const subIdx = Math.min(activeBarIndex, Math.max(0, displayCandles.length - 1));
            const isEditing = editingIndicatorId === ind.id;
            return (
              <div key={ind.id} className="border-t border-line shrink-0">
                <div
                  className={`py-1 text-[11px] font-mono tabular-nums text-ink-muted bg-surface-secondary/35 flex items-center gap-3 ${
                    indicatorPanelPosition === 'right'
                      ? 'pl-3 pr-[82px] justify-end'
                      : 'pl-2.5 pr-3 justify-between'
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center gap-2 min-w-0 ${
                      indicatorPanelPosition === 'right' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-xs shrink-0"
                      style={{ backgroundColor: ind.color }}
                    />
                    <span className="font-sans font-semibold text-ink">
                      {formatIndicatorTitle(ind)}
                    </span>
                    {comp?.lines.map((line) => {
                      const val = subIdx >= 0 ? line.values[subIdx] : null;
                      return (
                        <span key={line.key} style={{ color: line.color }} className="font-medium">
                          {line.label}:{' '}
                          {val !== null
                            ? ind.type === 'obv'
                              ? formatCompactNumber(val)
                              : val.toFixed(2)
                            : '—'}
                        </span>
                      );
                    })}
                    {comp?.histogram && subIdx >= 0 && comp.histogram.values[subIdx]?.value !== null && (
                      <span>
                        Hist: {comp.histogram.values[subIdx].value!.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="inline-flex items-center justify-end gap-1.5 w-[48px] shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleIndicatorVisible(ind.id)}
                      title="Hide sub-pane"
                      aria-label="Hide sub-pane"
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <EyeOff className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingIndicatorId((cur) => (cur === ind.id ? null : ind.id))}
                      title="Edit sub-pane indicator settings"
                      aria-label="Edit sub-pane indicator settings"
                      className={`cursor-pointer ${
                        isEditing ? 'text-primary' : 'text-ink-muted hover:text-primary'
                      }`}
                    >
                      <Settings className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveIndicator(ind.id)}
                      title="Remove sub-pane indicator"
                      aria-label="Remove sub-pane indicator"
                      className="text-ink-muted hover:text-danger-ink cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div
                  ref={(el) => {
                    if (el) {
                      subPaneContainerMapRef.current.set(ind.id, el);
                    } else {
                      subPaneContainerMapRef.current.delete(ind.id);
                    }
                  }}
                  className="w-full"
                />
              </div>
            );
          })}
        </div>

        {/* Right Collapsible Panel: High-Contrast Indicators & Drawings */}
        {showDrawingsDrawer && (
          <aside className="w-64 xl:w-72 shrink-0 border-l border-line bg-surface flex flex-col overflow-hidden text-xs">
            {/* Top Segmented Tab Bar */}
            <div className="px-2.5 py-2 border-b border-line bg-surface-secondary/40 flex items-center justify-between gap-1.5">
              <div className="inline-flex flex-1 rounded-lg bg-surface-secondary border border-line p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('indicators')}
                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'indicators'
                      ? 'bg-surface text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Indicators ({activeIndicators.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('drawings')}
                  className={`flex-1 py-1 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'drawings'
                      ? 'bg-surface text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Drawings ({manualDrawings.length + autoDrawings.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowDrawingsDrawer(false)}
                title="Collapse right panel"
                aria-label="Collapse right panel"
                className="h-6 w-6 rounded-md text-ink-muted hover:text-ink hover:bg-surface-secondary flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {rightPanelTab === 'indicators' ? (
              <div className="flex-1 overflow-y-auto divide-y divide-line">
                {/* Action Header: Add Indicator + Dock Toggle */}
                <div className="p-2.5 flex items-center justify-between gap-2 bg-surface-secondary/20">
                  <button
                    type="button"
                    onClick={() => setShowIndicatorsModal(true)}
                    className="h-7 px-2.5 rounded-md bg-primary text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-95 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Indicator</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleShiftIndicatorPosition(
                        indicatorPanelPosition === 'right' ? 'left' : 'right'
                      )
                    }
                    title="Switch on-chart indicator legend between Right and Left side"
                    className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary text-[10.5px] font-medium text-ink-muted hover:text-primary cursor-pointer whitespace-nowrap"
                  >
                    {indicatorPanelPosition === 'right' ? 'Chart: Right' : 'Chart: Left'}
                  </button>
                </div>

                {/* Price Overlay Indicators */}
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ink">
                      Price Overlays ({strictOverlayIndicators.length})
                    </span>
                    <span className="font-mono tabular-nums text-[10.5px] text-ink-muted">
                      {snapshot.symbol} · {timeframe}
                    </span>
                  </div>

                  {strictOverlayIndicators.length === 0 ? (
                    <p className="text-[11px] text-ink-muted leading-relaxed">
                      No price overlay indicators active. Add EMA, SMA, VWAP, Supertrend, or Bollinger Bands below.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {strictOverlayIndicators.map((ind) => {
                        const comp = computedIndicators.get(ind.id);
                        const isEditing = editingIndicatorId === ind.id;
                        const valueEntries = comp
                          ? comp.lines
                              .map((l) => ({
                                key: l.key,
                                label: l.label,
                                val: activeBarIndex >= 0 ? l.values[activeBarIndex] ?? null : null,
                                color:
                                  activeBarIndex >= 0 && l.pointColors?.[activeBarIndex]
                                    ? l.pointColors[activeBarIndex]!
                                    : l.color,
                              }))
                              .filter(
                                (x): x is { key: string; label: string; val: number; color: string } =>
                                  x.val !== null
                              )
                          : [];

                        return (
                          <div
                            key={ind.id}
                            className={`rounded-lg border px-2.5 py-2 space-y-1.5 transition-colors ${
                              isEditing
                                ? 'border-primary bg-primary-soft/35'
                                : ind.visible
                                  ? 'border-line bg-surface-secondary/25'
                                  : 'border-line/60 bg-surface opacity-60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                                  style={{
                                    backgroundColor:
                                      ind.type === 'supertrend' && valueEntries[0]
                                        ? valueEntries[0].color
                                        : ind.color,
                                  }}
                                />
                                <span className="font-semibold text-ink truncate">
                                  {formatIndicatorTitle(ind)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleIndicatorVisible(ind.id)}
                                  title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                                  aria-label={ind.visible ? 'Hide indicator' : 'Show indicator'}
                                  className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                                >
                                  {ind.visible ? (
                                    <Eye className="h-3.5 w-3.5" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingIndicatorId((cur) => (cur === ind.id ? null : ind.id))
                                  }
                                  title="Configure indicator"
                                  aria-label="Configure indicator"
                                  className={`p-1 rounded hover:bg-surface-secondary cursor-pointer ${
                                    isEditing ? 'text-primary' : 'text-ink-muted hover:text-primary'
                                  }`}
                                >
                                  <Settings className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveIndicator(ind.id)}
                                  title="Remove indicator"
                                  aria-label="Remove indicator"
                                  className="p-1 rounded text-ink-muted hover:text-danger-ink hover:bg-surface-secondary cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {ind.visible && valueEntries.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums text-[11px]">
                                {valueEntries.map((entry) => (
                                  <span key={entry.key} className="inline-flex items-center gap-1">
                                    {valueEntries.length > 1 && (
                                      <span className="text-[10px] font-sans text-ink-muted">
                                        {entry.label}:
                                      </span>
                                    )}
                                    <span className="font-semibold" style={{ color: entry.color }}>
                                      {ind.type === 'volma'
                                        ? formatCompactNumber(entry.val)
                                        : entry.val.toLocaleString('en-IN', {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2,
                                          })}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sub-Pane / Oscillator Indicators */}
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ink">
                      Oscillators &amp; Panes ({allSubPaneIndicators.length})
                    </span>
                  </div>

                  {allSubPaneIndicators.length === 0 ? (
                    <p className="text-[11px] text-ink-muted">
                      No oscillator panes active (RSI, MACD, Stochastic, ADX, ATR, OBV).
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {allSubPaneIndicators.map((ind) => {
                        const comp = computedIndicators.get(ind.id);
                        const subIdx = Math.min(activeBarIndex, Math.max(0, displayCandles.length - 1));
                        const isEditing = editingIndicatorId === ind.id;
                        return (
                          <div
                            key={ind.id}
                            className={`rounded-lg border px-2.5 py-2 space-y-1.5 transition-colors ${
                              isEditing
                                ? 'border-primary bg-primary-soft/35'
                                : ind.visible
                                  ? 'border-line bg-surface-secondary/25'
                                  : 'border-line/60 bg-surface opacity-60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: ind.color }}
                                />
                                <span className="font-semibold text-ink truncate">
                                  {formatIndicatorTitle(ind)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleIndicatorVisible(ind.id)}
                                  title={ind.visible ? 'Hide sub-pane' : 'Show sub-pane'}
                                  aria-label={ind.visible ? 'Hide sub-pane' : 'Show sub-pane'}
                                  className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                                >
                                  {ind.visible ? (
                                    <Eye className="h-3.5 w-3.5" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingIndicatorId((cur) => (cur === ind.id ? null : ind.id))
                                  }
                                  title="Configure indicator"
                                  aria-label="Configure indicator"
                                  className={`p-1 rounded hover:bg-surface-secondary cursor-pointer ${
                                    isEditing ? 'text-primary' : 'text-ink-muted hover:text-primary'
                                  }`}
                                >
                                  <Settings className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveIndicator(ind.id)}
                                  title="Remove indicator"
                                  aria-label="Remove indicator"
                                  className="p-1 rounded text-ink-muted hover:text-danger-ink hover:bg-surface-secondary cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {ind.visible && comp && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums text-[11px]">
                                {comp.lines.map((line) => {
                                  const val = subIdx >= 0 ? line.values[subIdx] : null;
                                  return (
                                    <span key={line.key} className="inline-flex items-center gap-1">
                                      <span className="text-[10px] font-sans text-ink-muted">
                                        {line.label}:
                                      </span>
                                      <span className="font-semibold" style={{ color: line.color }}>
                                        {val !== null
                                          ? ind.type === 'obv'
                                            ? formatCompactNumber(val)
                                            : val.toFixed(2)
                                          : '—'}
                                      </span>
                                    </span>
                                  );
                                })}
                                {comp.histogram &&
                                  subIdx >= 0 &&
                                  comp.histogram.values[subIdx]?.value !== null && (
                                    <span className="text-ink-muted">
                                      Hist:{' '}
                                      <span className="font-semibold text-ink">
                                        {comp.histogram.values[subIdx].value!.toFixed(2)}
                                      </span>
                                    </span>
                                  )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Built-in Signal Overlays (MA Crossover, Patterns, Auto Forecast) */}
                <div className="p-3 space-y-2">
                  <div className="font-semibold text-[11px] text-ink">Signals &amp; Overlays</div>

                  {/* MA Crossover */}
                  <div className="rounded-lg border border-line bg-surface-secondary/20 px-2.5 py-2 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`font-medium truncate ${
                          overlays.maCrossover ? 'text-ink' : 'text-ink-muted'
                        }`}
                      >
                        MA Cross {maCrossoverConfig.fastLength}/{maCrossoverConfig.slowLength}{' '}
                        {maCrossoverConfig.maType}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggle('maCrossover')}
                          title={overlays.maCrossover ? 'Hide MA Crossover' : 'Show MA Crossover'}
                          className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                        >
                          {overlays.maCrossover ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowMACrossoverPanel((v) => !v)}
                          title="Configure MA Crossover"
                          className="p-1 rounded text-ink-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
                        >
                          <Settings className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {overlays.maCrossover && (
                      <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                        {maCrossoverResult.fastMA[activeBarIndex] !== null && (
                          <span className="text-[#2563EB] font-semibold">
                            Fast {maCrossoverResult.fastMA[activeBarIndex]!.toFixed(2)}
                          </span>
                        )}
                        {maCrossoverResult.slowMA[activeBarIndex] !== null && (
                          <span className="text-[#DC2626] font-semibold">
                            Slow {maCrossoverResult.slowMA[activeBarIndex]!.toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Candlestick & Chart Patterns */}
                  <div className="rounded-lg border border-line bg-surface-secondary/20 px-2.5 py-2 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div
                        className={`font-medium truncate ${
                          anyPatternsEnabled ? 'text-ink' : 'text-ink-muted'
                        }`}
                      >
                        Candlestick &amp; Chart Patterns
                      </div>
                      {anyPatternsEnabled && (
                        <div className="font-mono tabular-nums text-[10.5px] text-ink-muted">
                          {totalPlottedPatterns} plotted signals
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const nextOn = !anyPatternsEnabled;
                          setOverlays((prev) => ({
                            ...prev,
                            candlestickPatterns: nextOn,
                            chartPatterns: nextOn,
                          }));
                        }}
                        title={anyPatternsEnabled ? 'Hide patterns' : 'Show patterns'}
                        className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                      >
                        {anyPatternsEnabled ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCandleSettings((s) => !s)}
                        title="Select patterns"
                        className="p-1 rounded text-ink-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Auto Price Forecast */}
                  {showAutoForecast && autoForecastProjection && (
                    <div className="rounded-lg border border-line bg-surface-secondary/20 px-2.5 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-medium text-ink truncate">
                          Forecast ({forecastHorizon}b {forecastModel === 'momentum' ? 'EMA' : 'Lin'})
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowForecastMenu((v) => !v)}
                            title="Configure Auto Forecast"
                            className="p-1 rounded text-ink-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
                          >
                            <Settings className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAutoForecast(false)}
                            title="Hide Auto Forecast"
                            className="p-1 rounded text-ink-muted hover:text-danger-ink hover:bg-surface-secondary cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div
                        className="font-mono tabular-nums text-[11px] font-semibold"
                        style={{
                          color: autoForecastProjection.changePct >= 0 ? '#089981' : '#F23645',
                        }}
                      >
                        {priceFormatter(autoForecastProjection.endMid)} (
                        {autoForecastProjection.changePct >= 0 ? '+' : ''}
                        {autoForecastProjection.changePct.toFixed(2)}%)
                        {autoForecastTargetDate ? ` · ${autoForecastTargetDate}` : ''}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Toggle Popular Indicators */}
                <div className="p-3 space-y-2">
                  <div className="font-semibold text-[11px] text-ink">Quick Toggle</div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_INDICATOR_BUTTONS.map(({ type, label }) => {
                      const active = activeIndicators.some((ind) => ind.type === type && ind.visible);
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => handleToggleQuickIndicator(type)}
                          className={`h-7 px-2.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-primary bg-primary-soft text-primary font-semibold'
                              : 'border-line bg-surface-secondary/40 text-ink-muted hover:text-ink hover:border-primary/60'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-line">
              {/* Auto Section */}
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink flex items-center gap-1.5 min-w-0">
                    <Wand2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">Auto Levels &amp; Channels</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRefreshAuto}
                    disabled={activeAutoCount === 0}
                    title="Recalculate enabled Auto S/R, Channel, Trend & Fib now"
                    className="px-2 py-0.5 rounded border border-primary/50 bg-surface text-primary hover:bg-primary-soft disabled:opacity-40 text-[10.5px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10.5px] text-ink-muted font-mono tabular-nums">
                  <span>Manual refresh only</span>
                  <span>
                    {autoConfig.lookback}b
                    {frozenAuto.refreshedAt ? ` · ${frozenAuto.refreshedAt}` : ''}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['autoSR', 'Auto S/R'],
                      ['autoChannel', 'Auto Channel'],
                      ['autoTrendlines', 'Auto Trend'],
                      ['autoFib', 'Auto Fib'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleAutoStructure(key)}
                      className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer text-left truncate ${
                        autoConfig[key]
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-line bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {autoDrawings.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">
                    Enable any Auto toggle above to plot S/R, channels, trendlines, or Fibonacci. Auto levels stay locked until you click Refresh.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {autoDrawings.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-lg border border-line bg-surface px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: d.color }}
                            />
                            <span className="font-medium text-ink truncate">{d.label}</span>
                          </div>
                          <div className="text-[10.5px] font-mono tabular-nums text-ink-muted mt-0.5">
                            {d.points.length === 1
                              ? priceFormatter(d.points[0].price)
                              : `${priceFormatter(d.points[0].price)} → ${priceFormatter(d.points[1].price)}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePromoteAutoToManual(d)}
                          title="Save this auto drawing as an editable manual drawing"
                          className="h-7 px-2 rounded-md border border-line bg-surface-secondary hover:border-primary hover:text-primary text-[10.5px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <CopyPlus className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manual Drawings Section */}
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">
                    Manual Drawings ({manualDrawings.length})
                  </span>
                  {manualDrawings.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearManual}
                      className="text-[11px] text-danger-ink hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {manualDrawings.length === 0 ? (
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    Pick a tool from the left rail (Parallel Channel, Trendline, Support, Resistance, Zone, Fib, Measure) and click directly on the candles. Saved automatically per symbol &amp; timeframe.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {manualDrawings.map((d) => {
                      const isSel = d.id === selectedDrawingId;
                      return (
                        <div
                          key={d.id}
                          onClick={() => setSelectedDrawingId(d.id)}
                          className={`rounded-lg border px-2.5 py-2 space-y-1.5 transition-colors cursor-pointer ${
                            isSel
                              ? 'border-primary bg-primary-soft/45'
                              : 'border-line bg-surface hover:border-primary/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                title="Cycle drawing color"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextColor =
                                    DRAWING_PALETTE[
                                      (DRAWING_PALETTE.indexOf(d.color as (typeof DRAWING_PALETTE)[number]) +
                                        1) %
                                        DRAWING_PALETTE.length
                                    ];
                                  updateManualDrawings((prev) =>
                                    prev.map((x) => (x.id === d.id ? { ...x, color: nextColor } : x))
                                  );
                                }}
                                className="h-3 w-3 rounded-full shrink-0 border border-black/15 cursor-pointer"
                                style={{ backgroundColor: d.color }}
                              />
                              <span className="font-medium text-ink truncate">{d.label}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {(d.kind === 'trendline' || d.kind === 'channel') && (
                                <button
                                  type="button"
                                  title={d.extendRight ? 'Stop extending right' : 'Extend ray right'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateManualDrawings((prev) =>
                                      prev.map((x) =>
                                        x.id === d.id ? { ...x, extendRight: !x.extendRight } : x
                                      )
                                    );
                                  }}
                                  className={`p-1 rounded hover:bg-surface-secondary cursor-pointer ${
                                    d.extendRight ? 'text-primary' : 'text-ink-muted'
                                  }`}
                                >
                                  <GitCommitHorizontal className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title={d.hideText ? 'Show text labels' : 'Hide text labels'}
                                aria-label={d.hideText ? 'Show text labels' : 'Hide text labels'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateManualDrawings((prev) =>
                                    prev.map((x) =>
                                      x.id === d.id ? { ...x, hideText: !x.hideText } : x
                                    )
                                  );
                                }}
                                className={`relative p-1 rounded hover:bg-surface-secondary cursor-pointer ${
                                  d.hideText ? 'text-primary' : 'text-ink-muted hover:text-ink'
                                }`}
                              >
                                <Type className="h-3.5 w-3.5" />
                                {d.hideText && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-1 top-1/2 w-3.5 h-[1.5px] bg-current rotate-45 -translate-y-1/2"
                                  />
                                )}
                              </button>
                              <button
                                type="button"
                                title={d.visible ? 'Hide drawing' : 'Show drawing'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateManualDrawings((prev) =>
                                    prev.map((x) =>
                                      x.id === d.id ? { ...x, visible: !x.visible } : x
                                    )
                                  );
                                }}
                                className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-secondary cursor-pointer"
                              >
                                {d.visible ? (
                                  <Eye className="h-3.5 w-3.5" />
                                ) : (
                                  <EyeOff className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                title="Delete drawing"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateManualDrawings((prev) => prev.filter((x) => x.id !== d.id));
                                  if (selectedDrawingId === d.id) setSelectedDrawingId(null);
                                }}
                                className="p-1 rounded text-ink-muted hover:text-danger-ink hover:bg-surface-secondary cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="text-[10.5px] font-mono tabular-nums text-ink-muted">
                            {d.points.length === 1
                              ? `Level ${priceFormatter(d.points[0].price)}`
                              : `${priceFormatter(d.points[0].price)} → ${priceFormatter(d.points[1].price)}`}
                            {isSel && ' · Drag handles on chart'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            )}
          </aside>
        )}
      </div>

      {/* TradingView-Style Slim Bottom Bar: Full 1D·1W·1M·6M·YTD·1Y·5Y·10Y·MAX Date-Range Strip, Seasonality, Clock */}
      <div className="px-3 py-1 border-t border-line bg-surface flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <div
            role="group"
            aria-label="Chart date range presets"
            title="Select date range (automatically adjusts candle timeframe and loads deeper history)"
            className="inline-flex flex-wrap items-center gap-0.5"
          >
            {CHART_DATE_RANGE_PRESETS.map((spec) => {
              const isSelected = activeDateRangePreset === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  disabled={isLoadingMoreHistory}
                  title={spec.tooltip}
                  onClick={() => handleSelectDateRangePreset(spec.id)}
                  className={`h-6 px-2 font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                    isSelected
                      ? 'bg-primary-soft text-primary font-semibold'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
                  }`}
                >
                  {spec.label}
                </button>
              );
            })}
            {isLoadingMoreHistory && (
              <span className="px-1 text-primary flex items-center" title="Loading historical candles...">
                <Loader2 className="h-3 w-3 animate-spin" />
              </span>
            )}
          </div>

          {onOpenSeasonality && (
            <>
              <div className="h-3.5 w-px bg-line mx-1" />
              <button
                type="button"
                onClick={onOpenSeasonality}
                title="Open Seasonality Monthly v2.0 heatmap and monthly return analytics"
                className="h-6 px-2 rounded text-[11px] text-ink-muted hover:text-ink hover:bg-surface-secondary flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Calendar className="h-3 w-3" />
                <span>Seasonality Monthly v2.0</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 font-mono tabular-nums text-[11px] text-ink-muted">
          {barCountdownLabel && (
            <span
              title={`Time remaining in current ${timeframe} bar`}
              className="text-ink font-medium"
            >
              Bar {barCountdownLabel}
            </span>
          )}
          <span>{istClockLabel}</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={handleFitContent}
            className="font-sans font-semibold text-ink-muted hover:text-primary cursor-pointer"
          >
            auto
          </button>
        </div>
      </div>

      <IndicatorLibraryModal
        open={showIndicatorsModal}
        onClose={() => setShowIndicatorsModal(false)}
        activeIndicators={activeIndicators}
        onAddIndicator={handleAddIndicator}
        onRemoveByType={handleRemoveIndicatorByType}
        onClearAll={handleClearIndicators}
        onResetDefaults={handleResetIndicators}
      />
    </div>
  );
}
