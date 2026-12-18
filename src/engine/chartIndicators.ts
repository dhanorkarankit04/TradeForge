import { OHLCVCandle, Timeframe } from '../types/tradeforge';
import {
  calcATR,
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
  calcSMA,
  calcSupertrend,
  calcVWMA,
  calcWMA,
} from './indicators';

export type ChartIndicatorType =
  | 'vwap'
  | 'supertrend'
  | 'bb'
  | 'ema'
  | 'sma'
  | 'wma'
  | 'vwma'
  | 'ichimoku'
  | 'keltner'
  | 'donchian'
  | 'psar'
  | 'rsi'
  | 'macd'
  | 'stoch'
  | 'atr'
  | 'adx'
  | 'obv'
  | 'volma';

export type IndicatorCategory =
  | 'Overlays'
  | 'Moving Averages'
  | 'Volatility & Channels'
  | 'Oscillators'
  | 'Volume';

export type IndicatorLineStyle = 'solid' | 'dashed' | 'dotted';
export type IndicatorLineWidth = 1 | 2 | 3;

export interface IndicatorParamSpec {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select';
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}

export interface IndicatorCatalogItem {
  type: ChartIndicatorType;
  name: string;
  shortName: string;
  category: IndicatorCategory;
  pane: 'overlay' | 'subpane';
  allowMultiple: boolean;
  popular?: boolean;
  description: string;
  defaultColor: string;
  defaultParams: Record<string, number | boolean | string>;
  paramSpecs: IndicatorParamSpec[];
}

export interface ChartIndicatorInstance {
  id: string;
  type: ChartIndicatorType;
  visible: boolean;
  color: string;
  lineWidth?: IndicatorLineWidth;
  lineStyle?: IndicatorLineStyle;
  params: Record<string, number | boolean | string>;
}

export interface ComputedLineOutput {
  key: string;
  label: string;
  color: string;
  lineWidth?: IndicatorLineWidth;
  lineStyle?: IndicatorLineStyle;
  pointOnly?: boolean;
  priceScaleId?: string;
  priceFormat?: 'price' | 'volume';
  values: (number | null)[];
  pointColors?: (string | null)[];
  segmentColors?: (string | null)[];
}

export interface ComputedHistogramOutput {
  key: string;
  values: { value: number | null; color?: string }[];
}

export interface ComputedIndicatorResult {
  instanceId: string;
  type: ChartIndicatorType;
  pane: 'overlay' | 'subpane';
  lines: ComputedLineOutput[];
  histogram?: ComputedHistogramOutput;
  referenceLines?: { price: number; color: string; label: string }[];
  signals?: { time: number; type: 'buy' | 'sell'; text: string }[];
}

export const INDICATOR_COLORS = [
  '#2563EB', // Blue
  '#D97706', // Amber
  '#7C3AED', // Purple
  '#0891B2', // Cyan
  '#DB2777', // Pink
  '#16A34A', // Green
  '#DC2626', // Red
  '#4F46E5', // Indigo
] as const;

export interface IndicatorColorSwatch {
  hex: string;
  label: string;
}

export interface ThemeIndicatorColorGroup {
  themeName: string;
  themeColors: IndicatorColorSwatch[];
  standardColors: IndicatorColorSwatch[];
}

