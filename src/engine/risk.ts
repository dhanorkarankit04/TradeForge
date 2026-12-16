import { OHLCVCandle, RiskDefaults, TradeTarget } from '../types/tradeforge';

export const DEFAULT_RISK_SETTINGS: RiskDefaults = {
  virtualCapital: 100000,
  riskPercent: 1,
  minRiskReward: 2,
  atrMultiplier: 2,
  atrPeriod: 14,
  slippagePct: 0.15,
};

export function formatINR(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactNumber(value: number): string {
  if (value >= 10_000_000) return `${(value / 10_000_000).toFixed(2)} Cr`;
  if (value >= 100_000) return `${(value / 100_000).toFixed(2)} L`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(value);
}

export function formatIST(isoOrEpoch: string | number, withTime = true): string {
  const date =
    typeof isoOrEpoch === 'number' ? new Date(isoOrEpoch * 1000) : new Date(isoOrEpoch);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  }).format(date) + (withTime ? ' IST' : '');
}

export interface TradeCalculationInput {
  direction: 'bullish' | 'bearish';
  entryPrice: number;
  stopLossPrice: number;
  target1Price: number;
  target2Price: number;
  target3Price: number;
  virtualCapital: number;
  riskPercent: number;
  slippagePct: number;
}

export interface TradeCalculationOutput {
  isValid: boolean;
  validationErrors: string[];
  riskPerShare: number;
  stopLossPct: number;
  positionSize: number;
  capitalRequired: number;
  potentialRiskAmount: number;
  estimatedChargesAndSlippage: number;
  targets: TradeTarget[];
}

export function calculateTradePlanMetrics(input: TradeCalculationInput): TradeCalculationOutput {
  const errors: string[] = [];
  const {
    direction,
    entryPrice,
    stopLossPrice,
    target1Price,
    target2Price,
    target3Price,
    virtualCapital,
    riskPercent,
    slippagePct,
  } = input;

  if (!Number.isFinite(entryPrice) || entryPrice <= 0) errors.push('Entry price must be greater than ₹0.');
  if (!Number.isFinite(stopLossPrice) || stopLossPrice <= 0) errors.push('Stop-loss must be greater than ₹0.');
  if (virtualCapital <= 0) errors.push('Virtual capital must be positive.');
  if (riskPercent <= 0 || riskPercent > 25) errors.push('Risk per trade must be between 0.1% and 25%.');

  if (direction === 'bullish') {
    if (stopLossPrice >= entryPrice) {
      errors.push('For bullish setups, stop-loss must be strictly below entry price.');
    }
    if (target1Price <= entryPrice) {
      errors.push('For bullish setups, Target 1 must be above entry price.');
    }
    if (target2Price <= target1Price || target3Price <= target2Price) {
      errors.push('Bullish targets should ascend: Target 1 < Target 2 < Target 3.');
    }
  } else {
    if (stopLossPrice <= entryPrice) {
      errors.push('For bearish setups, stop-loss must be strictly above entry price.');
    }
    if (target1Price >= entryPrice) {
      errors.push('For bearish setups, Target 1 must be below entry price.');
    }
    if (target2Price >= target1Price || target3Price >= target2Price) {
      errors.push('Bearish targets should descend: Target 1 > Target 2 > Target 3.');
    }
  }

  const riskPerShare = Math.max(0.01, Math.abs(entryPrice - stopLossPrice));
  const stopLossPct = entryPrice > 0 ? Math.round((riskPerShare / entryPrice) * 10000) / 100 : 0;
  const maxRiskBudget = (virtualCapital * riskPercent) / 100;
  const rawQtyByRisk = Math.floor(maxRiskBudget / riskPerShare);
  const maxQtyByCapital = entryPrice > 0 ? Math.floor(virtualCapital / entryPrice) : 0;
  const positionSize = Math.max(0, Math.min(rawQtyByRisk, maxQtyByCapital));
  const capitalRequired = Math.round(positionSize * entryPrice * 100) / 100;
  const potentialRiskAmount = Math.round(positionSize * riskPerShare * 100) / 100;

  // Conservative NSE delivery/swing statutory charges + slippage estimate (~0.22% round-trip + slippage)
  const turnover = capitalRequired * 2;
  const estimatedChargesAndSlippage =
    Math.round((turnover * (0.0022 + slippagePct / 100) + (positionSize > 0 ? 40 : 0)) * 100) / 100;

  const makeTarget = (index: 1 | 2 | 3, price: number): TradeTarget => {
    const rewardPerShare = direction === 'bullish' ? price - entryPrice : entryPrice - price;
    const rrRatio = Math.round((rewardPerShare / riskPerShare) * 100) / 100;
    const rewardAmount = Math.round(positionSize * rewardPerShare * 100) / 100;
    return { index, price: Math.round(price * 100) / 100, rrRatio, rewardAmount };
  };

  return {
    isValid: errors.length === 0,
    validationErrors: errors,
    riskPerShare: Math.round(riskPerShare * 100) / 100,
    stopLossPct,
    positionSize,
    capitalRequired,
    potentialRiskAmount,
    estimatedChargesAndSlippage,
    targets: [
      makeTarget(1, target1Price),
      makeTarget(2, target2Price),
      makeTarget(3, target3Price),
    ],
  };
}

