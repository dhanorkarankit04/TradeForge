import { OHLCVCandle, Timeframe } from '../types/tradeforge';
import {
  calcATR,
  calcBollingerBands,
  calcEMA,
  calcRollingVWAP,
  calcSMA,
  calcSupertrend,
  detectCandlestickPatterns,
  detectSupportResistance,
} from './indicators';

export type PlaybookSession = 'Session I · Price Action & Gaps' | 'Session II · Indicators';
export type PlaybookStyle = 'Intraday' | 'Swing' | 'Intraday & Swing';
export type MarketConditionTag =
  | 'Strong Trend'
  | 'Trend Pullback'
  | 'Squeeze / Breakout'
  | 'Reversal / Exhaustion'
  | 'Range / S&R';

export type StrategyDirectionSupport = 'Long & Short' | 'Long Primary (Short Mirror)' | 'Short Primary (Long Mirror)';

export type PlaybookStrategyId =
  | 'marubozu-ignition'
  | 'sr-polarity'
  | 'island-reversal'
  | 'breakaway-gap-retest'
  | 'ema-crossover'
  | 'triple-ma'
  | 'vwap-pullback'
  | 'supertrend-power'
  | 'bb-squeeze'
  | 'bb-contra';

export interface PlaybookStrategyDefinition {
  id: PlaybookStrategyId;
  code: string;
  title: string;
  subtitle: string;
  session: PlaybookSession;
  style: PlaybookStyle;
  timeframes: string;
  preferredTimeframes: Timeframe[];
  directionSupport: StrategyDirectionSupport;
  marketCondition: MarketConditionTag;
  bestWhen: string;
  avoidWhen: string;
  indicators: string[];
  corePrinciple: string;
  contextRule: string;
  longRule: string;
  shortRule: string;
  entryRule: string;
  stopLossRule: string;
  targetRule: string;
  sessionFilter?: string;
  checklist: string[];
}

export interface StrategyRuleCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface ComputedTradePlan {
  direction: 'LONG' | 'SHORT';
  entry: number;
  stopLoss: number;
  target1: number;
  target2: number;
  rr1: number;
  rr2: number;
  slNote: string;
  targetNote: string;
}

export type EvaluationStatus = 'TRIGGERED' | 'SETUP_FORMING' | 'WATCH' | 'AVOID';

export interface PlaybookStrategyEvaluation {
  strategy: PlaybookStrategyDefinition;
  status: EvaluationStatus;
  signal: 'LONG' | 'SHORT' | 'NEUTRAL';
  passedCount: number;
  totalCount: number;
  fitScore: number;
  checks: StrategyRuleCheck[];
  tradePlan: ComputedTradePlan | null;
  whyNow: string;
  timeframeWarning?: string;
}

export type DetectedMarketRegime =
  | 'Strong Uptrend'
  | 'Strong Downtrend'
  | 'Pullback in Uptrend'
  | 'Pullback in Downtrend'
  | 'Volatility Squeeze'
  | 'Overextended / Exhaustion'
  | 'Sideways / Choppy Range';

export interface LiveMetricsSnapshot {
  close: number;
  prevClose: number;
  changePct: number;
  ema9: number | null;
  ema20: number | null;
  ema21: number | null;
  sma50: number | null;
  sma200: number | null;
  sma200SlopeUp: boolean | null;
  vwap: number | null;
  supertrend: number | null;
  supertrendDir: 'bullish' | 'bearish' | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  bbBandwidthPct: number | null;
  isBBSqueeze: boolean;
  atr14: number;
  volRatio: number;
  nearestSupport: number | null;
  nearestResistance: number | null;
  recentPatterns: { name: string; direction: 'bullish' | 'bearish' | 'neutral' }[];
  recentGap: { type: 'Gap Up' | 'Gap Down'; pct: number; barsAgo: number; gapLow: number; gapHigh: number } | null;
}

export interface PlaybookLiveAnalysis {
  timeframe: Timeframe;
  regime: DetectedMarketRegime;
  regimeDetail: string;
  overallBias: 'LONG' | 'SHORT' | 'WAIT';
  biasSummary: string;
  metrics: LiveMetricsSnapshot;
  evaluations: PlaybookStrategyEvaluation[];
  triggeredCount: number;
  formingCount: number;
  longCount: number;
  shortCount: number;
}

