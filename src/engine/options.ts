export type OptionType = 'CE' | 'PE';

export type OIBuildupType =
  | 'Long Buildup'
  | 'Short Buildup'
  | 'Short Covering'
  | 'Long Unwinding';

export interface OptionLegAnalytics {
  type: OptionType;
  strike: number;
  ltp: number;
  ivPct: number;
  oi: number;
  oiChange: number;
  volume: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho: number;
  intrinsic: number;
  timeValue: number;
  buildup: OIBuildupType;
  isItm: boolean;
}

export interface OptionChainRow {
  strike: number;
  isAtm: boolean;
  call: OptionLegAnalytics;
  put: OptionLegAnalytics;
}

export interface OptionChainSummary {
  symbol: string;
  exchange: 'NSE' | 'BSE';
  spotPrice: number;
  lotSize: number;
  strikeStep: number;
  atmStrike: number;
  daysToExpiry: number;
  expiryLabel: string;
  riskFreeRatePct: number;
  baseIvPct: number;
  pcrOi: number;
  pcrVolume: number;
  maxPainStrike: number;
  maxCallOiStrike: number;
  maxCallOi: number;
  maxPutOiStrike: number;
  maxPutOi: number;
  totalCallOi: number;
  totalPutOi: number;
  expectedMoveAbs: number;
  expectedMovePct: number;
  upperExpected: number;
  lowerExpected: number;
  sentimentLabel: 'Bullish Positioning' | 'Bearish Positioning' | 'Neutral / Range-Bound';
  rows: OptionChainRow[];
}

export type OptionStrategyId =
  | 'long_call'
  | 'long_put'
  | 'bull_call_spread'
  | 'bear_put_spread'
  | 'iron_condor'
  | 'short_straddle'
  | 'long_strangle';

export interface StrategyLegSpec {
  type: OptionType;
  action: 'BUY' | 'SELL';
  strike: number;
  premium: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface StrategyPayoffResult {
  id: OptionStrategyId;
  name: string;
  outlook: string;
  legs: StrategyLegSpec[];
  netPremiumPerUnit: number; // positive = net credit, negative = net debit
  netPremiumPerLot: number;
  maxProfitPerLot: number | null; // null = unlimited
  maxLossPerLot: number | null; // null = unlimited
  breakevens: number[];
  netDelta: number;
  netGamma: number;
  netTheta: number;
  netVega: number;
  payoffCurve: Array<{ spot: number; pnlPerLot: number }>;
}

const SQRT_2PI = Math.sqrt(2 * Math.PI);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** Standard Normal PDF */
export function normalPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/** Abramowitz & Stegun 7.1.26 Standard Normal CDF approximation (error < 7.5e-8) */
export function normalCDF(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * erf);
}

/**
 * Exact Black-Scholes-Merton European option price and Greeks.
 * @param spot Underlying spot price (INR)
 * @param strike Strike price (INR)
 * @param timeYears Time to expiry in years (DTE / 365)
 * @param r Annualized risk-free rate (decimal, e.g. 0.068 for 6.8% India 91-day T-bill)
 * @param sigma Annualized implied volatility (decimal, e.g. 0.145 for 14.5%)
 * @param type 'CE' (Call) or 'PE' (Put)
 */
export function calcBlackScholesGreeks(
  spot: number,
  strike: number,
  timeYears: number,
  r: number,
  sigma: number,
  type: OptionType
): {
  price: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho: number;
  intrinsic: number;
  timeValue: number;
} {
  const S = Math.max(0.01, spot);
  const K = Math.max(0.01, strike);
  const T = Math.max(1 / 365 / 24, timeYears);
  const vol = Math.max(0.02, sigma);
  const sqrtT = Math.sqrt(T);
  const volSqrtT = vol * sqrtT;

  const d1 = (Math.log(S / K) + (r + 0.5 * vol * vol) * T) / volSqrtT;
  const d2 = d1 - volSqrtT;
  const nd1 = normalPDF(d1);
  const disc = Math.exp(-r * T);

  const intrinsic = type === 'CE' ? Math.max(0, S - K) : Math.max(0, K - S);

  let price: number;
  let delta: number;
  let thetaAnnual: number;
  let rhoAnnual: number;

  if (type === 'CE') {
    const N_d1 = normalCDF(d1);
    const N_d2 = normalCDF(d2);
    price = S * N_d1 - K * disc * N_d2;
    delta = N_d1;
    thetaAnnual = -(S * nd1 * vol) / (2 * sqrtT) - r * K * disc * N_d2;
    rhoAnnual = K * T * disc * N_d2;
  } else {
    const N_negD1 = normalCDF(-d1);
    const N_negD2 = normalCDF(-d2);
    price = K * disc * N_negD2 - S * N_negD1;
    delta = -N_negD1;
    thetaAnnual = -(S * nd1 * vol) / (2 * sqrtT) + r * K * disc * N_negD2;
    rhoAnnual = -K * T * disc * N_negD2;
  }

  const gamma = nd1 / (S * volSqrtT);
  const vegaPerPct = (S * nd1 * sqrtT) / 100;
  const thetaPerDay = thetaAnnual / 365;
  const rhoPerPct = rhoAnnual / 100;

  const cleanPrice = Math.max(0.05, round2(price));
  return {
    price: cleanPrice,
    delta: round4(delta),
    gamma: round4(gamma),
    theta: round2(thetaPerDay),
    vega: round2(vegaPerPct),
    rho: round2(rhoPerPct),
    intrinsic: round2(intrinsic),
    timeValue: round2(Math.max(0, cleanPrice - intrinsic)),
  };
}

