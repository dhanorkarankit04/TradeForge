import {
  CandlestickInputKey,
  CHART_DATE_RANGE_MAP,
  ChartDateRangePreset,
  ChartHistoryRange,
  DEFAULT_HISTORY_RANGE,
  isValidChartDateRangePreset,
  MACrossoverConfig,
  MovingAverageType,
  Timeframe,
} from '../types/tradeforge';
import { AutoDrawingConfig } from './chartDrawings';
import {
  ChartIndicatorInstance,
  getDefaultIndicators,
  INDICATOR_CATALOG_MAP,
  loadSavedIndicators,
  saveIndicators,
} from './chartIndicators';

export type PatternDirectionFilter = 'all' | 'bullish' | 'bearish';
export type IndicatorPanelPosition = 'right' | 'left';

export interface ChartOverlayToggles {
  maCrossover: boolean;
  candlestickPatterns: boolean;
  chartPatterns: boolean;
  tradePlanLines: boolean;
}

export interface UserChartConfig {
  chartType: 'candlestick' | 'line';
  timeframe: Timeframe;
  defaultRangePreset: ChartDateRangePreset;
  preferredRangeByTimeframe: Partial<Record<Timeframe, ChartHistoryRange>>;
  overlays: ChartOverlayToggles;
  maCrossoverConfig: MACrossoverConfig;
  maCrossoverShowLabels: boolean;
  autoConfig: AutoDrawingConfig;
  activeIndicators: ChartIndicatorInstance[];
  patternDirection: PatternDirectionFilter;
  candleInputs: Record<CandlestickInputKey, boolean>;
  chartPatternInputs: Record<string, boolean>;
  magnetEnabled: boolean;
  showDrawingRail: boolean;
  showDrawingsDrawer: boolean;
  indicatorPanelPosition: IndicatorPanelPosition;
}

export interface SavedChartTemplate {
  id: string;
  name: string;
  savedAtUtc: string;
  config: UserChartConfig;
}

export const USER_CHART_CONFIG_KEY = 'tradeforge_user_chart_config_v1';
export const USER_CHART_DEFAULT_KEY = 'tradeforge_user_chart_default_v1';
export const USER_CHART_TEMPLATES_KEY = 'tradeforge_user_chart_templates_v1';
export const USER_ACTIVE_TEMPLATE_KEY = 'tradeforge_user_active_template_v1';
export const CHART_CONFIG_UPDATED_EVENT = 'tradeforge:chart-config-updated';

const LEGACY_MA_CROSSOVER_KEY = 'tradeforge_ma_crossover_v1';
const LEGACY_CANDLE_KEY = 'tradeforge_candle_inputs_v1';
const LEGACY_CHART_PATTERN_KEY = 'tradeforge_chart_pattern_inputs_v1';
const LEGACY_PATTERN_DIR_KEY = 'tradeforge_pattern_dir_v1';

const VALID_TIMEFRAMES: Timeframe[] = ['5m', '15m', '1H', '1D', '1W'];
const VALID_MA_TYPES: MovingAverageType[] = ['SMA', 'EMA', 'WMA', 'VWMA'];