export const PLAYBOOK_STRATEGIES: PlaybookStrategyDefinition[] = [
  {
    id: 'marubozu-ignition',
    code: 'PA-01',
    title: 'Marubozu "Momentum Ignition"',
    subtitle: 'Full-bodied breakout continuation from tight range',
    session: 'Session I · Price Action & Gaps',
    style: 'Intraday & Swing',
    timeframes: '5m · 15m · 1H · 1D',
    preferredTimeframes: ['5m', '15m', '1H', '1D'],
    directionSupport: 'Long & Short',
    marketCondition: 'Squeeze / Breakout',
    bestWhen: 'Price consolidates in small candles right beneath Resistance (Long) or right above Support (Short), then erupts with volume.',
    avoidWhen: 'Middle of a noisy range with no key S&R break, low volume, or directly into major opposing resistance/support.',
    indicators: ['OHLCV Candlesticks', 'Support & Resistance', 'Volume'],
    corePrinciple: 'A Marubozu has little to no wicks — buyers (green) or sellers (red) controlled the entire bar from open to close.',
    contextRule: 'Tight consolidation with small-bodied candles pressed near Resistance (Long) or Support (Short).',
    longRule: 'Strong Bullish Marubozu breaks and closes decisively ABOVE Resistance with high volume.',
    shortRule: 'Strong Bearish Marubozu breaks and closes decisively BELOW Support with high volume.',
    entryRule: 'Option 1 (Aggressive): At Marubozu close. Option 2 (Conservative): Pullback to 30–50% of the Marubozu body.',
    stopLossRule: 'Long: Below Marubozu midpoint (tight) or candle low. Short: Above midpoint (tight) or candle high.',
    targetRule: 'Projected height of prior consolidation range OR fixed 1:2 / 1:3 R:R.',
    checklist: [
      'Prior tight consolidation near key S&R level',
      'Full-bodied Marubozu candle (wicks <= 5–15% of range)',
      'Clear close outside Support or Resistance',
      'High volume expansion confirming conviction',
      'Clear room to target without immediate opposing major level',
    ],
  },
  {
    id: 'sr-polarity',
    code: 'PA-02',
    title: 'S&R Change in Polarity (Break & Retest)',
    subtitle: 'Old Resistance flips to Support · Old Support flips to Resistance',
    session: 'Session I · Price Action & Gaps',
    style: 'Intraday & Swing',
    timeframes: '15m · 1H · 1D',
    preferredTimeframes: ['15m', '1H', '1D'],
    directionSupport: 'Long & Short',
    marketCondition: 'Range / S&R',
    bestWhen: 'A well-tested S&R zone breaks on strong volume and pulls back for its FIRST retest (highest probability).',
    avoidWhen: 'Weak 1-touch levels, low-volume false breaks, or late 3rd/4th retests where buyers/sellers are already exhausted.',
    indicators: ['Support & Resistance Zones', 'Reversal Candlesticks', 'Volume'],
    corePrinciple: 'Use zones, not exact single-rupee lines. Trapped counterparties exit at breakeven on retest, turning old ceilings into floors.',
    contextRule: 'Strong horizontal level with multiple prior touches breaks cleanly with volume confirmation.',
    longRule: 'Breakout above Resistance → pullback retests broken level as Support → bullish rejection/confirmation candle.',
    shortRule: 'Breakdown below Support → rally retests broken level as Resistance → bearish rejection/confirmation candle.',
    entryRule: 'Enter after bullish (Long) or bearish (Short) confirmation candle holds the flipped zone.',
    stopLossRule: 'Long: Below the flipped Support zone / candle low. Short: Above the flipped Resistance zone / candle high.',
    targetRule: 'Next major horizontal S&R zone or 1:2 / 1:3 R:R.',
    checklist: [
      'Multi-touch horizontal zone (more touches = stronger level)',
      'Volume confirmed the initial breakout or breakdown',
      'Price returns for the FIRST retest of the broken zone',
      'Rejection wick / engulfing / hammer confirms polarity hold',
      'Stop-loss placed cleanly beyond the zone',
    ],
  },
  {
    id: 'island-reversal',
    code: 'PA-03',
    title: 'Island Reversal (Exhaustion Gap)',
    subtitle: 'Exhaustion gap → isolated cluster → opposing breakaway gap',
    session: 'Session I · Price Action & Gaps',
    style: 'Swing',
    timeframes: '1D (Daily Swing)',
    preferredTimeframes: ['1D'],
    directionSupport: 'Short Primary (Long Mirror)',
    marketCondition: 'Reversal / Exhaustion',
    bestWhen: 'Prolonged, overextended uptrend pushes into major resistance with a climax exhaustion gap, stalls 1–5 bars, then gaps down leaving no price overlap.',
    avoidWhen: 'Mid-trend pullbacks, common low-volume gaps inside sideways ranges, or when price overlaps the prior gap.',
    indicators: ['Daily Gaps', 'Key S&R', '50 EMA', 'Evening Star / Doji'],
    corePrinciple: 'Traps late buyers on an isolated "island" above both gaps — forcing rapid liquidation back toward the 50 EMA and major support.',
    contextRule: 'Extended uptrend near key resistance → Exhaustion Gap Up → 1–5 bar stall (Doji / Evening Star strengthens setup).',
    longRule: 'Bullish Mirror: Extended downtrend → Exhaustion Gap Down → 1–5 bar island base → Breakaway Gap Up with no overlap.',
    shortRule: 'Extended uptrend → Exhaustion Gap Up → short island consolidation → Breakaway Gap Down with NO price overlap.',
    entryRule: 'Option 1 (Aggressive): Short on gap-down day close. Option 2 (Conservative): Break below island low.',
    stopLossRule: 'Above the island high (between the two gaps). Pattern is invalid if price re-enters the island.',
    targetRule: 'T1: 50 EMA mean reversion (scale out partial profits). T2: Major Support (trail stop on remainder).',
    checklist: [
      'Extended trend approaching key resistance (or support for mirror)',
      'Initial Exhaustion Gap with climactic volume',
      '1–5 bar isolated cluster (Doji / Evening Star adds conviction)',
      'Opposing Breakaway Gap leaving zero price overlap',
      'SL above island high; T1 at 50 EMA, T2 at Major Support',
    ],
  },
  {
    id: 'breakaway-gap-retest',
    code: 'PA-04',
    title: 'Breakaway Gap + Retest on Daily',
    subtitle: 'Multi-week base gap breakout → low-volume dip into upper half of gap',
    session: 'Session I · Price Action & Gaps',
    style: 'Swing',
    timeframes: '1D (Daily Swing)',
    preferredTimeframes: ['1D'],
    directionSupport: 'Long Primary (Short Mirror)',
    marketCondition: 'Squeeze / Breakout',
    bestWhen: 'Stock erupts out of a multi-week consolidation base with a high-volume Breakaway Gap Up, runs 3–5 days, then cools off on light volume into the upper half of the gap.',
    avoidWhen: 'Common gaps inside a sideways range, heavy distribution volume on the pullback, or full gap fill below gap low.',
    indicators: ['Daily Gaps', 'Multi-Week Base S&R', 'Volume', '10 / 20 MA Trail'],
    corePrinciple: 'Breakaway gaps rarely fill completely; institutional demand defends the upper half of the gap on low-volume pullbacks.',
    contextRule: 'Multi-week base breakout via high-volume Breakaway Gap → 3–5 day rally → quiet low-volume pullback into upper half of gap.',
    longRule: 'Pullback enters upper half of Breakaway Gap on LOWER volume + bullish reversal candle (Hammer, Bullish Engulfing, Morning Star).',
    shortRule: 'Bearish Mirror: High-volume Breakaway Gap Down out of top base → low-volume bounce into lower half of gap + bearish reversal candle.',
    entryRule: 'Buy stop on break of the bullish reversal candle HIGH.',
    stopLossRule: 'Below the gap midpoint (wider) or below the gap/reversal candle low (tighter).',
    targetRule: 'Prior resistance levels; trail remaining profits using 10 MA or 20 MA (exit on close below trailing MA).',
    checklist: [
      'Stock broke out of multi-week base with a Breakaway Gap',
      'Breakout gap day printed HIGH volume (conviction)',
      'Pullback volume is noticeably LOWER than breakout day',
      'Price holds upper half of gap and prints Hammer / Engulfing / Morning Star',
      'Enter above reversal high; trail profits below 10 or 20 MA',
    ],
  },
  {
    id: 'ema-crossover',
    code: 'IN-01',
    title: '"EMA–EMA" Crossover (9 & 21 EMA)',
    subtitle: 'Fast 9 EMA crossing 21 EMA with optional 50 SMA trend filter',
    session: 'Session II · Indicators',
    style: 'Intraday & Swing',
    timeframes: '15m · 1H · 1D',
    preferredTimeframes: ['15m', '1H', '1D'],
    directionSupport: 'Long & Short',
    marketCondition: 'Strong Trend',
    bestWhen: 'Clear directional trends where 9 EMA cleanly crosses 21 EMA in alignment with the 50 SMA trend filter.',
    avoidWhen: 'Choppy, sideways, range-bound markets (EMAs whip back and forth causing false crossover signals).',
    indicators: ['9 EMA (Fast)', '21 EMA (Slow)', '50 SMA (Trend Filter)'],
    corePrinciple: '9 EMA reacts rapidly to momentum shifts while 21 EMA defines short-term swing trend; 50 SMA blocks counter-trend whipsaws.',
    contextRule: 'Trending market structure; avoid flat, intertwined moving averages.',
    longRule: '9 EMA crosses ABOVE 21 EMA. Strongest confirmation when Price is also ABOVE 50 SMA.',
    shortRule: '9 EMA crosses BELOW 21 EMA. Strongest confirmation when Price is also BELOW 50 SMA.',
    entryRule: 'Enter on close of crossover confirmation bar in the direction of the 50 SMA filter.',
    stopLossRule: 'Below recent swing low / 21 EMA (Long) or above recent swing high / 21 EMA (Short).',
    targetRule: 'Exit when 9 EMA crosses back opposite to 21 EMA OR fixed 1:2 / 1:3 R:R target.',
    checklist: [
      'Market is trending (avoid flat sideways chop)',
      '9 EMA crosses above 21 EMA (Long) or below 21 EMA (Short)',
      '50 SMA trend filter confirms direction (Price > 50 SMA for Long, < 50 SMA for Short)',
      'Define exit plan before entry: opposite crossover or fixed 1:2 / 1:3 R:R',
    ],
  },
  {
    id: 'triple-ma',
    code: 'IN-02',
    title: 'Triple Moving Average Filter (20 / 50 / 200)',
    subtitle: 'Stacked trend alignment → pullback entries at 20 EMA or 50 SMA',
    session: 'Session II · Indicators',
    style: 'Swing',
    timeframes: '1H · 1D (Swing)',
    preferredTimeframes: ['1H', '1D'],
    directionSupport: 'Long Primary (Short Mirror)',
    marketCondition: 'Trend Pullback',
    bestWhen: 'Clean sustained trend where all three MAs are fanned out in order (20 EMA > 50 SMA > 200 SMA for Long) and price pulls back calmly to 20 EMA or 50 SMA.',
    avoidWhen: 'Tangled/crossing moving averages, chasing far-extended price away from 20 EMA, or price closing below 50 SMA (Long).',
    indicators: ['20 EMA (Fast)', '50 SMA (Medium)', '200 SMA (Slow)'],
    corePrinciple: '20 EMA pullbacks give frequent, brisk continuations; 50 SMA pullbacks are rarer but produce deeper, higher-reward bounces.',
    contextRule: 'All three MAs stacked and fanning outward: 20 EMA > 50 SMA > 200 SMA (Long) or 20 EMA < 50 SMA < 200 SMA (Short).',
    longRule: '20 EMA > 50 SMA > 200 SMA → wait for pullback to 20 EMA (shallow) or 50 SMA (deeper) + Hammer / Bullish Engulfing / Morning Star.',
    shortRule: 'Bearish Mirror: 20 EMA < 50 SMA < 200 SMA → rally pullback up to 20 EMA or 50 SMA + Shooting Star / Bearish Engulfing.',
    entryRule: 'Enter on break of the confirmation candle high (Long) or low (Short) at the 20 EMA or 50 SMA.',
    stopLossRule: 'Below swing low / below the MA used for entry (add small buffer). Mirror above swing high for Short.',
    targetRule: 'Trail below 20 EMA; exit when 20 EMA crosses 50 SMA, price CLOSES beyond 50 SMA, or fixed R:R target hits.',
    checklist: [
      'Clean MA stack: 20 EMA > 50 SMA > 200 SMA (or reversed for Short)',
      'Do NOT chase extended candles — wait for pullback to 20 EMA or 50 SMA',
      'Decreasing volume during pullback, then bullish/bearish reversal candle at MA',
      'SL below swing low (Long) / above swing high (Short)',
      'Exit on close beyond 50 SMA or 20/50 cross',
    ],
  },
  {
    id: 'vwap-pullback',
    code: 'IN-03',
    title: 'VWAP Trend-Pullback (Intraday)',
    subtitle: 'Institutional fair-value pullback during core intraday session',
    session: 'Session II · Indicators',
    style: 'Intraday',
    timeframes: '3m · 5m (Intraday)',
    preferredTimeframes: ['5m', '15m'],
    directionSupport: 'Long Primary (Short Mirror)',
    marketCondition: 'Trend Pullback',
    bestWhen: 'Price stays consistently above VWAP (Long) or below VWAP (Short) for 3–5+ candles, then pulls back gently to tag VWAP inside 09:30–14:30 IST.',
    avoidWhen: 'First 5–15 minutes after market open (opening noise), final 1 hour before close, or when price chops back and forth across VWAP.',
    indicators: ['Session VWAP', 'Optional 20 EMA', 'Trigger Candles'],
    corePrinciple: 'Above VWAP = buyers paying premium (institutional strength). Below VWAP = trading at discount (institutional supply).',
    contextRule: 'Intraday trend established: 3–5+ consecutive candles holding on one side of VWAP (bonus: 20 EMA aligned on same side).',
    longRule: 'Price above VWAP for 3–5+ bars → low-momentum pullback tagging/slightly dipping VWAP → Hammer, Bullish Engulfing, or strong green closing in top half.',
    shortRule: 'Short Mirror: Price below VWAP for 3–5+ bars → weak bounce tagging VWAP → Shooting Star, Bearish Engulfing, or strong red closing in bottom half.',
    entryRule: 'Break of high of the bullish trigger candle near VWAP (Long) / break of low of bearish trigger candle (Short).',
    stopLossRule: 'Just below pullback swing low / reversal candle low (a few ticks beyond VWAP zone).',
    targetRule: 'T1: Last intraday swing high/low (take partials). T2: Fixed 1:2 or 1:3 R:R.',
    sessionFilter: 'Trade ONLY 15 min after open (09:30 IST) to 1 hr before close (14:30 IST). Avoid first 5–15 min & last hour.',
    checklist: [
      '3m or 5m chart inside active window (09:30 – 14:30 IST)',
      'Price consistently above/below VWAP for 3–5+ candles (not chopping)',
      'Controlled pullback to VWAP with small bodies / rejection wicks',
      'Trigger candle forms at VWAP (Hammer / Engulfing / strong top-half close)',
      'T1 at prior intraday swing; T2 at 1:2 or 1:3 R:R',
    ],
  },
  {
    id: 'supertrend-power',
    code: 'IN-04',
    title: 'Supertrend + 20 EMA "Power Trend"',
    subtitle: 'Supertrend defines control · 20 EMA pinpoints pullback entry',
    session: 'Session II · Indicators',
    style: 'Intraday',
    timeframes: '5m · 15m (Intraday)',
    preferredTimeframes: ['5m', '15m'],
    directionSupport: 'Long Primary (Short Mirror)',
    marketCondition: 'Trend Pullback',
    bestWhen: 'Strong intraday trend where Supertrend (10,3) is GREEN and Price > 20 EMA (only think LONG), or Supertrend RED and Price < 20 EMA (only think SHORT).',
    avoidWhen: 'Price is trapped between Supertrend and 20 EMA with frequent color flips in a sideways range.',
    indicators: ['Supertrend (ATR 10, Mult 3)', '20 EMA'],
    corePrinciple: '"Supertrend tells us who is in control. 20 EMA tells us where to enter." Never counter-trade a green Supertrend above 20 EMA.',
    contextRule: 'Supertrend (10, 3) and 20 EMA agree on direction, forming a clean "Power Zone" pullback pocket between them.',
    longRule: 'Supertrend GREEN (below price) + Price > 20 EMA → pullback into 20 EMA / Supertrend zone → Hammer, Bullish Engulfing, or strong green closing in top 30–40%.',
    shortRule: 'Short Mirror: Supertrend RED (above price) + Price < 20 EMA → bounce into 20 EMA / Supertrend zone → Shooting Star, Bearish Engulfing, or strong red closing in bottom 30–40%.',
    entryRule: 'Buy on break of signal candle HIGH (Long) / Sell on break of signal candle LOW (Short).',
    stopLossRule: 'Below low of signal candle (Long) / Above high of signal candle (Short). If broken, setup is invalid.',
    targetRule: 'T1: Recent swing high/low (book partials). T2: 1:2 or 1:3 R:R (or trail with Supertrend).',
    checklist: [
      'Supertrend (10, 3) GREEN & Price > 20 EMA for Long (RED & < 20 EMA for Short)',
      'Wait for pullback into the 20 EMA / Supertrend Power Zone',
      'Signal candle appears: Hammer, Engulfing, or strong close in top/bottom 30–40%',
      'Enter on break of signal candle extreme; SL at opposite end of signal candle',
      'T1 at recent swing extreme; T2 at 1:2 or 1:3 R:R',
    ],
  },
  {
    id: 'bb-squeeze',
    code: 'IN-05',
    title: 'Bollinger Band "Squeeze Breakout"',
    subtitle: 'Volatility contraction (pinched bands) → expansion breakout',
    session: 'Session II · Indicators',
    style: 'Intraday & Swing',
    timeframes: '15m · 30m (Intraday) · 1D (Swing)',
    preferredTimeframes: ['15m', '1H', '1D'],
    directionSupport: 'Long & Short',
    marketCondition: 'Squeeze / Breakout',
    bestWhen: 'Upper and lower Bollinger Bands (20, 2) pinch tightly with small overlapping sideways candles, followed by a large-body expansion close outside the band.',
    avoidWhen: 'Bands are already wide/expanded (late entry) or breakout candle has a tiny body / weak wick-heavy close.',
    indicators: ['Bollinger Bands (20 SMA, 2 Std Dev)'],
    corePrinciple: 'Low volatility (squeeze) always precedes high volatility (expansion). Wait for the breakout candle first — then enter on follow-through.',
    contextRule: 'Pinched BB bandwidth narrower than recent 20-bar history with small overlapping sideways candles.',
    longRule: 'Large-body bullish candle closes decisively ABOVE the Upper Bollinger Band.',
    shortRule: 'Large-body bearish candle closes decisively BELOW the Lower Bollinger Band.',
    entryRule: 'Enter on the NEXT candle when price trades above the breakout candle HIGH (Long) or below its LOW (Short).',
    stopLossRule: 'Mechanical SL: Below Middle Band (20 SMA) for Long / Above Middle Band (20 SMA) for Short.',
    targetRule: '1:1.5 or 1:2 Risk–Reward measured cleanly from Entry to Middle Band SL.',
    checklist: [
      'Upper & Lower Bollinger Bands (20, 2) visibly pinched (low bandwidth)',
      'Small overlapping sideways candles during contraction',
      'Large-body breakout candle closes decisively outside Upper (Long) or Lower (Short) band',
      'Wait for NEXT candle to break breakout candle high/low',
      'Mechanical SL at Middle Band (20 SMA); Target 1:1.5 or 1:2 R:R',
    ],
  },
  {
    id: 'bb-contra',
    code: 'IN-06',
    title: 'Bollinger Band "Contra" Mean Reversion',
    subtitle: 'Buy oversold Lower Band dips strictly inside a rising 200 SMA uptrend',
    session: 'Session II · Indicators',
    style: 'Intraday & Swing',
    timeframes: '5m · 15m (Intraday) · 1D (Swing)',
    preferredTimeframes: ['5m', '15m', '1D'],
    directionSupport: 'Long Primary (Short Mirror)',
    marketCondition: 'Reversal / Exhaustion',
    bestWhen: 'Strong structural uptrend (Price > 200 SMA AND 200 SMA visibly sloping UP) pulls back sharply to touch/pierce the Lower Bollinger Band and prints a reversal candle.',
    avoidWhen: 'Price is below 200 SMA or 200 SMA is flat/falling (catching a falling knife in a downtrend).',
    indicators: ['Bollinger Bands (20, 2)', '200 SMA Trend Filter'],
    corePrinciple: 'In a rising 200 SMA uptrend, lower-band extremes represent temporary oversold dips that mean-revert toward the 20 SMA and Upper Band.',
    contextRule: 'STRICT Trend Filter: Price > 200 SMA AND 200 SMA sloping UP (for Long). Reverse (< 200 SMA & sloping down) for Short mirror.',
    longRule: 'Price pulls back from highs to touch/pierce Lower Band + reversal candle (long lower wick, Doji/Spinning Top, Hammer, or Bullish Engulfing).',
    shortRule: 'Short Mirror: Price < 200 SMA & sloping down → rally touches/pierces Upper Band + bearish rejection candle (Shooting Star / Doji / Bearish Engulfing).',
    entryRule: 'Enter ABOVE the high of the reversal candle on the next bar (Long) / BELOW the low of reversal candle (Short).',
    stopLossRule: 'Below the low of the reversal candle (Long) / Above the high of the reversal candle (Short).',
    targetRule: 'T1: Middle Band (20 SMA — mean reversion complete). T2: Upper Bollinger Band (Long) / Lower Band (Short).',
    checklist: [
      'Price > 200 SMA AND 200 SMA is visibly sloping UP (strict filter)',
      'Pullback touches or pierces Lower Bollinger Band (20, 2)',
      'Reversal candle forms at band (long lower wick / Doji / Hammer / Engulfing)',
      'Enter on NEXT bar breaking reversal candle high; SL below reversal low',
      'Target T1 Middle Band (20 SMA), T2 Upper Band',
    ],
  },
];

