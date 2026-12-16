import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CandlestickChart,
  Check,
  Database,
  Download,
  KeyRound,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { DARK_PALETTES } from '../data/darkPalettes';
import { DEFAULT_RISK_SETTINGS, formatINR, formatIST } from '../engine/risk';
import { computeStockScore, DEFAULT_SCORE_WEIGHTS } from '../engine/strategies';
import {
  deleteChartTemplate,
  getDefaultUserChartConfig,
  loadSavedChartTemplates,
  loadUserChartConfig,
  SavedChartTemplate,
  saveUserChartConfig,
  UserChartConfig,
} from '../engine/userChartConfig';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  AlertChannelConfig,
  ExchangeId,
  MovingAverageType,
  RefreshIntervalSec,
  RiskDefaults,
  ScoreWeights,
  ThemePreference,
  Timeframe,
} from '../types/tradeforge';
import { OwnerLicenseStudio } from './OwnerLicenseStudio';

type SettingsSectionId =
  | 'appearance'
  | 'charts'
  | 'market-feed'
  | 'scoring'
  | 'risk'
  | 'alerts'
  | 'backup'
  | 'license';

interface SectionMeta {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  keywords: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const SECTIONS: SectionMeta[] = [
  {
    id: 'appearance',
    label: 'Appearance & Display',
    subtitle: 'Theme mode, dark palettes, table density & shortcuts',
    keywords: 'theme dark light system palette color density compact comfortable keyboard shortcut',
    Icon: Palette,
  },
  {
    id: 'charts',
    label: 'Chart Studio Defaults',
    subtitle: 'Default timeframe, overlays, MA crossover & templates',
    keywords: 'chart candlestick line timeframe overlay magnet drawing rail auto sr fibonacci template ma crossover',
    Icon: CandlestickChart,
  },
  {
    id: 'market-feed',
    label: 'Market Feed & Stream',
    subtitle: 'Primary NSE/BSE exchange and live tick cadence',
    keywords: 'nse bse exchange live stream sse refresh interval cadence tick sync',
    Icon: Radio,
  },
  {
    id: 'scoring',
    label: 'Scoring Model (0–100)',
    subtitle: 'Rule-alignment factor weights, presets & ranking preview',
    keywords: 'score weight trend momentum volume pattern risk reward sector ranking preset',
    Icon: SlidersHorizontal,
  },
  {
    id: 'risk',
    label: 'Risk & Position Sizing',
    subtitle: 'INR virtual capital, risk %, ATR stops & slippage',
    keywords: 'capital risk percent atr multiplier period slippage ratio trade planner sizing',
    Icon: Shield,
  },
  {
    id: 'alerts',
    label: 'Alert Channels',
    subtitle: 'In-app, Telegram, email delivery & cooldown defaults',
    keywords: 'alert notification telegram email cooldown channel delivery',
    Icon: Bell,
  },
  {
    id: 'backup',
    label: 'Backup & Data',
    subtitle: 'JSON export/import, storage audit & reset controls',
    keywords: 'backup export import json storage localstorage reset clear cache wipe restore',
    Icon: Database,
  },
  {
    id: 'license',
    label: 'License & Owner Keys',
    subtitle: 'Activation status, machine ID & cryptographic key studio',
    keywords: 'license key owner password rsa activate trial pro machine id',
    Icon: KeyRound,
  },
];

interface ScoringPreset {
  id: string;
  label: string;
  description: string;
  weights: ScoreWeights;
}

const SCORING_PRESETS: ScoringPreset[] = [
  {
    id: 'balanced',
    label: 'Balanced (Default)',
    description: 'Standard TradeForge mix across trend, momentum, volume, and pattern structure.',
    weights: { ...DEFAULT_SCORE_WEIGHTS },
  },
  {
    id: 'momentum',
    label: 'Momentum Breakout',
    description: 'Emphasizes relative volume surge and RSI/MACD expansion near breakouts.',
    weights: { trend: 20, momentum: 30, volume: 25, pattern: 15, riskReward: 5, sector: 5 },
  },
  {
    id: 'trend',
    label: 'Trend Leader',
    description: 'Prioritizes EMA/SMA alignment and sector relative strength for positional holds.',
    weights: { trend: 35, momentum: 15, volume: 15, pattern: 10, riskReward: 10, sector: 15 },
  },
  {
    id: 'pattern',
    label: 'Pattern & Volume',
    description: 'Focuses on chart structure, breakouts, and volume confirmation.',
    weights: { trend: 15, momentum: 15, volume: 25, pattern: 30, riskReward: 10, sector: 5 },
  },
  {
    id: 'swing',
    label: 'Swing Risk-Reward',
    description: 'Highlights clean pullback R:R setups within constructive trends.',
    weights: { trend: 25, momentum: 15, volume: 15, pattern: 15, riskReward: 25, sector: 5 },
  },
];

const WEIGHT_FIELDS: Array<{
  key: keyof ScoreWeights;
  label: string;
  color: string;
}> = [
  { key: 'trend', label: 'Trend Strength', color: '#6C63B5' },
  { key: 'momentum', label: 'Momentum', color: '#4E8FA3' },
  { key: 'volume', label: 'Volume Confirmation', color: '#28765C' },
  { key: 'pattern', label: 'Pattern Quality', color: '#B8914B' },
  { key: 'riskReward', label: 'Risk / Reward', color: '#B64E68' },
  { key: 'sector', label: 'Sector & Market', color: '#7D8AA4' },
];

const KEYBOARD_SHORTCUTS: Array<{ keys: string; scope: string; action: string }> = [
  { keys: '/', scope: 'Global', action: 'Focus top stock search bar' },
  { keys: 'Alt + ←', scope: 'Navigation', action: 'Go back to previous view or stock' },
  { keys: 'Alt + →', scope: 'Navigation', action: 'Go forward in navigation history' },
  { keys: 'Esc', scope: 'Global / Charts', action: 'Close search dropdown, cancel drawing, or exit full screen' },
  { keys: 'Delete / Backspace', scope: 'Chart Studio', action: 'Delete currently selected manual chart drawing' },
];

const CAPITAL_PRESETS = [100_000, 250_000, 500_000, 1_000_000, 2_500_000];
const RISK_PCT_PRESETS = [0.5, 1, 1.5, 2];
const COOLDOWN_PRESETS = [15, 30, 60, 180, 360];

interface BackupPreview {
  fileName: string;
  exportedAtUtc?: string;
  keyCount: number;
  summary?: Record<string, number>;
  rawPayload: unknown;
}

function measureLocalStorageBytes(): { totalBytes: number; keyCount: number } {
  let totalBytes = 0;
  let keyCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('tradeforge')) continue;
      const v = localStorage.getItem(k) ?? '';
      totalBytes += (k.length + v.length) * 2;
      keyCount += 1;
    }
  } catch {
    // Ignore storage read errors
  }
  return { totalBytes, keyCount };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeWeightsTo100(weights: ScoreWeights): ScoreWeights {
  const keys: (keyof ScoreWeights)[] = [
    'trend',
    'momentum',
    'volume',
    'pattern',
    'riskReward',
    'sector',
  ];
  const sum = keys.reduce((acc, k) => acc + Math.max(0, weights[k]), 0);
  if (sum <= 0) return { ...DEFAULT_SCORE_WEIGHTS };
  const scaled = keys.map((k) => {
    const exact = (Math.max(0, weights[k]) / sum) * 100;
    return { key: k, floor: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let remainder = 100 - scaled.reduce((acc, item) => acc + item.floor, 0);
  const byFrac = [...scaled].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder; i += 1) {
    byFrac[i % byFrac.length].floor += 1;
  }
  const result = { ...weights };
  for (const item of scaled) {
    result[item.key] = item.floor;
  }
  return result;
}

export function SettingsView({ store }: { store: TradeForgeStore }) {
  const {
    theme,
    resolvedTheme,
    setTheme,
    darkPalette,
    setDarkPalette,
    tableDensity,
    setTableDensity,
    activeExchange,
    setActiveExchange,
    autoRefreshEnabled,
    setAutoRefreshEnabled,
    refreshIntervalSec,
    setRefreshIntervalSec,
    isSyncingLive,
    isStreamConnected,
    lastLiveSyncUtc,
    liveUpdatedCount,
    instruments,
    dailySnapshotsBySymbol,
    sectorStats,
    syncLiveTicksNow,
    scoreWeights,
    updateScoreWeights,
    riskDefaults,
    updateRiskDefaults,
    alertChannels,
    updateAlertChannels,
    strategies,
    watchlists,
    tradePlans,
    paperTrades,
    alerts,
    alertLogs,
    journalEntries,
    backtestHistory,
    scanRuns,
    screenerPresets,
    customCandlesBySymbol,
    clearScanRuns,
    clearBacktestHistory,
    clearAlertLogs,
    exportWorkspaceBackup,
    importWorkspaceBackup,
    resetAllLocalData,
    notify,
  } = store;

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('appearance');
  const [searchQuery, setSearchQuery] = useState('');

  // Scoring weights draft
  const [weightsDraft, setWeightsDraft] = useState<ScoreWeights>(scoreWeights);
  useEffect(() => {
    setWeightsDraft(scoreWeights);
  }, [scoreWeights]);

  // Risk defaults draft
  const [riskDraft, setRiskDraft] = useState<RiskDefaults>(riskDefaults);
  useEffect(() => {
    setRiskDraft(riskDefaults);
  }, [riskDefaults]);

  // Alert channels draft
  const [channelsDraft, setChannelsDraft] = useState<AlertChannelConfig>(alertChannels);
  useEffect(() => {
    setChannelsDraft(alertChannels);
  }, [alertChannels]);

  // Chart Studio Defaults draft (synced with userChartConfig)
  const [chartConfig, setChartConfig] = useState<UserChartConfig>(() => loadUserChartConfig(false));
  const [chartTemplates, setChartTemplates] = useState<SavedChartTemplate[]>(() =>
    loadSavedChartTemplates()
  );

  // Backup / Reset states
  const [storageInfo, setStorageInfo] = useState(() => measureLocalStorageBytes());
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [resetConfirmStep, setResetConfirmStep] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.keywords.includes(q)
    );
  }, [searchQuery]);

  // Keep activeSection valid when filtering
  useEffect(() => {
    if (visibleSections.length > 0 && !visibleSections.some((s) => s.id === activeSection)) {
      setActiveSection(visibleSections[0].id);
    }
  }, [visibleSections, activeSection]);

  const weightSum =
    weightsDraft.trend +
    weightsDraft.momentum +
    weightsDraft.volume +
    weightsDraft.pattern +
    weightsDraft.riskReward +
    weightsDraft.sector;

  const weightsDirty =
    weightsDraft.trend !== scoreWeights.trend ||
    weightsDraft.momentum !== scoreWeights.momentum ||
    weightsDraft.volume !== scoreWeights.volume ||
    weightsDraft.pattern !== scoreWeights.pattern ||
    weightsDraft.riskReward !== scoreWeights.riskReward ||
    weightsDraft.sector !== scoreWeights.sector;

  const riskDirty =
    riskDraft.virtualCapital !== riskDefaults.virtualCapital ||
    riskDraft.riskPercent !== riskDefaults.riskPercent ||
    riskDraft.minRiskReward !== riskDefaults.minRiskReward ||
    riskDraft.atrMultiplier !== riskDefaults.atrMultiplier ||
    riskDraft.atrPeriod !== riskDefaults.atrPeriod ||
    riskDraft.slippagePct !== riskDefaults.slippagePct;

  const channelsDirty =
    channelsDraft.inAppEnabled !== alertChannels.inAppEnabled ||
    channelsDraft.telegramEnabled !== alertChannels.telegramEnabled ||
    channelsDraft.telegramChatLabel !== alertChannels.telegramChatLabel ||
    channelsDraft.emailEnabled !== alertChannels.emailEnabled ||
    channelsDraft.emailAddress !== alertChannels.emailAddress ||
    channelsDraft.defaultCooldownMinutes !== alertChannels.defaultCooldownMinutes;

  // Live top-4 ranking preview when adjusting scoring weights
  const rankingPreview = useMemo(() => {
    if (activeSection !== 'scoring') return [];
    const effectiveWeights = weightSum === 100 ? weightsDraft : normalizeWeightsTo100(weightsDraft);
    return instruments
      .map((inst) => {
        const snap = dailySnapshotsBySymbol[inst.symbol];
        if (!snap) return null;
        const secAvg = sectorStats.avgMap[inst.sector] ?? 0;
        const draftScore = computeStockScore(snap, secAvg, effectiveWeights).total;
        const savedScore = computeStockScore(snap, secAvg, scoreWeights).total;
        return {
          symbol: inst.symbol,
          sector: inst.sector,
          draftScore,
          savedScore,
          delta: Math.round((draftScore - savedScore) * 10) / 10,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.draftScore - a.draftScore)
      .slice(0, 4);
  }, [activeSection, instruments, dailySnapshotsBySymbol, sectorStats.avgMap, weightsDraft, weightSum, scoreWeights]);

  // Live INR position sizing preview for Risk section
  const riskSample = useMemo(() => {
    const sampleEntry = 1000;
    const stopDistPct = 0.03; // 3% hypothetical stop-loss
    const stopDist = sampleEntry * stopDistPct;
    const capital = Math.max(0, Number(riskDraft.virtualCapital) || 0);
    const riskPct = Math.max(0, Number(riskDraft.riskPercent) || 0);
    const minRR = Math.max(0.5, Number(riskDraft.minRiskReward) || 2);
    const slipPct = Math.max(0, Number(riskDraft.slippagePct) || 0);

    const maxRiskAmount = (capital * riskPct) / 100;
    const rawQty = stopDist > 0 ? Math.floor(maxRiskAmount / stopDist) : 0;
    const maxAffordableQty = sampleEntry > 0 ? Math.floor(capital / sampleEntry) : 0;
    const qty = Math.min(rawQty, maxAffordableQty);
    const capitalDeployed = qty * sampleEntry;
    const target1Price = sampleEntry + stopDist * minRR;
    const target1Reward = qty * (target1Price - sampleEntry);
    const estSlippage = capitalDeployed * (slipPct / 100);

    return {
      sampleEntry,
      sampleStop: sampleEntry - stopDist,
      target1Price,
      maxRiskAmount,
      qty,
      capitalDeployed,
      capitalPct: capital > 0 ? (capitalDeployed / capital) * 100 : 0,
      target1Reward,
      estSlippage,
    };
  }, [riskDraft]);

  const handlePatchChartConfig = (patch: Partial<UserChartConfig>) => {
    const next = saveUserChartConfig(patch, false, true);
    setChartConfig(next);
    setStorageInfo(measureLocalStorageBytes());
  };

  const handleResetChartDefaults = () => {
    const defaults = getDefaultUserChartConfig(false);
    const saved = saveUserChartConfig(defaults, false, true);
    setChartConfig(saved);
    notify('Restored Chart Studio defaults.', 'info');
  };

  const handleDeleteTemplate = (id: string) => {
    const next = deleteChartTemplate(id);
    setChartTemplates(next);
    setStorageInfo(measureLocalStorageBytes());
    notify('Deleted saved chart template.', 'info');
  };

  const handleExportBackup = () => {
    const payload = exportWorkspaceBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported workspace backup (tradeforge-backup-${stamp}.json).`, 'success');
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupError(null);
    setBackupPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        app?: string;
        exportedAtUtc?: string;
        summary?: Record<string, number>;
        storage?: Record<string, unknown>;
      };
      if (parsed?.app !== 'TradeForge' || !parsed.storage || typeof parsed.storage !== 'object') {
        setBackupError('This file is not a valid TradeForge backup JSON.');
        return;
      }
      setBackupPreview({
        fileName: file.name,
        exportedAtUtc: parsed.exportedAtUtc,
        keyCount: Object.keys(parsed.storage).length,
        summary: parsed.summary,
        rawPayload: parsed,
      });
    } catch {
      setBackupError('Could not parse JSON file. Make sure the backup file is unmodified.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = () => {
    if (!backupPreview) return;
    const res = importWorkspaceBackup(backupPreview.rawPayload);
    if (!res.ok) {
      setBackupError(res.error || 'Failed to restore backup.');
    }
  };

  const activeSectionMeta = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0];

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-line">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">Workspace Settings</h1>
          <p className="text-xs text-ink-muted mt-1">
            Personalize display themes, chart defaults, scoring weights, risk assumptions, and local backups.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find a setting..."
            aria-label="Filter settings sections"
            className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Main 2-Column Settings Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Rail */}
        <nav
          aria-label="Settings categories"
          className="lg:col-span-3 lg:sticky lg:top-4 space-y-1"
        >
          {visibleSections.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface p-4 text-xs text-ink-muted">
              No settings match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            visibleSections.map((sec) => {
              const Icon = sec.Icon;
              const isActive = sec.id === activeSection;
              const hasUnsaved =
                (sec.id === 'scoring' && weightsDirty) ||
                (sec.id === 'risk' && riskDirty) ||
                (sec.id === 'alerts' && channelsDirty);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer ${
                    isActive
                      ? 'bg-primary-soft/65 text-primary font-semibold'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      isActive ? 'text-primary' : 'text-ink-muted'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs truncate">{sec.label}</span>
                      {hasUnsaved && (
                        <span className="text-[10px] font-medium text-warning-ink shrink-0">
                          Unsaved
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-ink-muted font-normal truncate mt-0.5">
                      {sec.subtitle}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </nav>

        {/* Right Active Section Pane */}
        <div className="lg:col-span-9 space-y-6 min-w-0">
          {/* Section Title Bar */}
          {activeSection !== 'license' && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">{activeSectionMeta.label}</h2>
                <p className="text-xs text-ink-muted mt-0.5">{activeSectionMeta.subtitle}</p>
              </div>
            </div>
          )}

          {/* ==================== 1. APPEARANCE & DISPLAY ==================== */}
          {activeSection === 'appearance' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-line bg-surface p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                  <div>
                    <div className="font-semibold text-ink mb-1">Appearance Mode</div>
                    <p className="text-[11px] text-ink-muted mb-2.5">
                      Follow your OS preference or lock Light / Dark mode across sessions.
                    </p>
                    <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                      {(
                        [
                          ['light', 'Light', Sun],
                          ['dark', 'Dark', Moon],
                          ['system', 'System', Monitor],
                        ] as [ThemePreference, string, React.ComponentType<{ className?: string }>][]
                      ).map(([val, label, Icon]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setTheme(val)}
                          className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            theme === val
                              ? 'bg-surface text-primary font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" /> {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold text-ink mb-1">Data Table Density</div>
                    <p className="text-[11px] text-ink-muted mb-2.5">
                      Controls row spacing across Screener, Scanner, Watchlists, and Trade logs.
                    </p>
                    <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                      {(['compact', 'comfortable'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setTableDensity(d)}
                          className={`px-3.5 py-1.5 rounded-md capitalize font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            tableDensity === d
                              ? 'bg-surface text-primary font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Table Density Preview */}
                <div className="pt-4 border-t border-line space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-ink-muted">
                    <span className="font-medium text-ink">Live Row Density Preview</span>
                    <span className="font-mono capitalize">{tableDensity} spacing</span>
                  </div>
                  <div className="rounded-lg border border-line overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-surface-secondary/70 text-[11px] text-ink-muted border-b border-line">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">Symbol</th>
                          <th className="text-left font-medium px-3 py-2">Sector</th>
                          <th className="text-right font-medium px-3 py-2">Close</th>
                          <th className="text-right font-medium px-3 py-2">Change</th>
                          <th className="text-right font-medium px-3 py-2">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/70 font-mono tabular-nums">
                        {[
                          { sym: 'RELIANCE', sec: 'Energy', px: '₹1,482.50', chg: '+1.84%', pos: true, sc: '84' },
                          { sym: 'ICICIBANK', sec: 'Banking', px: '₹1,314.20', chg: '+0.92%', pos: true, sc: '79' },
                        ].map((row) => (
                          <tr key={row.sym} className="hover:bg-surface-secondary/40">
                            <td className={`px-3 font-semibold text-ink ${tableDensity === 'compact' ? 'py-1.5' : 'py-3'}`}>
                              {row.sym}
                            </td>
                            <td className={`px-3 font-sans text-ink-muted ${tableDensity === 'compact' ? 'py-1.5' : 'py-3'}`}>
                              {row.sec}
                            </td>
                            <td className={`px-3 text-right text-ink ${tableDensity === 'compact' ? 'py-1.5' : 'py-3'}`}>
                              {row.px}
                            </td>
                            <td className={`px-3 text-right ${row.pos ? 'text-success' : 'text-danger-ink'} ${tableDensity === 'compact' ? 'py-1.5' : 'py-3'}`}>
                              {row.chg}
                            </td>
                            <td className={`px-3 text-right font-semibold text-primary ${tableDensity === 'compact' ? 'py-1.5' : 'py-3'}`}>
                              {row.sc}/100
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Dark Mode Color Palette Grid */}
                <div className="pt-4 border-t border-line space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-ink">Dark Mode Color Theme</h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Selecting any palette updates surfaces and charts immediately and activates Dark Mode.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-ink-muted">
                      Active mode: {resolvedTheme}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {DARK_PALETTES.map((pal) => {
                      const isSelected = darkPalette === pal.id;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() => setDarkPalette(pal.id, true)}
                          className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-2.5 ${
                            isSelected
                              ? 'border-primary bg-primary-soft/45'
                              : 'border-line bg-surface-secondary/35 hover:border-primary/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-ink">{pal.name}</div>
                              <div className="text-[11px] text-ink-muted mt-0.5 leading-snug">
                                {pal.subtitle}
                              </div>
                            </div>
                            {isSelected && (
                              <span className="h-5 w-5 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                                <Check className="h-3 w-3" />
                              </span>
                            )}
                          </div>

                          <div
                            className="rounded-lg p-2 border border-black/20 space-y-1.5"
                            style={{ backgroundColor: pal.previewBg }}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className="h-2 w-12 rounded-xs"
                                style={{ backgroundColor: pal.previewPrimary }}
                              />
                              <span
                                className="h-2 w-6 rounded-xs"
                                style={{ backgroundColor: pal.previewAccent }}
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              {pal.swatches.map((hex) => (
                                <span
                                  key={hex}
                                  title={hex}
                                  className="h-4 flex-1 rounded-xs border border-black/15"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Keyboard Shortcuts Reference */}
              <section className="rounded-xl border border-line bg-surface p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-ink">Keyboard Shortcuts</h3>
                </div>
                <div className="divide-y divide-line/70 text-xs">
                  {KEYBOARD_SHORTCUTS.map((sc) => (
                    <div
                      key={sc.keys}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 text-ink">
                        <span>{sc.action}</span>
                        <span className="text-ink-muted">·</span>
                        <span className="text-[11px] text-ink-muted">{sc.scope}</span>
                      </div>
                      <kbd className="px-2 py-1 rounded-md border border-line bg-surface-secondary font-mono text-[11px] text-ink">
                        {sc.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ==================== 2. CHART STUDIO DEFAULTS ==================== */}
          {activeSection === 'charts' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-line bg-surface p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Default Chart Behavior</h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Changes sync live across Stock Research charts and Chart Studio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetChartDefaults}
                    className="h-8 px-3 rounded-lg border border-line bg-surface-secondary hover:border-primary text-ink font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Chart Defaults
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div>
                    <div className="font-medium text-ink mb-2">Default Price Series Style</div>
                    <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                      {(
                        [
                          ['candlestick', 'Candlesticks'],
                          ['line', 'Line Close'],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handlePatchChartConfig({ chartType: val })}
                          className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                            chartConfig.chartType === val
                              ? 'bg-surface text-primary font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-medium text-ink mb-2">Default Timeframe</div>
                    <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                      {(['5m', '15m', '1H', '1D', '1W'] as Timeframe[]).map((tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => handlePatchChartConfig({ timeframe: tf })}
                          className={`px-2.5 py-1.5 rounded-md font-mono font-medium cursor-pointer ${
                            chartConfig.timeframe === tf
                              ? 'bg-surface text-primary font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-medium text-ink mb-2">On-Chart Indicator Position</div>
                    <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                      {(
                        [
                          ['right', 'Chart Right'],
                          ['left', 'Chart Left'],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            handlePatchChartConfig({
                              indicatorPanelPosition: val,
                            })
                          }
                          className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                            chartConfig.indicatorPanelPosition === val
                              ? 'bg-surface text-primary font-semibold'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Default Overlays & Workspace Toggles */}
                <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <div className="font-semibold text-ink">Active Chart Overlays</div>
                    {(
                      [
                        ['maCrossover', 'Moving Average Crossover Signals'],
                        ['candlestickPatterns', 'Candlestick Pattern Markers'],
                        ['chartPatterns', 'Classical Chart Pattern Zones'],
                        ['tradePlanLines', 'Saved Trade Plan Entry / SL / Target Lines'],
                      ] as [keyof UserChartConfig['overlays'], string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                      >
                        <span className="text-ink">{label}</span>
                        <input
                          type="checkbox"
                          checked={chartConfig.overlays[key]}
                          onChange={(e) =>
                            handlePatchChartConfig({
                              overlays: { ...chartConfig.overlays, [key]: e.target.checked },
                            })
                          }
                          className="h-4 w-4 accent-primary cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="font-semibold text-ink">Auto-Drawings &amp; Tools</div>
                    {(
                      [
                        ['autoSR', 'Auto Support & Resistance Zones'],
                        ['autoChannel', 'Auto Regression / Price Channel'],
                        ['autoTrendlines', 'Auto Swing Trendlines'],
                        ['autoFib', 'Auto Fibonacci Retracement'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                      >
                        <span className="text-ink">{label}</span>
                        <input
                          type="checkbox"
                          checked={chartConfig.autoConfig[key]}
                          onChange={(e) =>
                            handlePatchChartConfig({
                              autoConfig: { ...chartConfig.autoConfig, [key]: e.target.checked },
                            })
                          }
                          className="h-4 w-4 accent-primary cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Drawing Tools & MA Crossover Defaults */}
                <div className="pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <div className="font-semibold text-ink">Drawing Workspace Preferences</div>
                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-ink">OHLC Magnet Snap while drawing</span>
                      <input
                        type="checkbox"
                        checked={chartConfig.magnetEnabled}
                        onChange={(e) =>
                          handlePatchChartConfig({ magnetEnabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-ink">Show Left Drawing Tool Rail by default</span>
                      <input
                        type="checkbox"
                        checked={chartConfig.showDrawingRail}
                        onChange={(e) =>
                          handlePatchChartConfig({ showDrawingRail: e.target.checked })
                        }
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </label>
                    <div className="pt-1">
                      <span className="block text-[11px] font-medium text-ink-muted mb-1.5">
                        Auto-Drawing Lookback Window (Bars)
                      </span>
                      <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                        {([60, 120, 200] as const).map((lb) => (
                          <button
                            key={lb}
                            type="button"
                            onClick={() =>
                              handlePatchChartConfig({
                                autoConfig: { ...chartConfig.autoConfig, lookback: lb },
                              })
                            }
                            className={`px-3 py-1 rounded-md font-mono font-medium cursor-pointer ${
                              chartConfig.autoConfig.lookback === lb
                                ? 'bg-surface text-primary font-semibold'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            {lb}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="font-semibold text-ink">MA Crossover Strategy Defaults</div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-ink-muted mb-1">Type</label>
                        <select
                          value={chartConfig.maCrossoverConfig.maType}
                          onChange={(e) =>
                            handlePatchChartConfig({
                              maCrossoverConfig: {
                                ...chartConfig.maCrossoverConfig,
                                maType: e.target.value as MovingAverageType,
                              },
                            })
                          }
                          className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 font-mono text-ink"
                        >
                          {(['SMA', 'EMA', 'WMA', 'VWMA'] as MovingAverageType[]).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-muted mb-1">Fast</label>
                        <input
                          type="number"
                          min={2}
                          max={200}
                          value={chartConfig.maCrossoverConfig.fastLength}
                          onChange={(e) =>
                            handlePatchChartConfig({
                              maCrossoverConfig: {
                                ...chartConfig.maCrossoverConfig,
                                fastLength: Math.max(2, Number(e.target.value) || 9),
                              },
                            })
                          }
                          className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-muted mb-1">Slow</label>
                        <input
                          type="number"
                          min={3}
                          max={400}
                          value={chartConfig.maCrossoverConfig.slowLength}
                          onChange={(e) =>
                            handlePatchChartConfig({
                              maCrossoverConfig: {
                                ...chartConfig.maCrossoverConfig,
                                slowLength: Math.max(3, Number(e.target.value) || 21),
                              },
                            })
                          }
                          className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono text-ink"
                        />
                      </div>
                    </div>
                    <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                      <span className="text-ink">Show Buy / Sell crossover labels on chart</span>
                      <input
                        type="checkbox"
                        checked={chartConfig.maCrossoverShowLabels}
                        onChange={(e) =>
                          handlePatchChartConfig({ maCrossoverShowLabels: e.target.checked })
                        }
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </section>

              {/* Saved Chart Templates */}
              <section className="rounded-xl border border-line bg-surface p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      Saved Chart Templates ({chartTemplates.length})
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Templates created inside Chart Studio are persisted locally and included in JSON backups.
                    </p>
                  </div>
                </div>

                {chartTemplates.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-line p-4 text-ink-muted text-center">
                    No saved chart templates yet. Save custom indicator &amp; overlay setups from Chart Studio.
                  </div>
                ) : (
                  <div className="divide-y divide-line/70 border border-line rounded-lg overflow-hidden">
                    {chartTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-surface"
                      >
                        <div>
                          <div className="font-semibold text-ink">{tpl.name}</div>
                          <div className="text-[11px] text-ink-muted font-mono">
                            {tpl.config.timeframe} · {tpl.config.chartType} ·{' '}
                            {tpl.config.activeIndicators.filter((i) => i.visible).length} indicators · Saved{' '}
                            {formatIST(tpl.savedAtUtc)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="h-7 px-2.5 rounded-md border border-line text-danger-ink hover:bg-danger-soft/40 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== 3. MARKET FEED & STREAM ==================== */}
          {activeSection === 'market-feed' && (
            <section className="rounded-xl border border-line bg-surface p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <div className="font-semibold text-sm text-ink">
                    Live NSE / BSE Stream Configuration
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {liveUpdatedCount}/{instruments.length} tracked equities live on {activeExchange}
                    {isStreamConnected ? ` · Streaming every ${refreshIntervalSec}s` : ' · Stream paused'}
                    {lastLiveSyncUtc ? ` · Last sync ${formatIST(lastLiveSyncUtc)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSyncingLive}
                  onClick={() => void syncLiveTicksNow()}
                  className="h-9 px-3.5 rounded-lg bg-primary text-white font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLive ? 'animate-spin' : ''}`} />
                  <span>{isSyncingLive ? `Syncing ${activeExchange}...` : `Sync ${activeExchange} Now`}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div>
                  <div className="font-semibold text-ink mb-1">Primary Exchange</div>
                  <p className="text-[11px] text-ink-muted mb-2.5">
                    Routes default price quotes and historical candles.
                  </p>
                  <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                    {(['NSE', 'BSE'] as ExchangeId[]).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setActiveExchange(ex)}
                        className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                          activeExchange === ex
                            ? 'bg-surface text-primary'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {ex} ({ex === 'NSE' ? '.NS' : '.BO'})
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-ink mb-1">Live Stream Mode</div>
                  <p className="text-[11px] text-ink-muted mb-2.5">
                    Automatically pauses when your browser tab is hidden.
                  </p>
                  <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                    {[
                      { label: 'Streaming', val: true },
                      { label: 'Manual Only', val: false },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setAutoRefreshEnabled(opt.val)}
                        className={`px-3 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                          autoRefreshEnabled === opt.val
                            ? 'bg-surface text-primary font-semibold'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-ink mb-1">Update Cadence</div>
                  <p className="text-[11px] text-ink-muted mb-2.5">
                    Faster cadence increases server tick frequency.
                  </p>
                  <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-1 gap-1">
                    {([3, 5, 10, 30] as RefreshIntervalSec[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!autoRefreshEnabled}
                        onClick={() => setRefreshIntervalSec(sec)}
                        className={`px-2.5 py-1.5 rounded-md font-mono font-medium cursor-pointer disabled:opacity-45 ${
                          refreshIntervalSec === sec
                            ? 'bg-surface text-primary font-semibold'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ==================== 4. SCORING MODEL (0–100) ==================== */}
          {activeSection === 'scoring' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-line bg-surface p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      Rule-Alignment Scoring Weights
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Weights must total exactly 100%. Saving recalculates scores across the Dashboard, Screener, and Scanner.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono tabular-nums text-xs font-bold ${
                        weightSum === 100 ? 'text-success' : 'text-danger-ink'
                      }`}
                    >
                      Total: {weightSum}%
                    </span>
                    {weightSum !== 100 && (
                      <button
                        type="button"
                        onClick={() => setWeightsDraft((prev) => normalizeWeightsTo100(prev))}
                        className="h-7 px-2.5 rounded-md border border-primary/50 text-primary font-semibold hover:bg-primary-soft/40 cursor-pointer"
                      >
                        Auto-Balance to 100%
                      </button>
                    )}
                  </div>
                </div>

                {/* Visual Stacked Weight Bar */}
                <div className="space-y-1.5">
                  <div className="h-3 w-full rounded-full bg-surface-secondary overflow-hidden flex border border-line/60">
                    {WEIGHT_FIELDS.map((f) => {
                      const pct = weightSum > 0 ? (Math.max(0, weightsDraft[f.key]) / Math.max(100, weightSum)) * 100 : 0;
                      return (
                        <div
                          key={f.key}
                          title={`${f.label}: ${weightsDraft[f.key]}%`}
                          style={{ width: `${pct}%`, backgroundColor: f.color }}
                          className="h-full transition-all duration-150"
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
                    {WEIGHT_FIELDS.map((f) => (
                      <span key={f.key} className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: f.color }}
                        />
                        <span>{f.label}</span>
                        <span className="font-mono tabular-nums text-ink font-medium">
                          {weightsDraft[f.key]}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* One-Click Presets */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-ink-muted">Quick Weight Presets</div>
                  <div className="flex flex-wrap gap-2">
                    {SCORING_PRESETS.map((preset) => {
                      const matches =
                        preset.weights.trend === weightsDraft.trend &&
                        preset.weights.momentum === weightsDraft.momentum &&
                        preset.weights.volume === weightsDraft.volume &&
                        preset.weights.pattern === weightsDraft.pattern &&
                        preset.weights.riskReward === weightsDraft.riskReward &&
                        preset.weights.sector === weightsDraft.sector;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => setWeightsDraft({ ...preset.weights })}
                          className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                            matches
                              ? 'border-primary bg-primary-soft/50 text-primary font-semibold'
                              : 'border-line bg-surface-secondary/40 text-ink hover:border-primary/60'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Sliders + Numeric Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {WEIGHT_FIELDS.map(({ key, label, color }) => (
                    <div
                      key={key}
                      className="rounded-lg border border-line bg-surface-secondary/25 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`weight-${key}`}
                          className="font-medium text-ink flex items-center gap-1.5"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          {label}
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            id={`weight-${key}`}
                            type="number"
                            min={0}
                            max={100}
                            value={weightsDraft[key]}
                            onChange={(e) =>
                              setWeightsDraft((prev) => ({
                                ...prev,
                                [key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              }))
                            }
                            className="w-16 h-7 rounded-md bg-surface border border-line px-2 text-right font-mono tabular-nums text-ink"
                          />
                          <span className="text-ink-muted font-mono">%</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={5}
                        value={Math.min(60, weightsDraft[key])}
                        onChange={(e) =>
                          setWeightsDraft((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value),
                          }))
                        }
                        aria-label={`${label} slider`}
                        className="w-full accent-primary cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                {/* Save / Reset Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => setWeightsDraft({ ...DEFAULT_SCORE_WEIGHTS })}
                    className="h-9 px-3.5 rounded-lg border border-line bg-surface-secondary text-ink font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => updateScoreWeights(weightsDraft)}
                    disabled={weightSum !== 100 || !weightsDirty}
                    className="h-9 px-4 rounded-lg bg-primary text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Scoring Weights
                  </button>
                </div>
              </section>

              {/* Live Ranking Impact Preview */}
              {rankingPreview.length > 0 && (
                <section className="rounded-xl border border-line bg-surface p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">
                        Live Top-Ranked Preview (Draft Weights)
                      </h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Preview how your draft weights re-rank top setups compared to currently saved weights.
                      </p>
                    </div>
                    {weightSum !== 100 && (
                      <span className="text-[11px] text-warning-ink">
                        Previewing normalized to 100%
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {rankingPreview.map((item, idx) => (
                      <div
                        key={item.symbol}
                        className="rounded-lg border border-line bg-surface-secondary/30 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-ink">
                            #{idx + 1} {item.symbol}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-primary">
                            {item.draftScore}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-ink-muted">
                          <span className="truncate">{item.sector}</span>
                          <span
                            className={`font-mono tabular-nums ${
                              item.delta > 0
                                ? 'text-success'
                                : item.delta < 0
                                  ? 'text-danger-ink'
                                  : 'text-ink-muted'
                            }`}
                          >
                            {item.delta > 0 ? `+${item.delta}` : item.delta === 0 ? '±0' : item.delta}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ==================== 5. RISK & POSITION SIZING ==================== */}
          {activeSection === 'risk' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-line bg-surface p-5 space-y-5 text-xs">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Trade Planner Research Defaults
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Configurable INR position-sizing assumptions for Trade Planner and Backtesting (educational research defaults only).
                  </p>
                </div>

                {/* Quick Capital & Risk Presets */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-line">
                  <div>
                    <div className="text-[11px] font-medium text-ink-muted mb-1.5">
                      Quick Virtual Capital Presets
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CAPITAL_PRESETS.map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => setRiskDraft((p) => ({ ...p, virtualCapital: cap }))}
                          className={`h-7 px-2.5 rounded-md border font-mono tabular-nums cursor-pointer ${
                            riskDraft.virtualCapital === cap
                              ? 'border-primary bg-primary-soft/50 text-primary font-semibold'
                              : 'border-line bg-surface-secondary/40 text-ink hover:border-primary/60'
                          }`}
                        >
                          {cap >= 100_000 ? `₹${cap / 100_000}L` : formatINR(cap, 0)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-ink-muted mb-1.5">
                      Quick Risk Per Trade Presets
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {RISK_PCT_PRESETS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setRiskDraft((p) => ({ ...p, riskPercent: pct }))}
                          className={`h-7 px-2.5 rounded-md border font-mono tabular-nums cursor-pointer ${
                            riskDraft.riskPercent === pct
                              ? 'border-primary bg-primary-soft/50 text-primary font-semibold'
                              : 'border-line bg-surface-secondary/40 text-ink hover:border-primary/60'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* All 6 Risk Parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      Virtual Capital (₹)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={10000}
                      value={riskDraft.virtualCapital}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, virtualCapital: Math.max(0, Number(e.target.value)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      Risk Per Trade (%)
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      max={10}
                      step={0.25}
                      value={riskDraft.riskPercent}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, riskPercent: Math.max(0, Number(e.target.value)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      Min R:R Ratio (1:N)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.25}
                      value={riskDraft.minRiskReward}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, minRiskReward: Math.max(0.5, Number(e.target.value)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      ATR Stop Multiplier
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={6}
                      step={0.25}
                      value={riskDraft.atrMultiplier}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, atrMultiplier: Math.max(0.25, Number(e.target.value)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      ATR Lookback Period (Bars)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      step={1}
                      value={riskDraft.atrPeriod}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, atrPeriod: Math.max(5, Math.floor(Number(e.target.value) || 14)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-muted mb-1">
                      Slippage Estimate (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      step={0.05}
                      value={riskDraft.slippagePct}
                      onChange={(e) =>
                        setRiskDraft((p) => ({ ...p, slippagePct: Math.max(0, Number(e.target.value)) }))
                      }
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 font-mono tabular-nums text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* Live Position Sizing Simulator */}
                <div className="rounded-lg border border-line bg-surface-secondary/35 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      Live Sizing Preview (Sample ₹1,000 Entry · 3% Stop-Loss at ₹970)
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                      Target 1: {formatINR(riskSample.target1Price)} (1:{riskDraft.minRiskReward})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] font-sans text-ink-muted">Max Risk Budget</div>
                      <div className="text-sm font-semibold text-danger-ink mt-0.5">
                        {formatINR(riskSample.maxRiskAmount, 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-sans text-ink-muted">Calculated Qty</div>
                      <div className="text-sm font-semibold text-ink mt-0.5">
                        {riskSample.qty} shares
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-sans text-ink-muted">Capital Deployed</div>
                      <div className="text-sm font-semibold text-ink mt-0.5">
                        {formatINR(riskSample.capitalDeployed, 0)}{' '}
                        <span className="text-[11px] font-normal text-ink-muted">
                          ({riskSample.capitalPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-sans text-ink-muted">Target 1 Reward / Slip</div>
                      <div className="text-sm font-semibold text-success mt-0.5">
                        +{formatINR(riskSample.target1Reward, 0)}{' '}
                        <span className="text-[11px] font-normal text-ink-muted">
                          (−{formatINR(riskSample.estSlippage, 0)})
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => setRiskDraft({ ...DEFAULT_RISK_SETTINGS })}
                    className="h-9 px-3.5 rounded-lg border border-line bg-surface-secondary text-ink font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRiskDefaults(riskDraft)}
                    disabled={!riskDirty}
                    className="h-9 px-4 rounded-lg bg-primary text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Risk Defaults
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* ==================== 6. ALERT CHANNELS ==================== */}
          {activeSection === 'alerts' && (
            <section className="rounded-xl border border-line bg-surface p-5 space-y-5 text-xs">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Global Alert Delivery &amp; Deduplication
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Configure default channels and cooldown intervals used whenever price or indicator alerts evaluate.
                </p>
              </div>

              <div className="space-y-4">
                <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-line bg-surface-secondary/25 cursor-pointer">
                  <div>
                    <div className="font-semibold text-ink">In-App Toast Notifications</div>
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      Display live alert banners inside TradeForge when conditions trigger.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={channelsDraft.inAppEnabled}
                    onChange={(e) =>
                      setChannelsDraft((p) => ({ ...p, inAppEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-primary cursor-pointer"
                  />
                </label>

                <div className="p-3.5 rounded-lg border border-line bg-surface-secondary/25 space-y-3">
                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="font-semibold text-ink">Telegram Bot Dispatch</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        Queue triggered alerts for your Telegram research channel.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={channelsDraft.telegramEnabled}
                      onChange={(e) =>
                        setChannelsDraft((p) => ({ ...p, telegramEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-primary cursor-pointer"
                    />
                  </label>
                  <input
                    type="text"
                    disabled={!channelsDraft.telegramEnabled}
                    value={channelsDraft.telegramChatLabel}
                    onChange={(e) =>
                      setChannelsDraft((p) => ({ ...p, telegramChatLabel: e.target.value }))
                    }
                    placeholder="@your_research_bot or chat ID"
                    className="w-full h-9 rounded-lg bg-surface border border-line px-3 font-mono text-ink disabled:opacity-50 focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="p-3.5 rounded-lg border border-line bg-surface-secondary/25 space-y-3">
                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="font-semibold text-ink">Email Alert Digest</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        Queue triggered setup summaries to your email address.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={channelsDraft.emailEnabled}
                      onChange={(e) =>
                        setChannelsDraft((p) => ({ ...p, emailEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-primary cursor-pointer"
                    />
                  </label>
                  <input
                    type="email"
                    disabled={!channelsDraft.emailEnabled}
                    value={channelsDraft.emailAddress}
                    onChange={(e) =>
                      setChannelsDraft((p) => ({ ...p, emailAddress: e.target.value }))
                    }
                    placeholder="research@example.com"
                    className="w-full h-9 rounded-lg bg-surface border border-line px-3 text-ink disabled:opacity-50 focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="p-3.5 rounded-lg border border-line bg-surface-secondary/25 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink">Default Cooldown Deduplication</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        Suppresses duplicate triggers on the same alert within this window.
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={5}
                        max={1440}
                        value={channelsDraft.defaultCooldownMinutes}
                        onChange={(e) =>
                          setChannelsDraft((p) => ({
                            ...p,
                            defaultCooldownMinutes: Math.max(5, Number(e.target.value) || 60),
                          }))
                        }
                        className="w-20 h-8 rounded-md bg-surface border border-line px-2 text-right font-mono tabular-nums text-ink"
                      />
                      <span className="text-ink-muted">min</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COOLDOWN_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setChannelsDraft((p) => ({ ...p, defaultCooldownMinutes: m }))
                        }
                        className={`h-7 px-2.5 rounded-md border font-mono tabular-nums cursor-pointer ${
                          channelsDraft.defaultCooldownMinutes === m
                            ? 'border-primary bg-primary-soft/50 text-primary font-semibold'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {m >= 60 ? `${m / 60}h` : `${m}m`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-line">
                <button
                  type="button"
                  disabled={!channelsDirty}
                  onClick={() => updateAlertChannels(channelsDraft)}
                  className="h-9 px-4 rounded-lg bg-primary text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" /> Save Alert Preferences
                </button>
              </div>
            </section>
          )}

          {/* ==================== 7. BACKUP & DATA MANAGEMENT ==================== */}
          {activeSection === 'backup' && (
            <div className="space-y-6 text-xs">
              {/* Storage Footprint & Record Summary */}
              <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Local Workspace Storage Audit</h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      All strategies, watchlists, trade plans, journal entries, and chart setups are persisted locally in your browser.
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-bold text-ink">
                      {formatBytes(storageInfo.totalBytes)}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {storageInfo.keyCount} storage buckets
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 font-mono tabular-nums">
                  {[
                    ['Strategies', strategies.length],
                    ['Watchlists', watchlists.length],
                    ['Trade Plans', tradePlans.length],
                    ['Paper Trades', paperTrades.length],
                    ['Journal Notes', journalEntries.length],
                    ['Alerts', alerts.length],
                    ['Screener Presets', screenerPresets.length],
                    ['Backtests', backtestHistory.length],
                    ['Chart Templates', chartTemplates.length],
                    ['CSV Symbols', Object.keys(customCandlesBySymbol).length],
                  ].map(([label, count]) => (
                    <div
                      key={String(label)}
                      className="rounded-lg border border-line bg-surface-secondary/30 px-3 py-2"
                    >
                      <div className="text-[11px] font-sans text-ink-muted">{label}</div>
                      <div className="text-sm font-semibold text-ink mt-0.5">{count}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Export & Restore Workspace JSON */}
              <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Export &amp; Restore Backup</h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Transfer your full TradeForge setup between browsers or keep an offline snapshot before major changes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="h-9 px-4 rounded-lg bg-primary text-white font-semibold inline-flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Full Backup (.JSON)
                  </button>

                  <label className="h-9 px-4 rounded-lg border border-line bg-surface-secondary hover:border-primary text-ink font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" /> Restore from Backup (.JSON)
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleSelectBackupFile}
                      className="hidden"
                    />
                  </label>
                </div>

                {backupError && (
                  <div className="rounded-lg border border-danger/40 bg-danger-soft/30 px-3.5 py-2.5 text-danger-ink font-medium">
                    {backupError}
                  </div>
                )}

                {backupPreview && (
                  <div className="rounded-lg border border-primary/45 bg-primary-soft/20 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-ink">
                          Ready to Restore: <span className="font-mono">{backupPreview.fileName}</span>
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          {backupPreview.keyCount} settings &amp; data buckets
                          {backupPreview.exportedAtUtc
                            ? ` · Exported ${formatIST(backupPreview.exportedAtUtc)}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBackupPreview(null)}
                          className="h-8 px-3 rounded-lg border border-line bg-surface text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmImport}
                          className="h-8 px-3.5 rounded-lg bg-primary text-white font-semibold cursor-pointer"
                        >
                          Confirm &amp; Restore
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Granular Cache Clearing & Safe Full Reset */}
              <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Selective Maintenance</h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Clear individual history logs without touching your strategies, watchlists, or journal.
                  </p>
                </div>

                <div className="divide-y divide-line/70 border border-line rounded-lg overflow-hidden">
                  <div className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">Strategy Scan History</div>
                      <div className="text-[11px] text-ink-muted">
                        {scanRuns.length} saved scan run{scanRuns.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={scanRuns.length === 0}
                      onClick={() => {
                        clearScanRuns();
                        setStorageInfo(measureLocalStorageBytes());
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-secondary hover:border-primary text-ink font-medium disabled:opacity-40 cursor-pointer"
                    >
                      Clear Scan Logs
                    </button>
                  </div>

                  <div className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">Saved Backtest Runs</div>
                      <div className="text-[11px] text-ink-muted">
                        {backtestHistory.length} historical backtest report{backtestHistory.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={backtestHistory.length === 0}
                      onClick={() => {
                        clearBacktestHistory();
                        setStorageInfo(measureLocalStorageBytes());
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-secondary hover:border-primary text-ink font-medium disabled:opacity-40 cursor-pointer"
                    >
                      Clear Backtests
                    </button>
                  </div>

                  <div className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-ink">Alert Trigger History</div>
                      <div className="text-[11px] text-ink-muted">
                        {alertLogs.length} logged alert event{alertLogs.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={alertLogs.length === 0}
                      onClick={() => {
                        clearAlertLogs();
                        setStorageInfo(measureLocalStorageBytes());
                      }}
                      className="h-8 px-3 rounded-lg border border-line bg-surface-secondary hover:border-primary text-ink font-medium disabled:opacity-40 cursor-pointer"
                    >
                      Clear Alert Logs
                    </button>
                  </div>
                </div>

                {/* Danger Zone: Two-Step Confirmed Full Reset */}
                <div className="pt-4 border-t border-line space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-danger-ink flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4" />
                        <span>Reset All Local Browser Data</span>
                      </div>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Permanently removes custom strategies, watchlists, trade plans, journal entries, chart templates, and preferences from this browser.
                      </p>
                    </div>
                    {!resetConfirmStep && (
                      <button
                        type="button"
                        onClick={() => setResetConfirmStep(true)}
                        className="h-9 px-3.5 rounded-lg border border-danger/45 bg-danger-soft/40 text-danger-ink font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reset Workspace...
                      </button>
                    )}
                  </div>

                  {resetConfirmStep && (
                    <div className="rounded-lg border border-danger/50 bg-danger-soft/25 p-3.5 space-y-3">
                      <p className="text-ink">
                        Type <strong className="font-mono text-danger-ink">RESET</strong> below to confirm wiping all local TradeForge data (consider exporting a JSON backup first).
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={resetConfirmText}
                          onChange={(e) => setResetConfirmText(e.target.value)}
                          placeholder="Type RESET"
                          className="h-9 w-44 rounded-lg border border-line bg-surface px-3 font-mono text-ink focus:outline-none focus:border-danger"
                        />
                        <button
                          type="button"
                          disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
                          onClick={resetAllLocalData}
                          className="h-9 px-4 rounded-lg bg-danger text-white font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Confirm Full Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetConfirmStep(false);
                            setResetConfirmText('');
                          }}
                          className="h-9 px-3 rounded-lg border border-line bg-surface text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ==================== 8. LICENSE & OWNER KEY STUDIO ==================== */}
          {activeSection === 'license' && <OwnerLicenseStudio />}
        </div>
      </div>
    </div>
  );
}
