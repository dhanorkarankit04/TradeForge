# TradeForge — UI Design System & Accessibility Specification

## 1. Visual Philosophy
TradeForge is designed as a calm, spacious, data-driven institutional research workbench. Visual restraint takes priority: flat single-elevation cards with 1px hairline borders, zero decorative neon glows, zero pulsing status dots, and clean unboxed metadata separated by typographic delimiters (`·`).

## 2. Exact Pastel Theme Tokens

### Light Theme (`:root`)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--background` | `#F5F7FC` | Main canvas background |
| `--surface` | `#FFFFFF` | Primary cards, tables, panels |
| `--surface-secondary` | `#EDF1F8` | Subtle headers, segmented tracks, table stripes |
| `--primary` | `#6C63B5` | Primary action buttons, active states |
| `--primary-soft` | `#E8E5FA` | Subtle active highlights |
| `--secondary` | `#B8C9ED` | Secondary accents & chart guides |
| `--success` | `#28765C` | Bullish indicators & positive deltas |
| `--success-soft` | `#DDF3E9` | Bullish subtle fills |
| `--danger` | `#B64E68` | Bearish indicators & risk markers |
| `--danger-soft` | `#F4D7DF` | Bearish subtle fills |
| `--warning` | `#A87932` | Caution, provisional signals, demo notices |
| `--warning-soft` | `#F8EACD` | Warning subtle fills |
| `--text-primary` | `#263248` | Primary headings & body copy (12.6:1 contrast on `#FFF`) |
| `--text-secondary` | `#5B6B82` | Muted metadata & labels (5.3:1 contrast on `#FFF`, adjusted slightly from `#64748B` for crisp AA+ contrast) |
| `--border` | `#E0E5EF` | 1px structural hairline borders |

### Dark Theme (`[data-theme="dark"]` / `.dark`)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--background` | `#141B2D` | Main dark canvas |
| `--surface` | `#202A3E` | Primary dark surfaces |
| `--surface-secondary` | `#29344A` | Elevated tracks & hover rows |
| `--primary` | `#B7A9F4` | Primary action accent (7.1:1 on `#202A3E`) |
| `--primary-soft` | `#302B49` | Soft active dark surface |
| `--secondary` | `#A3B9ED` | Secondary chart accents |
| `--success` | `#8DD6BA` | Bullish text & candles (9.5:1 on `#202A3E`) |
| `--success-soft` | `#203D39` | Bullish soft fill |
| `--danger` | `#E6A3B5` | Bearish text & candles (7.5:1 on `#202A3E`) |
| `--danger-soft` | `#472D3C` | Bearish soft fill |
| `--warning` | `#E9CB91` | Caution & demo warnings (10.1:1 on `#202A3E`) |
| `--warning-soft` | `#40382C` | Warning soft fill |
| `--text-primary` | `#EDF0F7` | Primary ink (12.4:1 on `#202A3E`) |
| `--text-secondary` | `#9AA9BF` | Secondary ink (6.0:1 on `#202A3E`) |
| `--border` | `#354059` | Subtle dark dividers |

## 3. Typography & Tabular Discipline
- **UI & Headings**: `Plus Jakarta Sans` (Regular 400, Medium 500, SemiBold 600, Bold 700).
- **Numeric & Financial Data**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` enforced on every price (`₹`), percentage change, RSI/ADX value, volume figure, R:R ratio, and `Asia/Kolkata` timestamp.
- **No Color-Only Signaling**: Every bullish, bearish, and warning indicator pairs color with explicit directional arrows (`▲`/`▼`), icons, or semantic words (`Bullish`, `Bearish`, `Demo Data`).

## 4. Layout & Interaction Standards
- **Collapsible Sidebar**: 256px expanded / 68px collapsed on desktop, slide-over drawer on mobile/tablet.
- **Table Density**: User-configurable `Compact` (36px rows) and `Comfortable` (48px rows), persisted in user preferences.
- **Keyboard Accessibility**: `/` focuses global stock search; visible `:focus-visible` outlines; `prefers-reduced-motion` disables transitions.