export const DEFAULT_USER_CANDLE_INPUTS: Record<CandlestickInputKey, boolean> = {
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

export const DEFAULT_USER_CHART_PATTERN_INPUTS: Record<string, boolean> = {
  'Resistance Breakout': true,
  'Support Breakdown': true,
  'Rectangle Consolidation': true,
  'Double Bottom': true,
  'Double Top': true,
  'Head & Shoulders': true,
  'Inverse Head & Shoulders': true,
  'Cup & Handle': true,
  'Ascending Triangle': true,
  'Descending Triangle': true,
  'Symmetrical Triangle': true,
  'Rising Wedge': true,
  'Falling Wedge': true,
};

export function getFactoryDefaultUserChartConfig(studioMode = false): UserChartConfig {
  return {
    chartType: 'candlestick',
    timeframe: '1D',
    defaultRangePreset: '1Y',
    preferredRangeByTimeframe: {},
    overlays: {
      maCrossover: true,
      candlestickPatterns: true,
      chartPatterns: true,
      tradePlanLines: true,
    },
    maCrossoverConfig: {
      fastLength: 9,
      slowLength: 21,
      maType: 'SMA',
    },
    maCrossoverShowLabels: true,
    autoConfig: {
      autoSR: true,
      autoChannel: studioMode,
      autoTrendlines: false,
      autoFib: false,
      lookback: 120,
    },
    activeIndicators: getDefaultIndicators(studioMode),
    patternDirection: 'all',
    candleInputs: { ...DEFAULT_USER_CANDLE_INPUTS },
    chartPatternInputs: { ...DEFAULT_USER_CHART_PATTERN_INPUTS },
    magnetEnabled: true,
    showDrawingRail: true,
    showDrawingsDrawer: studioMode,
    indicatorPanelPosition: 'right',
  };
}

export function getDefaultUserChartConfig(studioMode = false): UserChartConfig {
  return loadUserDefaultChartConfig(studioMode) ?? getFactoryDefaultUserChartConfig(studioMode);
}

function safeParseJson<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<T>;
  } catch {
    return null;
  }
}

function sanitizeIndicators(raw: unknown, fallback: ChartIndicatorInstance[]): ChartIndicatorInstance[] {
  if (!Array.isArray(raw)) return fallback;
  return raw.filter(
    (item): item is ChartIndicatorInstance =>
      Boolean(item) &&
      typeof item.id === 'string' &&
      typeof item.type === 'string' &&
      item.type in INDICATOR_CATALOG_MAP &&
      typeof item.visible === 'boolean' &&
      typeof item.color === 'string' &&
      typeof item.params === 'object' &&
      item.params !== null
  );
}

