# TradeForge — No-Code Strategy Engine & Scoring Specification

## 1. Safe Structured JSON Rule Engine (Zero `eval()` / `exec()`)
Every strategy is stored as a strictly validated JSON tree composed of approved operands and operators. Unrestricted `eval()`, `exec()`, or user-submitted code is strictly forbidden.

### Supported Schema
```json
{
  "name": "Swing Momentum Breakout",
  "universe": "NIFTY_500",
  "timeframe": "1D",
  "conditions": {
    "logic": "AND",
    "rules": [
      {
        "left": { "type": "price", "field": "close" },
        "operator": "greater_than",
        "right": { "type": "indicator", "name": "EMA", "period": 50 }
      },
      {
        "left": { "type": "indicator", "name": "RSI", "period": 14 },
        "operator": "between",
        "right": { "minimum": 55, "maximum": 70 }
      },
      {
        "left": { "type": "indicator", "name": "RVOL", "period": 20 },
        "operator": "greater_than",
        "right": { "type": "number", "value": 1.5 }
      }
    ]
  },
  "stop_loss": { "method": "swing_low", "atr_buffer": 0.5 },
  "target": { "method": "risk_reward", "ratio": 2 }
}
```

### Approved Operators
- `greater_than`, `less_than`, `equal_to`, `between`
- `crosses_above`, `crosses_below` (evaluated strictly on completed bar `t` vs bar `t-1` with zero look-ahead)
- `increasing`, `decreasing`, `percentage_change`

## 2. Immutable Versioning & Rollback
- Editing a published strategy increments `version_number` and appends a new immutable snapshot with `change_summary` and `parent_version`.
- Historical scans and match records stay linked to the exact `StrategyVersion` that ran them.
- Rolling back to an earlier version creates a **new** version copied from the target snapshot—historical versions are never overwritten or deleted.
- Draft strategies not referenced by any scan can be deleted; active or previously scanned strategies are archived to preserve research history.

## 3. Configurable 0–100 Rule-Alignment Scoring
Default weights (validated to sum strictly to `100%`):
- **Trend Strength**: 25%
- **Momentum**: 20%
- **Volume Confirmation**: 20%
- **Pattern Quality**: 15%
- **Risk/Reward Suitability**: 10%
- **Sector & Market Alignment**: 10%

### Classifications (Rule Alignment, Never Profit Probability)
- **85–100**: Strong rule alignment
- **70–84**: Good rule alignment
- **55–69**: Watchlist candidate
- **40–54**: Weak setup
- **Below 40**: Filtered candidate

Missing fundamental or indicator inputs are tracked explicitly and excluded/flagged rather than silently coerced to zero.
