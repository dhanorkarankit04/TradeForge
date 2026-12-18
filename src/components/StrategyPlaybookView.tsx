import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Clock,
  Download,
  RotateCcw,
  Search,
} from 'lucide-react';
import { loadPageState, savePageState } from '../engine/pageState';
import {
  CANDLESTICK_REFERENCE,
  DECISION_MATRIX_ROWS,
  GAP_REFERENCE,
  MarketConditionTag,
  PLAYBOOK_STRATEGIES,
  PlaybookSession,
  PlaybookStrategyId,
  SMA_VS_EMA_ROWS,
} from '../engine/strategyPlaybook';

type PlaybookInfoPageState = {
  sessionFilter: 'All' | PlaybookSession;
  styleFilter: 'All' | 'Intraday' | 'Swing';
  conditionFilter: 'All' | MarketConditionTag;
  directionView: 'Both' | 'Long' | 'Short';
  searchQuery: string;
};

const PDF_DOWNLOADS = [
  {
    label: 'Session I PDF',
    title: 'Candlesticks, S&R, Trendlines & Gaps',
    href: '/assets/aistudio/STB_Candlesticks__S_R__Trendlines___Gaps__d09e37a2.pdf',
    filename: 'STB_Candlesticks_SR_Trendlines_Gaps.pdf',
  },
  {
    label: 'Session II PDF',
    title: 'MA, VWAP, Supertrend & Bollinger Bands',
    href: '/assets/aistudio/STB_MA_VWAP_Supertrend__Bollinger_Bands__e3411764.pdf',
    filename: 'STB_MA_VWAP_Supertrend_Bollinger_Bands.pdf',
  },
];