export function loadUserChartConfig(studioMode = false): UserChartConfig {
  const defaults = getDefaultUserChartConfig(studioMode);
  const stored = safeParseJson<UserChartConfig>(USER_CHART_CONFIG_KEY);

  // Seamless one-time fallback to legacy storage keys if unified config hasn't been saved yet
  if (!stored) {
    const legacyMa = safeParseJson<Partial<MACrossoverConfig & { showLabels?: boolean }>>(
      LEGACY_MA_CROSSOVER_KEY
    );
    const legacyCandles = safeParseJson<Record<CandlestickInputKey, boolean>>(LEGACY_CANDLE_KEY);
    const legacyPatterns = safeParseJson<Record<string, boolean>>(LEGACY_CHART_PATTERN_KEY);
    let legacyDir: PatternDirectionFilter = 'all';
    try {
      const d = localStorage.getItem(LEGACY_PATTERN_DIR_KEY);
      if (d === 'bullish' || d === 'bearish' || d === 'all') legacyDir = d;
    } catch {
      // Ignore
    }

    return {
      ...defaults,
      activeIndicators: loadSavedIndicators(studioMode),
      maCrossoverConfig: {
        fastLength:
          typeof legacyMa?.fastLength === 'number' && legacyMa.fastLength >= 1
            ? Math.floor(legacyMa.fastLength)
            : 9,
        slowLength:
          typeof legacyMa?.slowLength === 'number' && legacyMa.slowLength >= 1
            ? Math.floor(legacyMa.slowLength)
            : 21,
        maType: VALID_MA_TYPES.includes(legacyMa?.maType as MovingAverageType)
          ? (legacyMa!.maType as MovingAverageType)
          : 'SMA',
      },
      maCrossoverShowLabels:
        typeof legacyMa?.showLabels === 'boolean' ? legacyMa.showLabels : true,
      candleInputs: legacyCandles
        ? ({ ...DEFAULT_USER_CANDLE_INPUTS, ...legacyCandles } as Record<
            CandlestickInputKey,
            boolean
          >)
        : defaults.candleInputs,
      chartPatternInputs: legacyPatterns
        ? ({ ...DEFAULT_USER_CHART_PATTERN_INPUTS, ...legacyPatterns } as Record<string, boolean>)
        : defaults.chartPatternInputs,
      patternDirection: legacyDir,
    };
  }

  const tf = VALID_TIMEFRAMES.includes(stored.timeframe as Timeframe)
    ? (stored.timeframe as Timeframe)
    : defaults.timeframe;

  const maType = VALID_MA_TYPES.includes(stored.maCrossoverConfig?.maType as MovingAverageType)
    ? (stored.maCrossoverConfig!.maType as MovingAverageType)
    : defaults.maCrossoverConfig.maType;

  const lookback =
    stored.autoConfig?.lookback === 60 ||
    stored.autoConfig?.lookback === 120 ||
    stored.autoConfig?.lookback === 200
      ? stored.autoConfig.lookback
      : defaults.autoConfig.lookback;

  const patternDir: PatternDirectionFilter =
    stored.patternDirection === 'bullish' ||
    stored.patternDirection === 'bearish' ||
    stored.patternDirection === 'all'
      ? stored.patternDirection
      : defaults.patternDirection;

  const defaultRangePreset: ChartDateRangePreset = isValidChartDateRangePreset(
    stored.defaultRangePreset
  )
    ? stored.defaultRangePreset
    : defaults.defaultRangePreset;

  return {
    chartType: stored.chartType === 'line' ? 'line' : 'candlestick',
    timeframe: tf,
    defaultRangePreset,
    preferredRangeByTimeframe: {
      ...(stored.preferredRangeByTimeframe ?? {}),
    },
    overlays: {
      maCrossover:
        typeof stored.overlays?.maCrossover === 'boolean'
          ? stored.overlays.maCrossover
          : defaults.overlays.maCrossover,
      candlestickPatterns:
        typeof stored.overlays?.candlestickPatterns === 'boolean'
          ? stored.overlays.candlestickPatterns
          : defaults.overlays.candlestickPatterns,
      chartPatterns:
        typeof stored.overlays?.chartPatterns === 'boolean'
          ? stored.overlays.chartPatterns
          : defaults.overlays.chartPatterns,
      tradePlanLines:
        typeof stored.overlays?.tradePlanLines === 'boolean'
          ? stored.overlays.tradePlanLines
          : defaults.overlays.tradePlanLines,
    },
    maCrossoverConfig: {
      fastLength:
        typeof stored.maCrossoverConfig?.fastLength === 'number' &&
        stored.maCrossoverConfig.fastLength >= 1
          ? Math.floor(stored.maCrossoverConfig.fastLength)
          : defaults.maCrossoverConfig.fastLength,
      slowLength:
        typeof stored.maCrossoverConfig?.slowLength === 'number' &&
        stored.maCrossoverConfig.slowLength >= 1
          ? Math.floor(stored.maCrossoverConfig.slowLength)
          : defaults.maCrossoverConfig.slowLength,
      maType,
    },
    maCrossoverShowLabels:
      typeof stored.maCrossoverShowLabels === 'boolean'
        ? stored.maCrossoverShowLabels
        : defaults.maCrossoverShowLabels,
    autoConfig: {
      autoSR:
        typeof stored.autoConfig?.autoSR === 'boolean'
          ? stored.autoConfig.autoSR
          : defaults.autoConfig.autoSR,
      autoChannel:
        typeof stored.autoConfig?.autoChannel === 'boolean'
          ? stored.autoConfig.autoChannel
          : defaults.autoConfig.autoChannel,
      autoTrendlines:
        typeof stored.autoConfig?.autoTrendlines === 'boolean'
          ? stored.autoConfig.autoTrendlines
          : defaults.autoConfig.autoTrendlines,
      autoFib:
        typeof stored.autoConfig?.autoFib === 'boolean'
          ? stored.autoConfig.autoFib
          : defaults.autoConfig.autoFib,
      lookback,
    },
    activeIndicators: sanitizeIndicators(stored.activeIndicators, defaults.activeIndicators),
    patternDirection: patternDir,
    candleInputs: {
      ...DEFAULT_USER_CANDLE_INPUTS,
      ...(stored.candleInputs ?? {}),
    },
    chartPatternInputs: {
      ...DEFAULT_USER_CHART_PATTERN_INPUTS,
      ...(stored.chartPatternInputs ?? {}),
    },
    magnetEnabled:
      typeof stored.magnetEnabled === 'boolean' ? stored.magnetEnabled : defaults.magnetEnabled,
    showDrawingRail:
      typeof stored.showDrawingRail === 'boolean'
        ? stored.showDrawingRail
        : defaults.showDrawingRail,
    showDrawingsDrawer:
      typeof stored.showDrawingsDrawer === 'boolean'
        ? stored.showDrawingsDrawer
        : defaults.showDrawingsDrawer,
    indicatorPanelPosition:
      stored.indicatorPanelPosition === 'left' ? 'left' : 'right',
  };
}

