import type { ScreenerUniverseKey } from '../data/indianUniverses';

export type Timeframe = '5m' | '15m' | '1H' | '1D' | '1W';
export type ChartHistoryRange =
  | '1d'
  | '5d'
  | '1mo'
  | '60d'
  | '3mo'
  | '6mo'
  | '1y'
  | '2y'
  | '5y'
  | '10y'
  | 'max';

export const CHART_HISTORY_RANGES: Record<Timeframe, ChartHistoryRange[]> = {
  '5m': ['1d', '5d', '1mo', '60d'],
  '15m': ['5d', '1mo', '60d'],
  '1H': ['1mo', '3mo', '6mo', '1y', '2y'],
  '1D': ['1y', '2y', '5y', '10y', 'max'],
  '1W': ['5y', '10y', 'max'],
};

export const DEFAULT_HISTORY_RANGE: Record<Timeframe, ChartHistoryRange> = {
  '5m': '5d',
  '15m': '5d',
  '1H': '1mo',
  '1D': '1y',
  '1W': '5y',
};

export const HISTORY_RANGE_LABELS: Record<ChartHistoryRange, string> = {
  '1d': '1D',
  '5d': '5D',
  '1mo': '1M',
  '60d': '60D',
  '3mo': '3M',
  '6mo': '6M',
  '1y': '1Y',
  '2y': '2Y',
  '5y': '5Y',
  '10y': '10Y',
  max: 'MAX',
};

export function getNextHistoryRange(
  timeframe: Timeframe,
  current: ChartHistoryRange
): ChartHistoryRange | null {
  const list = CHART_HISTORY_RANGES[timeframe];
  const idx = list.indexOf(current);
  if (idx === -1) return list[0] ?? null;
  return idx + 1 < list.length ? list[idx + 1] : null;
}

export function compareHistoryRangeDepth(
  timeframe: Timeframe,
  a: ChartHistoryRange,
  b: ChartHistoryRange
): number {
  const list = CHART_HISTORY_RANGES[timeframe];
  return list.indexOf(a) - list.indexOf(b);
}

export type ChartDateRangePreset =
  | '1D'
  | '1W'
  | '1M'
  | '6M'
  | 'YTD'
  | '1Y'
  | '5Y'
  | '10Y'
  | 'MAX';

export interface ChartDateRangeSpec {
  id: ChartDateRangePreset;
  label: string;
  tooltip: string;
  timeframe: Timeframe;
  historyRange: ChartHistoryRange;
  lookbackDays: number | null;
}

export const CHART_DATE_RANGE_PRESETS: ChartDateRangeSpec[] = [
  {
    id: '1D',
    label: '1D',
    tooltip: '1 Day (5m intraday)',
    timeframe: '5m',
    historyRange: '1d',
    lookbackDays: 1,
  },
  {
    id: '1W',
    label: '1W',
    tooltip: '1 Week (15m intraday)',
    timeframe: '15m',
    historyRange: '5d',
    lookbackDays: 7,
  },
  {
    id: '1M',
    label: '1M',
    tooltip: '1 Month (1H candles)',
    timeframe: '1H',
    historyRange: '1mo',
    lookbackDays: 31,
  },
  {
    id: '6M',
    label: '6M',
    tooltip: '6 Months (Daily candles)',
    timeframe: '1D',
    historyRange: '1y',
    lookbackDays: 184,
  },
  {
    id: 'YTD',
    label: 'YTD',
    tooltip: 'Year to Date (Daily candles)',
    timeframe: '1D',
    historyRange: '1y',
    lookbackDays: null,
  },
  {
    id: '1Y',
    label: '1Y',
    tooltip: '1 Year (Daily candles)',
    timeframe: '1D',
    historyRange: '1y',
    lookbackDays: 366,
  },
  {
    id: '5Y',
    label: '5Y',
    tooltip: '5 Years (Daily candles)',
    timeframe: '1D',
    historyRange: '5y',
    lookbackDays: 365 * 5 + 2,
  },
  {
    id: '10Y',
    label: '10Y',
    tooltip: '10 Years (Weekly candles)',
    timeframe: '1W',
    historyRange: '10y',
    lookbackDays: 365 * 10 + 3,
  },
  {
    id: 'MAX',
    label: 'MAX',
    tooltip: 'All Available History (Weekly candles)',
    timeframe: '1W',
    historyRange: 'max',
    lookbackDays: null,
  },
];