function StrategySchematic({ id }: { id: PlaybookStrategyId }) {
  return (
    <div className="w-full rounded-lg border border-line bg-surface-secondary/60 px-2.5 py-2">
      <svg viewBox="0 0 360 112" className="w-full h-28 block" role="img" aria-label={`${id} schematic diagram`}>
        <line x1="12" y1="28" x2="348" y2="28" stroke="currentColor" className="text-line" strokeDasharray="3 3" strokeWidth="1" />
        <line x1="12" y1="56" x2="348" y2="56" stroke="currentColor" className="text-line" strokeDasharray="3 3" strokeWidth="1" />
        <line x1="12" y1="84" x2="348" y2="84" stroke="currentColor" className="text-line" strokeDasharray="3 3" strokeWidth="1" />

        {id === 'marubozu-ignition' && (
          <>
            <line x1="18" y1="56" x2="342" y2="56" stroke="#ef4444" strokeDasharray="5 3" strokeWidth="1.5" />
            <text x="20" y="50" fontSize="8.5" fill="#ef4444" fontWeight="600">RESISTANCE</text>
            <rect x="30" y="64" width="11" height="14" fill="#64748b" rx="1" />
            <rect x="52" y="62" width="11" height="14" fill="#ef4444" rx="1" />
            <rect x="74" y="66" width="11" height="13" fill="#10b981" rx="1" />
            <rect x="96" y="63" width="11" height="14" fill="#64748b" rx="1" />
            <rect x="118" y="65" width="11" height="13" fill="#10b981" rx="1" />
            <rect x="148" y="28" width="17" height="40" fill="#10b981" rx="1.5" />
            <text x="172" y="37" fontSize="8.5" fill="#10b981" fontWeight="700">MARUBOZU BREAK</text>
            <line x1="144" y1="48" x2="236" y2="48" stroke="#f59e0b" strokeDasharray="3 2" strokeWidth="1" />
            <text x="240" y="51" fontSize="8" fill="#f59e0b">SL: Mid / Low</text>
            <rect x="184" y="34" width="11" height="13" fill="#ef4444" rx="1" opacity="0.85" />
            <rect x="208" y="20" width="11" height="20" fill="#10b981" rx="1" />
            <rect x="232" y="12" width="11" height="16" fill="#10b981" rx="1" />
            <text x="250" y="20" fontSize="8.5" fill="#10b981" fontWeight="600">Target: Range / 1:2–1:3</text>
          </>
        )}

        {id === 'sr-polarity' && (
          <>
            <line x1="18" y1="60" x2="342" y2="60" stroke="#3b82f6" strokeWidth="1.8" />
            <text x="22" y="53" fontSize="8.5" fill="#ef4444" fontWeight="600">OLD RESISTANCE</text>
            <text x="206" y="74" fontSize="8.5" fill="#10b981" fontWeight="600">NEW SUPPORT (POLARITY)</text>
            <polyline
              fill="none"
              stroke="currentColor"
              className="text-ink-muted"
              strokeWidth="2"
              points="24,94 62,62 96,86 130,62 160,80 196,32 230,59 276,20 326,14"
            />
            <circle cx="230" cy="59" r="4.5" fill="#10b981" />
            <text x="239" y="48" fontSize="8.5" fill="#10b981" fontWeight="700">1st Retest Entry</text>
          </>
        )}

        {id === 'island-reversal' && (
          <>
            <polyline fill="none" stroke="#10b981" strokeWidth="2" points="20,98 54,78 82,64 106,52" />
            <rect x="112" y="38" width="15" height="12" fill="#f59e0b" opacity="0.24" />
            <text x="64" y="42" fontSize="8" fill="#f59e0b" fontWeight="600">Exhaustion Gap Up</text>
            <rect x="132" y="14" width="84" height="25" rx="4" fill="none" stroke="#ef4444" strokeDasharray="4 2" strokeWidth="1.2" />
            <rect x="142" y="21" width="10" height="11" fill="#10b981" />
            <line x1="166" y1="18" x2="166" y2="33" stroke="currentColor" className="text-ink" strokeWidth="1.4" />
            <line x1="161" y1="25" x2="171" y2="25" stroke="currentColor" className="text-ink" strokeWidth="2" />
            <rect x="182" y="21" width="10" height="13" fill="#ef4444" />
            <text x="142" y="11" fontSize="8" fill="#ef4444" fontWeight="700">ISLAND (SL ABOVE)</text>
            <rect x="218" y="38" width="15" height="14" fill="#ef4444" opacity="0.25" />
            <text x="236" y="47" fontSize="8.5" fill="#ef4444" fontWeight="700">Gap Down Short</text>
            <polyline fill="none" stroke="#ef4444" strokeWidth="2.2" points="236,54 264,72 296,88 332,102" />
            <text x="252" y="104" fontSize="8" fill="#3b82f6" fontWeight="600">T1: 50 EMA · T2: Support</text>
          </>
        )}

        {id === 'breakaway-gap-retest' && (
          <>
            <rect x="20" y="72" width="94" height="22" fill="currentColor" className="text-line" opacity="0.45" rx="2" />
            <text x="26" y="86" fontSize="8" fill="currentColor" className="text-ink-muted" fontWeight="600">MULTI-WEEK BASE</text>
            <rect x="118" y="56" width="122" height="16" fill="#10b981" opacity="0.16" />
            <line x1="118" y1="64" x2="240" y2="64" stroke="#10b981" strokeDasharray="3 2" strokeWidth="1" />
            <text x="120" y="62" fontSize="7.5" fill="#10b981" fontWeight="600">UPPER HALF OF GAP</text>
            <polyline fill="none" stroke="#10b981" strokeWidth="2" points="124,52 148,32 172,26" />
            <polyline fill="none" stroke="#ef4444" strokeWidth="1.6" strokeDasharray="3 2" points="172,26 196,46 212,60" />
            <circle cx="212" cy="60" r="4.5" fill="#10b981" />
            <text x="220" y="56" fontSize="8" fill="#10b981" fontWeight="700">Hammer / Engulfing</text>
            <polyline fill="none" stroke="#10b981" strokeWidth="2.2" points="212,60 252,38 294,22 334,12" />
            <text x="256" y="20" fontSize="8" fill="#3b82f6" fontWeight="600">Trail 10 / 20 MA</text>
          </>
        )}

        {id === 'ema-crossover' && (
          <>
            <path d="M 18 96 Q 170 86 342 60" fill="none" stroke="#f59e0b" strokeDasharray="5 3" strokeWidth="1.7" />
            <text x="276" y="74" fontSize="8" fill="#f59e0b" fontWeight="600">50 SMA Filter</text>
            <path d="M 18 76 Q 110 80 180 64 T 342 32" fill="none" stroke="#ef4444" strokeWidth="1.7" />
            <text x="288" y="45" fontSize="8" fill="#ef4444" fontWeight="600">21 EMA</text>
            <path d="M 18 86 Q 96 88 148 68 T 342 18" fill="none" stroke="#10b981" strokeWidth="2.1" />
            <text x="292" y="20" fontSize="8" fill="#10b981" fontWeight="700">9 EMA</text>
            <circle cx="145" cy="69" r="4.5" fill="#10b981" />
            <text x="153" y="74" fontSize="8.5" fill="#10b981" fontWeight="700">BUY: 9 &gt; 21 (&gt; 50 SMA)</text>
          </>
        )}

        {id === 'triple-ma' && (
          <>
            <path d="M 18 100 Q 180 92 342 76" fill="none" stroke="#ef4444" strokeWidth="1.7" />
            <text x="286" y="92" fontSize="8" fill="#ef4444" fontWeight="600">200 SMA</text>
            <path d="M 18 86 Q 180 72 342 48" fill="none" stroke="#f59e0b" strokeWidth="1.7" />
            <text x="290" y="62" fontSize="8" fill="#f59e0b" fontWeight="600">50 SMA</text>
            <path d="M 18 68 Q 180 48 342 24" fill="none" stroke="#10b981" strokeWidth="2" />
            <text x="290" y="22" fontSize="8" fill="#10b981" fontWeight="700">20 EMA</text>
            <polyline fill="none" stroke="currentColor" className="text-ink" strokeWidth="1.8" points="32,60 78,36 114,55 162,28 204,63 264,22 318,14" />
            <circle cx="114" cy="55" r="4" fill="#10b981" />
            <circle cx="204" cy="63" r="4" fill="#10b981" />
            <text x="90" y="48" fontSize="7.5" fill="#10b981" fontWeight="700">20E Dip</text>
            <text x="180" y="76" fontSize="7.5" fill="#10b981" fontWeight="700">50S Dip</text>
          </>
        )}

        {id === 'vwap-pullback' && (
          <>
            <rect x="18" y="10" width="44" height="92" fill="#ef4444" opacity="0.1" />
            <text x="22" y="22" fontSize="7.5" fill="#ef4444" fontWeight="600">AVOID</text>
            <text x="22" y="31" fontSize="7" fill="#ef4444">0–15m</text>
            <path d="M 24 90 Q 160 72 342 60" fill="none" stroke="#a855f7" strokeWidth="2.1" />
            <text x="298" y="74" fontSize="8.5" fill="#a855f7" fontWeight="700">VWAP</text>
            <polyline fill="none" stroke="#10b981" strokeWidth="1.9" points="34,84 68,54 116,38 162,66 214,34 256,62 326,20" />
            <circle cx="162" cy="66" r="4.5" fill="#10b981" />
            <circle cx="256" cy="62" r="4.5" fill="#10b981" />
            <text x="132" y="84" fontSize="8" fill="#10b981" fontWeight="700">Tag VWAP → Entry</text>
            <text x="80" y="22" fontSize="7.5" fill="currentColor" className="text-ink-muted">Window: 09:30 – 14:30 IST</text>
          </>
        )}

        {id === 'supertrend-power' && (
          <>
            <polyline fill="none" stroke="#10b981" strokeWidth="2.1" points="20,94 95,94 95,80 190,80 190,66 342,66" />
            <text x="22" y="105" fontSize="8" fill="#10b981" fontWeight="700">SUPERTREND GREEN (Control)</text>
            <path d="M 20 78 Q 160 58 342 40" fill="none" stroke="#f59e0b" strokeWidth="1.7" />
            <text x="292" y="36" fontSize="8" fill="#f59e0b" fontWeight="700">20 EMA</text>
            <rect x="138" y="52" width="44" height="26" fill="#3b82f6" opacity="0.14" rx="3" />
            <text x="132" y="92" fontSize="7.5" fill="#3b82f6" fontWeight="700">POWER ZONE</text>
            <polyline fill="none" stroke="currentColor" className="text-ink" strokeWidth="1.9" points="30,70 92,32 158,64 224,22 266,48 330,14" />
            <circle cx="158" cy="64" r="4.5" fill="#10b981" />
            <text x="166" y="60" fontSize="8" fill="#10b981" fontWeight="700">Signal High Break</text>
          </>
        )}

        {id === 'bb-squeeze' && (
          <>
            <path d="M 18 28 C 80 48, 150 50, 200 48 C 245 44, 285 18, 342 10" fill="none" stroke="#3b82f6" strokeWidth="1.7" />
            <path d="M 18 88 C 80 68, 150 66, 200 68 C 245 72, 285 94, 342 102" fill="none" stroke="#3b82f6" strokeWidth="1.7" />
            <path d="M 18 58 L 200 58 Q 270 56 342 50" fill="none" stroke="#f59e0b" strokeDasharray="4 2" strokeWidth="1.3" />
            <rect x="92" y="46" width="104" height="24" fill="#f59e0b" opacity="0.14" rx="3" />
            <text x="116" y="41" fontSize="8" fill="#f59e0b" fontWeight="700">SQUEEZE</text>
            <rect x="214" y="30" width="11" height="26" fill="#10b981" rx="1" />
            <rect x="236" y="21" width="11" height="16" fill="#10b981" rx="1" />
            <rect x="260" y="15" width="11" height="14" fill="#10b981" rx="1" />
            <text x="228" y="14" fontSize="8" fill="#10b981" fontWeight="700">Breakout → Next Bar Entry</text>
            <text x="238" y="68" fontSize="7.5" fill="#ef4444" fontWeight="600">SL: 20 SMA (Mid Band)</text>
          </>
        )}

        {id === 'bb-contra' && (
          <>
            <path d="M 18 100 Q 180 92 342 78" fill="none" stroke="#a855f7" strokeWidth="2.1" />
            <text x="20" y="94" fontSize="8" fill="#a855f7" fontWeight="700">200 SMA SLOPING UP (Mandatory)</text>
            <path d="M 18 24 Q 180 18 342 15" fill="none" stroke="#3b82f6" strokeWidth="1.3" />
            <path d="M 18 48 Q 180 44 342 38" fill="none" stroke="#f59e0b" strokeDasharray="4 2" strokeWidth="1.5" />
            <path d="M 18 72 Q 180 68 342 62" fill="none" stroke="#ef4444" strokeWidth="1.4" />
            <polyline fill="none" stroke="currentColor" className="text-ink" strokeWidth="1.9" points="30,38 82,26 148,71 182,58 232,42 310,20" />
            <circle cx="148" cy="71" r="4.5" fill="#10b981" />
            <text x="156" y="78" fontSize="8" fill="#10b981" fontWeight="700">Lower BB Reversal</text>
            <text x="230" y="36" fontSize="8" fill="#f59e0b" fontWeight="700">T1: 20 SMA · T2: Upper BB</text>
          </>
        )}
      </svg>
    </div>
  );
}

