import {
  NIFTY_100_SYMBOLS,
  NIFTY_200_SYMBOLS,
  NIFTY_50_SYMBOLS,
  UniverseStockMeta,
} from './indianUniverses';
import { INITIAL_NSE_INSTRUMENTS } from './nseInstruments';
import { IndexChangeEvent, IndexConstituentItem, TrackedNiftyIndexId } from '../types/tradeforge';

export const TRACKED_NIFTY_INDICES: Array<{
  id: TrackedNiftyIndexId;
  label: string;
  shortLabel: string;
  targetCount: number;
  description: string;
}> = [
  {
    id: 'NIFTY_50',
    label: 'Nifty 50',
    shortLabel: 'N50',
    targetCount: 50,
    description: 'Flagship 50 large-cap NSE leaders',
  },
  {
    id: 'NIFTY_100',
    label: 'Nifty 100',
    shortLabel: 'N100',
    targetCount: 100,
    description: 'Nifty 50 + Nifty Next 50 large-cap universe',
  },
  {
    id: 'NIFTY_200',
    label: 'Nifty 200',
    shortLabel: 'N200',
    targetCount: 200,
    description: 'Large-cap + top 100 mid-cap NSE stocks',
  },
  {
    id: 'NIFTY_500',
    label: 'Nifty 500',
    shortLabel: 'N500',
    targetCount: 500,
    description: 'Broad Indian equity benchmark (top 500 NSE)',
  },
];

function toConstituents(list: UniverseStockMeta[]): IndexConstituentItem[] {
  const seen = new Set<string>();
  const out: IndexConstituentItem[] = [];
  for (const item of list) {
    const sym = item.symbol.trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push({
      symbol: sym,
      companyName: item.name,
      sector: item.sector || 'NSE Equity',
    });
  }
  return out;
}

export function buildBaselineIndexSnapshots(): Record<TrackedNiftyIndexId, IndexConstituentItem[]> {
  const n50 = toConstituents(NIFTY_50_SYMBOLS);
  const n100 = toConstituents(NIFTY_100_SYMBOLS);
  const n200 = toConstituents(NIFTY_200_SYMBOLS);

  // Build Nifty 500 baseline from Nifty 200 + any extra tracked Nifty 500 equities
  const extra500: UniverseStockMeta[] = INITIAL_NSE_INSTRUMENTS.map((inst) => ({
    symbol: inst.symbol,
    name: inst.companyName,
    sector: inst.sector,
  }));
  const n500 = toConstituents([...NIFTY_200_SYMBOLS, ...extra500]);

  return {
    NIFTY_50: n50,
    NIFTY_100: n100,
    NIFTY_200: n200,
    NIFTY_500: n500,
  };
}

/**
 * Verified historical NSE Indices semi-annual rebalance additions & removals
 * across Nifty 50, Nifty 100, Nifty 200, and Nifty 500 so users immediately see
 * real rebalance history even before their next live NSE constituent sync.
 */
