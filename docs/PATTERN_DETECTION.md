# TradeForge — Chart & Candlestick Pattern Detection Specification

## 1. Design Principles
- **Completed-Candle Confirmation**: Confirmed patterns rely strictly on completed OHLCV candles without future look-ahead. Incomplete-candle previews are explicitly marked **Provisional**.
- **ATR-Normalized Tolerances**: Equal highs/lows (e.g., Double Bottoms, Double Tops, horizontal resistance) use ATR-scaled tolerances (`±0.45 * ATR(14)`) so detection adapts cleanly across ₹150 and ₹15,000 stocks.
- **Rule Alignment, Not Guarantees**: Quality scores (`0–100`) quantify structural symmetry, duration compliance, and volume confirmation—never predicted probability of profit.

## 2. Chart Pattern Lifecycle
Every detected chart pattern records symbol, pattern type, timeframe, start date, detection timestamp, confirmation timestamp, swing points, breakout/neckline level, invalidation level, volume confirmation flag, quality score, and human-readable explanation.

Statuses: `Forming` → `Potential` → `Confirmed` → `Retest Pending` → `Retest Confirmed` | `Failed` | `Invalidated` | `Expired`.

### Progressive Implementation Roadmap
- **Core Implemented Detectors**: Double Bottom, Double Top, Ascending Triangle, Resistance Breakout, Support Breakdown, Rectangle Consolidation, Bull Flag, Falling Wedge.
- **Next-Phase SciPy Peak Detectors**: Triple Top/Bottom, Head & Shoulders, Inverse H&S, Symmetrical/Descending Triangles, Cup & Handle, Pennants, Rising Wedge.

## 3. Candlestick Pattern Context Evaluation
Detected single- and multi-bar candlestick patterns (Hammer, Inverted Hammer, Shooting Star, Doji / Dragonfly / Gravestone, Bullish/Bearish Engulfing, Morning/Evening Star, Three White Soldiers, Three Black Crows, Harami, Inside/Outside Bar, Marubozu, Piercing Line, Dark Cloud Cover) are evaluated alongside:
1. Prior 10-bar trend direction (EMA slope)
2. Volume expansion relative to 20-bar SMA
3. Proximity to computed Support/Resistance zones

Isolated candlesticks without structural or volume context are explicitly noted as low-conviction observations rather than actionable signals.
