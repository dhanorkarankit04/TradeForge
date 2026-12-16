import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookmarkPlus,
  Check,
  Clock,
  Code2,
  Download,
  HelpCircle,
  Layers,
  LineChart,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  loadCustomUniverseSymbols,
  lookupUniverseMeta,
  NIFTY_100_SYMBOLS,
  NIFTY_200_SYMBOLS,
  NIFTY_50_SYMBOLS,
  NIFTY_AUTO_SYMBOLS,
  NIFTY_BANK_SYMBOLS,
  NIFTY_IT_SYMBOLS,
  NIFTY_NEXT_50_SYMBOLS,
  NIFTY_PHARMA_SYMBOLS,
  saveCustomUniverseSymbols,
  ScreenerUniverseKey,
  UNIVERSE_LABELS,
  UniverseStockMeta,
} from '../data/indianUniverses';
import {
  ChartinkPromptItem,
  compileChartinkFormula,
  computeHoverPreviewSeries,
  detectFormulaTimeframeHint,
  evaluateFormulaOnCandles,
  FormulaMetricSnapshot,
  loadAllChartinkPrompts,
  resetAllChartinkPrompts,
  saveAllChartinkPrompts,
} from '../engine/chartinkFormula';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatCompactNumber, formatINR } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { OHLCVCandle, Timeframe } from '../types/tradeforge';

interface ChartinkScreenerViewProps {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
  onOpenChartStudio: (symbol: string, timeframe?: Timeframe) => void;
  onPlanTrade: (symbol: string, strategyName?: string) => void;
}

interface MatchedStockRow {
  symbol: string;
  name: string;
  sector: string;
  metrics: FormulaMetricSnapshot;
  candles: OHLCVCandle[];
  isLiveTf: boolean;
}

const TIMEFRAMES: Timeframe[] = ['1D', '1W', '1H', '15m', '5m'];

// ---------------------------------------------------------------------------
// Crisp Zero-Lag SVG Candlestick + Indicators Hover Preview Card
// ---------------------------------------------------------------------------