/**
 * Parses and validates OHLCV CSV text (columns: date/timestamp, open, high, low, close, volume)
 */
export function parseOHLCVCsv(csvText: string): {
  candles: OHLCVCandle[];
  errors: string[];
  rejectedRows: number;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { candles: [], errors: ['CSV must include a header row and at least one OHLCV row.'], rejectedRows: 0 };
  }

  const header = lines[0].toLowerCase().split(',').map((h) => h.trim());
  const dateIdx = header.findIndex((h) => h.includes('date') || h.includes('time'));
  const openIdx = header.findIndex((h) => h === 'open' || h.startsWith('open'));
  const highIdx = header.findIndex((h) => h === 'high' || h.startsWith('high'));
  const lowIdx = header.findIndex((h) => h === 'low' || h.startsWith('low'));
  const closeIdx = header.findIndex((h) => h === 'close' || h.startsWith('close'));
  const volIdx = header.findIndex((h) => h.includes('vol'));

  if ([dateIdx, openIdx, highIdx, lowIdx, closeIdx].some((idx) => idx === -1)) {
    return {
      candles: [],
      errors: ['Required CSV columns missing. Expected: date, open, high, low, close, volume.'],
      rejectedRows: 0,
    };
  }

  const map = new Map<number, OHLCVCandle>();
  let rejectedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const rawDate = cols[dateIdx];
    const parsedTime = /^\d{10}$/.test(rawDate)
      ? Number(rawDate)
      : Math.floor(Date.parse(rawDate) / 1000);
    const open = Number(cols[openIdx]);
    const high = Number(cols[highIdx]);
    const low = Number(cols[lowIdx]);
    const close = Number(cols[closeIdx]);
    const volume = volIdx >= 0 ? Number(cols[volIdx]) : 0;

    if (
      !Number.isFinite(parsedTime) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      close <= 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      volume < 0
    ) {
      rejectedRows += 1;
      continue;
    }

    map.set(parsedTime, {
      time: parsedTime,
      open: Math.round(open * 100) / 100,
      high: Math.round(high * 100) / 100,
      low: Math.round(low * 100) / 100,
      close: Math.round(close * 100) / 100,
      volume: Math.round(volume),
    });
  }

  const candles = Array.from(map.values()).sort((a, b) => a.time - b.time);
  const errors: string[] = [];
  if (candles.length === 0) {
    errors.push('No valid OHLCV rows could be parsed after data-integrity validation.');
  }

  return { candles, errors, rejectedRows };
}