export const CHART_DATE_RANGE_MAP: Record<ChartDateRangePreset, ChartDateRangeSpec> =
  CHART_DATE_RANGE_PRESETS.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<ChartDateRangePreset, ChartDateRangeSpec>
  );

export function isValidChartDateRangePreset(val: unknown): val is ChartDateRangePreset {
  return typeof val === 'string' && val in CHART_DATE_RANGE_MAP;
}

export type ExchangeId = 'NSE' | 'BSE';
export type RefreshIntervalSec = 3 | 5 | 10 | 30;

export type UniverseId =
  | 'NIFTY_50'
  | 'NIFTY_100'
  | 'NIFTY_200'
  | 'NIFTY_500'
  | 'NIFTY_NEXT_50';

export type ThemePreference = 'light' | 'dark' | 'system';
export type DarkPaletteId =
  | 'midnight-lavender'
  | 'pastel-green'
  | 'obsidian-amber'
  | 'nordic-ocean'
  | 'graphite-rose';
export type TableDensity = 'compact' | 'comfortable';

export type NavViewId =
  | 'dashboard'
  | 'market-overview'
  | 'screener'
  | 'chartink-screener'
  | 'index-rebalance'
  | 'stock-research'
  | 'chart-studio'
  | 'seasonality'
  | 'strategy-playbook'
  | 'strategy-library'
  | 'strategy-builder'
  | 'strategy-scanner'
  | 'backtesting'
  | 'watchlists'
  | 'trade-planner'
  | 'paper-trades'
  | 'alerts'
  | 'journal'
  | 'reports-fno'
  | 'documents'
  | 'data-sources'
  | 'settings'
  | 'planned-roadmap';

export interface OHLCVCandle {
  time: number; // Unix timestamp in seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface FundamentalMetrics {
  pe: number | null;
  pb: number | null;
  roe: number | null;
  roce: number | null;
  debtToEquity: number | null;
  operatingMargin: number | null;
  revenueGrowthYoY: number | null;
  profitGrowthYoY: number | null;
  promoterHolding: number | null;
  promoterPledge: number | null;
  dividendYield: number | null;
  publishedDate: string; // YYYY-MM-DD
  sourceLabel: string;
}

export interface Instrument {
  symbol: string;
  companyName: string;
  exchange: ExchangeId;
  sector: string;
  industry: string;
  marketCapCr: number;
  indexes: UniverseId[];
  dataSource: 'Live NSE' | 'Live BSE' | 'Demo NSE Dataset' | 'CSV Import';
  updatedAtUtc: string;
  upstreamTicker?: string;
  fundamentals: FundamentalMetrics;
  profileBias?: 'breakout' | 'pullback' | 'reversal' | 'squeeze' | 'downtrend' | 'steady';
  basePrice: number;
  seed: number;
}

export interface DetectedChartPattern {
  id: string;
  symbol: string;
  patternType: string;
  direction: 'bullish' | 'bearish' | 'neutral';
  timeframe: Timeframe;
  status:
    | 'Forming'
    | 'Potential'
    | 'Confirmed'
    | 'Retest Pending'
    | 'Retest Confirmed'
    | 'Failed'
    | 'Invalidated';
  startTime: number;
  detectedTime: number;
  confirmedTime: number | null;
  breakoutLevel: number;
  invalidationLevel: number;
  qualityScore: number; // 0-100 rule alignment
  volumeConfirmed: boolean;
  explanation: string;
}

export type CandlestickInputKey =
  | 'marubozu'
  | 'doji'
  | 'hammer'
  | 'hangingMan'
  | 'invHammer'
  | 'shootingStar'
  | 'engulfing'
  | 'harami'
  | 'morningStar'
  | 'eveningStar';

export interface DetectedCandlestickPattern {
  inputKey: CandlestickInputKey;
  name: string;
  shortLabel: string;
  category: 'Single' | 'Double' | 'Triple';
  direction: 'bullish' | 'bearish' | 'neutral';
  location: 'aboveBar' | 'belowBar';
  shape: 'arrowUp' | 'arrowDown' | 'circle';
  time: number;
  price: number;
  contextNote: string;
  nearKeyLevel: boolean;
  volumeConfirmed: boolean;
}

export interface PriceLevel {
  type: 'support' | 'resistance';
  price: number;
  touches: number;
  strength: 'Major' | 'Moderate';
}

export interface TechnicalObservation {
  bias: 'bullish' | 'bearish' | 'neutral';
  label: string;
  detail: string;
}