const LIGHT_STANDARD_COLORS: IndicatorColorSwatch[] = [
  { hex: '#DC2626', label: 'Crimson' },
  { hex: '#EA580C', label: 'Burnt Orange' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#CA8A04', label: 'Gold' },
  { hex: '#16A34A', label: 'Emerald' },
  { hex: '#0D9488', label: 'Teal' },
  { hex: '#0891B2', label: 'Cyan' },
  { hex: '#2563EB', label: 'Royal Blue' },
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#7C3AED', label: 'Violet' },
  { hex: '#DB2777', label: 'Magenta' },
  { hex: '#475569', label: 'Slate' },
];

const DARK_STANDARD_COLORS: IndicatorColorSwatch[] = [
  { hex: '#F87171', label: 'Coral Red' },
  { hex: '#FB923C', label: 'Tangerine' },
  { hex: '#F59E0B', label: 'Amber Gold' },
  { hex: '#FACC15', label: 'Lemon' },
  { hex: '#A3E635', label: 'Lime' },
  { hex: '#34D399', label: 'Emerald' },
  { hex: '#2DD4BF', label: 'Turquoise' },
  { hex: '#22D3EE', label: 'Cyan' },
  { hex: '#38BDF8', label: 'Sky Blue' },
  { hex: '#60A5FA', label: 'Electric Blue' },
  { hex: '#A78BFA', label: 'Violet' },
  { hex: '#F472B6', label: 'Hot Pink' },
];

export function getThemeIndicatorColors(
  theme: 'light' | 'dark',
  darkPalette?: string
): ThemeIndicatorColorGroup {
  if (theme === 'light') {
    return {
      themeName: 'Light Theme',
      themeColors: [
        { hex: '#6C63B5', label: 'TradeForge Indigo' },
        { hex: '#2563EB', label: 'Cobalt Blue' },
        { hex: '#28765C', label: 'Forest Green' },
        { hex: '#B64E68', label: 'Berry Crimson' },
        { hex: '#A87932', label: 'Warm Ochre' },
        { hex: '#263248', label: 'Deep Ink' },
      ],
      standardColors: LIGHT_STANDARD_COLORS,
    };
  }

  switch (darkPalette) {
    case 'pastel-green':
      return {
        themeName: 'Pastel Green',
        themeColors: [
          { hex: '#9EBB8C', label: 'RAL Sage' },
          { hex: '#83A86C', label: 'Moss Green' },
          { hex: '#B9CEAC', label: 'Soft Leaf' },
          { hex: '#E1C88F', label: 'Honey Gold' },
          { hex: '#E7AAB3', label: 'Soft Rose' },
          { hex: '#EFF4EC', label: 'Botanical Cream' },
        ],
        standardColors: DARK_STANDARD_COLORS,
      };
    case 'obsidian-amber':
      return {
        themeName: 'Obsidian Amber',
        themeColors: [
          { hex: '#DFB977', label: 'Champagne Gold' },
          { hex: '#FBBF24', label: 'Bright Amber' },
          { hex: '#C9B294', label: 'Warm Sand' },
          { hex: '#90C8A0', label: 'Warm Sage' },
          { hex: '#E39AA0', label: 'Dusty Coral' },
          { hex: '#F4EFE9', label: 'Warm Ivory' },
        ],
        standardColors: DARK_STANDARD_COLORS,
      };
    case 'nordic-ocean':
      return {
        themeName: 'Nordic Ocean',
        themeColors: [
          { hex: '#82C4D4', label: 'Glacier Cyan' },
          { hex: '#A1C6DB', label: 'Fjord Sky' },
          { hex: '#86D1B8', label: 'Seafoam Mint' },
          { hex: '#E5C98E', label: 'Nordic Sand' },
          { hex: '#E6A0AE', label: 'Coral Rose' },
          { hex: '#EAF2F6', label: 'Frost White' },
        ],
        standardColors: DARK_STANDARD_COLORS,
      };
    case 'graphite-rose':
      return {
        themeName: 'Graphite Rose',
        themeColors: [
          { hex: '#DF9EB4', label: 'Dusty Rose' },
          { hex: '#B9B2D8', label: 'Periwinkle' },
          { hex: '#8ED1B5', label: 'Mint Leaf' },
          { hex: '#E6C78C', label: 'Warm Gold' },
          { hex: '#EA98A8', label: 'Blush Red' },
          { hex: '#F1EFF5', label: 'Pearl White' },
        ],
        standardColors: DARK_STANDARD_COLORS,
      };
    default:
      return {
        themeName: 'Midnight Lavender',
        themeColors: [
          { hex: '#B7A9F4', label: 'Soft Lavender' },
          { hex: '#A3B9ED', label: 'Ice Sky' },
          { hex: '#8DD6BA', label: 'Mint Green' },
          { hex: '#E6A3B5', label: 'Rose Blush' },
          { hex: '#E9CB91', label: 'Warm Gold' },
          { hex: '#EDF0F7', label: 'Starlight White' },
        ],
        standardColors: DARK_STANDARD_COLORS,
      };
  }
}

export const INDICATOR_CATALOG: IndicatorCatalogItem[] = [
  {
    type: 'vwap',
    name: 'VWAP (Volume Weighted Average Price)',
    shortName: 'VWAP',
    category: 'Overlays',
    pane: 'overlay',
    allowMultiple: false,
    popular: true,
    description:
      'Volume-weighted average price anchored by session on intraday timeframes (or rolling window on daily/weekly) with optional standard deviation bands.',
    defaultColor: '#D97706',
    defaultParams: { showBands: true, bandMult: 1.5, rollingDays: 20 },
    paramSpecs: [
      { key: 'showBands', label: 'StdDev Bands', type: 'boolean' },
      { key: 'bandMult', label: 'Band Mult (σ)', type: 'number', min: 0.5, max: 4, step: 0.5 },
      { key: 'rollingDays', label: 'Daily Window', type: 'number', min: 5, max: 250, step: 1 },
    ],
  },
  {
    type: 'supertrend',
    name: 'Supertrend',
    shortName: 'Supertrend',
    category: 'Overlays',
    pane: 'overlay',
    allowMultiple: false,
    popular: true,
    description:
      'ATR-based trend follower plotting green bullish support and red bearish resistance with trend-flip Buy/Sell signals.',
    defaultColor: '#16A34A',
    defaultParams: { period: 10, multiplier: 3, showSignals: true },
    paramSpecs: [
      { key: 'period', label: 'ATR Period', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'multiplier', label: 'Factor', type: 'number', min: 0.5, max: 10, step: 0.5 },
      { key: 'showSignals', label: 'Flip Signals', type: 'boolean' },
    ],
  },
  {
    type: 'bb',
    name: 'Bollinger Bands (BB)',
    shortName: 'BB',
    category: 'Volatility & Channels',
    pane: 'overlay',
    allowMultiple: false,
    popular: true,
    description:
      'Volatility envelope plotted above and below a Simple Moving Average basis using standard deviation.',
    defaultColor: '#2563EB',
    defaultParams: { length: 20, stdDev: 2 },
    paramSpecs: [
      { key: 'length', label: 'Length', type: 'number', min: 2, max: 200, step: 1 },
      { key: 'stdDev', label: 'StdDev', type: 'number', min: 0.5, max: 5, step: 0.5 },
    ],
  },
  {
    type: 'ema',
    name: 'Exponential Moving Average (EMA)',
    shortName: 'EMA',
    category: 'Moving Averages',
    pane: 'overlay',
    allowMultiple: true,
    popular: true,
    description:
      'Weighted moving average giving greater weight to recent closes. Add multiple lengths (e.g., 9, 20, 50, 200).',
    defaultColor: '#2563EB',
    defaultParams: { length: 20 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 1, max: 500, step: 1 }],
  },
  {
    type: 'sma',
    name: 'Simple Moving Average (SMA)',
    shortName: 'SMA',
    category: 'Moving Averages',
    pane: 'overlay',
    allowMultiple: true,
    popular: true,
    description:
      'Arithmetic moving average of closing prices. Add multiple instances (e.g., 20, 50, 200).',
    defaultColor: '#64748B',
    defaultParams: { length: 20 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 1, max: 500, step: 1 }],
  },
  {
    type: 'wma',
    name: 'Weighted Moving Average (WMA)',
    shortName: 'WMA',
    category: 'Moving Averages',
    pane: 'overlay',
    allowMultiple: true,
    description: 'Linearly weighted moving average emphasizing newer price bars.',
    defaultColor: '#7C3AED',
    defaultParams: { length: 21 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 1, max: 500, step: 1 }],
  },
  {
    type: 'vwma',
    name: 'Volume Weighted Moving Average (VWMA)',
    shortName: 'VWMA',
    category: 'Moving Averages',
    pane: 'overlay',
    allowMultiple: true,
    description: 'Moving average weighted by bar trading volume to confirm price strength.',
    defaultColor: '#0891B2',
    defaultParams: { length: 20 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 1, max: 500, step: 1 }],
  },
  {
    type: 'keltner',
    name: 'Keltner Channels (KC)',
    shortName: 'KC',
    category: 'Volatility & Channels',
    pane: 'overlay',
    allowMultiple: false,
    description: 'EMA centerline with ATR-based upper and lower volatility bands.',
    defaultColor: '#0891B2',
    defaultParams: { length: 20, atrLength: 10, multiplier: 2 },
    paramSpecs: [
      { key: 'length', label: 'EMA Length', type: 'number', min: 2, max: 200, step: 1 },
      { key: 'atrLength', label: 'ATR Length', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'multiplier', label: 'Multiplier', type: 'number', min: 0.5, max: 6, step: 0.5 },
    ],
  },
  {
    type: 'donchian',
    name: 'Donchian Channels (DC)',
    shortName: 'DC',
    category: 'Volatility & Channels',
    pane: 'overlay',
    allowMultiple: false,
    description: 'Plots the highest high and lowest low over N periods for breakout tracking.',
    defaultColor: '#7C3AED',
    defaultParams: { length: 20 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 2, max: 250, step: 1 }],
  },
  {
    type: 'ichimoku',
    name: 'Ichimoku Cloud',
    shortName: 'Ichimoku',
    category: 'Overlays',
    pane: 'overlay',
    allowMultiple: false,
    popular: true,
    description: 'Tenkan-sen (Conversion), Kijun-sen (Base), and Senkou Span A/B cloud boundaries.',
    defaultColor: '#0891B2',
    defaultParams: { conversion: 9, base: 26, spanB: 52 },
    paramSpecs: [
      { key: 'conversion', label: 'Conversion', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'base', label: 'Base', type: 'number', min: 5, max: 200, step: 1 },
      { key: 'spanB', label: 'Span B', type: 'number', min: 10, max: 300, step: 1 },
    ],
  },
  {
    type: 'psar',
    name: 'Parabolic SAR',
    shortName: 'PSAR',
    category: 'Overlays',
    pane: 'overlay',
    allowMultiple: false,
    description: 'Trailing stop-and-reverse dots above downtrends and below uptrends.',
    defaultColor: '#DB2777',
    defaultParams: { step: 0.02, max: 0.2 },
    paramSpecs: [
      { key: 'step', label: 'Start / Inc', type: 'number', min: 0.005, max: 0.2, step: 0.005 },
      { key: 'max', label: 'Max Value', type: 'number', min: 0.05, max: 1, step: 0.05 },
    ],
  },
  {
    type: 'rsi',
    name: 'Relative Strength Index (RSI)',
    shortName: 'RSI',
    category: 'Oscillators',
    pane: 'subpane',
    allowMultiple: false,
    popular: true,
    description: 'Momentum oscillator (0–100) highlighting overbought (>70) and oversold (<30) zones.',
    defaultColor: '#7C3AED',
    defaultParams: { length: 14, overbought: 70, oversold: 30 },
    paramSpecs: [
      { key: 'length', label: 'Length', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'overbought', label: 'Upper', type: 'number', min: 50, max: 95, step: 1 },
      { key: 'oversold', label: 'Lower', type: 'number', min: 5, max: 50, step: 1 },
    ],
  },
  {
    type: 'macd',
    name: 'MACD (Moving Average Convergence Divergence)',
    shortName: 'MACD',
    category: 'Oscillators',
    pane: 'subpane',
    allowMultiple: false,
    popular: true,
    description: 'Trend-following momentum indicator with MACD line, Signal line, and Histogram.',
    defaultColor: '#2563EB',
    defaultParams: { fast: 12, slow: 26, signal: 9 },
    paramSpecs: [
      { key: 'fast', label: 'Fast', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'slow', label: 'Slow', type: 'number', min: 3, max: 200, step: 1 },
      { key: 'signal', label: 'Signal', type: 'number', min: 2, max: 100, step: 1 },
    ],
  },
  {
    type: 'stoch',
    name: 'Stochastic Oscillator (%K / %D)',
    shortName: 'Stoch',
    category: 'Oscillators',
    pane: 'subpane',
    allowMultiple: false,
    description: 'Compares closing price to its high-low range over N bars with %K and %D lines.',
    defaultColor: '#2563EB',
    defaultParams: { kLength: 14, kSmooth: 3, dSmooth: 3 },
    paramSpecs: [
      { key: 'kLength', label: '%K Length', type: 'number', min: 2, max: 100, step: 1 },
      { key: 'kSmooth', label: '%K Smooth', type: 'number', min: 1, max: 20, step: 1 },
      { key: 'dSmooth', label: '%D Smooth', type: 'number', min: 1, max: 20, step: 1 },
    ],
  },
  {
    type: 'adx',
    name: 'ADX & DMI (+DI / -DI)',
    shortName: 'ADX',
    category: 'Oscillators',
    pane: 'subpane',
    allowMultiple: false,
    description: 'Measures trend strength (ADX) alongside directional movement lines (+DI and -DI).',
    defaultColor: '#D97706',
    defaultParams: { length: 14 },
    paramSpecs: [{ key: 'length', label: 'DI Length', type: 'number', min: 2, max: 100, step: 1 }],
  },
  {
    type: 'atr',
    name: 'Average True Range (ATR)',
    shortName: 'ATR',
    category: 'Volatility & Channels',
    pane: 'subpane',
    allowMultiple: false,
    description: 'Measures market volatility in price points for stop-loss and position sizing.',
    defaultColor: '#DC2626',
    defaultParams: { length: 14 },
    paramSpecs: [{ key: 'length', label: 'Length', type: 'number', min: 2, max: 100, step: 1 }],
  },
  {
    type: 'obv',
    name: 'On-Balance Volume (OBV)',
    shortName: 'OBV',
    category: 'Volume',
    pane: 'subpane',
    allowMultiple: false,
    description: 'Cumulative volume flow indicator with an optional moving average signal line.',
    defaultColor: '#0891B2',
    defaultParams: { signalLength: 20 },
    paramSpecs: [
      { key: 'signalLength', label: 'EMA Signal', type: 'number', min: 2, max: 100, step: 1 },
    ],
  },
  {
    type: 'volma',
    name: 'Volume Moving Average (Vol Avg)',
    shortName: 'Vol Avg',
    category: 'Volume',
    pane: 'overlay',
    allowMultiple: true,
    popular: true,
    description:
      'Moving average (SMA or EMA) plotted directly over the chart volume bars to spot high-volume breakouts and surges.',
    defaultColor: '#F59E0B',
    defaultParams: { length: 20, maType: 'sma' },
    paramSpecs: [
      { key: 'length', label: 'MA Length', type: 'number', min: 2, max: 200, step: 1 },
      {
        key: 'maType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'sma', label: 'SMA' },
          { value: 'ema', label: 'EMA' },
        ],
      },
    ],
  },
];

