import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatINR } from '../engine/risk';
import {
  evaluateConditionGroup,
  INDICATOR_OPTIONS,
} from '../engine/strategies';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  IndicatorField,
  RuleOperator,
  Strategy,
  StrategyConfig,
  StrategyRule,
  Timeframe,
  UniverseId,
} from '../types/tradeforge';

interface StrategyBuilderViewProps {
  store: TradeForgeStore;
  editingStrategy?: Strategy | null;
  initialFromScreener?: {
    universe: UniverseId;
    logic: 'AND' | 'OR';
    rules: StrategyRule[];
  } | null;
  onSaved: () => void;
  onSelectStock: (symbol: string) => void;
}

export function StrategyBuilderView({
  store,
  editingStrategy,
  initialFromScreener,
  onSaved,
  onSelectStock,
}: StrategyBuilderViewProps) {
  const { instruments, dailySnapshotsBySymbol, scoresBySymbol, watchlists, saveStrategy, notify } =
    store;

  const existingVer = editingStrategy
    ? editingStrategy.versions.find((v) => v.versionNumber === editingStrategy.activeVersion) ??
      editingStrategy.versions[editingStrategy.versions.length - 1]
    : null;

  const [name, setName] = useState(editingStrategy?.name ?? 'Custom Swing Breakout');
  const [category, setCategory] = useState<Strategy['category']>(
    editingStrategy?.category ?? 'Custom'
  );
  const [description, setDescription] = useState(
    editingStrategy?.description ??
      'Structured deterministic strategy built with TradeForge visual rule builder.'
  );
  const [status, setStatus] = useState<Strategy['status']>(editingStrategy?.status ?? 'active');
  const [linkedWatchlistId, setLinkedWatchlistId] = useState<string>(
    editingStrategy?.linkedWatchlistId ?? ''
  );
  const [alertsEnabled, setAlertsEnabled] = useState(editingStrategy?.alertsEnabled ?? true);
  const [changeSummary, setChangeSummary] = useState(
    editingStrategy ? 'Updated conditions or risk parameters' : 'Initial strategy version'
  );

  const [universe, setUniverse] = useState<UniverseId>(
    existingVer?.config.universe ?? initialFromScreener?.universe ?? 'NIFTY_500'
  );
  const [timeframe, setTimeframe] = useState<Timeframe>(existingVer?.config.timeframe ?? '1D');
  const [logic, setLogic] = useState<'AND' | 'OR'>(
    existingVer?.config.conditions.logic ?? initialFromScreener?.logic ?? 'AND'
  );
  const [rules, setRules] = useState<StrategyRule[]>(
    existingVer?.config.conditions.rules ??
      (initialFromScreener?.rules.length
        ? initialFromScreener.rules
        : [
            {
              id: 'b1',
              leftType: 'price',
              leftField: 'close',
              operator: 'greater_than',
              rightType: 'indicator',
              rightField: 'EMA',
              rightPeriod: 50,
            },
            {
              id: 'b2',
              leftType: 'indicator',
              leftField: 'RSI',
              leftPeriod: 14,
              operator: 'between',
              rightType: 'range',
              rightMin: 55,
              rightMax: 72,
            },
          ])
  );

  const [nestedEnabled, setNestedEnabled] = useState(
    Boolean(existingVer?.config.conditions.nestedGroup?.rules.length)
  );
  const [nestedLogic, setNestedLogic] = useState<'AND' | 'OR'>(
    existingVer?.config.conditions.nestedGroup?.logic ?? 'OR'
  );
  const [nestedRules, setNestedRules] = useState<StrategyRule[]>(
    existingVer?.config.conditions.nestedGroup?.rules ?? []
  );

  const [slMethod, setSlMethod] = useState<StrategyConfig['stopLoss']['method']>(
    existingVer?.config.stopLoss.method ?? 'swing_low'
  );
  const [slValue, setSlValue] = useState<number>(existingVer?.config.stopLoss.value ?? 0.5);
  const [targetMethod, setTargetMethod] = useState<StrategyConfig['target']['method']>(
    existingVer?.config.target.method ?? 'risk_reward'
  );
  const [targetRatio, setTargetRatio] = useState<number>(existingVer?.config.target.ratio ?? 2);
  const [showJson, setShowJson] = useState(false);

  // Optional AI Natural-Language Drafter state
  const [nlPrompt, setNlPrompt] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiDraftNotice, setAiDraftNotice] = useState<string | null>(null);
  const [aiDraftError, setAiDraftError] = useState<string | null>(null);

  const currentConfig: StrategyConfig = useMemo(
    () => ({
      universe,
      timeframe,
      conditions: {
        logic,
        rules,
        ...(nestedEnabled && nestedRules.length > 0
          ? { nestedGroup: { logic: nestedLogic, rules: nestedRules } }
          : {}),
      },
      stopLoss: { method: slMethod, value: slValue },
      target: { method: targetMethod, ratio: targetRatio },
    }),
    [
      universe,
      timeframe,
      logic,
      rules,
      nestedEnabled,
      nestedLogic,
      nestedRules,
      slMethod,
      slValue,
      targetMethod,
      targetRatio,
    ]
  );

  // Live preview of matching stocks
  const previewMatches = useMemo(() => {
    return instruments
      .filter((inst) => inst.indexes.includes(universe))
      .filter((inst) => {
        const snap = dailySnapshotsBySymbol[inst.symbol];
        if (!snap) return false;
        return evaluateConditionGroup(currentConfig.conditions, snap, inst).matched;
      })
      .map((inst) => ({
        inst,
        snap: dailySnapshotsBySymbol[inst.symbol],
        score: scoresBySymbol[inst.symbol],
      }))
      .sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0));
  }, [instruments, universe, dailySnapshotsBySymbol, scoresBySymbol, currentConfig]);

  const handleAiDraft = async () => {
    if (nlPrompt.trim().length < 6) {
      setAiDraftError('Describe your strategy idea in at least a few words.');
      return;
    }
    setAiDrafting(true);
    setAiDraftError(null);
    setAiDraftNotice(null);

    try {
      const res = await fetch('/api/ai/draft-strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: nlPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiDraftError(data.error || 'Could not draft strategy from natural language.');
        return;
      }

      const d = data.draft;
      if (d.name) setName(String(d.name));
      if (d.description) setDescription(String(d.description));
      if (['NIFTY_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500', 'NIFTY_NEXT_50'].includes(d.universe)) {
        setUniverse(d.universe);
      }
      if (['15m', '1H', '1D', '1W'].includes(d.timeframe)) setTimeframe(d.timeframe);
      if (d.logic === 'AND' || d.logic === 'OR') setLogic(d.logic);
      if (Array.isArray(d.rules) && d.rules.length > 0) {
        const sanitized: StrategyRule[] = d.rules.map(
          (r: Record<string, unknown>, idx: number) => ({
            id: `ai-${Date.now()}-${idx}`,
            leftType: r.leftType === 'price' ? 'price' : 'indicator',
            leftField: (r.leftField as StrategyRule['leftField']) || 'RSI',
            leftPeriod: typeof r.leftPeriod === 'number' ? r.leftPeriod : undefined,
            operator: (
              ['greater_than', 'less_than', 'between', 'crosses_above', 'crosses_below'].includes(
                String(r.operator)
              )
                ? r.operator
                : 'greater_than'
            ) as RuleOperator,
            rightType:
              r.operator === 'between'
                ? 'range'
                : r.rightType === 'indicator'
                  ? 'indicator'
                  : 'number',
            rightField: r.rightField as IndicatorField | undefined,
            rightPeriod: typeof r.rightPeriod === 'number' ? r.rightPeriod : undefined,
            rightValue: typeof r.rightValue === 'number' ? r.rightValue : undefined,
            rightMin: typeof r.rightMin === 'number' ? r.rightMin : undefined,
            rightMax: typeof r.rightMax === 'number' ? r.rightMax : undefined,
          })
        );
        setRules(sanitized);
      }
      if (['swing_low', 'atr', 'fixed_pct', 'support', 'supertrend'].includes(d.stopLossMethod)) {
        setSlMethod(d.stopLossMethod);
      }
      if (typeof d.stopLossValue === 'number' && d.stopLossValue > 0) setSlValue(d.stopLossValue);
      if (['risk_reward', 'resistance', 'atr_multiple'].includes(d.targetMethod)) {
        setTargetMethod(d.targetMethod);
      }
      if (typeof d.targetRatio === 'number' && d.targetRatio > 0) setTargetRatio(d.targetRatio);

      setStatus('draft');
      setChangeSummary('Drafted via AI assistant — reviewed by user');
      setAiDraftNotice(
        'AI JSON draft loaded into the builder below as a Draft. Review every rule and click Save Strategy to approve.'
      );
    } catch {
      setAiDraftError('Unable to reach server AI drafting endpoint.');
    } finally {
      setAiDrafting(false);
    }
  };

  const handleSave = (saveStatus: Strategy['status']) => {
    if (!name.trim()) {
      notify('Strategy name is required.', 'danger');
      return;
    }
    if (rules.length === 0) {
      notify('Add at least one validated condition rule.', 'danger');
      return;
    }
    saveStrategy({
      id: editingStrategy?.id,
      name: name.trim(),
      category,
      description: description.trim(),
      status: saveStatus,
      linkedWatchlistId: linkedWatchlistId || null,
      alertsEnabled,
      config: currentConfig,
      changeSummary: changeSummary.trim() || 'Strategy updated',
    });
    onSaved();
  };

  return (
    <div className="space-y-5">
      {/* Optional AI Natural-Language Strategy Drafter */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>Optional AI Natural-Language Strategy Drafter</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Describe conditions in plain English to generate a validated JSON draft. Nothing is saved or activated without your explicit review.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={nlPrompt}
            onChange={(e) => setNlPrompt(e.target.value)}
            placeholder='e.g. "Find Nifty 500 stocks above EMA 50 and EMA 200, RSI between 55 and 70, and volume 1.5x above average"'
            className="flex-1 h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={handleAiDraft}
            disabled={aiDrafting}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {aiDrafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>Draft JSON Rules</span>
          </button>
        </div>

        {aiDraftNotice && (
          <div className="rounded-lg bg-success-soft/75 border border-line px-3.5 py-2 text-xs text-success flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{aiDraftNotice}</span>
          </div>
        )}
        {aiDraftError && (
          <div className="rounded-lg bg-danger-soft/70 border border-line px-3.5 py-2 text-xs text-danger-ink">
            {aiDraftError}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Builder Form */}
        <section className="xl:col-span-8 rounded-xl border border-line bg-surface p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              {editingStrategy
                ? `Edit Strategy: ${editingStrategy.name} (will create v${editingStrategy.versions.length + 1})`
                : 'Visual No-Code Strategy Builder'}
            </h2>
            <button
              type="button"
              onClick={() => setShowJson(!showJson)}
              className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" /> {showJson ? 'Visual Editor' : 'Inspect JSON'}
            </button>
          </div>

          {showJson ? (
            <pre className="rounded-lg bg-surface-secondary border border-line p-4 text-xs font-mono text-ink overflow-x-auto max-h-[480px]">
              {JSON.stringify({ name, category, description, ...currentConfig }, null, 2)}
            </pre>
          ) : (
            <>
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">Strategy Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Strategy['category'])}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
                  >
                    <option value="Momentum">Momentum</option>
                    <option value="Trend">Trend</option>
                    <option value="Swing">Swing</option>
                    <option value="Reversal">Reversal</option>
                    <option value="Volatility">Volatility</option>
                    <option value="Fundamental & Positional">Fundamental &amp; Positional</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">Universe</label>
                  <select
                    value={universe}
                    onChange={(e) => setUniverse(e.target.value as UniverseId)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
                  >
                    <option value="NIFTY_50">Nifty 50</option>
                    <option value="NIFTY_NEXT_50">Nifty Next 50</option>
                    <option value="NIFTY_100">Nifty 100</option>
                    <option value="NIFTY_200">Nifty 200</option>
                    <option value="NIFTY_500">Nifty 500 (Default)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">Primary Timeframe</label>
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value as Timeframe)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
                  >
                    <option value="15m">15 Minutes</option>
                    <option value="1H">1 Hour</option>
                    <option value="1D">Daily (1D)</option>
                    <option value="1W">Weekly (1W)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Auto-Populate Smart Watchlist
                  </label>
                  <select
                    value={linkedWatchlistId}
                    onChange={(e) => setLinkedWatchlistId(e.target.value)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
                  >
                    <option value="">None (manual review only)</option>
                    {watchlists.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Version Change Note
                  </label>
                  <input
                    type="text"
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
                  />
                </div>
              </div>

              {/* Primary Conditions */}
              <div className="space-y-2.5 pt-3 border-t border-line">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-ink">Primary Condition Group</span>
                    <div className="inline-flex rounded-md bg-surface-secondary border border-line p-0.5 text-[11px]">
                      {(['AND', 'OR'] as const).map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setLogic(l)}
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                            logic === l ? 'bg-surface text-primary' : 'text-ink-muted'
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRules((prev) => [
                        ...prev,
                        {
                          id: `r-${Date.now()}`,
                          leftType: 'indicator',
                          leftField: 'RVOL',
                          leftPeriod: 20,
                          operator: 'greater_than',
                          rightType: 'number',
                          rightValue: 1.5,
                        },
                      ])
                    }
                    className="h-7 px-2.5 rounded-md border border-line bg-surface-secondary hover:text-primary text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Rule
                  </button>
                </div>

                {rules.map((rule) => (
                  <RuleRowEditor
                    key={rule.id}
                    rule={rule}
                    onChange={(patch) =>
                      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, ...patch } : r)))
                    }
                    onDelete={() => setRules((prev) => prev.filter((r) => r.id !== rule.id))}
                  />
                ))}

                {/* Optional Nested Condition Group */}
                <div className="pt-2">
                  <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nestedEnabled}
                      onChange={(e) => {
                        setNestedEnabled(e.target.checked);
                        if (e.target.checked && nestedRules.length === 0) {
                          setNestedRules([
                            {
                              id: `nr-${Date.now()}`,
                              leftType: 'indicator',
                              leftField: 'ADX',
                              leftPeriod: 14,
                              operator: 'greater_than',
                              rightType: 'number',
                              rightValue: 20,
                            },
                          ]);
                        }
                      }}
                    />
                    <span>Include Nested Condition Sub-Group</span>
                  </label>

                  {nestedEnabled && (
                    <div className="mt-2.5 rounded-lg border border-line bg-surface-secondary/35 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-medium text-ink">Nested Sub-Group Logic:</span>
                          {(['AND', 'OR'] as const).map((l) => (
                            <button
                              key={l}
                              type="button"
                              onClick={() => setNestedLogic(l)}
                              className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                                nestedLogic === l
                                  ? 'border-primary bg-primary-soft text-primary'
                                  : 'border-line bg-surface text-ink-muted'
                              }`}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setNestedRules((prev) => [
                              ...prev,
                              {
                                id: `nr-${Date.now()}`,
                                leftType: 'indicator',
                                leftField: 'MACD_HIST',
                                operator: 'greater_than',
                                rightType: 'number',
                                rightValue: 0,
                              },
                            ])
                          }
                          className="text-xs text-primary font-medium hover:underline cursor-pointer"
                        >
                          + Add Nested Rule
                        </button>
                      </div>
                      {nestedRules.map((rule) => (
                        <RuleRowEditor
                          key={rule.id}
                          rule={rule}
                          onChange={(patch) =>
                            setNestedRules((prev) =>
                              prev.map((r) => (r.id === rule.id ? { ...r, ...patch } : r))
                            )
                          }
                          onDelete={() =>
                            setNestedRules((prev) => prev.filter((r) => r.id !== rule.id))
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Stop-Loss & Target Config */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-line text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Stop-Loss Method
                  </label>
                  <select
                    value={slMethod}
                    onChange={(e) =>
                      setSlMethod(e.target.value as StrategyConfig['stopLoss']['method'])
                    }
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
                  >
                    <option value="swing_low">Swing Low + ATR Buffer</option>
                    <option value="atr">ATR Multiple</option>
                    <option value="fixed_pct">Fixed %</option>
                    <option value="support">Nearest Support</option>
                    <option value="supertrend">Supertrend Level</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    SL Param (ATR / %)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={slValue}
                    onChange={(e) => setSlValue(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Target Method
                  </label>
                  <select
                    value={targetMethod}
                    onChange={(e) =>
                      setTargetMethod(e.target.value as StrategyConfig['target']['method'])
                    }
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
                  >
                    <option value="risk_reward">Fixed Risk / Reward</option>
                    <option value="resistance">Resistance Level</option>
                    <option value="atr_multiple">ATR Multiple</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Target Ratio (1:N)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="1"
                    value={targetRatio}
                    onChange={(e) => setTargetRatio(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono text-ink"
                  />
                </div>
              </div>
            </>
          )}

          {/* Save Actions */}
          <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={alertsEnabled}
                onChange={(e) => setAlertsEnabled(e.target.checked)}
              />
              <span>Enable dashboard match alerts</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSave('draft')}
                className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:bg-surface-secondary text-xs font-medium text-ink cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => handleSave(status === 'draft' ? 'active' : status)}
                className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Save &amp; Activate Version
              </button>
            </div>
          </div>
        </section>

        {/* Live Preview Matching Stocks */}
        <section className="xl:col-span-4 rounded-xl border border-line bg-surface overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-line">
            <h3 className="text-sm font-semibold text-ink">
              Live Preview Matches ({previewMatches.length})
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Evaluated deterministically on completed daily candles
            </p>
          </div>
          <div className="divide-y divide-line overflow-y-auto max-h-[540px] flex-1">
            {previewMatches.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted">
                No stocks currently satisfy all conditions. Relax thresholds or switch logic to OR to preview matches.
              </div>
            ) : (
              previewMatches.map(({ inst, snap, score }) => (
                <button
                  key={inst.symbol}
                  type="button"
                  onClick={() => onSelectStock(inst.symbol)}
                  className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-surface-secondary/50 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-ink">{inst.symbol}</div>
                    <div className="text-[11px] text-ink-muted">
                      {inst.sector} · RSI {snap.rsi14?.toFixed(1) ?? '—'} · RVOL {snap.rvol.toFixed(2)}x
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-medium text-ink">{formatINR(snap.close)}</div>
                    <div className="text-[11px] font-semibold text-primary">
                      {score?.total ?? 0}/100
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function RuleRowEditor({
  rule,
  onChange,
  onDelete,
}: {
  rule: StrategyRule;
  onChange: (patch: Partial<StrategyRule>) => void;
  onDelete: () => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center rounded-lg border border-line bg-surface-secondary/45 p-2.5 text-xs">
      <div className="md:col-span-3 flex items-center gap-1.5">
        <select
          value={rule.leftType === 'price' ? 'PRICE_CLOSE' : rule.leftField}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'PRICE_CLOSE') {
              onChange({ leftType: 'price', leftField: 'close', leftPeriod: undefined });
            } else {
              const opt = INDICATOR_OPTIONS.find((o) => o.value === val);
              onChange({
                leftType: 'indicator',
                leftField: val as IndicatorField,
                leftPeriod: opt?.defaultPeriod,
              });
            }
          }}
          className="flex-1 h-8 rounded-md bg-surface border border-line px-2 text-ink"
        >
          <option value="PRICE_CLOSE">Close Price</option>
          {INDICATOR_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {(rule.leftField === 'EMA' ||
          rule.leftField === 'SMA' ||
          rule.leftField === 'WMA' ||
          rule.leftField === 'VWMA') && (
          <input
            type="number"
            min={1}
            max={500}
            value={rule.leftPeriod ?? 9}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 1) onChange({ leftPeriod: Math.floor(v) });
            }}
            aria-label="Left MA period"
            className="w-16 h-8 rounded-md bg-surface border border-line px-1.5 font-mono text-ink"
          />
        )}
      </div>

      <select
        value={rule.operator}
        onChange={(e) => {
          const op = e.target.value as RuleOperator;
          onChange({
            operator: op,
            rightType: op === 'between' ? 'range' : rule.rightType === 'range' ? 'number' : rule.rightType,
            rightMin: op === 'between' ? (rule.rightMin ?? 50) : undefined,
            rightMax: op === 'between' ? (rule.rightMax ?? 70) : undefined,
          });
        }}
        className="md:col-span-3 h-8 rounded-md bg-surface border border-line px-2 text-ink"
      >
        <option value="greater_than">Greater than (&gt;)</option>
        <option value="less_than">Less than (&lt;)</option>
        <option value="between">Between</option>
        <option value="crosses_above">Crosses above</option>
        <option value="crosses_below">Crosses below</option>
      </select>

      {rule.operator === 'between' ? (
        <div className="md:col-span-5 flex items-center gap-1.5">
          <input
            type="number"
            step="any"
            value={rule.rightMin ?? 0}
            onChange={(e) => onChange({ rightMin: Number(e.target.value) })}
            className="w-full h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
          />
          <span className="text-ink-muted">–</span>
          <input
            type="number"
            step="any"
            value={rule.rightMax ?? 100}
            onChange={(e) => onChange({ rightMax: Number(e.target.value) })}
            className="w-full h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
          />
        </div>
      ) : (
        <div className="md:col-span-5 flex items-center gap-1.5">
          <select
            value={rule.rightType}
            onChange={(e) =>
              onChange({
                rightType: e.target.value as 'number' | 'indicator',
                rightField: e.target.value === 'indicator' ? 'EMA' : undefined,
                rightPeriod: e.target.value === 'indicator' ? 200 : undefined,
              })
            }
            className="h-8 rounded-md bg-surface border border-line px-1.5 text-ink"
          >
            <option value="number">Val</option>
            <option value="indicator">Ind</option>
          </select>
          {rule.rightType === 'indicator' ? (
            <>
              <select
                value={rule.rightField ?? 'SMA'}
                onChange={(e) => onChange({ rightField: e.target.value as IndicatorField })}
                className="flex-1 h-8 rounded-md bg-surface border border-line px-1.5 text-ink"
              >
                <option value="SMA">SMA</option>
                <option value="EMA">EMA</option>
                <option value="WMA">WMA</option>
                <option value="VWMA">VWMA</option>
              </select>
              <input
                type="number"
                min={1}
                max={500}
                value={rule.rightPeriod ?? 21}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 1) onChange({ rightPeriod: Math.floor(v) });
                }}
                aria-label="Right MA period"
                className="w-16 h-8 rounded-md bg-surface border border-line px-1.5 font-mono text-ink"
              />
            </>
          ) : (
            <input
              type="number"
              step="any"
              value={rule.rightValue ?? 0}
              onChange={(e) => onChange({ rightValue: Number(e.target.value) })}
              className="flex-1 h-8 rounded-md bg-surface border border-line px-2 font-mono text-ink"
            />
          )}
        </div>
      )}

      <div className="md:col-span-1 flex justify-end">
        <button
          type="button"
          onClick={onDelete}
          aria-label="Remove rule"
          className="h-8 w-8 rounded-md text-ink-muted hover:text-danger-ink flex items-center justify-center cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