export interface IndicatorSeriesPack {
  sma20: (number | null)[];
  sma50: (number | null)[];
  sma200: (number | null)[];
  ema9: (number | null)[];
  ema20: (number | null)[];
  ema50: (number | null)[];
  ema200: (number | null)[];
  rsi14: (number | null)[];
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHist: (number | null)[];
  atr14: (number | null)[];
  adx14: (number | null)[];
  bbUpper: (number | null)[];
  bbMiddle: (number | null)[];
  bbLower: (number | null)[];
  supertrend: (number | null)[];
  supertrendDir: ('bullish' | 'bearish' | null)[];
  vwap: (number | null)[];
  volSma20: (number | null)[];
}

export interface TechnicalSnapshot {
  symbol: string;
  timeframe: Timeframe;
  close: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  volume: number;
  avgVolume20: number;
  rvol: number;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  ema9: number | null;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  adx14: number | null;
  atr14: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  bbWidthPct: number | null;
  supertrend: number | null;
  supertrendDir: 'bullish' | 'bearish';
  vwap: number | null;
  high52w: number;
  low52w: number;
  distFrom52wHighPct: number;
  trendDirection: 'Bullish' | 'Bearish' | 'Sideways';
  momentumStatus: 'Strong' | 'Constructive' | 'Neutral' | 'Overbought' | 'Oversold' | 'Weak';
  volumeStatus: 'High Expansion' | 'Above Average' | 'Normal' | 'Dry';
  supportLevels: PriceLevel[];
  resistanceLevels: PriceLevel[];
  swingLow: number;
  swingHigh: number;
  chartPatterns: DetectedChartPattern[];
  candlestickPatterns: DetectedCandlestickPattern[];
  candlestickSignals: DetectedCandlestickPattern[];
  observations: TechnicalObservation[];
  hasConflict: boolean;
  series: IndicatorSeriesPack;
  candles: OHLCVCandle[];
}

export interface ScoreWeights {
  trend: number;
  momentum: number;
  volume: number;
  pattern: number;
  riskReward: number;
  sector: number;
}

export interface ScoreComponentDetail {
  key: keyof ScoreWeights;
  label: string;
  weight: number;
  rawScore: number; // 0-100
  weightedContribution: number;
  reason: string;
}

export interface ScoreBreakdown {
  total: number; // 0-100
  classification:
    | 'Strong rule alignment'
    | 'Good rule alignment'
    | 'Watchlist candidate'
    | 'Weak setup'
    | 'Filtered candidate';
  components: ScoreComponentDetail[];
  missingDataNotes: string[];
}

export type RuleOperator =
  | 'greater_than'
  | 'less_than'
  | 'between'
  | 'crosses_above'
  | 'crosses_below';

export type MovingAverageType = 'SMA' | 'EMA' | 'WMA' | 'VWMA';

export interface MACrossoverConfig {
  fastLength: number;
  slowLength: number;
  maType: MovingAverageType;
}

export interface MACrossoverSignal {
  type: 'buy' | 'sell';
  label: 'Buy' | 'Sell';
  time: number;
  barIndex: number;
  price: number;
  close: number;
  fastMA: number;
  slowMA: number;
}

export interface MACrossoverTrade {
  id: number;
  entryTime: number;
  entryPrice: number;
  exitTime: number | null;
  exitPrice: number | null;
  returnPct: number;
  pnlPerUnit: number;
  barsHeld: number;
  isOpen: boolean;
}

export interface MACrossoverResult {
  config: MACrossoverConfig;
  fastMA: (number | null)[];
  slowMA: (number | null)[];
  signals: MACrossoverSignal[];
  trades: MACrossoverTrade[];
  closedTradesCount: number;
  winningTradesCount: number;
  winRatePct: number | null;
  totalReturnPct: number;
  avgTradeReturnPct: number | null;
  openPosition: MACrossoverTrade | null;
  latestSignal: MACrossoverSignal | null;
  latestFastMA: number | null;
  latestSlowMA: number | null;
}

export type IndicatorField =
  | 'EMA'
  | 'SMA'
  | 'WMA'
  | 'VWMA'
  | 'RSI'
  | 'RVOL'
  | 'ADX'
  | 'MACD_HIST'
  | 'BB_WIDTH'
  | 'PRICE_52W_HIGH_PCT'
  | 'SUPERTREND_DIR'
  | 'PE'
  | 'ROE'
  | 'ROCE'
  | 'DEBT_TO_EQUITY';