export function saveUserChartConfig(
  patch: Partial<UserChartConfig>,
  studioMode = false,
  broadcast = true
): UserChartConfig {
  const current = loadUserChartConfig(studioMode);
  const next: UserChartConfig = {
    ...current,
    ...patch,
    overlays: patch.overlays ? { ...current.overlays, ...patch.overlays } : current.overlays,
    maCrossoverConfig: patch.maCrossoverConfig
      ? { ...current.maCrossoverConfig, ...patch.maCrossoverConfig }
      : current.maCrossoverConfig,
    autoConfig: patch.autoConfig
      ? { ...current.autoConfig, ...patch.autoConfig }
      : current.autoConfig,
    preferredRangeByTimeframe: patch.preferredRangeByTimeframe
      ? { ...current.preferredRangeByTimeframe, ...patch.preferredRangeByTimeframe }
      : current.preferredRangeByTimeframe,
  };

  try {
    localStorage.setItem(USER_CHART_CONFIG_KEY, JSON.stringify(next));
    if (patch.activeIndicators) {
      saveIndicators(patch.activeIndicators);
    }
  } catch {
    // Ignore storage quota errors
  }

  if (broadcast && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHART_CONFIG_UPDATED_EVENT, { detail: next }));
  }

  return next;
}

export function getPreferredTimeframe(): Timeframe {
  return loadUserChartConfig(false).timeframe;
}

export function savePreferredTimeframe(timeframe: Timeframe) {
  saveUserChartConfig({ timeframe }, false, false);
}

export function getPreferredHistoryRange(timeframe: Timeframe): ChartHistoryRange {
  const stored = loadUserChartConfig(false).preferredRangeByTimeframe?.[timeframe];
  return stored ?? DEFAULT_HISTORY_RANGE[timeframe];
}

export function savePreferredHistoryRange(timeframe: Timeframe, range: ChartHistoryRange) {
  saveUserChartConfig(
    {
      preferredRangeByTimeframe: {
        [timeframe]: range,
      },
    },
    false,
    false
  );
}

export function getPreferredDateRangePreset(): ChartDateRangePreset {
  return loadUserChartConfig(false).defaultRangePreset;
}

export function savePreferredDateRangePreset(preset: ChartDateRangePreset) {
  const spec = CHART_DATE_RANGE_MAP[preset];
  saveUserChartConfig(
    {
      defaultRangePreset: preset,
      preferredRangeByTimeframe: {
        [spec.timeframe]: spec.historyRange,
      },
    },
    false,
    false
  );
}