export function StrategyPlaybookView() {
  const saved = useMemo(
    () =>
      loadPageState<PlaybookInfoPageState>('strategy-playbook-info', {
        sessionFilter: 'All',
        styleFilter: 'All',
        conditionFilter: 'All',
        directionView: 'Both',
        searchQuery: '',
      }),
    []
  );

  const [sessionFilter, setSessionFilter] = useState<'All' | PlaybookSession>(saved.sessionFilter);
  const [styleFilter, setStyleFilter] = useState<'All' | 'Intraday' | 'Swing'>(saved.styleFilter);
  const [conditionFilter, setConditionFilter] = useState<'All' | MarketConditionTag>(saved.conditionFilter);
  const [directionView, setDirectionView] = useState<'Both' | 'Long' | 'Short'>(saved.directionView);
  const [searchQuery, setSearchQuery] = useState<string>(saved.searchQuery);
  const [highlightedId, setHighlightedId] = useState<PlaybookStrategyId | null>(null);

  useEffect(() => {
    savePageState<PlaybookInfoPageState>('strategy-playbook-info', {
      sessionFilter,
      styleFilter,
      conditionFilter,
      directionView,
      searchQuery,
    });
  }, [sessionFilter, styleFilter, conditionFilter, directionView, searchQuery]);

  const filteredStrategies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PLAYBOOK_STRATEGIES.filter((s) => {
      if (sessionFilter !== 'All' && s.session !== sessionFilter) return false;
      if (styleFilter !== 'All') {
        if (styleFilter === 'Intraday' && s.style === 'Swing') return false;
        if (styleFilter === 'Swing' && s.style === 'Intraday') return false;
      }
      if (conditionFilter !== 'All' && s.marketCondition !== conditionFilter) return false;
      if (q) {
        const hay = [
          s.code,
          s.title,
          s.subtitle,
          s.marketCondition,
          s.timeframes,
          s.indicators.join(' '),
          s.longRule,
          s.shortRule,
          s.bestWhen,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessionFilter, styleFilter, conditionFilter, searchQuery]);

  const jumpToStrategy = (id: PlaybookStrategyId) => {
    // Clear filters if the target strategy is currently filtered out
    const isVisible = filteredStrategies.some((s) => s.id === id);
    if (!isVisible) {
      setSessionFilter('All');
      setStyleFilter('All');
      setConditionFilter('All');
      setSearchQuery('');
    }
    setHighlightedId(id);
    window.setTimeout(() => {
      const el = document.getElementById(`strategy-card-${id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
    window.setTimeout(() => setHighlightedId((cur) => (cur === id ? null : cur)), 2400);
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const hasFilters =
    sessionFilter !== 'All' ||
    styleFilter !== 'All' ||
    conditionFilter !== 'All' ||
    directionView !== 'Both' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSessionFilter('All');
    setStyleFilter('All');
    setConditionFilter('All');
    setDirectionView('Both');
    setSearchQuery('');
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header & Quick Section Jump */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-line pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            Strategy Playbook — Complete Strategy Information
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Session I: Candlesticks, S&amp;R, Trendlines &amp; Gaps · Session II: Moving Averages, VWAP, Supertrend &amp; Bollinger Bands · 10 Strategies
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-secondary p-1">
            <button
              type="button"
              onClick={() => scrollToSection('section-decision-matrix')}
              className="px-2.5 py-1 rounded-md font-medium text-ink-muted hover:text-ink hover:bg-surface transition-colors whitespace-nowrap"
            >
              Which Strategy When
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-all-strategies')}
              className="px-2.5 py-1 rounded-md font-medium text-ink-muted hover:text-ink hover:bg-surface transition-colors whitespace-nowrap"
            >
              All 10 Strategies
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-foundations')}
              className="px-2.5 py-1 rounded-md font-medium text-ink-muted hover:text-ink hover:bg-surface transition-colors whitespace-nowrap"
            >
              Candles, S&amp;R, Gaps &amp; MA
            </button>
          </div>

          <div className="flex items-center gap-3">
            {PDF_DOWNLOADS.map((pdf) => (
              <a
                key={pdf.filename}
                href={pdf.href}
                download={pdf.filename}
                title={`Download ${pdf.title}`}
                className="inline-flex items-center gap-1 text-primary hover:underline whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {pdf.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: WHICH STRATEGY TO USE WHEN (LONG & SHORT SELECTOR TABLE)   */}
      {/* ===================================================================== */}
      <section id="section-decision-matrix" className="scroll-mt-4 rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-line bg-surface-secondary/50">
          <h2 className="text-sm font-semibold text-ink">
            1. Which Strategy to Use When — Market Condition &amp; Long / Short Selector
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Identify the current chart condition first, then pick the matching Long or Short strategy. Click any strategy to jump straight to its full rule card.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-subtle bg-surface-secondary/30">
                <th className="py-2.5 px-4 font-semibold">Market Condition</th>
                <th className="py-2.5 px-4 font-semibold">What You See on Chart</th>
                <th className="py-2.5 px-4 font-semibold text-success">Use for LONG Trade</th>
                <th className="py-2.5 px-4 font-semibold text-danger-ink">Use for SHORT Trade</th>
                <th className="py-2.5 px-4 font-semibold">Avoid Using</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {DECISION_MATRIX_ROWS.map((row) => (
                <tr key={row.marketCondition} className="hover:bg-surface-hover/40 align-top">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-semibold text-ink">{row.marketCondition}</div>
                    <div className="text-[11px] font-mono text-ink-subtle mt-0.5">
                      {row.timeframeHint}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-ink-muted max-w-xs leading-relaxed">
                    {row.whatYouSee}
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    {row.useForLong.map((item) => (
                      <button
                        key={item.id + item.title}
                        type="button"
                        onClick={() => jumpToStrategy(item.id)}
                        className="flex items-center gap-1 text-left text-success hover:underline font-medium"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.title}</span>
                      </button>
                    ))}
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    {row.useForShort.map((item) => (
                      <button
                        key={item.id + item.title}
                        type="button"
                        onClick={() => jumpToStrategy(item.id)}
                        className="flex items-center gap-1 text-left text-danger-ink hover:underline font-medium"
                      >
                        <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.title}</span>
                      </button>
                    ))}
                  </td>
                  <td className="py-3 px-4 text-ink-muted max-w-[230px] leading-relaxed">
                    {row.avoidUsing}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: ALL 10 STRATEGIES (COMPLETE RULES, LONG/SHORT, SL, TARGET) */}
      {/* ===================================================================== */}
      <section id="section-all-strategies" className="scroll-mt-4 space-y-4">
        {/* Filter Bar */}
        <div className="rounded-xl border border-line bg-surface p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              2. Complete Strategy Rulebook ({filteredStrategies.length} of {PLAYBOOK_STRATEGIES.length})
            </h2>
            <p className="text-xs text-ink-muted">
              Exact Long &amp; Short identification rules, Entry triggers, Stop-Loss, Targets, and Avoid conditions from both sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-subtle" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search strategy or indicator..."
                className="h-8 w-48 rounded-md border border-line bg-surface-secondary pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as 'All' | PlaybookSession)}
              className="h-8 rounded-md border border-line bg-surface-secondary px-2 text-ink focus:outline-none focus:border-primary"
            >
              <option value="All">Session: All (10)</option>
              <option value="Session I · Price Action & Gaps">Session I · Price Action (4)</option>
              <option value="Session II · Indicators">Session II · Indicators (6)</option>
            </select>

            <select
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value as 'All' | 'Intraday' | 'Swing')}
              className="h-8 rounded-md border border-line bg-surface-secondary px-2 text-ink focus:outline-none focus:border-primary"
            >
              <option value="All">Style: All</option>
              <option value="Intraday">Intraday</option>
              <option value="Swing">Swing</option>
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value as 'All' | MarketConditionTag)}
              className="h-8 rounded-md border border-line bg-surface-secondary px-2 text-ink focus:outline-none focus:border-primary"
            >
              <option value="All">Condition: All</option>
              <option value="Strong Trend">Strong Trend</option>
              <option value="Trend Pullback">Trend Pullback</option>
              <option value="Squeeze / Breakout">Squeeze / Breakout</option>
              <option value="Range / S&R">Range / S&amp;R</option>
              <option value="Reversal / Exhaustion">Reversal / Exhaustion</option>
            </select>

            <select
              value={directionView}
              onChange={(e) => setDirectionView(e.target.value as 'Both' | 'Long' | 'Short')}
              className="h-8 rounded-md border border-line bg-surface-secondary px-2 text-ink focus:outline-none focus:border-primary"
            >
              <option value="Both">Show: Long &amp; Short</option>
              <option value="Long">Focus: Long Only</option>
              <option value="Short">Focus: Short Only</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 h-8 rounded-md border border-line bg-surface-secondary px-2.5 text-ink-muted hover:text-ink transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Strategy Cards Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filteredStrategies.map((s) => {
            const isHighlighted = highlightedId === s.id;
            return (
              <article
                key={s.id}
                id={`strategy-card-${s.id}`}
                className={`scroll-mt-4 rounded-xl border bg-surface p-5 space-y-4 transition-colors ${
                  isHighlighted ? 'border-primary ring-1 ring-primary/30' : 'border-line'
                }`}
              >
                {/* Card Header */}
                <div className="border-b border-line pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle">
                    <span>
                      <span className="font-mono font-semibold text-ink-muted">{s.code}</span> · {s.session}
                    </span>
                    <span className="font-mono">{s.timeframes}</span>
                  </div>
                  <h3 className="text-base font-semibold text-ink mt-1">{s.title}</h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {s.marketCondition} · {s.style} · {s.indicators.join(' + ')}
                  </p>
                </div>

                {/* Schematic Diagram */}
                <StrategySchematic id={s.id} />

                {/* Core Principle */}
                <p className="text-xs text-ink-muted leading-relaxed">
                  <span className="font-semibold text-ink">Core Idea: </span>
                  {s.corePrinciple}
                </p>

                {/* Long vs Short Identification */}
                <div
                  className={`grid grid-cols-1 ${
                    directionView === 'Both' ? 'sm:grid-cols-2' : ''
                  } gap-3`}
                >
                  {directionView !== 'Short' && (
                    <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 space-y-1">
                      <div className="flex items-center gap-1 text-xs font-semibold text-success">
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        LONG Trade Setup
                      </div>
                      <p className="text-xs text-ink leading-relaxed">{s.longRule}</p>
                    </div>
                  )}
                  {directionView !== 'Long' && (
                    <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 space-y-1">
                      <div className="flex items-center gap-1 text-xs font-semibold text-danger-ink">
                        <ArrowDownRight className="h-3.5 w-3.5" />
                        SHORT Trade Setup
                      </div>
                      <p className="text-xs text-ink leading-relaxed">{s.shortRule}</p>
                    </div>
                  )}
                </div>

                {/* Execution Rules: Entry, SL, Target */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs border-t border-line">
                  <div className="pt-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      Entry
                    </div>
                    <p className="text-ink mt-0.5 leading-relaxed">{s.entryRule}</p>
                  </div>
                  <div className="pt-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      Stop-Loss
                    </div>
                    <p className="text-ink mt-0.5 leading-relaxed">{s.stopLossRule}</p>
                  </div>
                  <div className="pt-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      Targets
                    </div>
                    <p className="text-ink mt-0.5 leading-relaxed">{s.targetRule}</p>
                  </div>
                </div>

                {/* When to Use / Avoid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-line text-xs">
                  <div>
                    <div className="font-semibold text-success">Best Market Condition</div>
                    <p className="text-ink-muted mt-0.5 leading-relaxed">{s.bestWhen}</p>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1 font-semibold text-warning-ink">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Avoid When
                    </div>
                    <p className="text-ink-muted mt-0.5 leading-relaxed">{s.avoidWhen}</p>
                  </div>
                </div>

                {s.sessionFilter && (
                  <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-secondary/50 px-3 py-2 text-xs">
                    <Clock className="h-3.5 w-3.5 text-warning-ink shrink-0 mt-0.5" />
                    <span className="text-ink-muted">
                      <span className="font-semibold text-ink">Session Timing: </span>
                      {s.sessionFilter}
                    </span>
                  </div>
                )}

                {/* Compact Pre-Trade Checklist */}
                <div className="pt-2.5 border-t border-line space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Quick Verification Checklist
                  </div>
                  <ul className="space-y-1 text-xs text-ink-muted">
                    {s.checklist.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>

        {filteredStrategies.length === 0 && (
          <div className="rounded-xl border border-line bg-surface p-8 text-center text-xs text-ink-muted">
            No strategies match your current filter.{' '}
            <button type="button" onClick={resetFilters} className="text-primary underline">
              Reset filters
            </button>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: CORE FOUNDATIONS FROM BOTH PDFS (CANDLES, S&R, GAPS, MA)   */}
      {/* ===================================================================== */}
      <section id="section-foundations" className="scroll-mt-4 space-y-5">
        <div className="flex items-center gap-2 pt-2 border-t border-line">
          <BookOpen className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-ink">
            3. Core Technical Concepts Behind These Strategies (Session I &amp; Session II Reference)
          </h2>
        </div>

        {/* Candlesticks Table */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-line bg-surface-secondary/50">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Candlestick Patterns &amp; Buyer–Seller Psychology (OHLCV)
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Always read candlesticks at key Support/Resistance, VWAP, 20 EMA, or Bollinger Bands — confirm conviction with Volume.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-subtle bg-surface-secondary/30">
                  <th className="py-2 px-4 font-semibold">Pattern</th>
                  <th className="py-2 px-4 font-semibold">Type</th>
                  <th className="py-2 px-4 font-semibold">Bias</th>
                  <th className="py-2 px-4 font-semibold">Best Location</th>
                  <th className="py-2 px-4 font-semibold">Structure &amp; Psychology</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {CANDLESTICK_REFERENCE.map((c) => (
                  <tr key={c.name} className="hover:bg-surface-hover/40 align-top">
                    <td className="py-2.5 px-4 font-semibold text-ink min-w-[175px]">{c.name}</td>
                    <td className="py-2.5 px-4 text-ink-muted whitespace-nowrap">{c.group}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={
                          c.bias === 'Bullish'
                            ? 'text-success font-medium'
                            : c.bias === 'Bearish'
                            ? 'text-danger-ink font-medium'
                            : 'text-ink-muted font-medium'
                        }
                      >
                        {c.bias}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-ink-muted max-w-xs">{c.whereItWorks}</td>
                    <td className="py-2.5 px-4 text-ink leading-relaxed max-w-md">
                      {c.structure} <span className="text-ink-muted">{c.psychology}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* S&R, Polarity & Channels + Gap Theory */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Support, Resistance &amp; Change in Polarity
            </h3>
            <p className="text-ink-muted leading-relaxed">
              <span className="font-semibold text-success">Support (Floor): </span>
              Buying pressure overpowers sellers → bounce / Long zone. Breakdown = bearish signal.
            </p>
            <p className="text-ink-muted leading-relaxed">
              <span className="font-semibold text-danger-ink">Resistance (Ceiling): </span>
              Selling pressure overpowers buyers → rejection / Short zone. Breakout = bullish signal.
            </p>
            <p className="text-ink-muted leading-relaxed">
              <span className="font-semibold text-ink">Polarity Flip Rules: </span>
              Use zones rather than exact lines · More touches = stronger level · Volume confirms breaks · Broken Resistance flips to Support (trapped shorts + new buyers) · Broken Support flips to Resistance (trapped longs sell at breakeven) · First retest = highest probability.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4 space-y-2 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Trendlines &amp; Trading Channels
            </h3>
            <div className="divide-y divide-line">
              <div className="py-2">
                <span className="font-semibold text-success">Ascending Channel (HH / HL): </span>
                <span className="text-ink-muted">Uptrend — connect Higher Lows for dynamic support; favor Long pullback setups.</span>
              </div>
              <div className="py-2">
                <span className="font-semibold text-danger-ink">Descending Channel (LH / LL): </span>
                <span className="text-ink-muted">Downtrend — connect Lower Highs for dynamic resistance; favor Short bounce setups.</span>
              </div>
              <div className="py-2">
                <span className="font-semibold text-warning-ink">Parallel Channel (Equal High / Equal Low): </span>
                <span className="text-ink-muted">Sideways range — avoid MA crossovers; wait for Marubozu or BB Squeeze breakout.</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Types of Gaps */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-line bg-surface-secondary/50">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Gap Theory — 4 Types of Gaps
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-subtle bg-surface-secondary/30">
                  <th className="py-2 px-4 font-semibold">Gap Type</th>
                  <th className="py-2 px-4 font-semibold">Where It Appears</th>
                  <th className="py-2 px-4 font-semibold">Volume</th>
                  <th className="py-2 px-4 font-semibold">Fill Behavior</th>
                  <th className="py-2 px-4 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {GAP_REFERENCE.map((g) => (
                  <tr key={g.type} className="hover:bg-surface-hover/40 align-top">
                    <td className="py-2.5 px-4 font-semibold text-ink whitespace-nowrap">{g.type}</td>
                    <td className="py-2.5 px-4 text-ink-muted">{g.whereItAppears}</td>
                    <td className="py-2.5 px-4 text-ink-muted">{g.volumeProfile}</td>
                    <td className="py-2.5 px-4 text-ink-muted">{g.fillBehavior}</td>
                    <td className="py-2.5 px-4 text-ink font-medium">{g.tradeAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SMA vs EMA + VWAP / Supertrend / BB */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-line bg-surface-secondary/50">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                SMA vs EMA Quick Comparison
              </h3>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-subtle bg-surface-secondary/30">
                  <th className="py-2 px-4 font-semibold">Aspect</th>
                  <th className="py-2 px-4 font-semibold">SMA</th>
                  <th className="py-2 px-4 font-semibold">EMA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {SMA_VS_EMA_ROWS.map((r) => (
                  <tr key={r.aspect} className="hover:bg-surface-hover/40 align-top">
                    <td className="py-2.5 px-4 font-semibold text-ink whitespace-nowrap">{r.aspect}</td>
                    <td className="py-2.5 px-4 text-ink-muted">{r.sma}</td>
                    <td className="py-2.5 px-4 text-ink">{r.ema}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-line bg-surface p-4 divide-y divide-line text-xs">
            <div className="pb-3 space-y-1">
              <div className="font-semibold text-ink">VWAP · <span className="font-mono text-[11px] text-primary">Σ(Price × Vol) / ΣVol</span></div>
              <p className="text-ink-muted leading-relaxed">
                Above VWAP = buyers paying premium (strength / Long bias). Below VWAP = trading at discount (weakness / Short bias). Best on 3m–5m inside 09:30–14:30 IST.
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="font-semibold text-ink">Supertrend · <span className="font-mono text-[11px] text-success">ATR(10) × 3</span></div>
              <p className="text-ink-muted leading-relaxed">
                Close above = GREEN (uptrend / only think Long). Close below = RED (downtrend / only think Short). Defines control and acts as trailing stop until flip.
              </p>
            </div>
            <div className="pt-3 space-y-1">
              <div className="font-semibold text-ink">Bollinger Bands · <span className="font-mono text-[11px] text-ink-subtle">20 SMA ± 2σ</span></div>
              <p className="text-ink-muted leading-relaxed">
                Contracting (pinched) bands = low volatility before breakout (Squeeze Breakout). Outer band touches inside rising 200 SMA = mean-reversion context (BB Contra).
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