export interface StrategyRule {
  id: string;
  leftType: 'price' | 'indicator';
  leftField: 'close' | 'open' | 'high' | 'low' | 'volume' | IndicatorField;
  leftPeriod?: number;
  operator: RuleOperator;
  rightType: 'number' | 'indicator' | 'range';
  rightField?: IndicatorField;
  rightPeriod?: number;
  rightValue?: number;
  rightMin?: number;
  rightMax?: number;
}

export interface ConditionGroup {
  logic: 'AND' | 'OR';
  rules: StrategyRule[];
  nestedGroup?: {
    logic: 'AND' | 'OR';
    rules: StrategyRule[];
  };
}

export interface StrategyConfig {
  universe: UniverseId;
  timeframe: Timeframe;
  conditions: ConditionGroup;
  stopLoss: {
    method: 'swing_low' | 'atr' | 'fixed_pct' | 'support' | 'supertrend';
    value: number;
  };
  target: {
    method: 'risk_reward' | 'resistance' | 'atr_multiple';
    ratio: number;
  };
}

export interface StrategyVersion {
  versionNumber: number;
  createdAtUtc: string;
  changeSummary: string;
  parentVersion: number | null;
  config: StrategyConfig;
}

export interface Strategy {
  id: string;
  name: string;
  category:
    | 'Momentum'
    | 'Trend'
    | 'Swing'
    | 'Reversal'
    | 'Volatility'
    | 'Fundamental & Positional'
    | 'Custom';
  description: string;
  status: 'active' | 'paused' | 'draft' | 'archived';
  isTemplate: boolean;
  linkedWatchlistId: string | null;
  alertsEnabled: boolean;
  activeVersion: number;
  versions: StrategyVersion[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ScanMatch {
  symbol: string;
  strategyId: string;
  strategyName: string;
  strategyVersion: number;
  score: ScoreBreakdown;
  close: number;
  changePct: number;
  rvol: number;
  rsi14: number | null;
  trendDirection: TechnicalSnapshot['trendDirection'];
  suggestedEntry: number;
  suggestedStopLoss: number;
  suggestedTarget1: number;
  riskRewardRatio: number;
  matchedConditions: string[];
  setupType: 'Bullish' | 'Bearish' | 'Neutral';
}

export interface ScanRun {
  id: string;
  startedAtUtc: string;
  completedAtUtc: string;
  durationMs: number;
  universe: UniverseId;
  strategyIds: string[];
  strategyNames: string[];
  totalStocks: number;
  processedStocks: number;
  matchingCount: number;
  failedStocks: number;
  skippedStocks: number;
  matches: ScanMatch[];
}

export interface WatchlistItem {
  symbol: string;
  addedAtUtc: string;
  source: 'manual' | 'strategy';
  sourceStrategyName?: string;
  isPinned: boolean;
  status: 'Active' | 'Invalidated';
  notes: string;
  tags: string[];
}

export interface Watchlist {
  id: string;
  name: string;
  description: string;
  isSmart: boolean;
  linkedStrategyIds: string[];
  expirationDays: number | null;
  alertsEnabled: boolean;
  items: WatchlistItem[];
  updatedAtUtc: string;
}

export type TradeSetupStatus =
  | 'Detected'
  | 'Under Research'
  | 'Watchlisted'
  | 'Waiting for Entry'
  | 'Entry Triggered'
  | 'Tracking'
  | 'Target 1 Reached'
  | 'Target 2 Reached'
  | 'Target 3 Reached'
  | 'Stop-Loss Triggered'
  | 'Invalidated'
  | 'Expired'
  | 'Closed'
  | 'Archived';

export interface TradeTarget {
  index: 1 | 2 | 3;
  price: number;
  rrRatio: number;
  rewardAmount: number;
}

export interface TradeSetupEvent {
  timestampUtc: string;
  fromStatus: TradeSetupStatus | null;
  toStatus: TradeSetupStatus;
  note: string;
}

export interface TradePlan {
  id: string;
  symbol: string;
  direction: 'bullish' | 'bearish';
  timeframe: Timeframe;
  strategyName: string;
  status: TradeSetupStatus;
  entryMethod: string;
  stopLossMethod: string;
  targetMethod: string;
  calculatedEntry: number;
  entryPrice: number;
  calculatedStopLoss: number;
  stopLossPrice: number;
  targets: TradeTarget[];
  virtualCapital: number;
  riskPercent: number;
  positionSize: number;
  capitalRequired: number;
  potentialRiskAmount: number;
  estimatedChargesAndSlippage: number;
  explanation: string;
  invalidationCondition: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  events: TradeSetupEvent[];
}

export interface RiskDefaults {
  virtualCapital: number;
  riskPercent: number;
  minRiskReward: number;
  atrMultiplier: number;
  atrPeriod: number;
  slippagePct: number;
}

export interface ScreenerPreset {
  id: string;
  name: string;
  logic: 'AND' | 'OR';
  universe: UniverseId | 'ALL';
  sector: string;
  rules: StrategyRule[];
  createdAtUtc: string;
}

export interface ResearchNote {
  id: string;
  symbol: string;
  content: string;
  createdAtUtc: string;
}

export interface BenchmarkIndex {
  code: string;
  name: string;
  exchange?: ExchangeId;
  value: number;
  change: number;
  changePct: number;
  advances?: number;
  declines?: number;
  marketTimeUtc?: string;
  isLive?: boolean;
}

/* ================= PHASE 5: PAPER TRADES, ALERTS & RESEARCH JOURNAL ================= */

export type PaperTradeStatus = 'Open' | 'Closed';

export type PaperExitReason =
  | 'Target 1 Reached'
  | 'Target 2 Reached'
  | 'Target 3 Reached'
  | 'Stop-Loss Hit'
  | 'Trailing Stop'
  | 'Manual Exit'
  | 'Time Stop';

export interface PaperTrade {
  id: string;
  symbol: string;
  direction: 'bullish' | 'bearish';
  timeframe: Timeframe;
  strategyName: string;
  linkedPlanId: string | null;
  status: PaperTradeStatus;
  entryPrice: number;
  stopLossPrice: number;
  target1Price: number;
  target2Price: number | null;
  quantity: number;
  chargesAndSlippage: number;
  openedAtUtc: string;
  closedAtUtc: string | null;
  exitPrice: number | null;
  exitReason: PaperExitReason | null;
  highestPriceSeen: number; // for MFE / MAE tracking
  lowestPriceSeen: number;
  entryNotes: string;
  exitNotes: string;
}

export type AlertConditionType =
  | 'price_above'
  | 'price_below'
  | 'proximity_pct'
  | 'rsi_above'
  | 'rsi_below'
  | 'rvol_above'
  | 'pattern_invalidation'
  | 'supertrend_up'
  | 'supertrend_down'
  | 'supertrend_change';

export interface PriceAlert {
  id: string;
  symbol: string;
  conditionType: AlertConditionType;
  thresholdValue: number;
  referenceNote: string;
  cooldownMinutes: number;
  status: 'Active' | 'Triggered' | 'Snoozed';
  channels: {
    inApp: boolean;
    telegram: boolean;
    email: boolean;
  };
  createdAtUtc: string;
  lastTriggeredAtUtc: string | null;
  triggerCount: number;
  lastEvaluatedValue: number | null;
}

export interface AlertLogItem {
  id: string;
  alertId: string;
  symbol: string;
  message: string;
  triggeredAtUtc: string;
  observedValue: number;
  channelsDispatched: string[];
}

export interface AlertChannelConfig {
  inAppEnabled: boolean;
  telegramEnabled: boolean;
  telegramChatLabel: string;
  emailEnabled: boolean;
  emailAddress: string;
  defaultCooldownMinutes: number;
}

export type JournalCategory =
  | 'Pre-Trade Thesis'
  | 'Post-Trade Review'
  | 'Market Regime'
  | 'Mistake / Lesson'
  | 'Weekly Review';

export interface JournalEntry {
  id: string;
  symbol: string; // NSE symbol or 'MARKET'
  title: string;
  category: JournalCategory;
  bias: 'Bullish' | 'Bearish' | 'Neutral';
  disciplineScore: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  body: string;
  linkedPlanId: string | null;
  linkedPaperTradeId: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

/* ================= PHASE 6: EVENT-DRIVEN HISTORICAL BACKTESTING ================= */

export interface BacktestConfig {
  strategyId: string;
  mode: 'single_stock' | 'universe';
  symbol: string;
  universe: UniverseId;
  initialCapital: number;
  riskPercent: number;
  maxOpenPositions: number;
  maxHoldingBars: number;
  slippagePct: number;
  brokeragePerOrder: number;
  conservativeSameBarSlFirst: boolean;
  walkForwardTrainRatio: number; // e.g., 0.70 (70% In-Sample / 30% Out-of-Sample)
}

export interface BacktestTrade {
  id: string;
  symbol: string;
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  quantity: number;
  holdingBars: number;
  grossPnl: number;
  chargesAndSlippage: number;
  netPnl: number;
  returnPct: number;
  rMultiple: number;
  exitReason: 'Target Reached' | 'Stop-Loss' | 'Max Holding Bars' | 'End of Replay';
  segment: 'In-Sample' | 'Out-of-Sample';
}

export interface BacktestEquityPoint {
  time: number;
  equity: number;
  drawdownPct: number;
}

export interface BacktestSegmentStats {
  label: string;
  trades: number;
  winRatePct: number;
  netPnl: number;
  profitFactor: number;
  avgR: number;
}

export interface BacktestResult {
  id: string;
  ranAtUtc: string;
  strategyName: string;
  strategyVersion: number;
  config: BacktestConfig;
  symbolsTested: number;
  finalEquity: number;
  netReturnPct: number;
  cagrPct: number;
  maxDrawdownPct: number;
  winRatePct: number;
  profitFactor: number;
  expectancyINR: number;
  avgRMultiple: number;
  sharpeRatio: number;
  avgHoldingBars: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  equityCurve: BacktestEquityPoint[];
  trades: BacktestTrade[];
  walkForward: {
    inSample: BacktestSegmentStats;
    outOfSample: BacktestSegmentStats;
  };
  durationMs: number;
}

/* ================= WORKSPACE & CHARTINK DEFAULT SETTINGS ================= */

export type ChartinkSortKey = 'changePct' | 'rsi14' | 'distVwapPct' | 'volRatio' | 'symbol';
export type ScreenerSortKey =
  | 'symbol'
  | 'close'
  | 'changePct'
  | 'rsi'
  | 'rvol'
  | 'score'
  | 'pe'
  | 'roce';

export interface ChartinkDefaults {
  defaultUniverse: ScreenerUniverseKey;
  defaultTimeframe: Timeframe;
  defaultPromptId: string; // '' means first prompt in library
  crossoverLookback: 1 | 3 | 5;
  autoRescanSec: 0 | 30 | 60;
  defaultSortBy: ChartinkSortKey;
  defaultSortAsc: boolean;
  confluenceOnly: boolean;
  hoverPreviewEnabled: boolean;
  targetWatchlistId: string; // '' means first available watchlist
}

export interface ScreenerScannerDefaults {
  screenerUniverse: UniverseId | 'ALL';
  screenerLogic: 'AND' | 'OR';
  screenerSortKey: ScreenerSortKey;
  scannerUniverse: UniverseId;
  defaultWatchlistId: string; // '' means first manual/available watchlist
}

export interface BacktestDefaults {
  mode: 'single_stock' | 'universe';
  universe: UniverseId;
  maxOpenPositions: number;
  maxHoldingBars: number;
  brokeragePerOrder: number;
  conservativeSameBarSlFirst: boolean;
  walkForwardTrainRatio: number;
}

export interface GeneralModuleDefaults {
  startupView: NavViewId;
  defaultSymbol: string;
  plannerTimeframe: Timeframe;
  plannerEntryMethod: string;
  plannerStopLossMethod: string;
  plannerTargetMethod: string;
  seasonalityTarget: string;
  seasonalityStartYear: number;
  seasonalityColorMode: 'classic' | 'heatmap';
  seasonalitySortOrder: 'asc' | 'desc';
}

export interface WorkspaceDefaults {
  chartink: ChartinkDefaults;
  scanner: ScreenerScannerDefaults;
  backtest: BacktestDefaults;
  general: GeneralModuleDefaults;
}

/* ================= NIFTY 50 / 100 / 200 / 500 INDEX CHANGES ================= */

export type TrackedNiftyIndexId = 'NIFTY_50' | 'NIFTY_100' | 'NIFTY_200' | 'NIFTY_500';

export interface IndexConstituentItem {
  symbol: string;
  companyName: string;
  sector: string;
  isin?: string;
}

export interface IndexChangeEvent {
  id: string;
  indexId: TrackedNiftyIndexId;
  symbol: string;
  companyName: string;
  sector: string;
  action: 'ADDED' | 'REMOVED';
  effectiveDate: string; // YYYY-MM-DD
  detectedAtUtc: string;
  source: 'Live NSE Sync' | 'NSE Rebalance' | 'Manual';
  note: string;
}