function hydrateStoredConfig(
  stored: Partial<UserChartConfig>,
  fallback: UserChartConfig
): UserChartConfig {
  const tf = VALID_TIMEFRAMES.includes(stored.timeframe as Timeframe)
    ? (stored.timeframe as Timeframe)
    : fallback.timeframe;
  const maType = VALID_MA_TYPES.includes(stored.maCrossoverConfig?.maType as MovingAverageType)
    ? (stored.maCrossoverConfig!.maType as MovingAverageType)
    : fallback.maCrossoverConfig.maType;
  const lookback =
    stored.autoConfig?.lookback === 60 ||
    stored.autoConfig?.lookback === 120 ||
    stored.autoConfig?.lookback === 200
      ? stored.autoConfig.lookback
      : fallback.autoConfig.lookback;
  const patternDir: PatternDirectionFilter =
    stored.patternDirection === 'bullish' ||
    stored.patternDirection === 'bearish' ||
    stored.patternDirection === 'all'
      ? stored.patternDirection
      : fallback.patternDirection;
  const defaultRangePreset: ChartDateRangePreset = isValidChartDateRangePreset(
    stored.defaultRangePreset
  )
    ? stored.defaultRangePreset
    : fallback.defaultRangePreset;

  return {
    chartType: stored.chartType === 'line' ? 'line' : 'candlestick',
    timeframe: tf,
    defaultRangePreset,
    preferredRangeByTimeframe: {
      ...(stored.preferredRangeByTimeframe ?? {}),
    },
    overlays: {
      maCrossover:
        typeof stored.overlays?.maCrossover === 'boolean'
          ? stored.overlays.maCrossover
          : fallback.overlays.maCrossover,
      candlestickPatterns:
        typeof stored.overlays?.candlestickPatterns === 'boolean'
          ? stored.overlays.candlestickPatterns
          : fallback.overlays.candlestickPatterns,
      chartPatterns:
        typeof stored.overlays?.chartPatterns === 'boolean'
          ? stored.overlays.chartPatterns
          : fallback.overlays.chartPatterns,
      tradePlanLines:
        typeof stored.overlays?.tradePlanLines === 'boolean'
          ? stored.overlays.tradePlanLines
          : fallback.overlays.tradePlanLines,
    },
    maCrossoverConfig: {
      fastLength:
        typeof stored.maCrossoverConfig?.fastLength === 'number' &&
        stored.maCrossoverConfig.fastLength >= 1
          ? Math.floor(stored.maCrossoverConfig.fastLength)
          : fallback.maCrossoverConfig.fastLength,
      slowLength:
        typeof stored.maCrossoverConfig?.slowLength === 'number' &&
        stored.maCrossoverConfig.slowLength >= 1
          ? Math.floor(stored.maCrossoverConfig.slowLength)
          : fallback.maCrossoverConfig.slowLength,
      maType,
    },
    maCrossoverShowLabels:
      typeof stored.maCrossoverShowLabels === 'boolean'
        ? stored.maCrossoverShowLabels
        : fallback.maCrossoverShowLabels,
    autoConfig: {
      autoSR:
        typeof stored.autoConfig?.autoSR === 'boolean'
          ? stored.autoConfig.autoSR
          : fallback.autoConfig.autoSR,
      autoChannel:
        typeof stored.autoConfig?.autoChannel === 'boolean'
          ? stored.autoConfig.autoChannel
          : fallback.autoConfig.autoChannel,
      autoTrendlines:
        typeof stored.autoConfig?.autoTrendlines === 'boolean'
          ? stored.autoConfig.autoTrendlines
          : fallback.autoConfig.autoTrendlines,
      autoFib:
        typeof stored.autoConfig?.autoFib === 'boolean'
          ? stored.autoConfig.autoFib
          : fallback.autoConfig.autoFib,
      lookback,
    },
    activeIndicators: sanitizeIndicators(stored.activeIndicators, fallback.activeIndicators),
    patternDirection: patternDir,
    candleInputs: {
      ...DEFAULT_USER_CANDLE_INPUTS,
      ...(stored.candleInputs ?? {}),
    },
    chartPatternInputs: {
      ...DEFAULT_USER_CHART_PATTERN_INPUTS,
      ...(stored.chartPatternInputs ?? {}),
    },
    magnetEnabled:
      typeof stored.magnetEnabled === 'boolean' ? stored.magnetEnabled : fallback.magnetEnabled,
    showDrawingRail:
      typeof stored.showDrawingRail === 'boolean'
        ? stored.showDrawingRail
        : fallback.showDrawingRail,
    showDrawingsDrawer:
      typeof stored.showDrawingsDrawer === 'boolean'
        ? stored.showDrawingsDrawer
        : fallback.showDrawingsDrawer,
    indicatorPanelPosition:
      stored.indicatorPanelPosition === 'left' ? 'left' : 'right',
  };
}