export const INDICATOR_CATALOG_MAP: Record<ChartIndicatorType, IndicatorCatalogItem> =
  Object.fromEntries(INDICATOR_CATALOG.map((item) => [item.type, item])) as Record<
    ChartIndicatorType,
    IndicatorCatalogItem
  >;

export const ACTIVE_INDICATORS_STORAGE_KEY = 'tradeforge_tv_indicators_v1';

export function getDefaultIndicators(studioMode: boolean): ChartIndicatorInstance[] {
  const base: ChartIndicatorInstance[] = [
    { id: 'ind-ema-20', type: 'ema', visible: true, color: '#2563EB', params: { length: 20 } },
    { id: 'ind-ema-50', type: 'ema', visible: true, color: '#D97706', params: { length: 50 } },
  ];
  if (!studioMode) {
    base.push({
      id: 'ind-rsi-14',
      type: 'rsi',
      visible: true,
      color: '#7C3AED',
      params: { length: 14, overbought: 70, oversold: 30 },
    });
  }
  return base;
}

export function loadSavedIndicators(studioMode: boolean): ChartIndicatorInstance[] {
  try {
    const raw = localStorage.getItem(ACTIVE_INDICATORS_STORAGE_KEY);
    if (!raw) return getDefaultIndicators(studioMode);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getDefaultIndicators(studioMode);
    const valid = parsed.filter(
      (item): item is ChartIndicatorInstance =>
        item &&
        typeof item.id === 'string' &&
        typeof item.type === 'string' &&
        item.type in INDICATOR_CATALOG_MAP &&
        typeof item.visible === 'boolean' &&
        typeof item.color === 'string' &&
        typeof item.params === 'object' &&
        item.params !== null
    );
    return valid;
  } catch {
    return getDefaultIndicators(studioMode);
  }
}