export interface FnOUnderlyingSpec {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  lotSize: number;
  strikeStep: number;
  defaultIvPct: number;
}

export const FNO_UNDERLYING_SPECS: FnOUnderlyingSpec[] = [
  { symbol: 'NIFTY 50', name: 'Nifty 50 Index', exchange: 'NSE', lotSize: 75, strikeStep: 50, defaultIvPct: 13.8 },
  { symbol: 'NIFTY BANK', name: 'Nifty Bank Index', exchange: 'NSE', lotSize: 30, strikeStep: 100, defaultIvPct: 16.4 },
  { symbol: 'BSE SENSEX', name: 'BSE Sensex 30 Index', exchange: 'BSE', lotSize: 20, strikeStep: 100, defaultIvPct: 14.1 },
  { symbol: 'RELIANCE', name: 'Reliance Industries', exchange: 'NSE', lotSize: 500, strikeStep: 20, defaultIvPct: 22.5 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', exchange: 'NSE', lotSize: 550, strikeStep: 10, defaultIvPct: 19.8 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', exchange: 'NSE', lotSize: 700, strikeStep: 20, defaultIvPct: 21.0 },
  { symbol: 'TCS', name: 'Tata Consultancy Services', exchange: 'NSE', lotSize: 175, strikeStep: 50, defaultIvPct: 21.6 },
  { symbol: 'INFY', name: 'Infosys', exchange: 'NSE', lotSize: 400, strikeStep: 20, defaultIvPct: 23.4 },
  { symbol: 'SBIN', name: 'State Bank of India', exchange: 'NSE', lotSize: 750, strikeStep: 10, defaultIvPct: 25.2 },
  { symbol: 'LT', name: 'Larsen & Toubro', exchange: 'NSE', lotSize: 150, strikeStep: 50, defaultIvPct: 24.0 },
];