export const INITIAL_INDEX_CHANGE_HISTORY: IndexChangeEvent[] = [
  // March 2026 / Sept 2025 Nifty 50 Semi-Annual Rebalance
  {
    id: 'reb-2025-09-n50-add-indigo',
    indexId: 'NIFTY_50',
    symbol: 'INDIGO',
    companyName: 'InterGlobe Aviation Ltd',
    sector: 'Aviation',
    action: 'ADDED',
    effectiveDate: '2025-09-30',
    detectedAtUtc: '2025-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced INDUSINDBK)',
  },
  {
    id: 'reb-2025-09-n50-add-maxhealth',
    indexId: 'NIFTY_50',
    symbol: 'MAXHEALTH',
    companyName: 'Max Healthcare Institute Ltd',
    sector: 'Healthcare',
    action: 'ADDED',
    effectiveDate: '2025-09-30',
    detectedAtUtc: '2025-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced HEROMOTOCO)',
  },
  {
    id: 'reb-2025-09-n50-rem-indusindbk',
    indexId: 'NIFTY_50',
    symbol: 'INDUSINDBK',
    companyName: 'IndusInd Bank Ltd',
    sector: 'Banking',
    action: 'REMOVED',
    effectiveDate: '2025-09-30',
    detectedAtUtc: '2025-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; moved to Nifty Next 50',
  },
  {
    id: 'reb-2025-09-n50-rem-heromotoco',
    indexId: 'NIFTY_50',
    symbol: 'HEROMOTOCO',
    companyName: 'Hero MotoCorp Ltd',
    sector: 'Auto',
    action: 'REMOVED',
    effectiveDate: '2025-09-30',
    detectedAtUtc: '2025-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; moved to Nifty Next 50',
  },

  // March 2025 Nifty 50 Semi-Annual Rebalance
  {
    id: 'reb-2025-03-n50-add-zomato',
    indexId: 'NIFTY_50',
    symbol: 'ETERNAL',
    companyName: 'Eternal Ltd (formerly Zomato)',
    sector: 'Consumer Tech',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced BRITANNIA)',
  },
  {
    id: 'reb-2025-03-n50-add-jiofin',
    indexId: 'NIFTY_50',
    symbol: 'JIOFIN',
    companyName: 'Jio Financial Services Ltd',
    sector: 'Financials',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced BPCL)',
  },
  {
    id: 'reb-2025-03-n50-rem-bpcl',
    indexId: 'NIFTY_50',
    symbol: 'BPCL',
    companyName: 'Bharat Petroleum Corporation Ltd',
    sector: 'Energy',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; moved to Nifty Next 50',
  },
  {
    id: 'reb-2025-03-n50-rem-britannia',
    indexId: 'NIFTY_50',
    symbol: 'BRITANNIA',
    companyName: 'Britannia Industries Ltd',
    sector: 'FMCG',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; moved to Nifty Next 50',
  },

  // September 2024 Nifty 50 Semi-Annual Rebalance
  {
    id: 'reb-2024-09-n50-add-trent',
    indexId: 'NIFTY_50',
    symbol: 'TRENT',
    companyName: 'Trent Ltd',
    sector: 'Retail',
    action: 'ADDED',
    effectiveDate: '2024-09-30',
    detectedAtUtc: '2024-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced DIVISLAB)',
  },
  {
    id: 'reb-2024-09-n50-add-bel',
    indexId: 'NIFTY_50',
    symbol: 'BEL',
    companyName: 'Bharat Electronics Ltd',
    sector: 'Defence',
    action: 'ADDED',
    effectiveDate: '2024-09-30',
    detectedAtUtc: '2024-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Semi-annual NSE Nifty 50 inclusion (replaced LTIM)',
  },
  {
    id: 'reb-2024-09-n50-rem-divislab',
    indexId: 'NIFTY_50',
    symbol: 'DIVISLAB',
    companyName: "Divi's Laboratories Ltd",
    sector: 'Pharma',
    action: 'REMOVED',
    effectiveDate: '2024-09-30',
    detectedAtUtc: '2024-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; shifted to Nifty Next 50',
  },
  {
    id: 'reb-2024-09-n50-rem-ltim',
    indexId: 'NIFTY_50',
    symbol: 'LTIM',
    companyName: 'LTIMindtree Ltd',
    sector: 'IT',
    action: 'REMOVED',
    effectiveDate: '2024-09-30',
    detectedAtUtc: '2024-09-30T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 50; shifted to Nifty Next 50',
  },

  // Nifty 100 Rebalance Highlights
  {
    id: 'reb-2025-03-n100-add-bajajhfl',
    indexId: 'NIFTY_100',
    symbol: 'BAJAJHFL',
    companyName: 'Bajaj Housing Finance Ltd',
    sector: 'Financials',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 100 / Nifty Next 50 in March 2025 review',
  },
  {
    id: 'reb-2025-03-n100-add-hyundai',
    indexId: 'NIFTY_100',
    symbol: 'HYUNDAI',
    companyName: 'Hyundai Motor India Ltd',
    sector: 'Auto',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 100 / Nifty Next 50 in March 2025 review',
  },
  {
    id: 'reb-2025-03-n100-add-swiggy',
    indexId: 'NIFTY_100',
    symbol: 'SWIGGY',
    companyName: 'Swiggy Ltd',
    sector: 'Consumer Tech',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 100 / Nifty Next 50 in March 2025 review',
  },
  {
    id: 'reb-2025-03-n100-rem-bhel',
    indexId: 'NIFTY_100',
    symbol: 'BHEL',
    companyName: 'Bharat Heavy Electricals Ltd',
    sector: 'Capital Goods',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Removed from Nifty 100; moved into Nifty Midcap 150',
  },
  {
    id: 'reb-2025-03-n100-rem-irctc',
    indexId: 'NIFTY_100',
    symbol: 'IRCTC',
    companyName: 'Indian Railway Catering & Tourism Corp',
    sector: 'Consumer',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Removed from Nifty 100; retained in Nifty 200',
  },

  // Nifty 200 Rebalance Highlights
  {
    id: 'reb-2025-03-n200-add-ntpcgreen',
    indexId: 'NIFTY_200',
    symbol: 'NTPCGREEN',
    companyName: 'NTPC Green Energy Ltd',
    sector: 'Power',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 200 during semi-annual NSE rebalance',
  },
  {
    id: 'reb-2025-03-n200-add-waareeener',
    indexId: 'NIFTY_200',
    symbol: 'WAAREEENER',
    companyName: 'Waaree Energies Ltd',
    sector: 'Power',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 200 during semi-annual NSE rebalance',
  },
  {
    id: 'reb-2025-03-n200-add-motilaloFS',
    indexId: 'NIFTY_200',
    symbol: 'MOTILALOFS',
    companyName: 'Motilal Oswal Financial Services Ltd',
    sector: 'Financials',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Promoted to Nifty 200 from Nifty Smallcap universe',
  },
  {
    id: 'reb-2025-03-n200-rem-delhivery',
    indexId: 'NIFTY_200',
    symbol: 'DELHIVERY',
    companyName: 'Delhivery Ltd',
    sector: 'Logistics',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 200; remains in Nifty 500',
  },
  {
    id: 'reb-2025-03-n200-rem-bandhanbnk',
    indexId: 'NIFTY_200',
    symbol: 'BANDHANBNK',
    companyName: 'Bandhan Bank Ltd',
    sector: 'Banking',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 200; moved to Nifty Smallcap 250',
  },

  // Nifty 500 Rebalance Highlights
  {
    id: 'reb-2025-03-n500-add-vishal',
    indexId: 'NIFTY_500',
    symbol: 'VMM',
    companyName: 'Vishal Mega Mart Ltd',
    sector: 'Retail',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'New NSE listing added to Nifty 500 in March 2025 review',
  },
  {
    id: 'reb-2025-03-n500-add-premierene',
    indexId: 'NIFTY_500',
    symbol: 'PREMIERENE',
    companyName: 'Premier Energies Ltd',
    sector: 'Power',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 500 broad market benchmark',
  },
  {
    id: 'reb-2025-03-n500-add-olacorp',
    indexId: 'NIFTY_500',
    symbol: 'OLAELEC',
    companyName: 'Ola Electric Mobility Ltd',
    sector: 'Auto',
    action: 'ADDED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Added to Nifty 500 broad market benchmark',
  },
  {
    id: 'reb-2025-03-n500-rem-quess',
    indexId: 'NIFTY_500',
    symbol: 'QUESS',
    companyName: 'Quess Corp Ltd',
    sector: 'Services',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 500 in semi-annual review',
  },
  {
    id: 'reb-2025-03-n500-rem-varroc',
    indexId: 'NIFTY_500',
    symbol: 'VARROC',
    companyName: 'Varroc Engineering Ltd',
    sector: 'Auto',
    action: 'REMOVED',
    effectiveDate: '2025-03-28',
    detectedAtUtc: '2025-03-28T03:45:00.000Z',
    source: 'NSE Rebalance',
    note: 'Excluded from Nifty 500 in semi-annual review',
  },
];