export interface MarketDecisionRow {
  marketCondition: MarketConditionTag;
  whatYouSee: string;
  useForLong: { id: PlaybookStrategyId; title: string }[];
  useForShort: { id: PlaybookStrategyId; title: string }[];
  avoidUsing: string;
  timeframeHint: string;
}

export const DECISION_MATRIX_ROWS: MarketDecisionRow[] = [
  {
    marketCondition: 'Strong Trend',
    whatYouSee: 'Higher Highs / Higher Lows (or LH/LL), MAs separated and sloping cleanly, Supertrend steady one color.',
    useForLong: [
      { id: 'ema-crossover', title: '9/21 EMA Crossover (> 50 SMA)' },
      { id: 'supertrend-power', title: 'Supertrend + 20 EMA Power Trend' },
    ],
    useForShort: [
      { id: 'ema-crossover', title: '9/21 EMA Cross Down (< 50 SMA)' },
      { id: 'supertrend-power', title: 'Supertrend RED + 20 EMA Short' },
    ],
    avoidUsing: 'Counter-trend reversal fading against a green/red Supertrend.',
    timeframeHint: '5m · 15m · 1H · 1D',
  },
  {
    marketCondition: 'Trend Pullback',
    whatYouSee: 'Established trend pausing on light volume back toward 20 EMA, 50 SMA, VWAP, or Lower BB while major trend stays intact.',
    useForLong: [
      { id: 'triple-ma', title: 'Triple MA (20/50/200) Pullback' },
      { id: 'vwap-pullback', title: 'VWAP Trend-Pullback (Intraday)' },
      { id: 'supertrend-power', title: 'Supertrend + 20 EMA Power Zone' },
      { id: 'bb-contra', title: 'BB Contra Dip (> 200 SMA)' },
    ],
    useForShort: [
      { id: 'triple-ma', title: 'Triple MA Bearish Rally to 20/50' },
      { id: 'vwap-pullback', title: 'VWAP Bearish Rejection (Intraday)' },
      { id: 'supertrend-power', title: 'Supertrend RED Bounce to 20 EMA' },
    ],
    avoidUsing: 'BB Squeeze Breakout (bands are already expanded in a trend).',
    timeframeHint: '3m/5m (VWAP) · 5m/15m (ST) · 1D (Triple MA)',
  },
  {
    marketCondition: 'Squeeze / Breakout',
    whatYouSee: 'Tight sideways candles, pinched Bollinger Bands, multi-week consolidation base near Support/Resistance.',
    useForLong: [
      { id: 'bb-squeeze', title: 'Bollinger Band Squeeze Breakout' },
      { id: 'marubozu-ignition', title: 'Bullish Marubozu Momentum Ignition' },
      { id: 'breakaway-gap-retest', title: 'Breakaway Gap + Retest (Daily)' },
    ],
    useForShort: [
      { id: 'bb-squeeze', title: 'BB Squeeze Breakdown (< Lower Band)' },
      { id: 'marubozu-ignition', title: 'Bearish Marubozu Breakdown' },
    ],
    avoidUsing: '9/21 EMA Crossover & VWAP Pullback (they whipsaw during tight sideways squeezes).',
    timeframeHint: '15m · 30m · 1D',
  },
  {
    marketCondition: 'Range / S&R',
    whatYouSee: 'Price bouncing inside Parallel Channel or breaking a multi-touch Support/Resistance zone and coming back to test it.',
    useForLong: [
      { id: 'sr-polarity', title: 'Resistance → Support Polarity Retest' },
      { id: 'marubozu-ignition', title: 'Marubozu Range Breakout' },
    ],
    useForShort: [
      { id: 'sr-polarity', title: 'Support → Resistance Polarity Retest' },
      { id: 'marubozu-ignition', title: 'Marubozu Range Breakdown' },
    ],
    avoidUsing: 'EMA Crossover & Triple MA Filter (moving averages flatten and tangle in ranges).',
    timeframeHint: '15m · 1H · 1D',
  },
  {
    marketCondition: 'Reversal / Exhaustion',
    whatYouSee: 'Overextended rally into major resistance with climax gap/volume, or sharp oversold washout to Lower BB inside rising 200 SMA.',
    useForLong: [
      { id: 'bb-contra', title: 'BB Contra Mean Reversion (> 200 SMA)' },
      { id: 'island-reversal', title: 'Bullish Island Reversal (Exhaustion Gap Down)' },
    ],
    useForShort: [
      { id: 'island-reversal', title: 'Bearish Island Reversal (Exhaustion Gap Up)' },
      { id: 'bb-contra', title: 'BB Contra Short (< Falling 200 SMA)' },
    ],
    avoidUsing: 'Chasing Marubozu breakouts late into major overhead resistance.',
    timeframeHint: '1D (Island) · 5m/15m/1D (BB Contra)',
  },
];

export interface CandlestickRefItem {
  name: string;
  group: 'Single Candle' | 'Double Candle' | 'Three Candle';
  bias: 'Bullish' | 'Bearish' | 'Neutral / Indecision' | 'Both';
  whereItWorks: string;
  structure: string;
  psychology: string;
}

export const CANDLESTICK_REFERENCE: CandlestickRefItem[] = [
  {
    name: 'Bullish / Bearish Marubozu',
    group: 'Single Candle',
    bias: 'Both',
    whereItWorks: 'Breakout above Resistance (Bullish) or below Support (Bearish)',
    structure: 'Full real body with little to no upper or lower shadows (Open = Low / Close = High for bullish).',
    psychology: 'Total one-sided conviction from open to close; fuels "Momentum Ignition" setups.',
  },
  {
    name: 'Doji (Standard, Long-Legged, Dragonfly, Gravestone, 4-Price)',
    group: 'Single Candle',
    bias: 'Neutral / Indecision',
    whereItWorks: 'At key S&R, Lower/Upper Bollinger Band, or inside an Island top',
    structure: 'Open and Close are virtually identical (tiny/flat body). Dragonfly = bullish tail; Gravestone = bearish upper wick.',
    psychology: 'Equilibrium / pause between buyers and sellers — always wait for the next confirmation bar.',
  },
  {
    name: 'Hammer',
    group: 'Single Candle',
    bias: 'Bullish',
    whereItWorks: 'After a downtrend or pullback to Support / 20 EMA / VWAP / Lower BB',
    structure: 'Small body near top of range with long lower wick (>= 2× body) and minimal upper shadow.',
    psychology: 'Sellers drove price down intraday, but buyers stepped in aggressively and closed near the high.',
  },
  {
    name: 'Hanging Man',
    group: 'Single Candle',
    bias: 'Bearish',
    whereItWorks: 'After a prolonged uptrend near overhead Resistance',
    structure: 'Same shape as Hammer (small upper body, long lower shadow), but occurs at the top of an uptrend.',
    psychology: 'Warning that heavy intraday selling appeared; requires bearish follow-through next bar.',
  },
  {
    name: 'Inverted Hammer',
    group: 'Single Candle',
    bias: 'Bullish',
    whereItWorks: 'After a downtrend near Support',
    structure: 'Small body near bottom of range with long upper wick and minimal lower shadow.',
    psychology: 'Buyers tested higher levels after a decline; confirms reversal when next bar breaks higher.',
  },
  {
    name: 'Shooting Star',
    group: 'Single Candle',
    bias: 'Bearish',
    whereItWorks: 'After an uptrend near Resistance or Upper BB',
    structure: 'Small body near the lower end of the range with a long upper shadow rejecting highs.',
    psychology: 'Buyers failed to hold intraday highs and sellers slammed price back down near the open.',
  },
  {
    name: 'Bullish / Bearish Engulfing',
    group: 'Double Candle',
    bias: 'Both',
    whereItWorks: 'Key Support/Resistance, VWAP pullback, 20 EMA Power Zone, BB Contra',
    structure: 'Second candle body completely engulfs the prior opposite candle body.',
    psychology: 'Sharp shift in control — high-conviction trigger candle across nearly all playbook strategies.',
  },
  {
    name: 'Bullish / Bearish Harami',
    group: 'Double Candle',
    bias: 'Both',
    whereItWorks: 'After an extended swing leg near key levels',
    structure: 'Small second candle body contained completely inside the prior large opposing candle body.',
    psychology: 'Sudden loss of momentum in the prior direction; signals pause or pending reversal.',
  },
  {
    name: 'Morning Star / Evening Star',
    group: 'Three Candle',
    bias: 'Both',
    whereItWorks: 'Breakaway Gap Retest, Triple MA Pullback (Morning) · Island Reversal top (Evening)',
    structure: 'Strong Bar 1 → small indecision Bar 2 → strong opposite Bar 3 closing past Bar 1 midpoint.',
    psychology: 'Complete three-step transition from trend exhaustion → hesitation → confirmed reversal.',
  },
];

export interface GapRefItem {
  type: string;
  whereItAppears: string;
  volumeProfile: string;
  fillBehavior: string;
  tradeAction: string;
}