export function loadUserDefaultChartConfig(studioMode = false): UserChartConfig | null {
  const stored = safeParseJson<UserChartConfig>(USER_CHART_DEFAULT_KEY);
  if (!stored) return null;
  return hydrateStoredConfig(stored, getFactoryDefaultUserChartConfig(studioMode));
}

export function hasUserDefaultChartConfig(): boolean {
  try {
    return Boolean(localStorage.getItem(USER_CHART_DEFAULT_KEY));
  } catch {
    return false;
  }
}

export function saveUserDefaultChartConfig(
  cfg: UserChartConfig,
  studioMode = false,
  broadcast = true
): UserChartConfig {
  const hydrated = hydrateStoredConfig(cfg, getFactoryDefaultUserChartConfig(studioMode));
  try {
    localStorage.setItem(USER_CHART_DEFAULT_KEY, JSON.stringify(hydrated));
  } catch {
    // Ignore storage quota errors
  }
  return saveUserChartConfig(hydrated, studioMode, broadcast);
}

export function clearUserDefaultChartConfig(studioMode = false, broadcast = true): UserChartConfig {
  try {
    localStorage.removeItem(USER_CHART_DEFAULT_KEY);
  } catch {
    // Ignore
  }
  setActiveTemplateId(null);
  const factory = getFactoryDefaultUserChartConfig(studioMode);
  return saveUserChartConfig(factory, studioMode, broadcast);
}

export function loadSavedChartTemplates(): SavedChartTemplate[] {
  try {
    const raw = localStorage.getItem(USER_CHART_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is SavedChartTemplate =>
        Boolean(t) &&
        typeof t.id === 'string' &&
        typeof t.name === 'string' &&
        typeof t.config === 'object' &&
        t.config !== null
    );
  } catch {
    return [];
  }
}

function writeSavedChartTemplates(list: SavedChartTemplate[]) {
  try {
    localStorage.setItem(USER_CHART_TEMPLATES_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export function saveChartTemplate(
  name: string,
  config: UserChartConfig,
  overwriteId?: string
): { templates: SavedChartTemplate[]; saved: SavedChartTemplate } {
  const existing = loadSavedChartTemplates();
  const cleanName = name.trim() || `My Setup ${existing.length + 1}`;
  const now = new Date().toISOString();

  if (overwriteId) {
    const updated: SavedChartTemplate = {
      id: overwriteId,
      name: cleanName,
      savedAtUtc: now,
      config,
    };
    const next = existing.map((t) => (t.id === overwriteId ? updated : t));
    writeSavedChartTemplates(next);
    setActiveTemplateId(updated.id);
    return { templates: next, saved: updated };
  }

  const created: SavedChartTemplate = {
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    savedAtUtc: now,
    config,
  };
  const next = [created, ...existing];
  writeSavedChartTemplates(next);
  setActiveTemplateId(created.id);
  return { templates: next, saved: created };
}

export function deleteChartTemplate(id: string): SavedChartTemplate[] {
  const next = loadSavedChartTemplates().filter((t) => t.id !== id);
  writeSavedChartTemplates(next);
  if (getActiveTemplateId() === id) {
    setActiveTemplateId(null);
  }
  return next;
}

export function getActiveTemplateId(): string | null {
  try {
    return localStorage.getItem(USER_ACTIVE_TEMPLATE_KEY);
  } catch {
    return null;
  }
}

export function setActiveTemplateId(id: string | null) {
  try {
    if (id) {
      localStorage.setItem(USER_ACTIVE_TEMPLATE_KEY, id);
    } else {
      localStorage.removeItem(USER_ACTIVE_TEMPLATE_KEY);
    }
  } catch {
    // Ignore
  }
}