export function saveIndicators(list: ChartIndicatorInstance[]) {
  try {
    localStorage.setItem(ACTIVE_INDICATORS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function createIndicatorInstance(
  type: ChartIndicatorType,
  existing: ChartIndicatorInstance[],
  paramOverrides?: Record<string, number | boolean | string>,
  themeColors?: string[]
): ChartIndicatorInstance {
  const meta = INDICATOR_CATALOG_MAP[type];
  const sameTypeCount = existing.filter((x) => x.type === type).length;
  const palette = themeColors && themeColors.length > 0 ? themeColors : [...INDICATOR_COLORS];
  const color =
    meta.allowMultiple && !(type === 'volma' && sameTypeCount === 0)
      ? palette[(sameTypeCount + existing.length) % palette.length]
      : meta.defaultColor;

  const params: Record<string, number | boolean | string> = {
    ...meta.defaultParams,
    ...paramOverrides,
  };
  // Give a sensible distinct default length when adding multiple EMAs/SMAs/Vol Avgs
  if (meta.allowMultiple && !paramOverrides?.length && sameTypeCount > 0) {
    const presetLengths = [20, 50, 200, 9, 100, 10];
    const usedLengths = new Set(
      existing.filter((x) => x.type === type).map((x) => Number(x.params.length))
    );
    const nextLen = presetLengths.find((l) => !usedLengths.has(l)) ?? 50 + sameTypeCount * 20;
    params.length = nextLen;
  }

  return {
    id: `ind-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    visible: true,
    color,
    params,
  };
}

export function formatIndicatorTitle(inst: ChartIndicatorInstance): string {
  const meta = INDICATOR_CATALOG_MAP[inst.type];
  const p = inst.params;
  switch (inst.type) {
    case 'vwap':
      return p.showBands ? `VWAP (±${Number(p.bandMult ?? 1.5)}σ)` : 'VWAP';
    case 'supertrend':
      return `Supertrend (${Number(p.period ?? 10)}, ${Number(p.multiplier ?? 3)})`;
    case 'bb':
      return `BB (${Number(p.length ?? 20)}, ${Number(p.stdDev ?? 2)})`;
    case 'ema':
    case 'sma':
    case 'wma':
    case 'vwma':
    case 'donchian':
    case 'atr':
    case 'adx':
      return `${meta.shortName} ${Number(p.length ?? 20)}`;
    case 'keltner':
      return `KC (${Number(p.length ?? 20)}, ${Number(p.multiplier ?? 2)})`;
    case 'ichimoku':
      return `Ichimoku (${Number(p.conversion ?? 9)}, ${Number(p.base ?? 26)}, ${Number(p.spanB ?? 52)})`;
    case 'psar':
      return `PSAR (${Number(p.step ?? 0.02)}, ${Number(p.max ?? 0.2)})`;
    case 'rsi':
      return `RSI (${Number(p.length ?? 14)})`;
    case 'macd':
      return `MACD (${Number(p.fast ?? 12)}, ${Number(p.slow ?? 26)}, ${Number(p.signal ?? 9)})`;
    case 'stoch':
      return `Stoch (${Number(p.kLength ?? 14)}, ${Number(p.kSmooth ?? 3)}, ${Number(p.dSmooth ?? 3)})`;
    case 'obv':
      return `OBV (${Number(p.signalLength ?? 20)})`;
    case 'volma':
      return String(p.maType ?? 'sma') === 'ema'
        ? `Vol EMA ${Number(p.length ?? 20)}`
        : `Vol Avg ${Number(p.length ?? 20)}`;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Session-anchored VWAP on intraday (resets each IST calendar day), rolling window on 1D/1W
function calcSessionOrRollingVWAP(
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  rollingWindow = 20,
  bandMult = 1.5
): { vwap: (number | null)[]; upper: (number | null)[]; lower: (number | null)[] } {
  const n = candles.length;
  const vwap: (number | null)[] = new Array(n).fill(null);
  const upper: (number | null)[] = new Array(n).fill(null);
  const lower: (number | null)[] = new Array(n).fill(null);
  if (n === 0) return { vwap, upper, lower };

  const isIntraday = timeframe === '5m' || timeframe === '15m' || timeframe === '1H';
  const istDayKey = (utcSec: number) => {
    const d = new Date((utcSec + 19800) * 1000);
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  };

  if (isIntraday) {
    let curDay = '';
    let cumPV = 0;
    let cumV = 0;
    let cumPV2 = 0;
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      const day = istDayKey(c.time);
      if (day !== curDay) {
        curDay = day;
        cumPV = 0;
        cumV = 0;
        cumPV2 = 0;
      }
      const tp = (c.high + c.low + c.close) / 3;
      const vol = c.volume > 0 ? c.volume : 1;
      cumPV += tp * vol;
      cumV += vol;
      cumPV2 += tp * tp * vol;
      const mean = cumPV / cumV;
      const variance = Math.max(0, cumPV2 / cumV - mean * mean);
      const sd = Math.sqrt(variance);
      vwap[i] = round2(mean);
      upper[i] = round2(mean + bandMult * sd);
      lower[i] = round2(mean - bandMult * sd);
    }
    return { vwap, upper, lower };
  }

  // Rolling VWAP on Daily / Weekly so it tracks price tightly over multi-year charts
  const win = Math.max(5, Math.floor(rollingWindow));
  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - win + 1);
    let pv = 0;
    let v = 0;
    let pv2 = 0;
    for (let j = start; j <= i; j++) {
      const c = candles[j];
      const tp = (c.high + c.low + c.close) / 3;
      const vol = c.volume > 0 ? c.volume : 1;
      pv += tp * vol;
      v += vol;
      pv2 += tp * tp * vol;
    }
    const mean = pv / v;
    const variance = Math.max(0, pv2 / v - mean * mean);
    const sd = Math.sqrt(variance);
    vwap[i] = round2(mean);
    upper[i] = round2(mean + bandMult * sd);
    lower[i] = round2(mean - bandMult * sd);
  }
  return { vwap, upper, lower };
}

function calcKeltner(candles: OHLCVCandle[], length = 20, atrLength = 10, mult = 2) {
  const closes = candles.map((c) => c.close);
  const mid = calcEMA(closes, length);
  const atr = calcATR(candles, atrLength);
  const upper: (number | null)[] = candles.map((_, i) =>
    mid[i] !== null && atr[i] !== null ? round2(mid[i]! + mult * atr[i]!) : null
  );
  const lower: (number | null)[] = candles.map((_, i) =>
    mid[i] !== null && atr[i] !== null ? round2(mid[i]! - mult * atr[i]!) : null
  );
  return { upper, mid, lower };
}

function calcDonchian(candles: OHLCVCandle[], length = 20) {
  const len = Math.max(2, Math.floor(length));
  const upper: (number | null)[] = new Array(candles.length).fill(null);
  const lower: (number | null)[] = new Array(candles.length).fill(null);
  const mid: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = len - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - len + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    upper[i] = round2(hi);
    lower[i] = round2(lo);
    mid[i] = round2((hi + lo) / 2);
  }
  return { upper, mid, lower };
}

function calcIchimoku(candles: OHLCVCandle[], conv = 9, base = 26, spanBLen = 52) {
  const midRange = (period: number): (number | null)[] => {
    const len = Math.max(2, Math.floor(period));
    const out: (number | null)[] = new Array(candles.length).fill(null);
    for (let i = len - 1; i < candles.length; i++) {
      let hi = -Infinity;
      let lo = Infinity;
      for (let j = i - len + 1; j <= i; j++) {
        if (candles[j].high > hi) hi = candles[j].high;
        if (candles[j].low < lo) lo = candles[j].low;
      }
      out[i] = round2((hi + lo) / 2);
    }
    return out;
  };
  const tenkan = midRange(conv);
  const kijun = midRange(base);
  const spanA: (number | null)[] = candles.map((_, i) =>
    tenkan[i] !== null && kijun[i] !== null ? round2((tenkan[i]! + kijun[i]!) / 2) : null
  );
  const spanB = midRange(spanBLen);
  return { tenkan, kijun, spanA, spanB };
}

function calcParabolicSAR(candles: OHLCVCandle[], step = 0.02, maxAf = 0.2): (number | null)[] {
  const n = candles.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (n < 3) return out;

  let isUp = candles[1].close >= candles[0].close;
  let sar = isUp ? candles[0].low : candles[0].high;
  let ep = isUp ? candles[1].high : candles[1].low;
  let af = step;
  out[1] = round2(sar);

  for (let i = 2; i < n; i++) {
    const prev = candles[i - 1];
    const prev2 = candles[i - 2];
    const cur = candles[i];

    sar = sar + af * (ep - sar);
    if (isUp) {
      sar = Math.min(sar, prev.low, prev2.low);
      if (cur.low < sar) {
        isUp = false;
        sar = ep;
        ep = cur.low;
        af = step;
      } else if (cur.high > ep) {
        ep = cur.high;
        af = Math.min(maxAf, af + step);
      }
    } else {
      sar = Math.max(sar, prev.high, prev2.high);
      if (cur.high > sar) {
        isUp = true;
        sar = ep;
        ep = cur.high;
        af = step;
      } else if (cur.low < ep) {
        ep = cur.low;
        af = Math.min(maxAf, af + step);
      }
    }
    out[i] = round2(sar);
  }
  return out;
}

function calcStochastic(candles: OHLCVCandle[], kLen = 14, kSmooth = 3, dSmooth = 3) {
  const n = candles.length;
  const rawK: (number | null)[] = new Array(n).fill(null);
  const len = Math.max(2, Math.floor(kLen));
  for (let i = len - 1; i < n; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - len + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    rawK[i] = hi === lo ? 50 : round2(((candles[i].close - lo) / (hi - lo)) * 100);
  }

  const smoothNullable = (arr: (number | null)[], period: number): (number | null)[] => {
    const p = Math.max(1, Math.floor(period));
    if (p === 1) return arr;
    const out: (number | null)[] = new Array(arr.length).fill(null);
    for (let i = p - 1; i < arr.length; i++) {
      let sum = 0;
      let valid = true;
      for (let j = i - p + 1; j <= i; j++) {
        if (arr[j] === null) {
          valid = false;
          break;
        }
        sum += arr[j]!;
      }
      if (valid) out[i] = round2(sum / p);
    }
    return out;
  };

  const k = smoothNullable(rawK, kSmooth);
  const d = smoothNullable(k, dSmooth);
  return { k, d };
}

function calcDMIandADX(candles: OHLCVCandle[], period = 14) {
  const n = candles.length;
  const p = Math.max(2, Math.floor(period));
  const adx: (number | null)[] = new Array(n).fill(null);
  const plusDI: (number | null)[] = new Array(n).fill(null);
  const minusDI: (number | null)[] = new Array(n).fill(null);
  if (n < p * 2 + 1) return { adx, plusDI, minusDI };

  const plusDM: number[] = [0];
  const minusDM: number[] = [0];
  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < n; i++) {
    const up = candles[i].high - candles[i - 1].high;
    const dn = candles[i - 1].low - candles[i].low;
    plusDM.push(up > dn && up > 0 ? up : 0);
    minusDM.push(dn > up && dn > 0 ? dn : 0);
    tr.push(
      Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      )
    );
  }

  let sTR = tr.slice(1, p + 1).reduce((a, b) => a + b, 0);
  let sPlus = plusDM.slice(1, p + 1).reduce((a, b) => a + b, 0);
  let sMinus = minusDM.slice(1, p + 1).reduce((a, b) => a + b, 0);
  const dxVals: { idx: number; dx: number }[] = [];

  for (let i = p; i < n; i++) {
    if (i > p) {
      sTR = sTR - sTR / p + tr[i];
      sPlus = sPlus - sPlus / p + plusDM[i];
      sMinus = sMinus - sMinus / p + minusDM[i];
    }
    const pdi = sTR === 0 ? 0 : (100 * sPlus) / sTR;
    const mdi = sTR === 0 ? 0 : (100 * sMinus) / sTR;
    plusDI[i] = round2(pdi);
    minusDI[i] = round2(mdi);
    const denom = pdi + mdi;
    dxVals.push({ idx: i, dx: denom === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / denom });
  }

  if (dxVals.length >= p) {
    let val = dxVals.slice(0, p).reduce((a, b) => a + b.dx, 0) / p;
    adx[dxVals[p - 1].idx] = round2(val);
    for (let i = p; i < dxVals.length; i++) {
      val = (val * (p - 1) + dxVals[i].dx) / p;
      adx[dxVals[i].idx] = round2(val);
    }
  }

  return { adx, plusDI, minusDI };
}

function calcOBV(candles: OHLCVCandle[], signalLength = 20) {
  const obv: number[] = [];
  let acc = 0;
  for (let i = 0; i < candles.length; i++) {
    if (i > 0) {
      if (candles[i].close > candles[i - 1].close) acc += candles[i].volume;
      else if (candles[i].close < candles[i - 1].close) acc -= candles[i].volume;
    }
    obv.push(acc);
  }
  const signal = calcEMA(obv, Math.max(2, Math.floor(signalLength)));
  return { obv: obv.map((v) => v as number | null), signal };
}

function applyInstanceLineOverrides(
  result: ComputedIndicatorResult,
  inst: ChartIndicatorInstance
): ComputedIndicatorResult {
  if (!inst.lineWidth && !inst.lineStyle) return result;
  return {
    ...result,
    lines: result.lines.map((line, idx) => {
      const isPrimary = idx === 0 || result.type === 'supertrend';
      if (!isPrimary) return line;
      return {
        ...line,
        ...(inst.lineWidth ? { lineWidth: inst.lineWidth } : {}),
        ...(inst.lineStyle ? { lineStyle: inst.lineStyle } : {}),
      };
    }),
  };
}

export function computeChartIndicator(
  inst: ChartIndicatorInstance,
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  themeColors: { upColor: string; downColor: string; isDark: boolean }
): ComputedIndicatorResult {
  return applyInstanceLineOverrides(
    computeChartIndicatorRaw(inst, candles, timeframe, themeColors),
    inst
  );
}

function computeChartIndicatorRaw(
  inst: ChartIndicatorInstance,
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  themeColors: { upColor: string; downColor: string; isDark: boolean }
): ComputedIndicatorResult {
  const closes = candles.map((c) => c.close);
  const p = inst.params;
  const meta = INDICATOR_CATALOG_MAP[inst.type];

  switch (inst.type) {
    case 'vwap': {
      const showBands = Boolean(p.showBands ?? true);
      const bandMult = Number(p.bandMult ?? 1.5);
      const rollingDays = Number(p.rollingDays ?? 20);
      const res = calcSessionOrRollingVWAP(candles, timeframe, rollingDays, bandMult);
      const lines: ComputedLineOutput[] = [
        { key: 'vwap', label: 'VWAP', color: inst.color, lineWidth: 2, values: res.vwap },
      ];
      if (showBands) {
        lines.push(
          {
            key: 'upper',
            label: `+${bandMult}σ`,
            color: inst.color,
            lineWidth: 1,
            lineStyle: 'dotted',
            values: res.upper,
          },
          {
            key: 'lower',
            label: `-${bandMult}σ`,
            color: inst.color,
            lineWidth: 1,
            lineStyle: 'dotted',
            values: res.lower,
          }
        );
      }
      return { instanceId: inst.id, type: inst.type, pane: meta.pane, lines };
    }

    case 'supertrend': {
      const period = Math.max(2, Math.floor(Number(p.period ?? 10)));
      const mult = Math.max(0.5, Number(p.multiplier ?? 3));
      const showSignals = Boolean(p.showSignals ?? true);
      const st = calcSupertrend(candles, period, mult);
      const UP_COLOR = '#22C55E';
      const DOWN_COLOR = '#EF4444';

      // Single Supertrend line colored green (direction < 0) or red (direction > 0)
      // with clean transparent line-breaks at trend flips so only ONE line is ever drawn.
      const values: (number | null)[] = st.supertrend.map((v, i) =>
        i > 0 && st.direction[i] !== null ? v : null
      );
      const pointColors: (string | null)[] = st.direction.map((d, i) =>
        i > 0 && d !== null ? (d < 0 ? UP_COLOR : DOWN_COLOR) : null
      );
      const segmentColors: (string | null)[] = values.map((v, i) => {
        if (v === null) return null;
        const curDir = st.direction[i];
        if (curDir === null) return null;
        const nextValid = i + 1 < candles.length && values[i + 1] !== null;
        if (nextValid && st.direction[i + 1] !== curDir) {
          return 'rgba(0, 0, 0, 0)';
        }
        return curDir < 0 ? UP_COLOR : DOWN_COLOR;
      });

      let activeColor = UP_COLOR;
      for (let i = values.length - 1; i >= 0; i--) {
        if (values[i] !== null && pointColors[i]) {
          activeColor = pointColors[i]!;
          break;
        }
      }

      const signals: { time: number; type: 'buy' | 'sell'; text: string }[] = [];
      if (showSignals) {
        for (let i = 1; i < candles.length; i++) {
          const prevDir = st.direction[i - 1];
          const curDir = st.direction[i];
          if (prevDir !== null && curDir !== null) {
            if (prevDir > curDir) {
              // direction[1] > direction -> Downtrend to Uptrend
              signals.push({ time: candles[i].time, type: 'buy', text: 'ST Buy' });
            } else if (prevDir < curDir) {
              // direction[1] < direction -> Uptrend to Downtrend
              signals.push({ time: candles[i].time, type: 'sell', text: 'ST Sell' });
            }
          }
        }
      }
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          {
            key: 'supertrend',
            label: 'Supertrend',
            color: activeColor,
            lineWidth: 2,
            values,
            pointColors,
            segmentColors,
          },
        ],
        signals,
      };
    }

    case 'bb': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 20)));
      const stdDev = Math.max(0.5, Number(p.stdDev ?? 2));
      const bb = calcBollingerBands(closes, len, stdDev);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'upper', label: 'Upper', color: inst.color, lineWidth: 1, values: bb.upper },
          {
            key: 'middle',
            label: 'Basis',
            color: '#D97706',
            lineWidth: 1,
            lineStyle: 'dashed',
            values: bb.middle,
          },
          { key: 'lower', label: 'Lower', color: inst.color, lineWidth: 1, values: bb.lower },
        ],
      };
    }

    case 'ema': {
      const len = Math.max(1, Math.floor(Number(p.length ?? 20)));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'ema', label: `EMA ${len}`, color: inst.color, lineWidth: 2, values: calcEMA(closes, len) },
        ],
      };
    }

    case 'sma': {
      const len = Math.max(1, Math.floor(Number(p.length ?? 20)));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          {
            key: 'sma',
            label: `SMA ${len}`,
            color: inst.color,
            lineWidth: 2,
            lineStyle: 'dashed',
            values: calcSMA(closes, len),
          },
        ],
      };
    }

    case 'wma': {
      const len = Math.max(1, Math.floor(Number(p.length ?? 21)));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'wma', label: `WMA ${len}`, color: inst.color, lineWidth: 2, values: calcWMA(closes, len) },
        ],
      };
    }

    case 'vwma': {
      const len = Math.max(1, Math.floor(Number(p.length ?? 20)));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          {
            key: 'vwma',
            label: `VWMA ${len}`,
            color: inst.color,
            lineWidth: 2,
            values: calcVWMA(candles, len),
          },
        ],
      };
    }

    case 'keltner': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 20)));
      const atrLen = Math.max(2, Math.floor(Number(p.atrLength ?? 10)));
      const mult = Math.max(0.5, Number(p.multiplier ?? 2));
      const kc = calcKeltner(candles, len, atrLen, mult);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'upper', label: 'KC Upper', color: inst.color, lineWidth: 1, values: kc.upper },
          {
            key: 'mid',
            label: 'KC Mid',
            color: inst.color,
            lineWidth: 1,
            lineStyle: 'dashed',
            values: kc.mid,
          },
          { key: 'lower', label: 'KC Lower', color: inst.color, lineWidth: 1, values: kc.lower },
        ],
      };
    }

    case 'donchian': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 20)));
      const dc = calcDonchian(candles, len);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'upper', label: 'DC High', color: inst.color, lineWidth: 1, values: dc.upper },
          {
            key: 'mid',
            label: 'DC Mid',
            color: inst.color,
            lineWidth: 1,
            lineStyle: 'dotted',
            values: dc.mid,
          },
          { key: 'lower', label: 'DC Low', color: inst.color, lineWidth: 1, values: dc.lower },
        ],
      };
    }

    case 'ichimoku': {
      const conv = Math.max(2, Math.floor(Number(p.conversion ?? 9)));
      const base = Math.max(5, Math.floor(Number(p.base ?? 26)));
      const spanB = Math.max(10, Math.floor(Number(p.spanB ?? 52)));
      const ich = calcIchimoku(candles, conv, base, spanB);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'tenkan', label: 'Tenkan', color: '#2563EB', lineWidth: 1, values: ich.tenkan },
          { key: 'kijun', label: 'Kijun', color: '#DC2626', lineWidth: 1, values: ich.kijun },
          {
            key: 'spanA',
            label: 'Span A',
            color: '#16A34A',
            lineWidth: 1,
            lineStyle: 'dashed',
            values: ich.spanA,
          },
          {
            key: 'spanB',
            label: 'Span B',
            color: '#EF4444',
            lineWidth: 1,
            lineStyle: 'dashed',
            values: ich.spanB,
          },
        ],
      };
    }

    case 'psar': {
      const step = Math.max(0.005, Number(p.step ?? 0.02));
      const maxAf = Math.max(0.05, Number(p.max ?? 0.2));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          {
            key: 'psar',
            label: 'PSAR',
            color: inst.color,
            pointOnly: true,
            values: calcParabolicSAR(candles, step, maxAf),
          },
        ],
      };
    }

    case 'rsi': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 14)));
      const ob = Number(p.overbought ?? 70);
      const os = Number(p.oversold ?? 30);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'rsi', label: `RSI ${len}`, color: inst.color, lineWidth: 2, values: calcRSI(closes, len) },
        ],
        referenceLines: [
          { price: ob, color: themeColors.downColor, label: `${ob}` },
          { price: os, color: themeColors.upColor, label: `${os}` },
        ],
      };
    }

    case 'macd': {
      const fast = Math.max(2, Math.floor(Number(p.fast ?? 12)));
      const slow = Math.max(3, Math.floor(Number(p.slow ?? 26)));
      const sig = Math.max(2, Math.floor(Number(p.signal ?? 9)));
      const macd = calcMACD(closes, fast, slow, sig);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'macd', label: 'MACD', color: inst.color, lineWidth: 1, values: macd.macdLine },
          { key: 'signal', label: 'Signal', color: '#D97706', lineWidth: 1, values: macd.macdSignal },
        ],
        histogram: {
          key: 'hist',
          values: macd.macdHist.map((v) => ({
            value: v,
            color:
              v === null
                ? undefined
                : v >= 0
                  ? themeColors.upColor
                  : themeColors.downColor,
          })),
        },
      };
    }

    case 'stoch': {
      const kLen = Math.max(2, Math.floor(Number(p.kLength ?? 14)));
      const kSmooth = Math.max(1, Math.floor(Number(p.kSmooth ?? 3)));
      const dSmooth = Math.max(1, Math.floor(Number(p.dSmooth ?? 3)));
      const st = calcStochastic(candles, kLen, kSmooth, dSmooth);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'k', label: '%K', color: inst.color, lineWidth: 2, values: st.k },
          { key: 'd', label: '%D', color: '#D97706', lineWidth: 1, values: st.d },
        ],
        referenceLines: [
          { price: 80, color: themeColors.downColor, label: '80' },
          { price: 20, color: themeColors.upColor, label: '20' },
        ],
      };
    }

    case 'adx': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 14)));
      const dmi = calcDMIandADX(candles, len);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'adx', label: 'ADX', color: inst.color, lineWidth: 2, values: dmi.adx },
          { key: 'pdi', label: '+DI', color: '#16A34A', lineWidth: 1, values: dmi.plusDI },
          { key: 'mdi', label: '-DI', color: '#DC2626', lineWidth: 1, values: dmi.minusDI },
        ],
        referenceLines: [{ price: 25, color: '#64748B', label: '25' }],
      };
    }

    case 'atr': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 14)));
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'atr', label: `ATR ${len}`, color: inst.color, lineWidth: 2, values: calcATR(candles, len) },
        ],
      };
    }

    case 'obv': {
      const sigLen = Math.max(2, Math.floor(Number(p.signalLength ?? 20)));
      const res = calcOBV(candles, sigLen);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          { key: 'obv', label: 'OBV', color: inst.color, lineWidth: 2, values: res.obv },
          {
            key: 'sig',
            label: `EMA ${sigLen}`,
            color: '#D97706',
            lineWidth: 1,
            lineStyle: 'dashed',
            values: res.signal,
          },
        ],
      };
    }

    case 'volma': {
      const len = Math.max(2, Math.floor(Number(p.length ?? 20)));
      const maType = String(p.maType ?? 'sma') === 'ema' ? 'ema' : 'sma';
      const hasVol = candles.some((c) => c.volume > 0);
      const vols = candles.map((c) => c.volume);
      const values = hasVol
        ? maType === 'ema'
          ? calcEMA(vols, len)
          : calcSMA(vols, len)
        : candles.map(() => null);
      return {
        instanceId: inst.id,
        type: inst.type,
        pane: meta.pane,
        lines: [
          {
            key: 'volma',
            label: maType === 'ema' ? `Vol EMA ${len}` : `Vol Avg ${len}`,
            color: inst.color,
            lineWidth: 2,
            priceScaleId: 'volume',
            priceFormat: 'volume',
            values,
          },
        ],
      };
    }
  }
}
