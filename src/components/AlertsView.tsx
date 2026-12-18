import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  LineChart,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { AlertChannelConfig, AlertConditionType, PriceAlert } from '../types/tradeforge';

const CONDITION_LABELS: Record<AlertConditionType, string> = {
  price_above: 'Price Closes Above (₹)',
  price_below: 'Price Closes Below (₹)',
  proximity_pct: 'Within 1.5% of Target Level (₹)',
  rsi_above: 'RSI(14) Above Threshold',
  rsi_below: 'RSI(14) Below Threshold',
  rvol_above: 'Relative Volume Above (x)',
  pattern_invalidation: 'Pattern / Swing Low Invalidation (₹)',
  supertrend_up: 'Supertrend: Downtrend to Uptrend',
  supertrend_down: 'Supertrend: Uptrend to Downtrend',
  supertrend_change: 'Supertrend: Trend Change (Up/Down)',
};

interface AlertsViewProps {
  store: TradeForgeStore;
  onInspectChart: (symbol: string) => void;
}

export function AlertsView({ store, onInspectChart }: AlertsViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    alerts,
    alertLogs,
    alertChannels,
    createAlert,
    toggleAlertStatus,
    deleteAlert,
    updateAlertChannels,
    evaluateAllAlerts,
    clearAlertLogs,
  } = store;

  const [symbol, setSymbol] = useState(instruments[0]?.symbol || 'RELIANCE');
  const [conditionType, setConditionType] = useState<AlertConditionType>('price_above');
  const [thresholdValue, setThresholdValue] = useState<number>(
    Math.round((dailySnapshotsBySymbol[instruments[0]?.symbol || 'RELIANCE']?.close ?? 1400) * 1.01 * 100) / 100
  );
  const [cooldownMinutes, setCooldownMinutes] = useState<number>(alertChannels.defaultCooldownMinutes);
  const [referenceNote, setReferenceNote] = useState('');
  const [chInApp, setChInApp] = useState(true);
  const [chTelegram, setChTelegram] = useState(alertChannels.telegramEnabled);
  const [chEmail, setChEmail] = useState(alertChannels.emailEnabled);

  const [statusFilter, setStatusFilter] = useState<'All' | PriceAlert['status']>('All');
  const [channelDraft, setChannelDraft] = useState<AlertChannelConfig>(alertChannels);

  const suggestThreshold = (sym: string, cond: AlertConditionType) => {
    const snap = dailySnapshotsBySymbol[sym];
    if (!snap) return;
    if (cond === 'price_above' || cond === 'proximity_pct') {
      setThresholdValue(Math.round(snap.close * 1.01 * 100) / 100);
    } else if (cond === 'price_below') {
      setThresholdValue(Math.round(snap.close * 0.98 * 100) / 100);
    } else if (cond === 'pattern_invalidation') {
      setThresholdValue(Math.round(snap.swingLow * 100) / 100);
    } else if (cond === 'rsi_above') {
      setThresholdValue(60);
    } else if (cond === 'rsi_below') {
      setThresholdValue(35);
    } else if (cond === 'rvol_above') {
      setThresholdValue(1.5);
    } else if (
      cond === 'supertrend_up' ||
      cond === 'supertrend_down' ||
      cond === 'supertrend_change'
    ) {
      setThresholdValue(Math.round((snap.supertrend ?? snap.close) * 100) / 100);
    }
  };

  const handleCreate = () => {
    createAlert({
      symbol,
      conditionType,
      thresholdValue,
      referenceNote: referenceNote.trim(),
      cooldownMinutes: Math.max(5, cooldownMinutes),
      channels: { inApp: chInApp, telegram: chTelegram, email: chEmail },
    });
    setReferenceNote('');
  };

  const filteredAlerts = useMemo(
    () => alerts.filter((a) => (statusFilter === 'All' ? true : a.status === statusFilter)),
    [alerts, statusFilter]
  );

  const activeCount = alerts.filter((a) => a.status === 'Active').length;
  const triggeredCount = alerts.filter((a) => a.status === 'Triggered').length;

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <section className="rounded-xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-primary" />
            <span>Price, Indicator &amp; Pattern Invalidation Alerts</span>
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {activeCount} active rules · {triggeredCount} triggered · {alertLogs.length} history events · Cooldown deduplication prevents repeated alert spam
          </p>
        </div>

        <button
          type="button"
          onClick={evaluateAllAlerts}
          className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5 fill-current" /> Evaluate Alerts Now
        </button>
      </section>

      {/* Builder + Channel Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 rounded-xl border border-line bg-surface p-5 space-y-4">
          <h3 className="text-sm font-semibold text-ink">Create New Alert Rule</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">NSE Symbol</label>
              <select
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  suggestThreshold(e.target.value, conditionType);
                }}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol} ({formatINR(dailySnapshotsBySymbol[i.symbol]?.close)})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Condition</label>
              <select
                value={conditionType}
                onChange={(e) => {
                  const next = e.target.value as AlertConditionType;
                  setConditionType(next);
                  suggestThreshold(symbol, next);
                }}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                {(Object.keys(CONDITION_LABELS) as AlertConditionType[]).map((k) => (
                  <option key={k} value={k}>
                    {CONDITION_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Threshold Value</label>
              <input
                type="number"
                step={0.25}
                value={thresholdValue}
                onChange={(e) => setThresholdValue(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Cooldown (Minutes)</label>
              <input
                type="number"
                min={5}
                step={15}
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(Number(e.target.value))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Delivery Channels</label>
              <div className="h-9 flex items-center gap-3 text-ink">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chInApp} onChange={(e) => setChInApp(e.target.checked)} />
                  <span>In-App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chTelegram} onChange={(e) => setChTelegram(e.target.checked)} />
                  <span>Telegram</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={chEmail} onChange={(e) => setChEmail(e.target.checked)} />
                  <span>Email</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              value={referenceNote}
              onChange={(e) => setReferenceNote(e.target.value)}
              placeholder="Research note (e.g., Breakout above 52W resistance or Swing low SL warning)..."
              className="flex-1 h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleCreate}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" /> Add Alert Rule
            </button>
          </div>
        </section>

        {/* Delivery Channels Configuration */}
        <section className="xl:col-span-5 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Notification Channels &amp; Deduplication</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              In-app toasts fire live in browser; Telegram &amp; Email route via Celery workers in Django deployment.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between rounded-lg border border-line bg-surface-secondary/40 px-3 py-2 cursor-pointer">
              <span className="font-medium text-ink">In-App Browser Notifications</span>
              <input
                type="checkbox"
                checked={channelDraft.inAppEnabled}
                onChange={(e) =>
                  setChannelDraft((p) => ({ ...p, inAppEnabled: e.target.checked }))
                }
              />
            </label>

            <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-ink">Telegram Bot Channel (Queue Spec)</span>
                <input
                  type="checkbox"
                  checked={channelDraft.telegramEnabled}
                  onChange={(e) =>
                    setChannelDraft((p) => ({ ...p, telegramEnabled: e.target.checked }))
                  }
                />
              </label>
              <input
                type="text"
                value={channelDraft.telegramChatLabel}
                onChange={(e) =>
                  setChannelDraft((p) => ({ ...p, telegramChatLabel: e.target.value }))
                }
                placeholder="@your_telegram_channel"
                className="w-full h-8 rounded-md bg-surface border border-line px-2.5 font-mono text-ink"
              />
            </div>

            <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-ink">Email Digest Channel (Queue Spec)</span>
                <input
                  type="checkbox"
                  checked={channelDraft.emailEnabled}
                  onChange={(e) =>
                    setChannelDraft((p) => ({ ...p, emailEnabled: e.target.checked }))
                  }
                />
              </label>
              <input
                type="email"
                value={channelDraft.emailAddress}
                onChange={(e) =>
                  setChannelDraft((p) => ({ ...p, emailAddress: e.target.value }))
                }
                placeholder="you@domain.com"
                className="w-full h-8 rounded-md bg-surface border border-line px-2.5 font-mono text-ink"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => updateAlertChannels(channelDraft)}
            className="h-9 px-4 rounded-lg border border-primary bg-primary-soft text-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" /> Save Channel Preferences
          </button>
        </section>
      </div>

      {/* Active Rules + Triggered History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Configured Alert Rules ({filteredAlerts.length})</h3>
            <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5 text-xs">
              {(['All', 'Active', 'Triggered', 'Snoozed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    statusFilter === s ? 'bg-surface text-primary font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No alert rules match the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filteredAlerts.map((al) => {
                const snap = dailySnapshotsBySymbol[al.symbol];
                const isPriceCond =
                  al.conditionType === 'price_above' ||
                  al.conditionType === 'price_below' ||
                  al.conditionType === 'proximity_pct' ||
                  al.conditionType === 'pattern_invalidation';

                return (
                  <div key={al.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectChart(al.symbol)}
                          className="font-bold text-sm text-ink hover:text-primary cursor-pointer"
                        >
                          {al.symbol}
                        </button>
                        <span className="text-ink-muted">{CONDITION_LABELS[al.conditionType]}</span>
                        <span className="font-mono tabular-nums font-semibold text-ink">
                          {isPriceCond ? formatINR(al.thresholdValue) : al.thresholdValue}
                        </span>
                        <span className="text-ink-muted">·</span>
                        <span
                          className={`font-semibold ${
                            al.status === 'Triggered'
                              ? 'text-warning-ink'
                              : al.status === 'Active'
                                ? 'text-success'
                                : 'text-ink-muted'
                          }`}
                        >
                          {al.status}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-ink-muted flex flex-wrap items-center gap-x-2">
                        {al.referenceNote && <span>{al.referenceNote} ·</span>}
                        <span className="font-mono tabular-nums">
                          Current {snap ? formatINR(snap.close) : '—'} · Cooldown {al.cooldownMinutes}m · Fired{' '}
                          {al.triggerCount}x
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectChart(al.symbol)}
                        title="Open Stock Chart"
                        className="h-8 w-8 rounded-lg border border-line bg-surface-secondary hover:text-primary text-ink flex items-center justify-center cursor-pointer"
                      >
                        <LineChart className="h-3.5 w-3.5" />
                      </button>
                      {al.status === 'Snoozed' || al.status === 'Triggered' ? (
                        <button
                          type="button"
                          onClick={() => toggleAlertStatus(al.id, 'Active')}
                          title="Re-arm alert"
                          className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary text-ink hover:text-primary flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" /> Arm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleAlertStatus(al.id, 'Snoozed')}
                          title="Snooze alert"
                          className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary text-ink-muted hover:text-ink flex items-center gap-1 cursor-pointer"
                        >
                          <BellOff className="h-3 w-3" /> Snooze
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteAlert(al.id)}
                        aria-label={`Delete alert for ${al.symbol}`}
                        className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Triggered Event History */}
        <section className="xl:col-span-5 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Trigger History ({alertLogs.length})</h3>
            {alertLogs.length > 0 && (
              <button
                type="button"
                onClick={clearAlertLogs}
                className="text-xs text-ink-muted hover:text-danger-ink cursor-pointer"
              >
                Clear Log
              </button>
            )}
          </div>

          {alertLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted space-y-1.5">
              <CheckCircle2 className="h-5 w-5 mx-auto text-ink-muted/70" />
              <p>No alerts triggered yet. Click &ldquo;Evaluate Alerts Now&rdquo; to scan all armed rules.</p>
            </div>
          ) : (
            <div className="divide-y divide-line max-h-[420px] overflow-y-auto">
              {alertLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs space-y-1">
                  <div className="font-medium text-ink leading-relaxed">{log.message}</div>
                  <div className="text-[11px] font-mono tabular-nums text-ink-muted flex items-center justify-between gap-2">
                    <span>{log.channelsDispatched.join(' · ')}</span>
                    <span>{formatIST(log.triggeredAtUtc)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