export const GAP_REFERENCE: GapRefItem[] = [
  {
    type: 'Common Gap',
    whereItAppears: 'Inside a sideways trading range / consolidation.',
    volumeProfile: 'Low volume; routine supply/demand noise.',
    fillBehavior: 'Fills quickly as price drifts back inside the range.',
    tradeAction: 'Ignore — low significance; do not chase as a trend breakout.',
  },
  {
    type: 'Breakaway Gap',
    whereItAppears: 'At the end of a multi-week base, rectangle, triangle, or H&S pattern.',
    volumeProfile: 'High volume confirming strong institutional conviction.',
    fillBehavior: 'Rarely fills quickly; gap zone acts as strong future Support/Resistance.',
    tradeAction: 'Trade in gap direction — wait for low-volume pullback into upper half of gap (Breakaway Gap + Retest).',
  },
  {
    type: 'Runaway / Continuation Gap',
    whereItAppears: 'Middle of an already strong, established uptrend or downtrend.',
    volumeProfile: 'Elevated volume driven by fresh trend enthusiasm.',
    fillBehavior: 'Usually stays open while trend continues.',
    tradeAction: 'Confirms trend strength; opportunity for trend-followers to hold or pyramid/add.',
  },
  {
    type: 'Exhaustion Gap',
    whereItAppears: 'Final stage of a prolonged, overextended trend near key S&R.',
    volumeProfile: 'Extreme climax volume initially, then volume drops off sharply.',
    fillBehavior: 'Fills quickly or reverses via opposing gap (Island Reversal).',
    tradeAction: 'Do NOT chase. Lock profits or prepare for Bearish/Bullish Island Reversal setup.',
  },
];

export const SMA_VS_EMA_ROWS = [
  {
    aspect: 'Weighting of Prices',
    sma: 'All past prices in the period have equal weight.',
    ema: 'Recent prices carry exponentially higher weight.',
  },
  {
    aspect: 'Reaction Speed',
    sma: 'Slower to react to fresh price changes.',
    ema: 'Faster to react to sudden momentum shifts.',
  },
  {
    aspect: 'Best Use-Case',
    sma: 'Smoothing noise & defining broad trend (50 SMA, 200 SMA, BB 20 SMA).',
    ema: 'Timely entries, pullback triggers & fast crossovers (9 EMA, 20 EMA, 21 EMA).',
  },
  {
    aspect: 'Whipsaws vs Lag',
    sma: 'Fewer whipsaws, but more lag at turns.',
    ema: 'Earlier entries & exits, but more whipsaws in sideways chop.',
  },
];

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function makePlan(
  direction: 'LONG' | 'SHORT',
  entry: number,
  stopLoss: number,
  target1: number,
  target2: number,
  slNote: string,
  targetNote: string
): ComputedTradePlan {
  const safeEntry = round2(entry);
  let safeSl = round2(stopLoss);
  if (direction === 'LONG' && safeSl >= safeEntry) {
    safeSl = round2(safeEntry * 0.985);
  } else if (direction === 'SHORT' && safeSl <= safeEntry) {
    safeSl = round2(safeEntry * 1.015);
  }
  const risk = Math.max(0.05, Math.abs(safeEntry - safeSl));

  let safeT1 = round2(target1);
  let safeT2 = round2(target2);
  if (direction === 'LONG') {
    if (safeT1 <= safeEntry + risk * 0.5) safeT1 = round2(safeEntry + risk * 1.5);
    if (safeT2 <= safeT1) safeT2 = round2(safeEntry + risk * 2.5);
  } else {
    if (safeT1 >= safeEntry - risk * 0.5) safeT1 = round2(safeEntry - risk * 1.5);
    if (safeT2 >= safeT1) safeT2 = round2(safeEntry - risk * 2.5);
  }

  const rr1 = round2(Math.abs(safeT1 - safeEntry) / risk);
  const rr2 = round2(Math.abs(safeT2 - safeEntry) / risk);

  return {
    direction,
    entry: safeEntry,
    stopLoss: safeSl,
    target1: safeT1,
    target2: safeT2,
    rr1,
    rr2,
    slNote,
    targetNote,
  };
}

function isStrongBullCandle(c: OHLCVCandle): boolean {
  const range = c.high - c.low;
  if (range <= 0 || c.close <= c.open) return false;
  const closePos = (c.close - c.low) / range;
  return closePos >= 0.65 && (c.close - c.open) / range >= 0.45;
}

function isStrongBearCandle(c: OHLCVCandle): boolean {
  const range = c.high - c.low;
  if (range <= 0 || c.close >= c.open) return false;
  const closePos = (c.high - c.close) / range;
  return closePos >= 0.65 && (c.open - c.close) / range >= 0.45;
}

function isMarubozuLike(c: OHLCVCandle): 'bullish' | 'bearish' | null {
  const range = c.high - c.low;
  if (range <= 0) return null;
  const body = Math.abs(c.close - c.open);
  const upperWick = c.high - Math.max(c.open, c.close);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  if (body / range >= 0.78 && upperWick / range <= 0.14 && lowerWick / range <= 0.14) {
    return c.close > c.open ? 'bullish' : 'bearish';
  }
  return null;
}

function hasLowerWickRejection(c: OHLCVCandle): boolean {
  const range = c.high - c.low;
  if (range <= 0) return false;
  const lowerWick = Math.min(c.open, c.close) - c.low;
  return lowerWick / range >= 0.42;
}

function hasUpperWickRejection(c: OHLCVCandle): boolean {
  const range = c.high - c.low;
  if (range <= 0) return false;
  const upperWick = c.high - Math.max(c.open, c.close);
  return upperWick / range >= 0.42;
}