const IST_OFFSET_SEC = 19_800;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatIstPreviewTime(unixSec: number, tf: Timeframe): string {
  const d = new Date((unixSec + IST_OFFSET_SEC) * 1000);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mon = SHORT_MONTHS[d.getUTCMonth()];
  if (tf === '1D' || tf === '1W') {
    return `${dd} ${mon}`;
  }
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${dd} ${mon} ${hh}:${mm}`;
}

interface HoverChartPreviewProps {
  row: MatchedStockRow;
  timeframe: Timeframe;
  anchorRect: { top: number; bottom: number; left: number; right: number };
  matchedPrompts?: string[];
}

function HoverChartPreview({ row, timeframe, anchorRect, matchedPrompts }: HoverChartPreviewProps) {
  const series = useMemo(
    () => computeHoverPreviewSeries(row.candles, timeframe, 48),
    [row.candles, timeframe]
  );

  if (!series || series.candles.length < 2) return null;

  const cardW = 404;
  const cardH = 318;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  // Position cleanly near hovered row without overlapping symbol column or clipping viewport
  let left = anchorRect.left + 210;
  if (left + cardW > vw - 16) {
    left = Math.max(16, vw - cardW - 16);
  }
  let top = anchorRect.bottom + 8;
  if (top + cardH > vh - 16) {
    top = Math.max(16, anchorRect.top - cardH - 8);
  }

  const svgW = 380;
  const svgH = 148;
  const padL = 6;
  const padR = 54;
  const padT = 8;
  const padB = 26; // space for bottom volume histogram
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const bars = series.candles;
  let minP = Infinity;
  let maxP = -Infinity;
  let maxVol = 1;

  for (let i = 0; i < bars.length; i++) {
    const c = bars[i];
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
    if (c.volume > maxVol) maxVol = c.volume;
    const bu = series.bbUpper[i];
    const bl = series.bbLower[i];
    const st = series.supertrendVal[i];
    const e9 = series.ema9[i];
    const e21 = series.ema21[i];
    if (bu !== null && bu > maxP) maxP = bu;
    if (bl !== null && bl < minP) minP = bl;
    if (st !== null) {
      if (st > maxP) maxP = st;
      if (st < minP) minP = st;
    }
    if (e9 !== null) {
      if (e9 > maxP) maxP = e9;
      if (e9 < minP) minP = e9;
    }
    if (e21 !== null) {
      if (e21 > maxP) maxP = e21;
      if (e21 < minP) minP = e21;
    }
  }

  const rawRange = Math.max(0.05, maxP - minP);
  // Only plot SMA 200 if it sits close enough to candles not to distort the Y-scale
  const sma200Visible = series.sma200.map((v) =>
    v !== null && v >= minP - rawRange * 0.6 && v <= maxP + rawRange * 0.6 ? v : null
  );
  const hasSma200Visible = sma200Visible.some((v) => v !== null);
  for (const v of sma200Visible) {
    if (v !== null) {
      if (v > maxP) maxP = v;
      if (v < minP) minP = v;
    }
  }

  const rangeP = Math.max(0.05, maxP - minP);
  const yMin = minP - rangeP * 0.05;
  const yMax = maxP + rangeP * 0.05;
  const ySpan = Math.max(0.05, yMax - yMin);

  const xAt = (idx: number) =>
    padL + ((idx + 0.5) / bars.length) * plotW;
  const yAt = (price: number) =>
    padT + ((yMax - price) / ySpan) * plotH;

  const stepW = plotW / bars.length;
  const bodyW = Math.max(2, Math.min(7, stepW * 0.65));

  const buildPolyline = (arr: (number | null)[]) => {
    const pts: string[] = [];
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v !== null && Number.isFinite(v)) {
        pts.push(`${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
      }
    }
    return pts.join(' ');
  };

  // Bollinger band shaded area polygon
  const bbTopPts: string[] = [];
  const bbBotPts: string[] = [];
  for (let i = 0; i < bars.length; i++) {
    const u = series.bbUpper[i];
    const l = series.bbLower[i];
    if (u !== null && l !== null) {
      bbTopPts.push(`${xAt(i).toFixed(1)},${yAt(u).toFixed(1)}`);
      bbBotPts.push(`${xAt(i).toFixed(1)},${yAt(l).toFixed(1)}`);
    }
  }
  const bbPoly =
    bbTopPts.length >= 2 ? [...bbTopPts, ...bbBotPts.slice().reverse()].join(' ') : '';

  const bbUpperLine = buildPolyline(series.bbUpper);
  const bbLowerLine = buildPolyline(series.bbLower);
  const ema9Line = buildPolyline(series.ema9);
  const ema21Line = buildPolyline(series.ema21);
  const ema20Line = buildPolyline(series.ema20);
  const sma200Line = hasSma200Visible ? buildPolyline(sma200Visible) : '';
  const vwapLine = buildPolyline(series.vwap);

  // Split Supertrend into bullish (green) & bearish (red) contiguous segments
  const stSegments: Array<{ dir: 1 | -1; points: string }> = [];
  let curDir: 1 | -1 | null = null;
  let curPts: string[] = [];
  for (let i = 0; i < bars.length; i++) {
    const v = series.supertrendVal[i];
    const d = series.supertrendDir[i];
    if (v === null || (d !== 1 && d !== -1)) {
      if (curDir !== null && curPts.length >= 2) {
        stSegments.push({ dir: curDir, points: curPts.join(' ') });
      }
      curDir = null;
      curPts = [];
      continue;
    }
    if (curDir !== d) {
      if (curDir !== null && curPts.length >= 2) {
        stSegments.push({ dir: curDir, points: curPts.join(' ') });
      }
      curDir = d;
      curPts = [`${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`];
    } else {
      curPts.push(`${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
    }
  }
  if (curDir !== null && curPts.length >= 2) {
    stSegments.push({ dir: curDir, points: curPts.join(' ') });
  }

  // RSI(14) Mini Sub-Strip geometry
  const rsiH = 34;
  const rsiY = (val: number) => 4 + ((100 - Math.max(0, Math.min(100, val))) / 100) * (rsiH - 8);
  const rsiPts: string[] = [];
  for (let i = 0; i < series.rsi14.length; i++) {
    const rv = series.rsi14[i];
    if (rv !== null && Number.isFinite(rv)) {
      rsiPts.push(`${xAt(i).toFixed(1)},${rsiY(rv).toFixed(1)}`);
    }
  }
  const rsiLine = rsiPts.join(' ');

  const firstBar = bars[0];
  const midBar = bars[Math.floor(bars.length / 2)];
  const lastBar = bars[bars.length - 1];
  const lastY = yAt(lastBar.close);
  const isUp = row.metrics.changePct >= 0;

  return (
    <div
      style={{ top, left, width: cardW }}
      className="fixed z-[80] pointer-events-none rounded-xl border border-line bg-surface shadow-2xl overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-line bg-surface-secondary/60 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-ink text-xs">{row.symbol}</span>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-primary-soft text-primary font-semibold">
              {timeframe}
            </span>
            {row.isLiveTf && (
              <span className="font-mono text-[9.5px] text-success font-semibold">LIVE</span>
            )}
            {matchedPrompts && matchedPrompts.length >= 2 && (
              <span className="font-mono text-[9.5px] text-primary font-semibold">
                · {matchedPrompts.length} signals
              </span>
            )}
          </div>
          <div className="text-[10.5px] text-ink-muted truncate">{row.name}</div>
        </div>
        <div className="text-right font-mono tabular-nums shrink-0">
          <div className="font-bold text-ink">{formatINR(row.metrics.close)}</div>
          <div
            className="text-[10.5px] font-semibold"
            style={{ color: isUp ? '#089981' : '#F23645' }}
          >
            {isUp ? '+' : ''}
            {row.metrics.changePct.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Candlestick + Overlay SVG + RSI Sub-Strip */}
      <div className="px-3 pt-2 pb-1.5 bg-surface space-y-1">
        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} className="block w-full">
          {/* Subtle horizontal grid */}
          {[0.25, 0.5, 0.75].map((f) => {
            const gy = padT + plotH * f;
            const gp = yMax - ySpan * f;
            return (
              <g key={f}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={padL + plotW}
                  y2={gy}
                  stroke="currentColor"
                  strokeOpacity={0.09}
                  strokeDasharray="2 3"
                />
                <text
                  x={padL + plotW + 4}
                  y={gy + 3}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  fill="currentColor"
                  fillOpacity={0.45}
                >
                  {gp >= 1000 ? gp.toFixed(0) : gp.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Bollinger Bands(20,2) Shaded Area + Lines */}
          {bbPoly && <polygon points={bbPoly} fill="#2962FF" fillOpacity={0.06} />}
          {bbUpperLine && (
            <polyline
              points={bbUpperLine}
              fill="none"
              stroke="#2962FF"
              strokeWidth={0.95}
              strokeOpacity={0.42}
              strokeDasharray="3 2"
            />
          )}
          {bbLowerLine && (
            <polyline
              points={bbLowerLine}
              fill="none"
              stroke="#2962FF"
              strokeWidth={0.95}
              strokeOpacity={0.42}
              strokeDasharray="3 2"
            />
          )}

          {/* SMA 200 (when near visible price band) */}
          {sma200Line && (
            <polyline
              points={sma200Line}
              fill="none"
              stroke="#8B5CF6"
              strokeWidth={1.15}
              strokeDasharray="4 2"
              strokeOpacity={0.85}
            />
          )}

          {/* VWAP */}
          {vwapLine && (
            <polyline
              points={vwapLine}
              fill="none"
              stroke="#0EA5E9"
              strokeWidth={1.05}
              strokeDasharray="2 2"
              strokeOpacity={0.85}
            />
          )}

          {/* EMA 9 & EMA 21 */}
          {ema9Line && (
            <polyline
              points={ema9Line}
              fill="none"
              stroke="#2962FF"
              strokeWidth={1.1}
              strokeOpacity={0.9}
            />
          )}
          {ema21Line && (
            <polyline
              points={ema21Line}
              fill="none"
              stroke="#EF4444"
              strokeWidth={1.1}
              strokeOpacity={0.85}
            />
          )}

          {/* EMA 20 */}
          {ema20Line && (
            <polyline
              points={ema20Line}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={1.1}
              strokeOpacity={0.85}
            />
          )}

          {/* Supertrend(10,3) */}
          {stSegments.map((seg, i) => (
            <polyline
              key={i}
              points={seg.points}
              fill="none"
              stroke={seg.dir === 1 ? '#089981' : '#F23645'}
              strokeWidth={1.25}
            />
          ))}

          {/* Volume Histogram at Bottom */}
          {bars.map((c, i) => {
            const x = xAt(i);
            const vhPx = Math.max(1, (c.volume / maxVol) * (padB - 5));
            const up = c.close >= c.open;
            return (
              <rect
                key={`v-${i}`}
                x={x - bodyW / 2}
                y={svgH - 2 - vhPx}
                width={bodyW}
                height={vhPx}
                fill={up ? '#089981' : '#F23645'}
                fillOpacity={0.3}
              />
            );
          })}

          {/* Candlesticks */}
          {bars.map((c, i) => {
            const x = xAt(i);
            const yH = yAt(c.high);
            const yL = yAt(c.low);
            const yO = yAt(c.open);
            const yC = yAt(c.close);
            const up = c.close >= c.open;
            const color = up ? '#089981' : '#F23645';
            const topBody = Math.min(yO, yC);
            const hBody = Math.max(1.2, Math.abs(yC - yO));
            return (
              <g key={`c-${i}`}>
                <line x1={x} y1={yH} x2={x} y2={yL} stroke={color} strokeWidth={1} />
                <rect
                  x={x - bodyW / 2}
                  y={topBody}
                  width={bodyW}
                  height={hBody}
                  fill={color}
                />
              </g>
            );
          })}

          {/* Latest Close Price Line & Right Axis Tag */}
          <line
            x1={padL}
            y1={lastY}
            x2={padL + plotW}
            y2={lastY}
            stroke={isUp ? '#089981' : '#F23645'}
            strokeWidth={0.9}
            strokeDasharray="2 2"
          />
          <rect
            x={padL + plotW + 2}
            y={Math.max(2, Math.min(svgH - 18, lastY - 7))}
            width={50}
            height={14}
            rx={3}
            fill={isUp ? '#089981' : '#F23645'}
          />
          <text
            x={padL + plotW + 27}
            y={Math.max(12, Math.min(svgH - 8, lastY + 3))}
            textAnchor="middle"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fill="#FFFFFF"
          >
            {lastBar.close >= 1000 ? lastBar.close.toFixed(0) : lastBar.close.toFixed(1)}
          </text>
        </svg>

        {/* RSI(14) Mini Sub-Strip */}
        <svg width={svgW} height={rsiH} viewBox={`0 0 ${svgW} ${rsiH}`} className="block w-full border-t border-line/60">
          <line
            x1={padL}
            y1={rsiY(70)}
            x2={padL + plotW}
            y2={rsiY(70)}
            stroke="#F23645"
            strokeOpacity={0.35}
            strokeDasharray="2 2"
          />
          <line
            x1={padL}
            y1={rsiY(35)}
            x2={padL + plotW}
            y2={rsiY(35)}
            stroke="#089981"
            strokeOpacity={0.4}
            strokeDasharray="2 2"
          />
          {rsiLine && (
            <polyline
              points={rsiLine}
              fill="none"
              stroke="#7C3AED"
              strokeWidth={1.2}
            />
          )}
          <text
            x={padL + 2}
            y={10}
            fontSize="8"
            fontFamily="JetBrains Mono, monospace"
            fill="currentColor"
            fillOpacity={0.5}
          >
            RSI(14)
          </text>
          <text
            x={padL + plotW + 4}
            y={rsiY(row.metrics.rsi14 ?? 50) + 3}
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
            fill={
              row.metrics.rsi14 !== null && row.metrics.rsi14 < 35
                ? '#089981'
                : row.metrics.rsi14 !== null && row.metrics.rsi14 > 70
                  ? '#F23645'
                  : '#7C3AED'
            }
          >
            {row.metrics.rsi14 !== null ? row.metrics.rsi14.toFixed(1) : '—'}
          </text>
        </svg>

        {/* IST Timeline Labels */}
        <div className="flex items-center justify-between text-[9.5px] font-mono text-ink-muted pr-[52px]">
          <span>{formatIstPreviewTime(firstBar.time, timeframe)}</span>
          <span>{formatIstPreviewTime(midBar.time, timeframe)}</span>
          <span>{formatIstPreviewTime(lastBar.time, timeframe)} IST</span>
        </div>

        {/* Overlay Legend */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5 text-[9.5px] font-mono text-ink-muted">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-2.5 inline-block rounded bg-[#2962FF]" />
            EMA9
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-2.5 inline-block rounded bg-[#EF4444]" />
            EMA21
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-2.5 inline-block rounded bg-[#F59E0B]" />
            EMA20
          </span>
          {hasSma200Visible && (
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-2.5 inline-block rounded bg-[#8B5CF6]" />
              SMA200
            </span>
          )}
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-2.5 inline-block rounded bg-[#0EA5E9]" />
            VWAP
          </span>
          <span className="flex items-center gap-1">
            <span
              className="h-1.5 w-2.5 inline-block rounded"
              style={{
                backgroundColor:
                  row.metrics.supertrendDir === 'bearish' ? '#F23645' : '#089981',
              }}
            />
            ST(10,3)
          </span>
        </div>
      </div>

      {/* Footer Metrics */}
      <div className="px-3 py-1.5 border-t border-line bg-surface-secondary/40 flex items-center justify-between text-[10.5px] font-mono">
        <span className="text-ink-muted">
          VWAP{' '}
          <strong className="text-ink">
            {row.metrics.distVwapPct !== null
              ? `${row.metrics.distVwapPct >= 0 ? '+' : ''}${row.metrics.distVwapPct.toFixed(2)}%`
              : '—'}
          </strong>{' '}
          · EMA20{' '}
          <strong className="text-ink">
            {row.metrics.distEma20Pct !== null
              ? `${row.metrics.distEma20Pct >= 0 ? '+' : ''}${row.metrics.distEma20Pct.toFixed(2)}%`
              : '—'}
          </strong>
        </span>
        <span className="font-sans text-primary font-medium">Click for {timeframe} Chart</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Chartink Formula Screener View
// ---------------------------------------------------------------------------

export function ChartinkScreenerView({
  store,
  onSelectStock,
  onOpenChartStudio,
  onPlanTrade,
}: ChartinkScreenerViewProps) {
  const chartinkDefaults = store.workspaceDefaults.chartink;

  // Editable Prompt Library (all 9 defaults + user edits + custom prompts)
  const [prompts, setPrompts] = useState<ChartinkPromptItem[]>(() => loadAllChartinkPrompts());
  const savedPage = useMemo(() => {
    const all = loadAllChartinkPrompts();
    const defaultPrompt =
      (chartinkDefaults.defaultPromptId
        ? all.find((p) => p.id === chartinkDefaults.defaultPromptId)
        : null) ??
      all[0] ??
      null;
    const loaded = loadPageState<{
      selectedPromptId: string;
      useAltPrompt: boolean;
      formulaText: string;
      timeframe: Timeframe;
      crossoverLookback: 1 | 3 | 5;
      universeKey: ScreenerUniverseKey;
      sectorFilter: string;
      confluenceOnly: boolean;
      autoRescanSec: 0 | 30 | 60;
      searchQuery: string;
      sortBy: 'changePct' | 'rsi14' | 'distVwapPct' | 'volRatio' | 'symbol';
      sortAsc: boolean;
    }>('chartink-screener', {
      selectedPromptId: defaultPrompt?.id ?? '',
      useAltPrompt: false,
      formulaText: defaultPrompt?.prompt ?? '',
      timeframe: chartinkDefaults.defaultTimeframe,
      crossoverLookback: chartinkDefaults.crossoverLookback,
      universeKey: chartinkDefaults.defaultUniverse,
      sectorFilter: 'ALL',
      confluenceOnly: chartinkDefaults.confluenceOnly,
      autoRescanSec: chartinkDefaults.autoRescanSec,
      searchQuery: '',
      sortBy: chartinkDefaults.defaultSortBy,
      sortAsc: chartinkDefaults.defaultSortAsc,
    });
    const validPrompt = all.find((p) => p.id === loaded.selectedPromptId) ?? defaultPrompt;
    return {
      ...loaded,
      selectedPromptId: validPrompt?.id ?? loaded.selectedPromptId,
      formulaText: loaded.formulaText?.trim() ? loaded.formulaText : (validPrompt?.prompt ?? ''),
    };
    // Only read once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [selectedPromptId, setSelectedPromptId] = useState<string>(() => savedPage.selectedPromptId);
  const [useAltPrompt, setUseAltPrompt] = useState(() => savedPage.useAltPrompt);
  const [formulaText, setFormulaText] = useState<string>(() => savedPage.formulaText);
  const [timeframe, setTimeframe] = useState<Timeframe>(() => savedPage.timeframe);
  const [crossoverLookback, setCrossoverLookback] = useState<1 | 3 | 5>(
    () => savedPage.crossoverLookback
  );

  // Stock Universe Selection (NIFTY 50, NIFTY 100, NIFTY 200, Sectoral, Tracked, Custom)
  const [universeKey, setUniverseKey] = useState<ScreenerUniverseKey>(() => savedPage.universeKey);
  const [customUniverse, setCustomUniverse] = useState<UniverseStockMeta[]>(() =>
    loadCustomUniverseSymbols()
  );
  const [showUniverseEditor, setShowUniverseEditor] = useState(false);
  const [customSymbolsInput, setCustomSymbolsInput] = useState('');

  // Prompt Inline Edit Modal/Panel
  const [editingPromptId, setEditingPromptId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrimaryFormula, setEditPrimaryFormula] = useState('');
  const [editAltFormula, setEditAltFormula] = useState('');
  const [editDefaultTf, setEditDefaultTf] = useState<Timeframe>('1D');
  const [editDirection, setEditDirection] = useState<'bullish' | 'bearish' | 'neutral'>('bullish');
  const [editDescription, setEditDescription] = useState('');

  // Save As New Prompt state
  const [showSaveNewForm, setShowSaveNewForm] = useState(false);
  const [newPromptName, setNewPromptName] = useState('');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Table Filters, Auto-Rescan & Hover Preview
  const [sectorFilter, setSectorFilter] = useState<string>(() => savedPage.sectorFilter);
  const [confluenceOnly, setConfluenceOnly] = useState(() => savedPage.confluenceOnly);
  const [autoRescanSec, setAutoRescanSec] = useState<0 | 30 | 60>(() => savedPage.autoRescanSec);
  const [searchQuery, setSearchQuery] = useState(() => savedPage.searchQuery);
  const [sortBy, setSortBy] = useState<'changePct' | 'rsi14' | 'distVwapPct' | 'volRatio' | 'symbol'>(
    () => savedPage.sortBy
  );
  const [sortAsc, setSortAsc] = useState(() => savedPage.sortAsc);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [addedWatchSymbol, setAddedWatchSymbol] = useState<string | null>(null);
  const [bulkAddingWatchlist, setBulkAddingWatchlist] = useState(false);

  // Always persist last Chartink page settings automatically
  useEffect(() => {
    savePageState('chartink-screener', {
      selectedPromptId,
      useAltPrompt,
      formulaText,
      timeframe,
      crossoverLookback,
      universeKey,
      sectorFilter,
      confluenceOnly,
      autoRescanSec,
      searchQuery,
      sortBy,
      sortAsc,
    });
  }, [
    selectedPromptId,
    useAltPrompt,
    formulaText,
    timeframe,
    crossoverLookback,
    universeKey,
    sectorFilter,
    confluenceOnly,
    autoRescanSec,
    searchQuery,
    sortBy,
    sortAsc,
  ]);
  const [openingSymbol, setOpeningSymbol] = useState<string | null>(null);
  const [hoveredPreview, setHoveredPreview] = useState<{
    symbol: string;
    rect: { top: number; bottom: number; left: number; right: number };
  } | null>(null);

  // Live Candle Cache across ALL universes & timeframes: key = `${exchange}:${symbol}:${timeframe}`
  const [liveCandleCache, setLiveCandleCache] = useState<Record<string, OHLCVCandle[]>>({});
  const [isLoadingUniverse, setIsLoadingUniverse] = useState(false);
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number } | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const showToast = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(null), 2200);
  };

  const activePromptItem = useMemo(
    () => prompts.find((p) => p.id === selectedPromptId) ?? null,
    [prompts, selectedPromptId]
  );

  // Resolve active stock universe list
  const universeStocks = useMemo<UniverseStockMeta[]>(() => {
    switch (universeKey) {
      case 'NIFTY_50':
        return NIFTY_50_SYMBOLS;
      case 'NIFTY_NEXT_50':
        return NIFTY_NEXT_50_SYMBOLS;
      case 'NIFTY_100':
        return NIFTY_100_SYMBOLS;
      case 'NIFTY_200':
        return NIFTY_200_SYMBOLS;
      case 'NIFTY_BANK':
        return NIFTY_BANK_SYMBOLS;
      case 'NIFTY_IT':
        return NIFTY_IT_SYMBOLS;
      case 'NIFTY_PHARMA':
        return NIFTY_PHARMA_SYMBOLS;
      case 'NIFTY_AUTO':
        return NIFTY_AUTO_SYMBOLS;
      case 'CUSTOM':
        return customUniverse;
      case 'TRACKED':
      default:
        return store.instruments.map((inst) => ({
          symbol: inst.symbol,
          name: inst.companyName,
          sector: inst.sector,
        }));
    }
  }, [universeKey, customUniverse, store.instruments]);

  const sectors = useMemo(() => {
    const set = new Set(universeStocks.map((i) => i.sector));
    return ['ALL', ...Array.from(set).sort()];
  }, [universeStocks]);

  // Reset sector filter if chosen sector isn't in new universe
  useEffect(() => {
    if (sectorFilter !== 'ALL' && !sectors.includes(sectorFilter)) {
      setSectorFilter('ALL');
    }
  }, [sectors, sectorFilter]);

  // Resolve candles for any stock in the active universe at the active timeframe
  const getCandlesForSymbol = useCallback(
    (symbol: string, tf: Timeframe): { candles: OHLCVCandle[]; isLiveTf: boolean } => {
      const key = `${store.activeExchange}:${symbol}:${tf}`;
      const cached = liveCandleCache[key];
      if (cached && cached.length >= 10) {
        return { candles: cached, isLiveTf: true };
      }
      if (tf === '1D') {
        const snap = store.dailySnapshotsBySymbol[symbol];
        if (snap && snap.candles.length >= 10) {
          return { candles: snap.candles, isLiveTf: true };
        }
      } else {
        const fallbackSnap = store.getSnapshotForTimeframe(symbol, tf);
        if (fallbackSnap && fallbackSnap.candles.length >= 10) {
          return { candles: fallbackSnap.candles, isLiveTf: false };
        }
      }
      return { candles: [], isLiveTf: false };
    },
    [store, liveCandleCache]
  );

  // Count how many stocks in the active universe currently have live candles loaded for `timeframe`
  const loadedLiveCount = useMemo(() => {
    let count = 0;
    for (const s of universeStocks) {
      const key = `${store.activeExchange}:${s.symbol}:${timeframe}`;
      if (liveCandleCache[key]?.length >= 10) {
        count++;
      } else if (timeframe === '1D' && store.dailySnapshotsBySymbol[s.symbol]?.candles.length >= 10) {
        count++;
      }
    }
    return count;
  }, [universeStocks, store.activeExchange, timeframe, liveCandleCache, store.dailySnapshotsBySymbol]);

  // Progressive concurrent live candle loader for the active (universe, timeframe)
  const loadLiveUniverseData = useCallback(
    async (stocks: UniverseStockMeta[], tf: Timeframe, forceRefresh = false) => {
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      const controller = new AbortController();
      fetchAbortRef.current = controller;

      const missing = forceRefresh
        ? stocks
        : stocks.filter((s) => {
            const key = `${store.activeExchange}:${s.symbol}:${tf}`;
            if (liveCandleCache[key]?.length >= 10) return false;
            if (tf === '1D' && store.dailySnapshotsBySymbol[s.symbol]?.candles.length >= 10) {
              return false;
            }
            return true;
          });

      if (missing.length === 0) {
        setIsLoadingUniverse(false);
        setLoadProgress(null);
        return;
      }

      setIsLoadingUniverse(true);
      const alreadyLoaded = stocks.length - missing.length;
      setLoadProgress({ done: alreadyLoaded, total: stocks.length });

      const range =
        tf === '5m' ? '5d' : tf === '15m' ? '1mo' : tf === '1H' ? '1mo' : tf === '1W' ? '5y' : '1y';
      const batchSize = 8;
      let done = alreadyLoaded;

      for (let i = 0; i < missing.length; i += batchSize) {
        if (controller.signal.aborted) break;
        const batch = missing.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (item) => {
            try {
              const url = `/api/market/chart?symbol=${encodeURIComponent(
                item.symbol
              )}&exchange=${encodeURIComponent(
                store.activeExchange
              )}&timeframe=${encodeURIComponent(tf)}&range=${encodeURIComponent(range)}${
                forceRefresh ? '&refresh=1' : ''
              }`;
              const res = await fetch(url, { signal: controller.signal });
              if (!res.ok) return null;
              const json = (await res.json()) as { candles?: OHLCVCandle[] };
              if (Array.isArray(json.candles) && json.candles.length >= 10) {
                return { symbol: item.symbol, candles: json.candles };
              }
              return null;
            } catch {
              return null;
            }
          })
        );

        if (controller.signal.aborted) break;

        setLiveCandleCache((prev) => {
          const next = { ...prev };
          for (const r of results) {
            if (r) {
              next[`${store.activeExchange}:${r.symbol}:${tf}`] = r.candles;
            }
          }
          return next;
        });

        done += batch.length;
        setLoadProgress({ done: Math.min(done, stocks.length), total: stocks.length });
      }

      if (!controller.signal.aborted) {
        setIsLoadingUniverse(false);
      }
    },
    [store.activeExchange, store.dailySnapshotsBySymbol, liveCandleCache]
  );

  // Automatically fetch live candles whenever Universe, Timeframe, or Exchange changes!
  useEffect(() => {
    void loadLiveUniverseData(universeStocks, timeframe, false);
    return () => {
      fetchAbortRef.current?.abort();
    };
    // Intentionally keyed on universe/timeframe/exchange changes so live cache updates don't re-trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [universeKey, customUniverse, timeframe, store.activeExchange]);

  // Live Auto-Rescan Timer (30s / 60s) for active intraday scanning
  useEffect(() => {
    if (autoRescanSec <= 0) return;
    const timer = window.setInterval(() => {
      if (!isLoadingUniverse) {
        void loadLiveUniverseData(universeStocks, timeframe, true);
      }
    }, autoRescanSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoRescanSec, isLoadingUniverse, loadLiveUniverseData, universeStocks, timeframe]);

  // Stop active batch fetch
  const handleStopLoading = () => {
    fetchAbortRef.current?.abort();
    setIsLoadingUniverse(false);
  };

  // Select a prompt from the left library
  const handleSelectPrompt = (item: ChartinkPromptItem, pickAlt = false) => {
    setSelectedPromptId(item.id);
    setEditingPromptId(null);
    const shouldUseAlt = pickAlt && Boolean(item.altPrompt);
    setUseAltPrompt(shouldUseAlt);
    const nextFormula = shouldUseAlt && item.altPrompt ? item.altPrompt : item.prompt;
    setFormulaText(nextFormula);
    if (shouldUseAlt && item.altTimeframe) {
      setTimeframe(item.altTimeframe);
    } else if (!pickAlt && item.defaultTimeframe) {
      setTimeframe(item.defaultTimeframe);
    }
  };

  // Open full inline editor for any prompt (built-in or custom)
  const handleStartEditPrompt = (item: ChartinkPromptItem) => {
    setSelectedPromptId(item.id);
    setEditingPromptId(item.id);
    setEditName(item.name);
    setEditPrimaryFormula(item.prompt);
    setEditAltFormula(item.altPrompt ?? '');
    setEditDefaultTf(item.defaultTimeframe);
    setEditDirection(item.direction);
    setEditDescription(item.description);
  };

  const handleSaveEditedPrompt = () => {
    if (!editingPromptId || !editName.trim() || !editPrimaryFormula.trim()) return;
    const checkPrimary = compileChartinkFormula(editPrimaryFormula);
    if (checkPrimary.error) return;
    if (editAltFormula.trim()) {
      const checkAlt = compileChartinkFormula(editAltFormula);
      if (checkAlt.error) return;
    }

    const updated = prompts.map((p) => {
      if (p.id !== editingPromptId) return p;
      const altTrim = editAltFormula.trim();
      return {
        ...p,
        name: editName.trim(),
        prompt: editPrimaryFormula.trim(),
        altPrompt: altTrim || undefined,
        altTimeframe: altTrim ? detectFormulaTimeframeHint(altTrim) ?? '5m' : undefined,
        defaultTimeframe: editDefaultTf,
        direction: editDirection,
        description: editDescription.trim() || p.description,
      };
    });

    setPrompts(updated);
    saveAllChartinkPrompts(updated);
    setFormulaText(useAltPrompt && editAltFormula.trim() ? editAltFormula.trim() : editPrimaryFormula.trim());
    setTimeframe(editDefaultTf);
    setEditingPromptId(null);
    showToast(`Updated "${editName.trim()}"`);
  };

  // Quick 1-click update of currently active prompt directly from the live formula bar
  const isFormulaModified = useMemo(() => {
    if (!activePromptItem) return false;
    const baseline =
      useAltPrompt && activePromptItem.altPrompt
        ? activePromptItem.altPrompt
        : activePromptItem.prompt;
    return formulaText.trim() !== baseline.trim();
  }, [activePromptItem, useAltPrompt, formulaText]);

  const handleQuickUpdateActivePrompt = () => {
    if (!activePromptItem || !formulaText.trim() || formulaError) return;
    const updated = prompts.map((p) => {
      if (p.id !== activePromptItem.id) return p;
      if (useAltPrompt && p.altPrompt) {
        return {
          ...p,
          altPrompt: formulaText.trim(),
          altTimeframe: timeframe,
        };
      }
      return {
        ...p,
        prompt: formulaText.trim(),
        defaultTimeframe: timeframe,
      };
    });
    setPrompts(updated);
    saveAllChartinkPrompts(updated);
    showToast(`Updated "${activePromptItem.name}"`);
  };

  // Save as new custom prompt
  const handleSaveAsNewPrompt = () => {
    const cleanName = newPromptName.trim();
    if (!cleanName || !formulaText.trim() || formulaError) return;
    const nextItem: ChartinkPromptItem = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      category: 'Custom',
      direction: 'neutral',
      prompt: formulaText.trim(),
      defaultTimeframe: timeframe,
      description: 'Saved custom Chartink formula scan.',
      isCustom: true,
    };
    const nextList = [...prompts, nextItem];
    setPrompts(nextList);
    saveAllChartinkPrompts(nextList);
    setSelectedPromptId(nextItem.id);
    setUseAltPrompt(false);
    setNewPromptName('');
    setShowSaveNewForm(false);
    showToast(`Saved "${cleanName}"`);
  };

  const handleDeletePrompt = (id: string) => {
    if (prompts.length <= 1) return;
    const nextList = prompts.filter((p) => p.id !== id);
    setPrompts(nextList);
    saveAllChartinkPrompts(nextList);
    if (selectedPromptId === id && nextList[0]) {
      handleSelectPrompt(nextList[0], false);
    }
    if (editingPromptId === id) {
      setEditingPromptId(null);
    }
  };

  const handleResetDefaultPrompts = () => {
    const restored = resetAllChartinkPrompts();
    setPrompts(restored);
    handleSelectPrompt(restored[0], false);
    showToast('Restored default 9 prompts');
  };

  // Custom Universe management (add/update symbols)
  const handleOpenUniverseEditor = () => {
    const sourceList = universeKey === 'CUSTOM' ? customUniverse : universeStocks;
    setCustomSymbolsInput(sourceList.map((s) => s.symbol).join(', '));
    setShowUniverseEditor((v) => !v);
  };

  const handleApplyCustomUniverse = () => {
    const rawTokens = customSymbolsInput
      .split(/[\s,;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9&-]{1,20}$/.test(s));
    const unique = Array.from(new Set(rawTokens));
    if (unique.length === 0) return;
    const nextMeta = unique.map((sym) => lookupUniverseMeta(sym));
    setCustomUniverse(nextMeta);
    saveCustomUniverseSymbols(nextMeta);
    setUniverseKey('CUSTOM');
    setShowUniverseEditor(false);
    showToast(`Updated Custom Universe (${nextMeta.length} stocks)`);
  };

  // Ensure any stock from NIFTY 50 / NIFTY 200 / Custom is registered in store before opening Chart/Research/Planner
  const handleNavigateStock = async (
    symbol: string,
    target: 'chart' | 'research' | 'plan'
  ) => {
    setHoveredPreview(null);
    const exists = store.instruments.some((i) => i.symbol === symbol);
    if (!exists) {
      setOpeningSymbol(symbol);
      await store.addLiveInstrument(symbol);
      setOpeningSymbol(null);
    }
    if (target === 'chart') {
      onOpenChartStudio(symbol, timeframe);
    } else if (target === 'research') {
      onSelectStock(symbol);
    } else {
      onPlanTrade(symbol, activePromptItem?.name ?? 'Chartink Scan');
    }
  };

  // Compile active formula
  const { compiled, error: formulaError } = useMemo(
    () => compileChartinkFormula(formulaText),
    [formulaText]
  );

  const formulaTfHint = useMemo(() => detectFormulaTimeframeHint(formulaText), [formulaText]);

  // Evaluate active formula across the selected universe
  const scanOutput = useMemo(() => {
    if (!compiled) {
      return { matches: [] as MatchedStockRow[], scannedCount: 0 };
    }
    const matches: MatchedStockRow[] = [];
    let scannedCount = 0;

    for (const item of universeStocks) {
      if (sectorFilter !== 'ALL' && item.sector !== sectorFilter) continue;
      const { candles, isLiveTf } = getCandlesForSymbol(item.symbol, timeframe);
      if (candles.length < 5) continue;
      scannedCount++;

      const { matched, metrics } = evaluateFormulaOnCandles(
        compiled,
        candles,
        timeframe,
        crossoverLookback
      );
      if (matched && metrics) {
        matches.push({
          symbol: item.symbol,
          name: item.name,
          sector: item.sector,
          metrics,
          candles,
          isLiveTf,
        });
      }
    }

    return { matches, scannedCount };
  }, [compiled, universeStocks, sectorFilter, getCandlesForSymbol, timeframe, crossoverLookback]);

  // Pre-compute match counts for every prompt AND multi-prompt confluence map in one pass
  const { promptMatchCounts, symbolMatchedPrompts } = useMemo(() => {
    const counts: Record<string, number> = {};
    const bySymbol: Record<string, string[]> = {};
    for (const item of prompts) {
      const { compiled: c } = compileChartinkFormula(item.prompt);
      if (!c) {
        counts[item.id] = 0;
        continue;
      }
      let hit = 0;
      for (const stock of universeStocks) {
        const { candles } = getCandlesForSymbol(stock.symbol, timeframe);
        if (candles.length < 5) continue;
        const { matched } = evaluateFormulaOnCandles(c, candles, timeframe, crossoverLookback);
        if (matched) {
          hit++;
          if (!bySymbol[stock.symbol]) bySymbol[stock.symbol] = [];
          bySymbol[stock.symbol].push(item.name);
        }
      }
      counts[item.id] = hit;
    }
    return { promptMatchCounts: counts, symbolMatchedPrompts: bySymbol };
  }, [prompts, universeStocks, getCandlesForSymbol, timeframe, crossoverLookback]);

  const confluenceHitCount = useMemo(
    () =>
      scanOutput.matches.filter((r) => (symbolMatchedPrompts[r.symbol]?.length ?? 0) >= 2).length,
    [scanOutput.matches, symbolMatchedPrompts]
  );

  // Filter & sort matched rows
  const displayedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = scanOutput.matches.filter((r) => {
      if (confluenceOnly && (symbolMatchedPrompts[r.symbol]?.length ?? 0) < 2) {
        return false;
      }
      if (!q) return true;
      return (
        r.symbol.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q)
      );
    });

    return filtered.slice().sort((a, b) => {
      let diff = 0;
      if (sortBy === 'symbol') {
        diff = a.symbol.localeCompare(b.symbol);
      } else if (sortBy === 'changePct') {
        diff = a.metrics.changePct - b.metrics.changePct;
      } else if (sortBy === 'rsi14') {
        diff = (a.metrics.rsi14 ?? 50) - (b.metrics.rsi14 ?? 50);
      } else if (sortBy === 'distVwapPct') {
        diff = Math.abs(a.metrics.distVwapPct ?? 999) - Math.abs(b.metrics.distVwapPct ?? 999);
      } else if (sortBy === 'volRatio') {
        diff = a.metrics.volRatio - b.metrics.volRatio;
      }
      return sortAsc ? diff : -diff;
    });
  }, [scanOutput.matches, searchQuery, confluenceOnly, symbolMatchedPrompts, sortBy, sortAsc]);

  const hoveredRow = useMemo(
    () =>
      hoveredPreview
        ? displayedRows.find((r) => r.symbol === hoveredPreview.symbol) ?? null
        : null,
    [hoveredPreview, displayedRows]
  );

  const handleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortAsc((v) => !v);
    } else {
      setSortBy(col);
      setSortAsc(col === 'symbol' || col === 'distVwapPct' || col === 'rsi14');
    }
  };

  const targetWatchlist = useMemo(() => {
    const preferredId = store.workspaceDefaults.chartink.targetWatchlistId;
    return (
      (preferredId ? store.watchlists.find((w) => w.id === preferredId) : null) ??
      store.watchlists[0] ??
      null
    );
  }, [store.watchlists, store.workspaceDefaults.chartink.targetWatchlistId]);

  const handleSaveCurrentAsDefaults = () => {
    store.updateWorkspaceDefaults(
      {
        chartink: {
          defaultUniverse: universeKey,
          defaultTimeframe: timeframe,
          defaultPromptId: selectedPromptId,
          crossoverLookback,
          autoRescanSec,
          defaultSortBy: sortBy,
          defaultSortAsc: sortAsc,
          confluenceOnly,
        },
      },
      `Saved Chartink defaults (${activeUniverseLabel} · ${timeframe} · ${crossoverLookback} bar lookback).`
    );
  };

  const handleQuickAddWatchlist = async (symbol: string) => {
    if (!targetWatchlist) return;
    if (!store.instruments.some((i) => i.symbol === symbol)) {
      await store.addLiveInstrument(symbol);
    }
    store.addSymbolToWatchlist(
      targetWatchlist.id,
      symbol,
      `Matched Chartink scan: ${activePromptItem?.name ?? formulaText}`
    );
    setAddedWatchSymbol(symbol);
    window.setTimeout(() => setAddedWatchSymbol(null), 1600);
  };

  const handleBulkAddToWatchlist = async () => {
    if (!targetWatchlist || displayedRows.length === 0 || bulkAddingWatchlist) return;
    setBulkAddingWatchlist(true);
    try {
      const batch = displayedRows.slice(0, 25);
      const note = `Chartink (${timeframe}): ${activePromptItem?.name ?? 'Custom Scan'}`;
      for (const r of batch) {
        if (!store.instruments.some((i) => i.symbol === r.symbol)) {
          await store.addLiveInstrument(r.symbol);
        }
        store.addSymbolToWatchlist(targetWatchlist.id, r.symbol, note);
      }
      showToast(`Added ${batch.length} stocks to ${targetWatchlist.name}`);
    } finally {
      setBulkAddingWatchlist(false);
    }
  };

  const handleExportCsv = () => {
    if (displayedRows.length === 0) return;
    const headers = [
      'Symbol',
      'Company',
      'Sector',
      'Universe',
      'Timeframe',
      'Close',
      'Change %',
      'RSI(14)',
      'Supertrend(10,3)',
      'BB Upper(20,2)',
      'BB Lower(20,2)',
      'VWAP',
      'Dist VWAP %',
      'EMA 20',
      'Dist EMA20 %',
      'EMA 9',
      'EMA 21',
      'SMA 200',
      'Volume',
    ];
    const lines = [
      headers.join(','),
      ...displayedRows.map((r) =>
        [
          r.symbol,
          `"${r.name.replace(/"/g, '""')}"`,
          `"${r.sector}"`,
          universeKey,
          timeframe,
          r.metrics.close.toFixed(2),
          r.metrics.changePct.toFixed(2),
          r.metrics.rsi14?.toFixed(2) ?? '',
          r.metrics.supertrendDir ?? '',
          r.metrics.bbUpper?.toFixed(2) ?? '',
          r.metrics.bbLower?.toFixed(2) ?? '',
          r.metrics.vwap?.toFixed(2) ?? '',
          r.metrics.distVwapPct?.toFixed(2) ?? '',
          r.metrics.ema20?.toFixed(2) ?? '',
          r.metrics.distEma20Pct?.toFixed(2) ?? '',
          r.metrics.ema9?.toFixed(2) ?? '',
          r.metrics.ema21?.toFixed(2) ?? '',
          r.metrics.sma200?.toFixed(2) ?? '',
          r.metrics.volume,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-chartink-${universeKey.toLowerCase()}-${timeframe}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeUniverseLabel =
    UNIVERSE_LABELS.find((u) => u.key === universeKey)?.label ?? universeKey;

  const editPrimaryErr = useMemo(
    () => (editingPromptId ? compileChartinkFormula(editPrimaryFormula).error : null),
    [editingPromptId, editPrimaryFormula]
  );
  const editAltErr = useMemo(
    () =>
      editingPromptId && editAltFormula.trim()
        ? compileChartinkFormula(editAltFormula).error
        : null,
    [editingPromptId, editAltFormula]
  );

  return (
    <div className="space-y-4">
      {/* Top Header + Universe + Timeframe Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">
            Chartink Formula Screener
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Scan <span className="font-semibold text-ink">{activeUniverseLabel}</span> (
            {universeStocks.length} {store.activeExchange} stocks) from Daily down to 5m · Hover any stock row to preview its live chart.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Index / Stock Universe Selector */}
          <div className="inline-flex items-center gap-1">
            <select
              value={universeKey}
              onChange={(e) => setUniverseKey(e.target.value as ScreenerUniverseKey)}
              aria-label="Choose stock universe"
              className="h-8 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink focus:outline-none focus:border-primary cursor-pointer"
            >
              {UNIVERSE_LABELS.map((u) => (
                <option key={u.key} value={u.key}>
                  {u.label} ({u.key === 'CUSTOM' ? customUniverse.length : u.key === 'TRACKED' ? store.instruments.length : u.badge})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleOpenUniverseEditor}
              title="Edit / customize stock symbols list"
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                showUniverseEditor
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-line bg-surface text-ink-muted hover:text-ink hover:border-primary/60'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit List</span>
            </button>
          </div>

          {/* Timeline Selector: 1D -> 1W -> 1H -> 15m -> 5m */}
          <div className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5 text-xs">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  timeframe === tf
                    ? 'bg-primary text-white font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Refresh / Stop Live Fetch */}
          {isLoadingUniverse ? (
            <button
              type="button"
              onClick={handleStopLoading}
              title="Stop loading remaining stocks"
              className="h-8 px-2.5 rounded-lg border border-line bg-surface text-ink-muted hover:text-danger-ink text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span className="font-mono tabular-nums">
                {loadProgress?.done ?? 0}/{loadProgress?.total ?? universeStocks.length}
              </span>
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loadLiveUniverseData(universeStocks, timeframe, true)}
              title={`Refresh live ${timeframe} candles for ${activeUniverseLabel}`}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh {timeframe}</span>
            </button>
          )}

          {/* Live Auto-Rescan Interval */}
          <div
            className={`inline-flex items-center gap-1 h-8 rounded-lg border px-2 text-xs ${
              autoRescanSec > 0
                ? 'border-primary bg-primary-soft/50 text-primary'
                : 'border-line bg-surface text-ink-muted'
            }`}
            title="Automatically rescan live candles on interval"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <select
              value={autoRescanSec}
              onChange={(e) => setAutoRescanSec(Number(e.target.value) as 0 | 30 | 60)}
              aria-label="Auto rescan interval"
              className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
            >
              <option value={0}>Auto: Off</option>
              <option value={30}>Auto: 30s</option>
              <option value={60}>Auto: 60s</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleSaveCurrentAsDefaults}
            title="Save current universe, timeframe, prompt, lookback, rescan & sort as your Chartink defaults"
            className="h-8 px-2.5 rounded-lg border border-line bg-surface text-ink-muted hover:text-primary hover:border-primary text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Set Default</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={displayedRows.length === 0}
            className="h-8 px-2.5 rounded-lg border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Live Universe Loading Progress Strip */}
      {isLoadingUniverse && loadProgress && (
        <div className="rounded-lg border border-line bg-surface px-3.5 py-2 flex items-center gap-3 text-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-ink">
                Loading live {store.activeExchange} {timeframe} candles for {activeUniverseLabel}...
              </span>
              <span className="font-mono tabular-nums text-ink-muted">
                {loadProgress.done}/{loadProgress.total} stocks · {scanOutput.matches.length} matched so far
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-secondary overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-200"
                style={{
                  width: `${Math.min(100, Math.round((loadProgress.done / Math.max(1, loadProgress.total)) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Universe Symbol Editor (Update / Customize Nifty 50 / 200 / Custom Symbols) */}
      {showUniverseEditor && (
        <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-ink">Customize Screener Stock List</span>
              <span className="ml-2 text-ink-muted">
                Paste comma-separated NSE/BSE symbols (or seed from an index below) and save to your Custom Universe.
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCustomSymbolsInput(NIFTY_50_SYMBOLS.map((s) => s.symbol).join(', '))
                }
                className="px-2 py-1 rounded border border-line hover:border-primary text-[11px] text-ink-muted hover:text-primary cursor-pointer"
              >
                Load NIFTY 50
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomSymbolsInput(NIFTY_100_SYMBOLS.map((s) => s.symbol).join(', '))
                }
                className="px-2 py-1 rounded border border-line hover:border-primary text-[11px] text-ink-muted hover:text-primary cursor-pointer"
              >
                Load NIFTY 100
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomSymbolsInput(NIFTY_200_SYMBOLS.map((s) => s.symbol).join(', '))
                }
                className="px-2 py-1 rounded border border-line hover:border-primary text-[11px] text-ink-muted hover:text-primary cursor-pointer"
              >
                Load NIFTY 200
              </button>
              <button
                type="button"
                onClick={() => setShowUniverseEditor(false)}
                aria-label="Close universe editor"
                className="p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={customSymbolsInput}
            onChange={(e) => setCustomSymbolsInput(e.target.value)}
            placeholder="RELIANCE, TCS, HDFCBANK, ICICIBANK, INFY, ZOMATO, IREDA, RVNL..."
            className="w-full rounded-lg border border-line bg-surface-secondary/40 px-3 py-2 font-mono text-xs text-ink focus:outline-none focus:border-primary"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUniverseEditor(false)}
              className="h-7 px-2.5 rounded-md text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCustomUniverse}
              className="h-7 px-3 rounded-md bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              Apply & Scan Custom List
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Editable Chartink Prompt Library */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-3 py-2.5 border-b border-line bg-surface-secondary/50 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink">
              Prompts ({prompts.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSaveNewForm(true)}
                title="Add new Chartink prompt"
                className="text-[11px] font-medium text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>New</span>
              </button>
              <span className="text-line">|</span>
              <button
                type="button"
                onClick={handleResetDefaultPrompts}
                title="Restore original 9 Chartink prompts"
                className="text-[11px] text-ink-muted hover:text-ink flex items-center gap-0.5 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-line/60 max-h-[680px] overflow-y-auto">
            {prompts.map((item) => {
              const isActive = item.id === selectedPromptId;
              const hits = promptMatchCounts[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  onClick={() => handleSelectPrompt(item, false)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectPrompt(item, false);
                    }
                  }}
                  className={`group p-3 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-primary-soft/50 border-l-2 border-l-primary'
                      : 'hover:bg-surface-secondary/50 border-l-2 border-l-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              item.direction === 'bullish'
                                ? '#089981'
                                : item.direction === 'bearish'
                                  ? '#F23645'
                                  : '#2962FF',
                          }}
                        />
                        <span
                          className={`text-xs font-semibold leading-snug ${
                            isActive ? 'text-primary' : 'text-ink'
                          }`}
                        >
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10.5px] text-ink-muted line-clamp-2 break-all">
                        {item.prompt}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`font-mono tabular-nums text-xs font-bold ${
                          hits > 0 ? 'text-primary' : 'text-ink-muted/60'
                        }`}
                      >
                        {hits}
                      </span>
                      <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEditPrompt(item);
                          }}
                          title="Edit this prompt"
                          aria-label={`Edit ${item.name}`}
                          className="p-0.5 rounded text-ink-muted hover:text-primary cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {prompts.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePrompt(item.id);
                            }}
                            title="Delete this prompt"
                            aria-label={`Delete ${item.name}`}
                            className="p-0.5 rounded text-ink-muted hover:text-danger-ink cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {item.altPrompt && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectPrompt(item, true);
                        }}
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors cursor-pointer ${
                          isActive && useAltPrompt
                            ? 'border-primary bg-primary text-white'
                            : 'border-line bg-surface text-ink-muted hover:text-ink hover:border-primary/50'
                        }`}
                      >
                        Use {item.altTimeframe ?? '5m'} Alt Prompt
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Workspace: Formula Editor + Results Table */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
          {/* Interactive Formula Editor Card */}
          <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
            {editingPromptId ? (
              /* Full Inline Prompt Editor */
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <Pencil className="h-4 w-4 text-primary" />
                    <span>Edit Chartink Prompt</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingPromptId(null)}
                    aria-label="Cancel prompt edit"
                    className="text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-medium text-ink-muted">Prompt Name</label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 w-full rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-ink-muted">Default TF</label>
                      <select
                        value={editDefaultTf}
                        onChange={(e) => setEditDefaultTf(e.target.value as Timeframe)}
                        className="h-8 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink"
                      >
                        {TIMEFRAMES.map((tf) => (
                          <option key={tf} value={tf}>
                            {tf}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-ink-muted">Bias</label>
                      <select
                        value={editDirection}
                        onChange={(e) =>
                          setEditDirection(e.target.value as 'bullish' | 'bearish' | 'neutral')
                        }
                        className="h-8 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink"
                      >
                        <option value="bullish">Bullish</option>
                        <option value="bearish">Bearish</option>
                        <option value="neutral">Neutral</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-ink-muted">Primary Formula</label>
                  <textarea
                    rows={2}
                    value={editPrimaryFormula}
                    onChange={(e) => setEditPrimaryFormula(e.target.value)}
                    spellCheck={false}
                    className="w-full rounded-md border border-line bg-surface-secondary/40 px-2.5 py-1.5 font-mono text-xs text-ink focus:outline-none focus:border-primary"
                  />
                  {editPrimaryErr && (
                    <div className="text-[11px] text-danger-ink">Syntax error: {editPrimaryErr}</div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-ink-muted">
                    Alt Prompt Formula (optional, e.g. 5m version)
                  </label>
                  <textarea
                    rows={2}
                    value={editAltFormula}
                    onChange={(e) => setEditAltFormula(e.target.value)}
                    spellCheck={false}
                    placeholder="Optional 5 minute alt formula..."
                    className="w-full rounded-md border border-line bg-surface-secondary/40 px-2.5 py-1.5 font-mono text-xs text-ink focus:outline-none focus:border-primary"
                  />
                  {editAltErr && (
                    <div className="text-[11px] text-danger-ink">Alt syntax error: {editAltErr}</div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-ink-muted">Notes / Description</label>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="h-8 w-full rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingPromptId(null)}
                    className="h-8 px-3 rounded-md text-xs text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditedPrompt}
                    disabled={!editName.trim() || Boolean(editPrimaryErr) || Boolean(editAltErr)}
                    className="h-8 px-3.5 rounded-md bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Prompt Changes</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Live Formula Editor */
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Code2 className="h-4 w-4 text-primary shrink-0" />
                    <h2 className="text-sm font-semibold text-ink truncate">
                      {activePromptItem ? activePromptItem.name : 'Custom Chartink Formula'}
                    </h2>
                    {activePromptItem?.altPrompt && (
                      <div className="inline-flex rounded-md border border-line bg-surface-secondary/50 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleSelectPrompt(activePromptItem, false)}
                          className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                            !useAltPrompt
                              ? 'bg-surface text-ink shadow-xs'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          Primary
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectPrompt(activePromptItem, true)}
                          className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                            useAltPrompt
                              ? 'bg-surface text-ink shadow-xs'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {activePromptItem.altTimeframe ?? '5m'} Alt
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {savedToast && (
                      <span className="text-success font-medium flex items-center gap-1 mr-1">
                        <Check className="h-3.5 w-3.5" />
                        {savedToast}
                      </span>
                    )}
                    {isFormulaModified && activePromptItem && !formulaError && (
                      <button
                        type="button"
                        onClick={handleQuickUpdateActivePrompt}
                        className="h-7 px-2.5 rounded-md bg-primary text-white text-xs font-semibold flex items-center gap-1 hover:opacity-95 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Update Prompt</span>
                      </button>
                    )}
                    {activePromptItem && (
                      <button
                        type="button"
                        onClick={() => handleStartEditPrompt(activePromptItem)}
                        className="h-7 px-2.5 rounded-md border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowSaveNewForm((v) => !v)}
                      className="h-7 px-2.5 rounded-md border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Save New</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSyntaxHelp((v) => !v)}
                      className={`h-7 px-2 rounded-md border text-xs flex items-center gap-1 cursor-pointer ${
                        showSyntaxHelp
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Syntax</span>
                    </button>
                  </div>
                </div>

                {activePromptItem?.description && (
                  <p className="text-xs text-ink-muted">{activePromptItem.description}</p>
                )}

                <div className="space-y-1.5">
                  <textarea
                    rows={2}
                    value={formulaText}
                    onChange={(e) => setFormulaText(e.target.value)}
                    spellCheck={false}
                    placeholder="Edit or write any Chartink formula, e.g. close > sma(200) and low <= bollinger lower band(20,2)"
                    className="w-full rounded-lg border border-line bg-surface-secondary/40 px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary resize-y"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2">
                      {formulaError ? (
                        <span className="text-danger-ink font-medium">
                          Syntax error: {formulaError}
                        </span>
                      ) : (
                        <span className="text-success font-medium flex items-center gap-1">
                          <Play className="h-3 w-3 fill-current" />
                          {scanOutput.matches.length} matched / {scanOutput.scannedCount} scanned ·{' '}
                          {activeUniverseLabel} ({timeframe})
                        </span>
                      )}

                      {formulaTfHint && formulaTfHint !== timeframe && (
                        <button
                          type="button"
                          onClick={() => setTimeframe(formulaTfHint)}
                          className="text-primary font-semibold hover:underline cursor-pointer"
                        >
                          Switch timeline to {formulaTfHint} →
                        </button>
                      )}
                    </div>

                    {compiled?.hasCrossover && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-ink-muted">Crossover window:</span>
                        {([1, 3, 5] as const).map((lb) => (
                          <button
                            key={lb}
                            type="button"
                            onClick={() => setCrossoverLookback(lb)}
                            className={`px-2 py-0.5 rounded border font-mono cursor-pointer ${
                              crossoverLookback === lb
                                ? 'border-primary bg-primary-soft text-primary font-semibold'
                                : 'border-line text-ink-muted hover:text-ink'
                            }`}
                          >
                            {lb === 1 ? 'Exact bar' : `Last ${lb} bars`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Inline Save As New Prompt Form */}
                {showSaveNewForm && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                    <input
                      type="text"
                      value={newPromptName}
                      onChange={(e) => setNewPromptName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveAsNewPrompt();
                      }}
                      placeholder="New prompt name (e.g., 5m VWAP Bounce)"
                      className="h-8 flex-1 min-w-[200px] rounded-md border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={handleSaveAsNewPrompt}
                      disabled={!newPromptName.trim() || Boolean(formulaError)}
                      className="h-8 px-3 rounded-md bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                    >
                      Save to Prompt List
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSaveNewForm(false)}
                      className="h-8 px-2 rounded-md text-xs text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {showSyntaxHelp && (
                  <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 text-[11px] space-y-1.5">
                    <div className="font-semibold text-ink">
                      Supported Chartink Formula Functions & Operators
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 font-mono text-ink-muted">
                      <div>Price: open, high, low, close, volume, prev close</div>
                      <div>MAs: sma(200), ema(20), [9 day EMA], [200 day SMA]</div>
                      <div>Bollinger: bollinger upper band(20,2), bollinger lower band(20,2)</div>
                      <div>Trend & Vol: supertrend(10,3) = bullish / bearish, vwap, atr(14)</div>
                      <div>Momentum: rsi(14), abs(x), min(a,b), max(a,b)</div>
                      <div>Logic: AND, OR, NOT, crosses above, crosses below, &gt;, &lt;, &lt;=, &gt;=</div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Search & Sector Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter matched stocks..."
                  className="h-8 w-52 rounded-lg border border-line bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                aria-label="Filter by sector"
                className="h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
              >
                {sectors.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec === 'ALL' ? 'All Sectors' : sec}
                  </option>
                ))}
              </select>

              <label
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer select-none transition-colors ${
                  confluenceOnly
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
                title="Show only stocks matching 2 or more Chartink prompts simultaneously"
              >
                <input
                  type="checkbox"
                  checked={confluenceOnly}
                  onChange={(e) => setConfluenceOnly(e.target.checked)}
                  className="accent-primary cursor-pointer"
                />
                <Layers className="h-3.5 w-3.5" />
                <span>Confluence 2+ ({confluenceHitCount})</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              {displayedRows.length > 0 && targetWatchlist && (
                <button
                  type="button"
                  onClick={() => void handleBulkAddToWatchlist()}
                  disabled={bulkAddingWatchlist}
                  title={`Add matched stocks to ${targetWatchlist.name}`}
                  className="h-7 px-2.5 rounded-md border border-line bg-surface hover:border-primary hover:text-primary text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {bulkAddingWatchlist ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <BookmarkPlus className="h-3 w-3" />
                  )}
                  <span>
                    Add {Math.min(displayedRows.length, 25)} to {targetWatchlist.name}
                  </span>
                </button>
              )}
              <div className="text-ink-muted font-mono tabular-nums">
                <span className="text-ink font-semibold">{displayedRows.length}</span> matches ·{' '}
                <span>
                  {loadedLiveCount}/{universeStocks.length} live {timeframe}
                </span>
              </div>
            </div>
          </div>

          {/* Matched Stocks Results Table (Hover Any Row for Instant Candlestick Chart Preview!) */}
          <div
            className="rounded-xl border border-line bg-surface overflow-hidden"
            onMouseLeave={() => setHoveredPreview(null)}
          >
            {displayedRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-secondary/50 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('symbol')}
                          className="hover:text-ink cursor-pointer"
                        >
                          Stock (Hover Chart) {sortBy === 'symbol' ? (sortAsc ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('changePct')}
                          className="hover:text-ink cursor-pointer"
                        >
                          Price & Chg {sortBy === 'changePct' ? (sortAsc ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th className="py-2.5 px-3">Supertrend (10,3)</th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('rsi14')}
                          className="hover:text-ink cursor-pointer"
                        >
                          RSI(14) {sortBy === 'rsi14' ? (sortAsc ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">BB (20,2)</th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('distVwapPct')}
                          className="hover:text-ink cursor-pointer"
                        >
                          VWAP / EMA20 {sortBy === 'distVwapPct' ? (sortAsc ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('volRatio')}
                          className="hover:text-ink cursor-pointer"
                        >
                          Volume {sortBy === 'volRatio' ? (sortAsc ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {displayedRows.map((row) => {
                      const m = row.metrics;
                      const isUp = m.changePct >= 0;
                      const isHovered = hoveredPreview?.symbol === row.symbol;
                      const bbPos =
                        m.bbUpper !== null && m.close > m.bbUpper
                          ? 'Above Upper'
                          : m.bbLower !== null && m.close < m.bbLower
                            ? 'Below Lower'
                            : 'Inside Band';
                      return (
                        <tr
                          key={row.symbol}
                          onMouseEnter={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setHoveredPreview({
                              symbol: row.symbol,
                              rect: {
                                top: rect.top,
                                bottom: rect.bottom,
                                left: rect.left,
                                right: rect.right,
                              },
                            });
                          }}
                          className={`transition-colors ${
                            isHovered ? 'bg-primary-soft/30' : 'hover:bg-surface-secondary/40'
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => void handleNavigateStock(row.symbol, 'chart')}
                              className="text-left group cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-ink group-hover:text-primary">
                                  {row.symbol}
                                </span>
                                {openingSymbol === row.symbol ? (
                                  <Loader2 className="h-3 w-3 animate-spin text-primary" />
                                ) : (
                                  row.isLiveTf && (
                                    <span className="text-[10px] font-mono text-success">LIVE</span>
                                  )
                                )}
                                {(symbolMatchedPrompts[row.symbol]?.length ?? 0) >= 2 && (
                                  <span
                                    title={`Matches ${symbolMatchedPrompts[row.symbol].length} prompts: ${symbolMatchedPrompts[row.symbol].join(', ')}`}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-primary"
                                  >
                                    <Layers className="h-2.5 w-2.5" />
                                    {symbolMatchedPrompts[row.symbol].length}x
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-ink-muted truncate max-w-[180px]">
                                {row.name} · {row.sector}
                              </div>
                            </button>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="font-semibold text-ink">{formatINR(m.close)}</div>
                            <div
                              className="text-[11px] font-medium"
                              style={{ color: isUp ? '#089981' : '#F23645' }}
                            >
                              {isUp ? '+' : ''}
                              {m.changePct.toFixed(2)}%
                            </div>
                          </td>

                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {m.supertrendDir ? (
                              <div>
                                <div
                                  className="text-[11px] font-semibold uppercase"
                                  style={{
                                    color: m.supertrendDir === 'bullish' ? '#089981' : '#F23645',
                                  }}
                                >
                                  {m.supertrendDir}
                                </div>
                                <div className="text-[10.5px] text-ink-muted">
                                  {m.supertrendVal !== null ? formatINR(m.supertrendVal) : '—'}
                                </div>
                              </div>
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <span
                              className="font-semibold"
                              style={{
                                color:
                                  m.rsi14 !== null && m.rsi14 < 35
                                    ? '#089981'
                                    : m.rsi14 !== null && m.rsi14 > 70
                                      ? '#F23645'
                                      : undefined,
                              }}
                            >
                              {m.rsi14 !== null ? m.rsi14.toFixed(1) : '—'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div
                              className="text-[11px] font-medium"
                              style={{
                                color:
                                  bbPos === 'Above Upper'
                                    ? '#089981'
                                    : bbPos === 'Below Lower'
                                      ? '#F23645'
                                      : undefined,
                              }}
                            >
                              {bbPos}
                            </div>
                            <div className="text-[10.5px] text-ink-muted">
                              {m.bbLower !== null && m.bbUpper !== null
                                ? `${m.bbLower.toFixed(0)}–${m.bbUpper.toFixed(0)}`
                                : '—'}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[11px]">
                            <div>
                              <span className="text-ink-muted">VWAP </span>
                              <span className="text-ink font-medium">
                                {m.distVwapPct !== null
                                  ? `${m.distVwapPct >= 0 ? '+' : ''}${m.distVwapPct.toFixed(2)}%`
                                  : '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-ink-muted">EMA20 </span>
                              <span className="text-ink font-medium">
                                {m.distEma20Pct !== null
                                  ? `${m.distEma20Pct >= 0 ? '+' : ''}${m.distEma20Pct.toFixed(2)}%`
                                  : '—'}
                              </span>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="text-ink">{formatCompactNumber(m.volume)}</div>
                            <div className="text-[10.5px] text-ink-muted">
                              {m.volRatio.toFixed(1)}x avg
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => void handleNavigateStock(row.symbol, 'chart')}
                                title="Open in Chart Studio"
                                className="h-7 px-2 rounded-md border border-line bg-surface hover:border-primary hover:text-primary text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <BarChart3 className="h-3 w-3" />
                                <span>Chart</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleNavigateStock(row.symbol, 'research')}
                                title="Open Stock Research"
                                aria-label={`Research ${row.symbol}`}
                                className="h-7 w-7 rounded-md border border-line bg-surface hover:border-primary hover:text-primary flex items-center justify-center cursor-pointer"
                              >
                                <LineChart className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleNavigateStock(row.symbol, 'plan')}
                                title="Plan Trade"
                                aria-label={`Plan trade for ${row.symbol}`}
                                className="h-7 w-7 rounded-md border border-line bg-surface hover:border-primary hover:text-primary flex items-center justify-center cursor-pointer"
                              >
                                <Scale className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickAddWatchlist(row.symbol)}
                                title="Add to Watchlist"
                                aria-label={`Add ${row.symbol} to watchlist`}
                                className="h-7 w-7 rounded-md border border-line bg-surface hover:border-success hover:text-success flex items-center justify-center cursor-pointer"
                              >
                                {addedWatchSymbol === row.symbol ? (
                                  <Check className="h-3.5 w-3.5 text-success" />
                                ) : (
                                  <BookmarkPlus className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center space-y-2.5">
                <div className="text-sm font-semibold text-ink">
                  {isLoadingUniverse
                    ? `Scanning ${activeUniverseLabel} (${timeframe})...`
                    : `No stocks in ${activeUniverseLabel} currently match this exact formula on ${timeframe}`}
                </div>
                <p className="text-xs text-ink-muted max-w-md mx-auto">
                  Tight thresholds (such as within 0.05% of VWAP) may have zero hits on smaller universes. Try switching to <strong>NIFTY 200</strong>, editing the formula threshold above, or switching timeframe between Daily and 5m.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {universeKey !== 'NIFTY_200' && (
                    <button
                      type="button"
                      onClick={() => setUniverseKey('NIFTY_200')}
                      className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                    >
                      Expand Scan to NIFTY 200 (200 stocks)
                    </button>
                  )}
                  {activePromptItem?.altPrompt && !useAltPrompt && (
                    <button
                      type="button"
                      onClick={() => handleSelectPrompt(activePromptItem, true)}
                      className="h-8 px-3 rounded-lg border border-primary bg-primary-soft text-primary text-xs font-semibold cursor-pointer"
                    >
                      Try {activePromptItem.altTimeframe ?? '5m'} Alt Prompt
                    </button>
                  )}
                  {compiled?.hasCrossover && crossoverLookback < 5 && (
                    <button
                      type="button"
                      onClick={() => setCrossoverLookback(5)}
                      className="h-8 px-3 rounded-lg border border-line bg-surface text-ink hover:border-primary hover:text-primary text-xs font-medium cursor-pointer"
                    >
                      Expand crossover window to last 5 bars
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Floating Candlestick Mini-Chart Preview on Row Hover */}
      {store.workspaceDefaults.chartink.hoverPreviewEnabled && hoveredRow && hoveredPreview && (
        <HoverChartPreview
          row={hoveredRow}
          timeframe={timeframe}
          anchorRect={hoveredPreview.rect}
          matchedPrompts={symbolMatchedPrompts[hoveredRow.symbol]}
        />
      )}
    </div>
  );
}