function inferStrikeStep(spot: number): number {
  if (spot >= 40000) return 100;
  if (spot >= 15000) return 50;
  if (spot >= 3000) return 50;
  if (spot >= 1000) return 20;
  if (spot >= 400) return 10;
  return 5;
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function classifyBuildup(priceChangePct: number, oiChange: number, type: OptionType): OIBuildupType {
  // For calls, spot rising pushes call price up; for puts, spot falling pushes put price up
  const optionRising = type === 'CE' ? priceChangePct >= 0 : priceChangePct < 0;
  if (optionRising && oiChange >= 0) return 'Long Buildup';
  if (!optionRising && oiChange >= 0) return 'Short Buildup';
  if (optionRising && oiChange < 0) return 'Short Covering';
  return 'Long Unwinding';
}

export function buildOptionChain(params: {
  symbol: string;
  exchange: 'NSE' | 'BSE';
  spotPrice: number;
  dayChangePct: number;
  daysToExpiry: number;
  baseIvPct: number;
  riskFreeRatePct?: number;
  lotSize?: number;
  strikeStep?: number;
  strikesEachSide?: number;
}): OptionChainSummary {
  const {
    symbol,
    exchange,
    spotPrice,
    dayChangePct,
    daysToExpiry,
    baseIvPct,
    riskFreeRatePct = 6.8,
    strikesEachSide = 7,
  } = params;

  const spec = FNO_UNDERLYING_SPECS.find((s) => s.symbol === symbol);
  const strikeStep = params.strikeStep ?? spec?.strikeStep ?? inferStrikeStep(spotPrice);
  const lotSize = params.lotSize ?? spec?.lotSize ?? 250;
  const atmStrike = Math.round(spotPrice / strikeStep) * strikeStep;
  const T = Math.max(1, daysToExpiry) / 365;
  const r = riskFreeRatePct / 100;

  const expiryDate = new Date(Date.now() + Math.max(1, daysToExpiry) * 86_400_000);
  const expiryLabel = expiryDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const rows: OptionChainRow[] = [];
  let totalCallOi = 0;
  let totalPutOi = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;
  let maxCallOi = -1;
  let maxCallOiStrike = atmStrike;
  let maxPutOi = -1;
  let maxPutOiStrike = atmStrike;

  // Deterministic scale factor scaled to index vs single-stock liquidity
  const baseOiScale = spotPrice >= 10000 ? 3_800_000 : 1_150_000;

  for (let offset = -strikesEachSide; offset <= strikesEachSide; offset++) {
    const strike = atmStrike + offset * strikeStep;
    if (strike <= 0) continue;

    const moneyness = (strike - spotPrice) / spotPrice; // negative = lower strike (put OTM), positive = higher strike (call OTM)
    // Realistic Indian equity volatility smile + negative put skew
    const skewSmile = Math.pow(moneyness * 10, 2) * 0.45 + (moneyness < 0 ? Math.abs(moneyness) * 28 : moneyness * 9);
    const callIvPct = round2(Math.max(6, baseIvPct + skewSmile));
    const putIvPct = round2(Math.max(6, baseIvPct + skewSmile + (moneyness <= 0 ? 0.65 : 0.2)));

    const callGreeks = calcBlackScholesGreeks(spotPrice, strike, T, r, callIvPct / 100, 'CE');
    const putGreeks = calcBlackScholesGreeks(spotPrice, strike, T, r, putIvPct / 100, 'PE');

    // Modeled OI walls concentrated at round OTM resistance (calls) and OTM support (puts)
    const isRoundWall = strike % (strikeStep * 5) === 0 ? 1.48 : strike % (strikeStep * 2) === 0 ? 1.18 : 1.0;
    const callDistWeight = Math.exp(-Math.pow((offset - 2.1) / 3.4, 2));
    const putDistWeight = Math.exp(-Math.pow((offset + 2.1) / 3.4, 2));
    const callNoise = 0.78 + deterministicHash(`${symbol}:CE:${strike}`) * 0.44;
    const putNoise = 0.78 + deterministicHash(`${symbol}:PE:${strike}`) * 0.44;

    const trendBiasPut = dayChangePct >= 0 ? 1.12 : 0.92;
    const trendBiasCall = dayChangePct >= 0 ? 0.96 : 1.14;

    const callOi = Math.max(lotSize * 12, Math.round((baseOiScale * callDistWeight * isRoundWall * callNoise * trendBiasCall) / lotSize) * lotSize);
    const putOi = Math.max(lotSize * 12, Math.round((baseOiScale * putDistWeight * isRoundWall * putNoise * trendBiasPut) / lotSize) * lotSize);

    const callOiChgPct = (deterministicHash(`${symbol}:CECHG:${strike}`) - 0.36 - dayChangePct * 0.04) * 0.24;
    const putOiChgPct = (deterministicHash(`${symbol}:PECHG:${strike}`) - 0.34 + dayChangePct * 0.05) * 0.24;
    const callOiChange = Math.round((callOi * callOiChgPct) / lotSize) * lotSize;
    const putOiChange = Math.round((putOi * putOiChgPct) / lotSize) * lotSize;

    const callVol = Math.round(callOi * (0.28 + deterministicHash(`${symbol}:CVOL:${strike}`) * 0.55));
    const putVol = Math.round(putOi * (0.28 + deterministicHash(`${symbol}:PVOL:${strike}`) * 0.55));

    totalCallOi += callOi;
    totalPutOi += putOi;
    totalCallVol += callVol;
    totalPutVol += putVol;

    if (callOi > maxCallOi) {
      maxCallOi = callOi;
      maxCallOiStrike = strike;
    }
    if (putOi > maxPutOi) {
      maxPutOi = putOi;
      maxPutOiStrike = strike;
    }

    rows.push({
      strike,
      isAtm: strike === atmStrike,
      call: {
        type: 'CE',
        strike,
        ltp: callGreeks.price,
        ivPct: callIvPct,
        oi: callOi,
        oiChange: callOiChange,
        volume: callVol,
        delta: callGreeks.delta,
        gamma: callGreeks.gamma,
        theta: callGreeks.theta,
        vega: callGreeks.vega,
        rho: callGreeks.rho,
        intrinsic: callGreeks.intrinsic,
        timeValue: callGreeks.timeValue,
        buildup: classifyBuildup(dayChangePct, callOiChange, 'CE'),
        isItm: strike < spotPrice,
      },
      put: {
        type: 'PE',
        strike,
        ltp: putGreeks.price,
        ivPct: putIvPct,
        oi: putOi,
        oiChange: putOiChange,
        volume: putVol,
        delta: putGreeks.delta,
        gamma: putGreeks.gamma,
        theta: putGreeks.theta,
        vega: putGreeks.vega,
        rho: putGreeks.rho,
        intrinsic: putGreeks.intrinsic,
        timeValue: putGreeks.timeValue,
        buildup: classifyBuildup(dayChangePct, putOiChange, 'PE'),
        isItm: strike > spotPrice,
      },
    });
  }

  // Exact Max Pain strike solver: strike S where total intrinsic payout to option buyers is minimized
  let maxPainStrike = atmStrike;
  let minTotalPayout = Number.POSITIVE_INFINITY;
  for (const candidate of rows) {
    const expirySpot = candidate.strike;
    let totalPayout = 0;
    for (const rRow of rows) {
      if (expirySpot > rRow.strike) {
        totalPayout += (expirySpot - rRow.strike) * rRow.call.oi;
      } else if (expirySpot < rRow.strike) {
        totalPayout += (rRow.strike - expirySpot) * rRow.put.oi;
      }
    }
    if (totalPayout < minTotalPayout) {
      minTotalPayout = totalPayout;
      maxPainStrike = expirySpot;
    }
  }

  const pcrOi = totalCallOi > 0 ? round2(totalPutOi / totalCallOi) : 1;
  const pcrVolume = totalCallVol > 0 ? round2(totalPutVol / totalCallVol) : 1;
  const expectedMoveAbs = round2(spotPrice * (baseIvPct / 100) * Math.sqrt(T));
  const expectedMovePct = spotPrice > 0 ? round2((expectedMoveAbs / spotPrice) * 100) : 0;

  const sentimentLabel: OptionChainSummary['sentimentLabel'] =
    pcrOi >= 1.12
      ? 'Bullish Positioning'
      : pcrOi <= 0.85
        ? 'Bearish Positioning'
        : 'Neutral / Range-Bound';

  return {
    symbol,
    exchange,
    spotPrice: round2(spotPrice),
    lotSize,
    strikeStep,
    atmStrike,
    daysToExpiry,
    expiryLabel,
    riskFreeRatePct,
    baseIvPct,
    pcrOi,
    pcrVolume,
    maxPainStrike,
    maxCallOiStrike,
    maxCallOi,
    maxPutOiStrike,
    maxPutOi,
    totalCallOi,
    totalPutOi,
    expectedMoveAbs,
    expectedMovePct,
    upperExpected: round2(spotPrice + expectedMoveAbs),
    lowerExpected: round2(Math.max(0, spotPrice - expectedMoveAbs)),
    sentimentLabel,
    rows,
  };
}

export function evaluateOptionStrategy(
  chain: OptionChainSummary,
  strategyId: OptionStrategyId
): StrategyPayoffResult {
  const { rows, atmStrike, strikeStep, lotSize, spotPrice } = chain;
  const findRow = (strike: number): OptionChainRow => {
    const exact = rows.find((r) => r.strike === strike);
    if (exact) return exact;
    return rows.reduce((best, cur) =>
      Math.abs(cur.strike - strike) < Math.abs(best.strike - strike) ? cur : best
    );
  };

  const atm = findRow(atmStrike);
  const otmCall1 = findRow(atmStrike + strikeStep * 2);
  const otmCall2 = findRow(atmStrike + strikeStep * 4);
  const otmPut1 = findRow(atmStrike - strikeStep * 2);
  const otmPut2 = findRow(atmStrike - strikeStep * 4);

  const makeLeg = (row: OptionChainRow, type: OptionType, action: 'BUY' | 'SELL'): StrategyLegSpec => {
    const data = type === 'CE' ? row.call : row.put;
    const sign = action === 'BUY' ? 1 : -1;
    return {
      type,
      action,
      strike: row.strike,
      premium: data.ltp,
      delta: round4(data.delta * sign),
      gamma: round4(data.gamma * sign),
      theta: round2(data.theta * sign),
      vega: round2(data.vega * sign),
    };
  };

  let name = '';
  let outlook = '';
  let legs: StrategyLegSpec[] = [];
  let unlimitedUpside = false;
  let unlimitedDownside = false;

  switch (strategyId) {
    case 'long_call':
      name = 'Long ATM Call';
      outlook = 'Strong Bullish Directional';
      legs = [makeLeg(atm, 'CE', 'BUY')];
      unlimitedUpside = true;
      break;
    case 'long_put':
      name = 'Long ATM Put';
      outlook = 'Strong Bearish Directional';
      legs = [makeLeg(atm, 'PE', 'BUY')];
      break;
    case 'bull_call_spread':
      name = 'Bull Call Spread';
      outlook = 'Moderately Bullish · Defined Risk';
      legs = [makeLeg(atm, 'CE', 'BUY'), makeLeg(otmCall1, 'CE', 'SELL')];
      break;
    case 'bear_put_spread':
      name = 'Bear Put Spread';
      outlook = 'Moderately Bearish · Defined Risk';
      legs = [makeLeg(atm, 'PE', 'BUY'), makeLeg(otmPut1, 'PE', 'SELL')];
      break;
    case 'iron_condor':
      name = 'Iron Condor';
      outlook = 'Range-Bound / Theta Harvest · Defined Risk';
      legs = [
        makeLeg(otmPut1, 'PE', 'SELL'),
        makeLeg(otmPut2, 'PE', 'BUY'),
        makeLeg(otmCall1, 'CE', 'SELL'),
        makeLeg(otmCall2, 'CE', 'BUY'),
      ];
      break;
    case 'short_straddle':
      name = 'Short ATM Straddle';
      outlook = 'Low Volatility / Pinning · High Risk';
      legs = [makeLeg(atm, 'CE', 'SELL'), makeLeg(atm, 'PE', 'SELL')];
      unlimitedDownside = true;
      break;
    case 'long_strangle':
      name = 'Long OTM Strangle';
      outlook = 'Volatility Breakout (Either Direction)';
      legs = [makeLeg(otmCall1, 'CE', 'BUY'), makeLeg(otmPut1, 'PE', 'BUY')];
      unlimitedUpside = true;
      break;
  }

  // Positive = net credit received, negative = net debit paid
  const netPremiumPerUnit = round2(
    legs.reduce((acc, l) => acc + (l.action === 'SELL' ? l.premium : -l.premium), 0)
  );
  const netPremiumPerLot = round2(netPremiumPerUnit * lotSize);

  const calcExpiryPnlPerUnit = (s: number): number => {
    let total = 0;
    for (const leg of legs) {
      const intrinsic = leg.type === 'CE' ? Math.max(0, s - leg.strike) : Math.max(0, leg.strike - s);
      total += leg.action === 'BUY' ? intrinsic - leg.premium : leg.premium - intrinsic;
    }
    return total;
  };

  const minSpot = Math.max(strikeStep, atmStrike - strikeStep * 8);
  const maxSpot = atmStrike + strikeStep * 8;
  const steps = 64;
  const stepSize = (maxSpot - minSpot) / steps;

  const payoffCurve: Array<{ spot: number; pnlPerLot: number }> = [];
  const breakevens: number[] = [];
  let maxObserved = Number.NEGATIVE_INFINITY;
  let minObserved = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= steps; i++) {
    const s = round2(minSpot + i * stepSize);
    const pnlPerLot = round2(calcExpiryPnlPerUnit(s) * lotSize);
    if (pnlPerLot > maxObserved) maxObserved = pnlPerLot;
    if (pnlPerLot < minObserved) minObserved = pnlPerLot;
    if (i > 0) {
      const prev = payoffCurve[i - 1];
      if ((prev.pnlPerLot < 0 && pnlPerLot >= 0) || (prev.pnlPerLot > 0 && pnlPerLot <= 0)) {
        const ratio = Math.abs(prev.pnlPerLot) / Math.max(1e-6, Math.abs(prev.pnlPerLot) + Math.abs(pnlPerLot));
        breakevens.push(round2(prev.spot + ratio * (s - prev.spot)));
      }
    }
    payoffCurve.push({ spot: s, pnlPerLot });
  }

  const netDelta = round4(legs.reduce((a, l) => a + l.delta, 0));
  const netGamma = round4(legs.reduce((a, l) => a + l.gamma, 0));
  const netTheta = round2(legs.reduce((a, l) => a + l.theta, 0) * lotSize);
  const netVega = round2(legs.reduce((a, l) => a + l.vega, 0) * lotSize);

  return {
    id: strategyId,
    name,
    outlook,
    legs,
    netPremiumPerUnit,
    netPremiumPerLot,
    maxProfitPerLot: unlimitedUpside ? null : round2(maxObserved),
    maxLossPerLot: unlimitedDownside ? null : round2(Math.min(0, minObserved)),
    breakevens: breakevens.slice(0, 2),
    netDelta,
    netGamma,
    netTheta,
    netVega,
    payoffCurve:
      payoffCurve.length > 0
        ? payoffCurve
        : [{ spot: spotPrice, pnlPerLot: 0 }],
  };
}