export function evaluatePlaybookOnCandles(
  candles: OHLCVCandle[],
  timeframe: Timeframe
): PlaybookLiveAnalysis | null {
  if (!candles || candles.length < 25) return null;

  const n = candles.length;
  const last = candles[n - 1];
  const prev = candles[n - 2];
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const ema9Arr = calcEMA(closes, 9);
  const ema20Arr = calcEMA(closes, 20);
  const ema21Arr = calcEMA(closes, 21);
  const sma50Arr = calcSMA(closes, 50);
  const sma200Arr = calcSMA(closes, 200);
  const volSma20Arr = calcSMA(volumes, 20);
  const atrArr = calcATR(candles, 14);
  const bb = calcBollingerBands(closes, 20, 2);
  const st = calcSupertrend(candles, 10, 3);
  const vwapArr = calcRollingVWAP(candles, timeframe === '1D' ? 20 : 24);

  const ema9 = ema9Arr[n - 1];
  const ema20 = ema20Arr[n - 1];
  const ema21 = ema21Arr[n - 1];
  const sma50 = sma50Arr[n - 1];
  const sma200 = sma200Arr[n - 1];
  const prevSma200 = n >= 12 ? sma200Arr[n - 11] : null;
  const sma200SlopeUp =
    sma200 !== null && prevSma200 !== null ? sma200 > prevSma200 : null;

  const vwap = vwapArr[n - 1];
  const supertrend = st.supertrend[n - 1];
  const supertrendDir = st.supertrendDir[n - 1];
  const bbUpper = bb.upper[n - 1];
  const bbMiddle = bb.middle[n - 1];
  const bbLower = bb.lower[n - 1];
  const atr14 = atrArr[n - 1] ?? Math.max(last.high - last.low, last.close * 0.012);

  const avgVol20 = volSma20Arr[n - 1] ?? last.volume;
  const volRatio = avgVol20 > 0 ? round2(last.volume / avgVol20) : 1;

  // Bollinger bandwidth & squeeze comparison vs recent 20 bars
  const bandwidths: number[] = [];
  for (let i = Math.max(0, n - 25); i < n; i++) {
    const u = bb.upper[i];
    const l = bb.lower[i];
    const m = bb.middle[i];
    if (u !== null && l !== null && m !== null && m > 0) {
      bandwidths.push(((u - l) / m) * 100);
    }
  }
  const bbBandwidthPct = bandwidths.length > 0 ? round2(bandwidths[bandwidths.length - 1]) : null;
  const avgBandwidth20 =
    bandwidths.length > 3
      ? bandwidths.slice(0, -1).reduce((a, b) => a + b, 0) / (bandwidths.length - 1)
      : bbBandwidthPct ?? 8;
  const minPrevBandwidth =
    bandwidths.length > 3 ? Math.min(...bandwidths.slice(0, -1)) : bbBandwidthPct ?? 8;
  const isBBSqueeze =
    bbBandwidthPct !== null &&
    (bbBandwidthPct <= avgBandwidth20 * 0.84 ||
      bbBandwidthPct <= minPrevBandwidth * 1.12 ||
      bbBandwidthPct <= 5.8);

  const { supports, resistances, swingLow, swingHigh } = detectSupportResistance(candles, atr14);
  const nearestSupport = supports[0]?.price ?? swingLow;
  const nearestResistance = resistances[0]?.price ?? swingHigh;

  const allPatterns = detectCandlestickPatterns(candles.slice(-30), volSma20Arr.slice(-30), supports, resistances);
  const recentBarTimes = new Set(candles.slice(-3).map((c) => c.time));
  const recentPatterns = allPatterns
    .filter((p) => recentBarTimes.has(p.time))
    .map((p) => ({ name: p.name, direction: p.direction }));

  const hasBullReversalCandle =
    recentPatterns.some(
      (p) =>
        p.direction === 'bullish' &&
        (p.name.includes('Hammer') || p.name.includes('Engulfing') || p.name.includes('Morning'))
    ) ||
    isStrongBullCandle(last) ||
    hasLowerWickRejection(last);

  const hasBearReversalCandle =
    recentPatterns.some(
      (p) =>
        p.direction === 'bearish' &&
        (p.name.includes('Shooting') ||
          p.name.includes('Hanging') ||
          p.name.includes('Engulfing') ||
          p.name.includes('Evening'))
    ) ||
    isStrongBearCandle(last) ||
    hasUpperWickRejection(last);

  // Detect recent gap in last 10 bars
  let recentGap: LiveMetricsSnapshot['recentGap'] = null;
  for (let i = n - 1; i >= Math.max(1, n - 10); i--) {
    const c = candles[i];
    const p = candles[i - 1];
    if (c.low > p.high * 1.003) {
      recentGap = {
        type: 'Gap Up',
        pct: round2(((c.low - p.high) / p.high) * 100),
        barsAgo: n - 1 - i,
        gapLow: p.high,
        gapHigh: c.low,
      };
      break;
    }
    if (c.high < p.low * 0.997) {
      recentGap = {
        type: 'Gap Down',
        pct: round2(((p.low - c.high) / p.low) * 100),
        barsAgo: n - 1 - i,
        gapLow: c.high,
        gapHigh: p.low,
      };
      break;
    }
  }

  // Market Regime Detection
  const tripleBull =
    ema20 !== null && sma50 !== null && sma200 !== null && ema20 > sma50 && sma50 > sma200;
  const tripleBear =
    ema20 !== null && sma50 !== null && sma200 !== null && ema20 < sma50 && sma50 < sma200;
  const bullTrendBias =
    tripleBull ||
    (supertrendDir === 'bullish' && ema20 !== null && last.close >= ema20 * 0.99);
  const bearTrendBias =
    tripleBear ||
    (supertrendDir === 'bearish' && ema20 !== null && last.close <= ema20 * 1.01);

  const nearEma20 = ema20 !== null && Math.abs(last.close - ema20) <= atr14 * 1.1;
  const nearSma50 = sma50 !== null && Math.abs(last.close - sma50) <= atr14 * 1.2;
  const nearLowerBB = bbLower !== null && last.low <= bbLower * 1.008;
  const nearUpperBB = bbUpper !== null && last.high >= bbUpper * 0.992;

  const distAboveSma50Pct = sma50 ? ((last.close - sma50) / sma50) * 100 : 0;

  let regime: DetectedMarketRegime = 'Sideways / Choppy Range';
  let regimeDetail = 'Price and moving averages are overlapping without a dominant directional trend.';

  if (isBBSqueeze) {
    regime = 'Volatility Squeeze';
    regimeDetail = `Bollinger bandwidth compressed to ${bbBandwidthPct?.toFixed(1)}% (narrower than recent average ${avgBandwidth20.toFixed(1)}%). Prepare for breakout expansion rather than EMA crossover entries.`;
  } else if (distAboveSma50Pct >= 10 && nearUpperBB) {
    regime = 'Overextended / Exhaustion';
    regimeDetail = `Price is stretched +${distAboveSma50Pct.toFixed(1)}% above 50 SMA near the Upper Bollinger Band — watch for exhaustion gaps, reversal candles, or wait for a pullback.`;
  } else if (distAboveSma50Pct <= -10 && nearLowerBB) {
    regime = 'Overextended / Exhaustion';
    regimeDetail = `Price is stretched ${distAboveSma50Pct.toFixed(1)}% below 50 SMA at the Lower Bollinger Band — avoid late short chasing; watch for mean-reversion or base formation.`;
  } else if (bullTrendBias && (nearEma20 || nearSma50 || nearLowerBB)) {
    regime = 'Pullback in Uptrend';
    regimeDetail = 'Primary trend is bullish while price is pulling back into dynamic support (20 EMA / 50 SMA / VWAP / Lower BB). High-reward zone for Long pullback setups.';
  } else if (bearTrendBias && (nearEma20 || nearSma50 || nearUpperBB)) {
    regime = 'Pullback in Downtrend';
    regimeDetail = 'Primary trend is bearish while price bounces into dynamic resistance (20 EMA / 50 SMA / VWAP). High-reward zone for Short rejection setups.';
  } else if (bullTrendBias) {
    regime = 'Strong Uptrend';
    regimeDetail = 'Bullish trend alignment across Supertrend and Moving Averages. Favor Long trend-following & breakout setups; avoid counter-trend shorts.';
  } else if (bearTrendBias) {
    regime = 'Strong Downtrend';
    regimeDetail = 'Bearish trend alignment across Supertrend and Moving Averages. Favor Short breakdown & rally-rejection setups; avoid catching falling knives.';
  }

  const changePct = prev.close > 0 ? round2(((last.close - prev.close) / prev.close) * 100) : 0;

  const metrics: LiveMetricsSnapshot = {
    close: round2(last.close),
    prevClose: round2(prev.close),
    changePct,
    ema9,
    ema20,
    ema21,
    sma50,
    sma200,
    sma200SlopeUp,
    vwap,
    supertrend,
    supertrendDir,
    bbUpper,
    bbMiddle,
    bbLower,
    bbBandwidthPct,
    isBBSqueeze,
    atr14: round2(atr14),
    volRatio,
    nearestSupport,
    nearestResistance,
    recentPatterns,
    recentGap,
  };

  const stratMap = new Map(PLAYBOOK_STRATEGIES.map((s) => [s.id, s]));
  const evaluations: PlaybookStrategyEvaluation[] = [];

  // Helper for timeframe note
  const tfWarning = (s: PlaybookStrategyDefinition): string | undefined => {
    if (!s.preferredTimeframes.includes(timeframe)) {
      return `PDF recommends ${s.timeframes} (currently viewing ${timeframe})`;
    }
    return undefined;
  };

  // ------------------------------------------------------------------
  // 1. Marubozu "Momentum Ignition"
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('marubozu-ignition')!;
    const prev8 = candles.slice(Math.max(0, n - 9), n - 1);
    const prev8High = Math.max(...prev8.map((c) => c.high));
    const prev8Low = Math.min(...prev8.map((c) => c.low));
    const priorRangePct = prev8Low > 0 ? ((prev8High - prev8Low) / prev8Low) * 100 : 10;
    const tightBase = priorRangePct <= Math.max(4.5, (atr14 / last.close) * 420);
    const maruDir = isMarubozuLike(last);
    const brokeUp = last.close > prev8High;
    const brokeDown = last.close < prev8Low;
    const highVol = volRatio >= 1.25;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' =
      maruDir === 'bullish' || brokeUp ? 'LONG' : maruDir === 'bearish' || brokeDown ? 'SHORT' : 'NEUTRAL';

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Tight prior consolidation range',
        passed: tightBase,
        detail: `Prior 8-bar range ${priorRangePct.toFixed(1)}% (₹${round2(prev8Low)}–₹${round2(prev8High)})`,
      },
      {
        label: 'Marubozu full-body candle',
        passed: maruDir !== null,
        detail: maruDir ? `${maruDir === 'bullish' ? 'Bullish' : 'Bearish'} Marubozu body` : 'Current bar has significant wicks or small body',
      },
      {
        label: 'Clear break of S&R range extreme',
        passed: brokeUp || brokeDown,
        detail: brokeUp
          ? `Closed above ₹${round2(prev8High)}`
          : brokeDown
          ? `Closed below ₹${round2(prev8Low)}`
          : `Still inside ₹${round2(prev8Low)}–₹${round2(prev8High)}`,
      },
      {
        label: 'Volume expansion (>= 1.25x avg)',
        passed: highVol,
        detail: `Current volume is ${volRatio.toFixed(2)}x 20-bar avg`,
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const triggered = maruDir !== null && ((maruDir === 'bullish' && brokeUp) || (maruDir === 'bearish' && brokeDown));
    const status: EvaluationStatus = triggered
      ? 'TRIGGERED'
      : tightBase && (brokeUp || brokeDown || maruDir !== null)
      ? 'SETUP_FORMING'
      : tightBase
      ? 'WATCH'
      : 'AVOID';

    const rangeHeight = Math.max(atr14 * 1.5, prev8High - prev8Low);
    const midBar = (last.open + last.close) / 2;
    const tradePlan =
      signal === 'LONG'
        ? makePlan('LONG', last.close, Math.min(midBar, last.low), last.close + rangeHeight, last.close + rangeHeight * 1.4, 'Below Marubozu midpoint / low', 'Prior range projection / 1:2–1:3 R:R')
        : signal === 'SHORT'
        ? makePlan('SHORT', last.close, Math.max(midBar, last.high), last.close - rangeHeight, last.close - rangeHeight * 1.4, 'Above Marubozu midpoint / high', 'Prior range projection / 1:2–1:3 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal: status === 'AVOID' ? 'NEUTRAL' : signal,
      passedCount,
      totalCount: checks.length,
      fitScore: triggered ? 95 : status === 'SETUP_FORMING' ? 74 : status === 'WATCH' ? 52 : 20,
      checks,
      tradePlan,
      whyNow: triggered
        ? `${maruDir === 'bullish' ? 'Bullish' : 'Bearish'} Marubozu broke ${brokeUp ? 'above resistance' : 'below support'} — enter at close or 30–50% pullback.`
        : tightBase
        ? `Coiling tightly between ₹${round2(prev8Low)} and ₹${round2(prev8High)} — wait for a full-bodied Marubozu breakout bar.`
        : 'No tight pre-breakout consolidation or Marubozu ignition bar on the latest candle.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 2. S&R Change in Polarity (Breakout/Breakdown & Retest)
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('sr-polarity')!;
    const nearSupPct = nearestSupport ? Math.abs(last.low - nearestSupport) / last.close : 1;
    const nearResPct = nearestResistance ? Math.abs(last.high - nearestResistance) / last.close : 1;
    const retestingSup = nearestSupport !== null && nearSupPct <= 0.015 && last.close >= nearestSupport * 0.995;
    const retestingRes = nearestResistance !== null && nearResPct <= 0.015 && last.close <= nearestResistance * 1.005;

    // Check if support acted as prior resistance (or resistance acted as prior support) in bars -45..-8
    const earlier = candles.slice(Math.max(0, n - 50), Math.max(0, n - 6));
    const supWasRes =
      nearestSupport !== null &&
      earlier.some((c) => c.high <= nearestSupport * 1.01 && c.high >= nearestSupport * 0.985 && c.close < nearestSupport);
    const resWasSup =
      nearestResistance !== null &&
      earlier.some((c) => c.low >= nearestResistance * 0.99 && c.low <= nearestResistance * 1.015 && c.close > nearestResistance);

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' =
      retestingSup ? 'LONG' : retestingRes ? 'SHORT' : bullTrendBias ? 'LONG' : bearTrendBias ? 'SHORT' : 'NEUTRAL';

    const levelActive = retestingSup || retestingRes;
    const polarityConfirmed = (retestingSup && supWasRes) || (retestingRes && resWasSup);
    const candleConf = (retestingSup && hasBullReversalCandle) || (retestingRes && hasBearReversalCandle);

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Price at key S&R zone (<= 1.5%)',
        passed: levelActive,
        detail: retestingSup
          ? `Testing Support zone near ₹${nearestSupport}`
          : retestingRes
          ? `Testing Resistance zone near ₹${nearestResistance}`
          : `Support ₹${nearestSupport ?? '—'} · Resistance ₹${nearestResistance ?? '—'}`,
      },
      {
        label: 'Prior Change in Polarity (R→S or S→R)',
        passed: polarityConfirmed,
        detail: polarityConfirmed
          ? retestingSup
            ? 'Old Resistance flipped into Support'
            : 'Old Support flipped into Resistance'
          : 'Waiting for clean polarity flip retest',
      },
      {
        label: 'Confirmation candle at zone',
        passed: candleConf,
        detail: candleConf ? 'Rejection / reversal candle confirmed at zone' : 'Wait for bullish/bearish hold candle at zone',
      },
      {
        label: 'Volume supporting move',
        passed: volRatio >= 1.1,
        detail: `Volume ratio ${volRatio.toFixed(2)}x`,
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      levelActive && candleConf && (polarityConfirmed || passedCount >= 3)
        ? 'TRIGGERED'
        : levelActive
        ? 'SETUP_FORMING'
        : 'WATCH';

    const tradePlan =
      retestingSup && nearestSupport
        ? makePlan('LONG', last.high, Math.min(last.low, nearestSupport - atr14 * 0.35), nearestResistance ?? last.close + atr14 * 2, last.close + atr14 * 3, 'Below flipped Support zone', 'Next Resistance / 1:2–1:3 R:R')
        : retestingRes && nearestResistance
        ? makePlan('SHORT', last.low, Math.max(last.high, nearestResistance + atr14 * 0.35), nearestSupport ?? last.close - atr14 * 2, last.close - atr14 * 3, 'Above flipped Resistance zone', 'Next Support / 1:2–1:3 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 88 : status === 'SETUP_FORMING' ? 70 : 45,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `Price is holding the ${retestingSup ? 'Support' : 'Resistance'} retest zone with candle confirmation — take ${signal}.`
          : levelActive
          ? `Price is touching key ${retestingSup ? 'Support' : 'Resistance'} zone — wait for a clear rejection candle before entering.`
          : `Mid-range between Support ₹${nearestSupport ?? '—'} and Resistance ₹${nearestResistance ?? '—'} — wait for breakout & first retest.`,
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 3. Island Reversal Using Exhaustion Gap
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('island-reversal')!;
    // Look for opposite pair of gaps in last 10 bars
    let bearIsland = false;
    let bullIsland = false;
    let islandHigh = last.high;
    let islandLow = last.low;

    for (let g2 = n - 1; g2 >= Math.max(4, n - 4); g2--) {
      const gapDownNow = candles[g2].high < candles[g2 - 1].low * 0.998;
      const gapUpNow = candles[g2].low > candles[g2 - 1].high * 1.002;
      if (gapDownNow) {
        for (let g1 = g2 - 1; g1 >= Math.max(1, g2 - 6); g1--) {
          if (candles[g1].low > candles[g1 - 1].high * 1.002) {
            bearIsland = true;
            const cluster = candles.slice(g1, g2);
            islandHigh = Math.max(...cluster.map((c) => c.high));
            islandLow = Math.min(...cluster.map((c) => c.low));
            break;
          }
        }
      }
      if (gapUpNow) {
        for (let g1 = g2 - 1; g1 >= Math.max(1, g2 - 6); g1--) {
          if (candles[g1].high < candles[g1 - 1].low * 0.998) {
            bullIsland = true;
            const cluster = candles.slice(g1, g2);
            islandHigh = Math.max(...cluster.map((c) => c.high));
            islandLow = Math.min(...cluster.map((c) => c.low));
            break;
          }
        }
      }
      if (bearIsland || bullIsland) break;
    }

    const extendedUp = distAboveSma50Pct >= 7;
    const extendedDown = distAboveSma50Pct <= -7;
    const hasIslandStar = recentPatterns.some((p) => p.name.includes('Evening') || p.name.includes('Morning') || p.name === 'Doji');

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Extended trend approaching exhaustion',
        passed: extendedUp || extendedDown,
        detail: `${distAboveSma50Pct >= 0 ? '+' : ''}${distAboveSma50Pct.toFixed(1)}% vs 50 SMA`,
      },
      {
        label: 'Isolated Island (Gap + Opposing Gap)',
        passed: bearIsland || bullIsland,
        detail: bearIsland
          ? 'Bearish Island Reversal detected (no price overlap)'
          : bullIsland
          ? 'Bullish Island Reversal detected (no price overlap)'
          : recentGap
          ? `Single ${recentGap.type} (${recentGap.pct}%) ${recentGap.barsAgo} bars ago — no opposing gap yet`
          : 'No opposing exhaustion/breakaway gap pair detected',
      },
      {
        label: 'Evening/Morning Star or Doji in cluster',
        passed: hasIslandStar,
        detail: hasIslandStar ? 'Reversal / indecision candle strengthens island' : 'No Doji / Star reversal bar in cluster',
      },
      {
        label: 'Daily swing timeframe',
        passed: timeframe === '1D',
        detail: timeframe === '1D' ? '1D Daily chart active' : `Viewing ${timeframe} (best on Daily 1D)`,
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      bearIsland || bullIsland
        ? 'TRIGGERED'
        : (extendedUp || extendedDown) && recentGap !== null
        ? 'SETUP_FORMING'
        : 'AVOID';

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = bearIsland
      ? 'SHORT'
      : bullIsland
      ? 'LONG'
      : extendedUp && recentGap?.type === 'Gap Up'
      ? 'SHORT'
      : extendedDown && recentGap?.type === 'Gap Down'
      ? 'LONG'
      : 'NEUTRAL';

    const tradePlan =
      signal === 'SHORT' && status !== 'AVOID'
        ? makePlan('SHORT', last.close, islandHigh + atr14 * 0.25, sma50 ?? last.close - atr14 * 2.2, nearestSupport ?? last.close - atr14 * 3.5, 'Above island high (between both gaps)', 'T1: 50 EMA/SMA mean reversion · T2: Major Support')
        : signal === 'LONG' && status !== 'AVOID'
        ? makePlan('LONG', last.close, islandLow - atr14 * 0.25, sma50 ?? last.close + atr14 * 2.2, nearestResistance ?? last.close + atr14 * 3.5, 'Below island low (between both gaps)', 'T1: 50 EMA/SMA mean reversion · T2: Major Resistance')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 92 : status === 'SETUP_FORMING' ? 62 : 15,
      checks,
      tradePlan,
      whyNow:
        bearIsland
          ? 'Bearish Island Reversal confirmed — short with SL above island high targeting 50 SMA & Major Support.'
          : bullIsland
          ? 'Bullish Island Reversal confirmed — long with SL below island low targeting 50 SMA & Resistance.'
          : status === 'SETUP_FORMING'
          ? 'Extended move with an exhaustion gap — watch closely for an opposing gap to complete an Island Reversal.'
          : 'No exhaustion island reversal pattern present on current bars.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 4. Breakaway Gap + Retest on Daily
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('breakaway-gap-retest')!;
    const hasUpGap = recentGap?.type === 'Gap Up' && recentGap.barsAgo >= 1 && recentGap.barsAgo <= 9;
    const gapMid = recentGap ? (recentGap.gapLow + recentGap.gapHigh) / 2 : 0;
    const inUpperHalfOfGap =
      hasUpGap &&
      recentGap !== null &&
      last.low <= recentGap.gapHigh * 1.015 &&
      last.close >= gapMid;
    const gapBarIdx = recentGap ? n - 1 - recentGap.barsAgo : -1;
    const gapBarVol = gapBarIdx >= 0 ? candles[gapBarIdx].volume : 0;
    const pullbackLowerVol = hasUpGap && gapBarVol > 0 && last.volume < gapBarVol * 0.85;

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Recent Breakaway Gap Up (1–9 bars ago)',
        passed: hasUpGap,
        detail: hasUpGap && recentGap ? `Gap Up +${recentGap.pct}% (${recentGap.barsAgo} bars ago)` : 'No recent Breakaway Gap Up detected',
      },
      {
        label: 'Pullback holds upper half of gap',
        passed: inUpperHalfOfGap,
        detail: inUpperHalfOfGap && recentGap
          ? `Price holding above gap midpoint ₹${round2(gapMid)}`
          : 'Price is not currently retesting upper half of a gap',
      },
      {
        label: 'Lower volume on pullback vs gap day',
        passed: pullbackLowerVol,
        detail: pullbackLowerVol ? 'Healthy light-volume retest' : 'Requires pullback volume < breakout gap volume',
      },
      {
        label: 'Bullish reversal trigger candle',
        passed: hasBullReversalCandle,
        detail: hasBullReversalCandle ? 'Bullish reversal candle present' : 'Wait for Hammer / Bullish Engulfing / Morning Star',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      hasUpGap && inUpperHalfOfGap && hasBullReversalCandle
        ? 'TRIGGERED'
        : hasUpGap
        ? 'SETUP_FORMING'
        : 'AVOID';

    const tradePlan =
      hasUpGap && recentGap
        ? makePlan(
            'LONG',
            last.high,
            Math.min(gapMid, last.low),
            nearestResistance ?? last.high + atr14 * 2.2,
            last.high + atr14 * 3.5,
            'Below gap midpoint or reversal candle low',
            'Prior resistance; trail remaining position using 10 / 20 MA'
          )
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal: status === 'AVOID' ? 'NEUTRAL' : 'LONG',
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 91 : status === 'SETUP_FORMING' ? 68 : 14,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? 'Breakaway Gap retest holding upper half on light volume with bullish candle — buy break of candle high.'
          : hasUpGap
          ? `Recent +${recentGap?.pct}% Gap Up — wait for a low-volume dip toward ₹${round2(recentGap?.gapHigh ?? last.close)} with a bullish reversal bar.`
          : 'No active Breakaway Gap Up retest setup right now.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 5. EMA–EMA Crossover Setup (9 & 21 EMA + 50 SMA)
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('ema-crossover')!;
    const prevEma9 = ema9Arr[n - 2];
    const prevEma21 = ema21Arr[n - 2];
    const prev2Ema9 = n >= 3 ? ema9Arr[n - 3] : null;
    const prev2Ema21 = n >= 3 ? ema21Arr[n - 3] : null;

    const freshBullCross =
      ema9 !== null &&
      ema21 !== null &&
      ((prevEma9 !== null && prevEma21 !== null && prevEma9 <= prevEma21 && ema9 > ema21) ||
        (prev2Ema9 !== null && prev2Ema21 !== null && prev2Ema9 <= prev2Ema21 && ema9 > ema21));
    const freshBearCross =
      ema9 !== null &&
      ema21 !== null &&
      ((prevEma9 !== null && prevEma21 !== null && prevEma9 >= prevEma21 && ema9 < ema21) ||
        (prev2Ema9 !== null && prev2Ema21 !== null && prev2Ema9 >= prev2Ema21 && ema9 < ema21));

    const bullAligned = ema9 !== null && ema21 !== null && ema9 > ema21;
    const bearAligned = ema9 !== null && ema21 !== null && ema9 < ema21;
    const aboveSma50 = sma50 !== null && last.close > sma50;
    const belowSma50 = sma50 !== null && last.close < sma50;
    const notChoppy = !isBBSqueeze;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' =
      freshBullCross || (bullAligned && aboveSma50)
        ? 'LONG'
        : freshBearCross || (bearAligned && belowSma50)
        ? 'SHORT'
        : 'NEUTRAL';

    const checks: StrategyRuleCheck[] = [
      {
        label: '9 EMA vs 21 EMA crossover / alignment',
        passed: bullAligned || bearAligned,
        detail:
          ema9 !== null && ema21 !== null
            ? freshBullCross
              ? `Fresh Bullish Cross: 9 EMA (₹${ema9}) > 21 EMA (₹${ema21})`
              : freshBearCross
              ? `Fresh Bearish Cross: 9 EMA (₹${ema9}) < 21 EMA (₹${ema21})`
              : `9 EMA ₹${ema9} ${bullAligned ? '>' : '<'} 21 EMA ₹${ema21}`
            : 'Insufficient bars',
      },
      {
        label: '50 SMA trend filter alignment',
        passed: (signal === 'LONG' && aboveSma50) || (signal === 'SHORT' && belowSma50),
        detail: sma50 !== null ? `Close ₹${round2(last.close)} vs 50 SMA ₹${sma50}` : '50 SMA needs >= 50 bars',
      },
      {
        label: 'Trending regime (not squeezed/choppy)',
        passed: notChoppy,
        detail: notChoppy ? 'Bands expanded enough to avoid whipsaws' : 'Caution: Tight squeeze increases EMA whipsaw risk',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus = !notChoppy
      ? 'AVOID'
      : (freshBullCross && aboveSma50) || (freshBearCross && belowSma50)
      ? 'TRIGGERED'
      : freshBullCross || freshBearCross
      ? 'SETUP_FORMING'
      : (bullAligned && aboveSma50) || (bearAligned && belowSma50)
      ? 'WATCH'
      : 'AVOID';

    const tradePlan =
      signal === 'LONG' && ema21 !== null
        ? makePlan('LONG', last.close, Math.min(ema21 - atr14 * 0.3, last.low), last.close + atr14 * 2, last.close + atr14 * 3, 'Below 21 EMA / recent swing low', 'Exit on opposite 9/21 cross or 1:2 / 1:3 R:R')
        : signal === 'SHORT' && ema21 !== null
        ? makePlan('SHORT', last.close, Math.max(ema21 + atr14 * 0.3, last.high), last.close - atr14 * 2, last.close - atr14 * 3, 'Above 21 EMA / recent swing high', 'Exit on opposite 9/21 cross or 1:2 / 1:3 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal: status === 'AVOID' ? 'NEUTRAL' : signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 90 : status === 'SETUP_FORMING' ? 72 : status === 'WATCH' ? 58 : 22,
      checks,
      tradePlan,
      whyNow: !notChoppy
        ? 'Avoid EMA Crossover right now — bands are squeezed/choppy where crossovers whip back and forth.'
        : status === 'TRIGGERED'
        ? `Fresh 9/21 EMA ${signal === 'LONG' ? 'bullish' : 'bearish'} crossover confirmed by 50 SMA trend filter.`
        : status === 'WATCH'
        ? `9 EMA is already ${bullAligned ? 'above' : 'below'} 21 EMA with 50 SMA alignment — trend intact (prefer pullback entry rather than late crossover).`
        : '9/21 EMA and 50 SMA are conflicting — wait for clean trend alignment.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 6. Triple Moving Average Filter (20 EMA / 50 SMA / 200 SMA)
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('triple-ma')!;
    const maStackedBull = tripleBull;
    const maStackedBear = tripleBear;
    const pullbackToMaBull =
      maStackedBull &&
      ema20 !== null &&
      sma50 !== null &&
      (last.low <= ema20 * 1.012 || last.low <= sma50 * 1.015) &&
      last.close >= sma50 * 0.992;
    const pullbackToMaBear =
      maStackedBear &&
      ema20 !== null &&
      sma50 !== null &&
      (last.high >= ema20 * 0.988 || last.high >= sma50 * 0.985) &&
      last.close <= sma50 * 1.008;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = maStackedBull ? 'LONG' : maStackedBear ? 'SHORT' : 'NEUTRAL';
    const candleConf = (maStackedBull && hasBullReversalCandle) || (maStackedBear && hasBearReversalCandle);

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Triple MA Stack (20 EMA / 50 SMA / 200 SMA)',
        passed: maStackedBull || maStackedBear,
        detail:
          ema20 !== null && sma50 !== null && sma200 !== null
            ? maStackedBull
              ? `Bull Stack: 20E (₹${ema20}) > 50S (₹${sma50}) > 200S (₹${sma200})`
              : maStackedBear
              ? `Bear Stack: 20E (₹${ema20}) < 50S (₹${sma50}) < 200S (₹${sma200})`
              : `MAs not cleanly stacked (20E ₹${ema20} · 50S ₹${sma50} · 200S ₹${sma200})`
            : 'Needs >= 200 bars for 200 SMA (switch to 1D for full 200 SMA)',
      },
      {
        label: 'Pullback to 20 EMA or 50 SMA zone',
        passed: pullbackToMaBull || pullbackToMaBear,
        detail:
          pullbackToMaBull || pullbackToMaBear
            ? 'Price pulled back cleanly to 20 EMA / 50 SMA value zone'
            : maStackedBull || maStackedBear
            ? 'Trend stacked, but price is extended away from 20 EMA — do not chase'
            : 'Awaiting stacked trend first',
      },
      {
        label: 'Reversal candlestick confirmation at MA',
        passed: candleConf,
        detail: candleConf ? 'Confirmation candle active' : 'Wait for Hammer / Engulfing / Morning or Evening Star at MA',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      (pullbackToMaBull || pullbackToMaBear) && candleConf
        ? 'TRIGGERED'
        : pullbackToMaBull || pullbackToMaBear
        ? 'SETUP_FORMING'
        : maStackedBull || maStackedBear
        ? 'WATCH'
        : 'AVOID';

    const tradePlan =
      maStackedBull && sma50 !== null
        ? makePlan('LONG', last.high, Math.min(last.low, swingLow) - atr14 * 0.2, last.high + atr14 * 2.2, last.high + atr14 * 3.5, 'Below swing low / entry MA', 'Trail below 20 EMA; exit on close below 50 SMA')
        : maStackedBear && sma50 !== null
        ? makePlan('SHORT', last.low, Math.max(last.high, swingHigh) + atr14 * 0.2, last.low - atr14 * 2.2, last.low - atr14 * 3.5, 'Above swing high / entry MA', 'Trail above 20 EMA; exit on close above 50 SMA')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 94 : status === 'SETUP_FORMING' ? 78 : status === 'WATCH' ? 56 : 18,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `Clean Triple MA ${signal === 'LONG' ? 'uptrend' : 'downtrend'} pullback at 20 EMA / 50 SMA with candle trigger — enter ${signal}.`
          : status === 'SETUP_FORMING'
          ? `Price is resting right at the 20 EMA / 50 SMA inside a stacked ${signal === 'LONG' ? 'uptrend' : 'downtrend'} — wait for confirmation candle.`
          : status === 'WATCH'
          ? `Triple MA ${signal === 'LONG' ? 'bullish' : 'bearish'} trend is strong, but price is extended — wait patiently for a pullback to 20 EMA (₹${ema20}) or 50 SMA (₹${sma50}).`
          : '20 EMA, 50 SMA, and 200 SMA are not cleanly stacked in trend order.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 7. VWAP Trend-Pullback Strategy (Intraday)
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('vwap-pullback')!;
    const last5 = candles.slice(-6, -1);
    const last5Vwaps = vwapArr.slice(-6, -1);
    let barsAboveVwap = 0;
    let barsBelowVwap = 0;
    for (let i = 0; i < last5.length; i++) {
      const v = last5Vwaps[i];
      if (v !== null) {
        if (last5[i].close > v) barsAboveVwap++;
        if (last5[i].close < v) barsBelowVwap++;
      }
    }
    const bullVwapTrend = barsAboveVwap >= 3;
    const bearVwapTrend = barsBelowVwap >= 3;
    const taggingVwap = vwap !== null && Math.abs(last.low - vwap) / last.close <= 0.009 || (vwap !== null && Math.abs(last.high - vwap) / last.close <= 0.009);
    const emaConfirmBull = ema20 !== null && vwap !== null && ema20 > vwap;
    const emaConfirmBear = ema20 !== null && vwap !== null && ema20 < vwap;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = bullVwapTrend ? 'LONG' : bearVwapTrend ? 'SHORT' : 'NEUTRAL';
    const triggerCandle = (bullVwapTrend && hasBullReversalCandle) || (bearVwapTrend && hasBearReversalCandle);

    const checks: StrategyRuleCheck[] = [
      {
        label: '3–5+ candles holding one side of VWAP',
        passed: bullVwapTrend || bearVwapTrend,
        detail: bullVwapTrend
          ? `${barsAboveVwap}/5 prior bars above VWAP (₹${vwap})`
          : bearVwapTrend
          ? `${barsBelowVwap}/5 prior bars below VWAP (₹${vwap})`
          : `Price chopping across VWAP (₹${vwap ?? '—'})`,
      },
      {
        label: 'Pullback tagging VWAP zone',
        passed: taggingVwap,
        detail: taggingVwap ? `Current bar tagged VWAP zone (₹${vwap})` : `Price ${vwap ? `${(((last.close - vwap) / vwap) * 100).toFixed(2)}% from VWAP` : 'away from VWAP'}`,
      },
      {
        label: 'Trigger candle at VWAP (Hammer/Engulfing/Strong)',
        passed: triggerCandle,
        detail: triggerCandle ? 'Reversal / strong trigger candle confirmed' : 'Wait for rejection candle at VWAP',
      },
      {
        label: 'Optional 20 EMA aligned with VWAP',
        passed: (bullVwapTrend && emaConfirmBull) || (bearVwapTrend && emaConfirmBear),
        detail: ema20 !== null && vwap !== null ? `20 EMA ₹${ema20} vs VWAP ₹${vwap}` : 'Computing 20 EMA',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      (bullVwapTrend || bearVwapTrend) && taggingVwap && triggerCandle
        ? 'TRIGGERED'
        : (bullVwapTrend || bearVwapTrend) && taggingVwap
        ? 'SETUP_FORMING'
        : bullVwapTrend || bearVwapTrend
        ? 'WATCH'
        : 'AVOID';

    const tradePlan =
      bullVwapTrend && vwap !== null
        ? makePlan('LONG', last.high, Math.min(last.low, vwap) - atr14 * 0.25, swingHigh, last.high + (last.high - Math.min(last.low, vwap)) * 2.5, 'Few ticks below pullback low / VWAP zone', 'T1: Intraday swing high · T2: 1:2–1:3 R:R')
        : bearVwapTrend && vwap !== null
        ? makePlan('SHORT', last.low, Math.max(last.high, vwap) + atr14 * 0.25, swingLow, last.low - (Math.max(last.high, vwap) - last.low) * 2.5, 'Few ticks above bounce high / VWAP zone', 'T1: Intraday swing low · T2: 1:2–1:3 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 91 : status === 'SETUP_FORMING' ? 76 : status === 'WATCH' ? 54 : 20,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `Price held ${bullVwapTrend ? 'above' : 'below'} VWAP and fired a trigger candle right at ₹${vwap} — trade ${signal} (only 09:30–14:30 IST).`
          : status === 'SETUP_FORMING'
          ? `Pullback reached VWAP ₹${vwap} inside a clean ${signal === 'LONG' ? 'bullish' : 'bearish'} session — wait for trigger candle close.`
          : status === 'WATCH'
          ? `Strong ${signal === 'LONG' ? 'above' : 'below'}-VWAP control; wait for a gentle dip back to VWAP ₹${vwap}.`
          : 'Price is chopping around VWAP — avoid VWAP pullback trades.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 8. Supertrend + 20 EMA "Power Trend" Strategy
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('supertrend-power')!;
    const powerBull = supertrendDir === 'bullish' && ema20 !== null && last.close >= ema20 * 0.994;
    const powerBear = supertrendDir === 'bearish' && ema20 !== null && last.close <= ema20 * 1.006;
    const inPowerZoneBull =
      powerBull &&
      ema20 !== null &&
      supertrend !== null &&
      last.low <= ema20 * 1.008 &&
      last.close >= supertrend;
    const inPowerZoneBear =
      powerBear &&
      ema20 !== null &&
      supertrend !== null &&
      last.high >= ema20 * 0.992 &&
      last.close <= supertrend;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = powerBull ? 'LONG' : powerBear ? 'SHORT' : 'NEUTRAL';
    const sigCandle = (powerBull && hasBullReversalCandle) || (powerBear && hasBearReversalCandle);

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Supertrend (10,3) directional control',
        passed: supertrendDir !== null,
        detail:
          supertrendDir === 'bullish'
            ? `Supertrend GREEN at ₹${supertrend} (only think LONG)`
            : supertrendDir === 'bearish'
            ? `Supertrend RED at ₹${supertrend} (only think SHORT)`
            : 'Computing Supertrend',
      },
      {
        label: 'Price aligned with 20 EMA',
        passed: powerBull || powerBear,
        detail:
          ema20 !== null
            ? `Close ₹${round2(last.close)} vs 20 EMA ₹${ema20}`
            : 'Computing 20 EMA',
      },
      {
        label: 'Pullback inside 20 EMA / Supertrend Power Zone',
        passed: inPowerZoneBull || inPowerZoneBear,
        detail:
          inPowerZoneBull || inPowerZoneBear
            ? 'Price pulled back into the Power Zone between 20 EMA & Supertrend'
            : powerBull || powerBear
            ? 'Trend active — wait for pullback toward 20 EMA before entering'
            : 'Supertrend and 20 EMA are disagreeing',
      },
      {
        label: 'Signal candle (Hammer / Engulfing / Top 30–40% close)',
        passed: sigCandle,
        detail: sigCandle ? 'Signal candle confirmed at Power Zone' : 'Wait for clean signal candle',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      (inPowerZoneBull || inPowerZoneBear) && sigCandle
        ? 'TRIGGERED'
        : inPowerZoneBull || inPowerZoneBear
        ? 'SETUP_FORMING'
        : powerBull || powerBear
        ? 'WATCH'
        : 'AVOID';

    const tradePlan =
      powerBull
        ? makePlan('LONG', last.high, last.low - atr14 * 0.15, swingHigh, last.high + (last.high - last.low) * 2.2, 'Below signal candle low', 'T1: Recent swing high · T2: 1:2 or 1:3 R:R')
        : powerBear
        ? makePlan('SHORT', last.low, last.high + atr14 * 0.15, swingLow, last.low - (last.high - last.low) * 2.2, 'Above signal candle high', 'T1: Recent swing low · T2: 1:2 or 1:3 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 96 : status === 'SETUP_FORMING' ? 80 : status === 'WATCH' ? 60 : 20,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `Supertrend ${supertrendDir === 'bullish' ? 'GREEN' : 'RED'} + 20 EMA Power Zone pullback fired a signal candle — enter break of candle ${signal === 'LONG' ? 'high' : 'low'}.`
          : status === 'SETUP_FORMING'
          ? `Price is right inside the 20 EMA / Supertrend Power Zone — wait for a strong ${signal === 'LONG' ? 'bullish' : 'bearish'} signal candle.`
          : status === 'WATCH'
          ? `Supertrend ${supertrendDir === 'bullish' ? 'GREEN' : 'RED'} confirms ${signal}-only bias; wait for pullback toward 20 EMA (₹${ema20}).`
          : 'Supertrend and 20 EMA are conflicting — stand aside until both align.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 9. Bollinger Band "Squeeze Breakout" Strategy
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('bb-squeeze')!;
    // Check if there was a squeeze in recent 6 bars (even if current bar just broke out!)
    const prevBandwidths = bandwidths.slice(-7, -1);
    const recentSqueeze =
      isBBSqueeze ||
      prevBandwidths.some((bw) => bw <= avgBandwidth20 * 0.86 || bw <= 5.8);

    const avgBody5 =
      candles
        .slice(-6, -1)
        .reduce((sum, c) => sum + Math.abs(c.close - c.open), 0) / 5;
    const curBody = Math.abs(last.close - last.open);
    const largeBody = curBody >= avgBody5 * 1.25;

    const brokeUpper = bbUpper !== null && last.close > bbUpper && last.close > last.open;
    const brokeLower = bbLower !== null && last.close < bbLower && last.close < last.open;

    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = brokeUpper ? 'LONG' : brokeLower ? 'SHORT' : 'NEUTRAL';

    const checks: StrategyRuleCheck[] = [
      {
        label: 'BB (20,2) Squeeze / Pinched Bandwidth',
        passed: recentSqueeze,
        detail: `Current bandwidth ${bbBandwidthPct?.toFixed(1) ?? '—'}% vs 20-bar avg ${avgBandwidth20.toFixed(1)}%`,
      },
      {
        label: 'Decisive close outside Upper or Lower Band',
        passed: brokeUpper || brokeLower,
        detail: brokeUpper
          ? `Closed ABOVE Upper Band ₹${bbUpper}`
          : brokeLower
          ? `Closed BELOW Lower Band ₹${bbLower}`
          : `Inside bands (₹${bbLower ?? '—'} to ₹${bbUpper ?? '—'})`,
      },
      {
        label: 'Relatively large breakout candle body',
        passed: largeBody,
        detail: largeBody ? `Candle body is ${(curBody / Math.max(0.01, avgBody5)).toFixed(1)}x recent avg` : 'Small candle body — wait for expansion bar',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      recentSqueeze && (brokeUpper || brokeLower) && largeBody
        ? 'TRIGGERED'
        : recentSqueeze && (brokeUpper || brokeLower)
        ? 'SETUP_FORMING'
        : isBBSqueeze
        ? 'SETUP_FORMING'
        : 'AVOID';

    const tradePlan =
      brokeUpper && bbMiddle !== null
        ? makePlan('LONG', last.high, bbMiddle, last.high + (last.high - bbMiddle) * 1.5, last.high + (last.high - bbMiddle) * 2, 'Mechanical SL below Middle Band (20 SMA)', 'T1: 1:1.5 R:R · T2: 1:2 R:R')
        : brokeLower && bbMiddle !== null
        ? makePlan('SHORT', last.low, bbMiddle, last.low - (bbMiddle - last.low) * 1.5, last.low - (bbMiddle - last.low) * 2, 'Mechanical SL above Middle Band (20 SMA)', 'T1: 1:1.5 R:R · T2: 1:2 R:R')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 95 : isBBSqueeze ? 82 : status === 'SETUP_FORMING' ? 74 : 18,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `Squeeze expansion fired ${signal} outside ${brokeUpper ? 'Upper' : 'Lower'} Band — enter next bar beyond breakout candle ${brokeUpper ? 'high' : 'low'} with SL at 20 SMA (₹${bbMiddle}).`
          : isBBSqueeze
          ? `Bollinger Bands are pinched (${bbBandwidthPct?.toFixed(1)}% bandwidth) — coil ready; wait for a large-body close above ₹${bbUpper} (Long) or below ₹${bbLower} (Short).`
          : 'Bands are not in a tight squeeze contraction right now.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // ------------------------------------------------------------------
  // 10. Bollinger Band "Contra" Mean Reversion (200 SMA Filter)
  // ------------------------------------------------------------------
  {
    const strat = stratMap.get('bb-contra')!;
    const bullFilterPass = sma200 !== null && last.close > sma200 && sma200SlopeUp === true;
    const bearFilterPass = sma200 !== null && last.close < sma200 && sma200SlopeUp === false;

    const touchedLower = bbLower !== null && (last.low <= bbLower * 1.006 || prev.low <= (bb.lower[n - 2] ?? 0) * 1.006);
    const touchedUpper = bbUpper !== null && (last.high >= bbUpper * 0.994 || prev.high >= (bb.upper[n - 2] ?? Infinity) * 0.994);

    const bullReversal =
      hasBullReversalCandle || recentPatterns.some((p) => p.name === 'Doji');
    const bearReversal =
      hasBearReversalCandle || recentPatterns.some((p) => p.name === 'Doji');

    const longSetup = bullFilterPass && touchedLower;
    const shortSetup = bearFilterPass && touchedUpper;
    const signal: 'LONG' | 'SHORT' | 'NEUTRAL' = bullFilterPass ? 'LONG' : bearFilterPass ? 'SHORT' : 'NEUTRAL';

    const checks: StrategyRuleCheck[] = [
      {
        label: 'Strict 200 SMA Trend & Slope Filter',
        passed: bullFilterPass || bearFilterPass,
        detail:
          sma200 !== null
            ? bullFilterPass
              ? `Price > 200 SMA (₹${sma200}) & sloping UP (Long allowed)`
              : bearFilterPass
              ? `Price < 200 SMA (₹${sma200}) & sloping DOWN (Short mirror allowed)`
              : `200 SMA ₹${sma200} slope/side mismatch — NO Contra trade`
            : 'Requires >= 200 bars for 200 SMA filter (use 1D for full history)',
      },
      {
        label: 'Touches / pierces Outer Bollinger Band',
        passed: longSetup || shortSetup,
        detail: longSetup
          ? `Pullback tagged Lower Band (₹${bbLower}) inside uptrend`
          : shortSetup
          ? `Bounce tagged Upper Band (₹${bbUpper}) inside downtrend`
          : `Price not at opposing outer band (Lower ₹${bbLower ?? '—'} · Upper ₹${bbUpper ?? '—'})`,
      },
      {
        label: 'Reversal / Indecision candle at band',
        passed: (longSetup && bullReversal) || (shortSetup && bearReversal),
        detail:
          (longSetup && bullReversal) || (shortSetup && bearReversal)
            ? 'Long wick / Doji / Hammer / Engulfing present at band'
            : 'Wait for reversal candle at outer band',
      },
    ];

    const passedCount = checks.filter((c) => c.passed).length;
    const status: EvaluationStatus =
      (longSetup && bullReversal) || (shortSetup && bearReversal)
        ? 'TRIGGERED'
        : longSetup || shortSetup
        ? 'SETUP_FORMING'
        : bullFilterPass || bearFilterPass
        ? 'WATCH'
        : 'AVOID';

    const tradePlan =
      longSetup && bbMiddle !== null && bbUpper !== null
        ? makePlan('LONG', last.high, last.low - atr14 * 0.15, bbMiddle, bbUpper, 'Below low of reversal candle', 'T1: Middle Band (20 SMA) · T2: Upper Band')
        : shortSetup && bbMiddle !== null && bbLower !== null
        ? makePlan('SHORT', last.low, last.high + atr14 * 0.15, bbMiddle, bbLower, 'Above high of reversal candle', 'T1: Middle Band (20 SMA) · T2: Lower Band')
        : null;

    evaluations.push({
      strategy: strat,
      status,
      signal: status === 'AVOID' ? 'NEUTRAL' : signal,
      passedCount,
      totalCount: checks.length,
      fitScore: status === 'TRIGGERED' ? 93 : status === 'SETUP_FORMING' ? 79 : status === 'WATCH' ? 48 : 15,
      checks,
      tradePlan,
      whyNow:
        status === 'TRIGGERED'
          ? `200 SMA trend filter passed + outer band ${signal === 'LONG' ? 'oversold dip' : 'overbought pop'} with reversal candle — enter next bar targeting 20 SMA (₹${bbMiddle}).`
          : status === 'SETUP_FORMING'
          ? `Price reached the ${signal === 'LONG' ? 'Lower' : 'Upper'} Band inside a valid 200 SMA trend — wait for a Hammer / Doji / Engulfing reversal candle.`
          : status === 'WATCH'
          ? `200 SMA trend filter supports ${signal} Contra setups, but price has not pulled back to the ${signal === 'LONG' ? `Lower Band (₹${bbLower})` : `Upper Band (₹${bbUpper})`} yet.`
          : 'Strict 200 SMA filter not met — do not take Contra mean-reversion trades here.',
      timeframeWarning: tfWarning(strat),
    });
  }

  // Sort evaluations: TRIGGERED -> SETUP_FORMING -> WATCH -> AVOID, then by fitScore desc
  const statusRank: Record<EvaluationStatus, number> = {
    TRIGGERED: 0,
    SETUP_FORMING: 1,
    WATCH: 2,
    AVOID: 3,
  };
  evaluations.sort((a, b) => {
    const r = statusRank[a.status] - statusRank[b.status];
    if (r !== 0) return r;
    return b.fitScore - a.fitScore;
  });

  const triggeredCount = evaluations.filter((e) => e.status === 'TRIGGERED').length;
  const formingCount = evaluations.filter((e) => e.status === 'SETUP_FORMING').length;
  const activeEvals = evaluations.filter((e) => e.status === 'TRIGGERED' || e.status === 'SETUP_FORMING');
  const longCount = activeEvals.filter((e) => e.signal === 'LONG').length;
  const shortCount = activeEvals.filter((e) => e.signal === 'SHORT').length;

  let overallBias: 'LONG' | 'SHORT' | 'WAIT' = 'WAIT';
  let biasSummary = 'No high-conviction Long or Short trigger right now — wait for setup confirmation.';

  const triggeredLongs = evaluations.filter((e) => e.status === 'TRIGGERED' && e.signal === 'LONG');
  const triggeredShorts = evaluations.filter((e) => e.status === 'TRIGGERED' && e.signal === 'SHORT');

  if (triggeredLongs.length > triggeredShorts.length) {
    overallBias = 'LONG';
    biasSummary = `${triggeredLongs.length} strategy ${triggeredLongs.length === 1 ? 'trigger' : 'triggers'} firing LONG (${triggeredLongs.map((e) => e.strategy.title).slice(0, 2).join(' + ')}).`;
  } else if (triggeredShorts.length > triggeredLongs.length) {
    overallBias = 'SHORT';
    biasSummary = `${triggeredShorts.length} strategy ${triggeredShorts.length === 1 ? 'trigger' : 'triggers'} firing SHORT (${triggeredShorts.map((e) => e.strategy.title).slice(0, 2).join(' + ')}).`;
  } else if (longCount > shortCount && bullTrendBias) {
    overallBias = 'LONG';
    biasSummary = `Bullish structure with ${longCount} Long setup${longCount === 1 ? '' : 's'} forming — wait for trigger candle break to enter Long.`;
  } else if (shortCount > longCount && bearTrendBias) {
    overallBias = 'SHORT';
    biasSummary = `Bearish structure with ${shortCount} Short setup${shortCount === 1 ? '' : 's'} forming — wait for trigger candle break to enter Short.`;
  } else if (isBBSqueeze) {
    overallBias = 'WAIT';
    biasSummary = `Volatility Squeeze active (BB width ${bbBandwidthPct?.toFixed(1)}%) — stay neutral and let a breakout close above ₹${bbUpper} (Long) or below ₹${bbLower} (Short) pick direction.`;
  } else if (bullTrendBias) {
    overallBias = 'LONG';
    biasSummary = 'Trend structure is bullish, but no immediate pullback/breakout trigger — prepare Long setups on dip to 20 EMA / VWAP / Support.';
  } else if (bearTrendBias) {
    overallBias = 'SHORT';
    biasSummary = 'Trend structure is bearish, but no immediate rejection trigger — prepare Short setups on bounce to 20 EMA / VWAP / Resistance.';
  }

  return {
    timeframe,
    regime,
    regimeDetail,
    overallBias,
    biasSummary,
    metrics,
    evaluations,
    triggeredCount,
    formingCount,
    longCount,
    shortCount,
  };
}
