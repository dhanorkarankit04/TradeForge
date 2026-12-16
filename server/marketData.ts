export type MarketExchange = 'NSE' | 'BSE';
export type MarketTimeframe = '5m' | '15m' | '1H' | '1D' | '1W';
export type MarketRange =
  | '1d'
  | '5d'
  | '1mo'
  | '60d'
  | '3mo'
  | '6mo'
  | '1y'
  | '2y'
  | '5y'
  | '10y'
  | 'max';

export interface LiveCandle {
  time: number; // Unix seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LiveQuoteMeta {
  symbol: string;
  upstreamTicker: string;
  requestedExchange: MarketExchange;
  resolvedExchange: MarketExchange;
  companyName: string | null;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketTimeUtc: string;
  fetchedAtUtc: string;
}

export interface LiveChartResult {
  meta: LiveQuoteMeta;
  timeframe: MarketTimeframe;
  range?: MarketRange;
  candles: LiveCandle[];
}

export interface LiveIndexQuote {
  code: string;
  name: string;
  exchange: MarketExchange;
  value: number;
  previousClose: number;
  change: number;
  changePct: number;
  marketTimeUtc: string;
  fetchedAtUtc: string;
}

export interface LiveTickQuote {
  symbol: string;
  upstreamTicker: string;
  resolvedExchange: MarketExchange;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  change: number;
  changePct: number;
  volume: number;
  marketTimeSec: number;
  marketTimeUtc: string;
}

const UPSTREAM_CHART_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const BSE_API_BASE = 'https://api.bseindia.com/BseIndiaAPI/api/';
const BSE_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://www.bseindia.com/',
  Origin: 'https://www.bseindia.com',
};
const REQUEST_TIMEOUT_MS = 6000;
const TICK_TIMEOUT_MS = 3500;
const SYMBOL_REGEX = /^[A-Z0-9&-]{1,20}$/;

// Corporate rename / demerger aliases on NSE & BSE so legacy TradeForge symbols resolve live
const SYMBOL_ALIASES: Record<string, string> = {
  ZOMATO: 'ETERNAL',
  TATAMOTORS: 'TMPV',
};

const TIMEFRAME_QUERY: Record<
  MarketTimeframe,
  { range: MarketRange; interval: string; ttlMs: number }
> = {
  '5m': { range: '5d', interval: '5m', ttlMs: 3_000 },
  '15m': { range: '5d', interval: '15m', ttlMs: 4_000 },
  '1H': { range: '1mo', interval: '60m', ttlMs: 6_000 },
  '1D': { range: '1y', interval: '1d', ttlMs: 12_000 },
  '1W': { range: '5y', interval: '1wk', ttlMs: 30_000 },
};

const ALLOWED_RANGES_BY_TIMEFRAME: Record<MarketTimeframe, MarketRange[]> = {
  '5m': ['1d', '5d', '1mo', '60d'],
  '15m': ['5d', '1mo', '60d'],
  '1H': ['1mo', '3mo', '6mo', '1y', '2y'],
  '1D': ['1y', '2y', '5y', '10y', 'max'],
  '1W': ['5y', '10y', 'max'],
};

export function normalizeRangeForTimeframe(
  timeframe: MarketTimeframe,
  raw: unknown
): MarketRange {
  const allowed = ALLOWED_RANGES_BY_TIMEFRAME[timeframe];
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase() as MarketRange;
    if (allowed.includes(cleaned)) return cleaned;
  }
  return TIMEFRAME_QUERY[timeframe].range;
}

const BENCHMARK_SPECS: {
  upstream: string;
  code: string;
  name: string;
  exchange: MarketExchange;
}[] = [
  { upstream: '^NSEI', code: 'NIFTY 50', name: 'NSE Nifty 50', exchange: 'NSE' },
  { upstream: '^BSESN', code: 'BSE SENSEX', name: 'BSE Sensex 30', exchange: 'BSE' },
  { upstream: '^NSEBANK', code: 'NIFTY BANK', name: 'NSE Nifty Bank', exchange: 'NSE' },
  { upstream: '^CNXIT', code: 'NIFTY IT', name: 'NSE Nifty IT', exchange: 'NSE' },
  { upstream: '^CRSLDX', code: 'NIFTY 500', name: 'NSE Nifty 500', exchange: 'NSE' },
];

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const chartCache = new Map<string, CacheEntry<LiveChartResult>>();
let indicesCache: CacheEntry<LiveIndexQuote[]> | null = null;
let bseScripMapCache: CacheEntry<Map<string, { scripCode: string; name: string }>> | null = null;
let bseScripMapInFlight: Promise<Map<string, { scripCode: string; name: string }>> | null = null;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseIndianNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/,/g, '').replace(/%/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

const MONTH_MAP: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11,
};

/**
 * Parse BSE IST timestamps such as "09 Dec 26 | 15:45" or "2026-12-09T15:47:01" into Unix seconds (UTC).
 */
function parseBseIstTimestampSec(raw: unknown): number {
  const fallback = Math.floor(Date.now() / 1000);
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const s = raw.trim();

  // ISO-like IST format from MktCapBoard: "2026-12-09T15:47:01"
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (isoMatch) {
    const utcMs =
      Date.UTC(
        Number(isoMatch[1]),
        Number(isoMatch[2]) - 1,
        Number(isoMatch[3]),
        Number(isoMatch[4]),
        Number(isoMatch[5]),
        Number(isoMatch[6] ?? '0')
      ) -
      19_800 * 1000; // Subtract IST (+05:30)
    return Math.floor(utcMs / 1000);
  }

  // Header Ason format: "09 Dec 26 | 15:45"
  const asonMatch = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2,4})\s*\|\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (asonMatch) {
    const day = Number(asonMatch[1]);
    const mon = MONTH_MAP[asonMatch[2].toUpperCase()];
    const rawYear = Number(asonMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const hr = Number(asonMatch[4]);
    const min = Number(asonMatch[5]);
    const sec = Number(asonMatch[6] ?? '0');
    if (mon !== undefined) {
      const utcMs = Date.UTC(year, mon, day, hr, min, sec) - 19_800 * 1000;
      return Math.floor(utcMs / 1000);
    }
  }

  return fallback;
}

async function getBseScripDirectory(): Promise<Map<string, { scripCode: string; name: string }>> {
  const now = Date.now();
  if (bseScripMapCache && bseScripMapCache.expiresAt > now) {
    return bseScripMapCache.value;
  }
  if (bseScripMapInFlight) {
    return bseScripMapInFlight;
  }

  bseScripMapInFlight = (async () => {
    const map = new Map<string, { scripCode: string; name: string }>();
    try {
      const url = `${BSE_API_BASE}ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active`;
      const res = await fetch(url, {
        method: 'GET',
        headers: BSE_HEADERS,
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const list = (await res.json()) as Array<{
          SCRIP_CD?: string;
          scrip_id?: string;
          Scrip_Name?: string;
          Issuer_Name?: string;
        }>;
        if (Array.isArray(list)) {
          for (const row of list) {
            const scripCode = typeof row.SCRIP_CD === 'string' ? row.SCRIP_CD.trim() : '';
            const scripId = typeof row.scrip_id === 'string' ? row.scrip_id.trim().toUpperCase() : '';
            const name =
              (typeof row.Issuer_Name === 'string' && row.Issuer_Name.trim()) ||
              (typeof row.Scrip_Name === 'string' && row.Scrip_Name.trim()) ||
              scripId;
            if (/^\d{5,6}$/.test(scripCode) && scripId) {
              map.set(scripId, { scripCode, name });
            }
          }
        }
      }
    } catch {
      // Fallback gracefully if BSE scrip list temporarily unavailable
    }

    if (map.size > 0) {
      bseScripMapCache = {
        expiresAt: Date.now() + 6 * 60 * 60 * 1000, // Cache 6 hours
        value: map,
      };
    } else if (bseScripMapCache) {
      return bseScripMapCache.value;
    }
    return map;
  })().finally(() => {
    bseScripMapInFlight = null;
  });

  return bseScripMapInFlight;
}

interface OfficialBseQuote {
  scripCode: string;
  companyName: string | null;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  change: number;
  changePct: number;
  marketTimeSec: number;
  marketTimeUtc: string;
}

async function fetchOfficialBseQuote(
  symbol: string,
  timeoutMs = TICK_TIMEOUT_MS
): Promise<OfficialBseQuote | null> {
  const lookupSymbol = SYMBOL_ALIASES[symbol] ?? symbol;
  let scripCode: string | null = null;
  let fallbackName: string | null = null;

  if (/^\d{5,6}$/.test(lookupSymbol)) {
    scripCode = lookupSymbol;
  } else {
    const directory = await getBseScripDirectory();
    const entry = directory.get(lookupSymbol);
    if (entry) {
      scripCode = entry.scripCode;
      fallbackName = entry.name;
    }
  }

  if (!scripCode) return null;

  try {
    const url = `${BSE_API_BASE}getScripHeaderData/w?Debtflag=&scripcode=${encodeURIComponent(
      scripCode
    )}&seriesid=`;
    const res = await fetch(url, {
      method: 'GET',
      headers: BSE_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      CurrRate?: { LTP?: string; Chg?: string; PcChg?: string };
      Cmpname?: { FullN?: string; SeriesN?: string };
      Header?: {
        PrevClose?: string;
        Open?: string;
        High?: string;
        Low?: string;
        LTP?: string;
        Ason?: string;
      };
    };

    const priceRaw = parseIndianNumber(data?.CurrRate?.LTP) ?? parseIndianNumber(data?.Header?.LTP);
    if (priceRaw === null || priceRaw <= 0) return null;

    const price = round2(priceRaw);
    const prevCloseRaw = parseIndianNumber(data?.Header?.PrevClose);
    const chgRaw = parseIndianNumber(data?.CurrRate?.Chg);
    const previousClose =
      prevCloseRaw !== null && prevCloseRaw > 0
        ? round2(prevCloseRaw)
        : chgRaw !== null
          ? round2(price - chgRaw)
          : price;

    const openRaw = parseIndianNumber(data?.Header?.Open);
    const highRaw = parseIndianNumber(data?.Header?.High);
    const lowRaw = parseIndianNumber(data?.Header?.Low);

    const open = openRaw !== null && openRaw > 0 ? round2(openRaw) : price;
    const high = round2(Math.max(highRaw !== null && highRaw > 0 ? highRaw : price, open, price));
    const low = round2(Math.min(lowRaw !== null && lowRaw > 0 ? lowRaw : price, open, price));
    const change = round2(price - previousClose);
    const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
    const marketTimeSec = parseBseIstTimestampSec(data?.Header?.Ason);

    return {
      scripCode,
      companyName: data?.Cmpname?.FullN?.trim() || fallbackName,
      price,
      open,
      high,
      low,
      previousClose,
      change,
      changePct,
      marketTimeSec,
      marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchOfficialBseSensex(timeoutMs = TICK_TIMEOUT_MS): Promise<LiveIndexQuote | null> {
  try {
    const url = `${BSE_API_BASE}MktCapBoard/w?cat=1&type=2`;
    const res = await fetch(url, {
      method: 'GET',
      headers: BSE_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      RealTime?: Array<{
        INDX_CD?: string;
        IndexName?: string;
        Curvalue?: number | string;
        Prev_Close?: number | string;
        Chg?: number | string;
        ChgPer?: number | string;
        DT_TM?: string;
      }>;
    };
    const row = data?.RealTime?.find(
      (r) =>
        r.INDX_CD?.trim().toUpperCase() === 'BSE30' ||
        r.IndexName?.trim().toUpperCase() === 'BSE SENSEX'
    );
    if (!row) return null;

    const valueRaw = parseIndianNumber(row.Curvalue);
    if (valueRaw === null || valueRaw <= 0) return null;

    const value = round2(valueRaw);
    const prevRaw = parseIndianNumber(row.Prev_Close);
    const chgRaw = parseIndianNumber(row.Chg);
    const previousClose =
      prevRaw !== null && prevRaw > 0
        ? round2(prevRaw)
        : chgRaw !== null
          ? round2(value - chgRaw)
          : value;
    const change = round2(value - previousClose);
    const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
    const marketTimeSec = parseBseIstTimestampSec(row.DT_TM);

    return {
      code: 'BSE SENSEX',
      name: 'BSE Sensex 30',
      exchange: 'BSE',
      value,
      previousClose,
      change,
      changePct,
      marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
      fetchedAtUtc: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function normalizeSymbol(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/\.(NS|BO)$/i, '');
  if (!SYMBOL_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function normalizeExchange(raw: unknown): MarketExchange {
  if (typeof raw === 'string' && raw.trim().toUpperCase() === 'BSE') {
    return 'BSE';
  }
  return 'NSE';
}

export function normalizeTimeframe(raw: unknown): MarketTimeframe {
  if (raw === '5m' || raw === '15m' || raw === '1H' || raw === '1D' || raw === '1W') {
    return raw;
  }
  return '1D';
}

interface UpstreamChartPayload {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        currency?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: { code?: string; description?: string } | null;
  };
}

async function fetchUpstreamChart(
  upstreamTicker: string,
  range: string,
  interval: string,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<UpstreamChartPayload | null> {
  const url = `${UPSTREAM_CHART_BASE}${encodeURIComponent(upstreamTicker)}?range=${encodeURIComponent(
    range
  )}&interval=${encodeURIComponent(interval)}&includePrePost=false`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TradeForge/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as UpstreamChartPayload;
    if (!data?.chart?.result?.[0]) return null;
    return data;
  } catch {
    return null;
  }
}

function sanitizeCandles(
  timestamps: number[] | undefined,
  quote:
    | {
        open?: Array<number | null>;
        high?: Array<number | null>;
        low?: Array<number | null>;
        close?: Array<number | null>;
        volume?: Array<number | null>;
      }
    | undefined
): LiveCandle[] {
  if (!timestamps || !quote) return [];
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];

  const byTime = new Map<number, LiveCandle>();
  const len = timestamps.length;

  for (let i = 0; i < len; i++) {
    const t = timestamps[i];
    const o = opens[i];
    const h = highs[i];
    const l = lows[i];
    const c = closes[i];
    const v = volumes[i];

    if (
      typeof t !== 'number' ||
      !Number.isFinite(t) ||
      typeof o !== 'number' ||
      !Number.isFinite(o) ||
      o <= 0 ||
      typeof c !== 'number' ||
      !Number.isFinite(c) ||
      c <= 0
    ) {
      continue;
    }

    const open = round2(o);
    const close = round2(c);
    const rawHigh = typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : Math.max(open, close);
    const rawLow = typeof l === 'number' && Number.isFinite(l) && l > 0 ? l : Math.min(open, close);
    const high = round2(Math.max(rawHigh, open, close));
    const low = round2(Math.min(rawLow, open, close));
    const volume = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;

    byTime.set(Math.floor(t), {
      time: Math.floor(t),
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export async function fetchLiveChart(
  symbolRaw: string,
  requestedExchange: MarketExchange,
  timeframe: MarketTimeframe,
  bypassCache = false,
  rangeRaw?: unknown
): Promise<LiveChartResult | null> {
  const symbol = normalizeSymbol(symbolRaw);
  if (!symbol) return null;

  const tfSpec = TIMEFRAME_QUERY[timeframe];
  const resolvedRange = normalizeRangeForTimeframe(timeframe, rangeRaw);
  const cacheKey = `${requestedExchange}:${symbol}:${timeframe}:${resolvedRange}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = chartCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
  }

  const upstreamBase = SYMBOL_ALIASES[symbol] ?? symbol;
  const primarySuffix = requestedExchange === 'BSE' ? '.BO' : '.NS';
  const fallbackExchange: MarketExchange = requestedExchange === 'BSE' ? 'NSE' : 'BSE';
  const fallbackSuffix = fallbackExchange === 'BSE' ? '.BO' : '.NS';

  let resolvedExchange: MarketExchange = requestedExchange;
  let upstreamTicker = `${upstreamBase}${primarySuffix}`;

  // Fetch OHLCV chart history and (when BSE is requested) official live BSE India quote in parallel
  const [primaryPayload, officialBse] = await Promise.all([
    fetchUpstreamChart(upstreamTicker, resolvedRange, tfSpec.interval),
    requestedExchange === 'BSE' ? fetchOfficialBseQuote(symbol, TICK_TIMEOUT_MS) : Promise.resolve(null),
  ]);

  let payload = primaryPayload;

  // Fallback to the sibling Indian exchange if symbol isn't listed on the requested suffix
  if (!payload) {
    upstreamTicker = `${upstreamBase}${fallbackSuffix}`;
    resolvedExchange = fallbackExchange;
    payload = await fetchUpstreamChart(upstreamTicker, resolvedRange, tfSpec.interval);
  }

  if (!payload) return null;

  const resultNode = payload.chart?.result?.[0];
  const metaNode = resultNode?.meta;
  let candles = sanitizeCandles(resultNode?.timestamp, resultNode?.indicators?.quote?.[0]);
  if (candles.length === 0) return null;

  // Some BSE (.BO) tickers only expose a short window of daily/weekly bars; backfill older history from NSE (.NS)
  // while keeping all recent BSE bars and the official live BSE quote intact so indicators & multi-year zoom work seamlessly.
  const minExpectedBseBars =
    timeframe === '1D'
      ? resolvedRange === '1y'
        ? 60
        : resolvedRange === '2y'
          ? 360
          : resolvedRange === '5y'
            ? 850
            : resolvedRange === '10y'
              ? 1700
              : 2400
      : timeframe === '1W'
        ? resolvedRange === '5y'
          ? 160
          : resolvedRange === '10y'
            ? 350
            : 500
        : 0;

  if (
    resolvedExchange === 'BSE' &&
    (timeframe === '1D' || timeframe === '1W') &&
    candles.length < minExpectedBseBars
  ) {
    const nseHistory = await fetchUpstreamChart(
      `${upstreamBase}.NS`,
      resolvedRange,
      tfSpec.interval
    );
    const nseNode = nseHistory?.chart?.result?.[0];
    const nseCandles = sanitizeCandles(nseNode?.timestamp, nseNode?.indicators?.quote?.[0]);
    if (nseCandles.length > candles.length) {
      const firstBseTime = candles[0].time;
      const olderNse = nseCandles.filter((c) => c.time < firstBseTime - 43_200);
      candles = [...olderNse, ...candles];
    }
  }

  // Overlay official real-time BSE India quote onto the active bar & metadata when available
  if (requestedExchange === 'BSE' && officialBse) {
    resolvedExchange = 'BSE';
    upstreamTicker = `BSE:${officialBse.scripCode}`;
    const lastIdx = candles.length - 1;
    const lastBar = candles[lastIdx];
    if (timeframe === '1D') {
      const lastDayKey = new Date((lastBar.time + 19_800) * 1000).toISOString().slice(0, 10);
      const tickDayKey = new Date((officialBse.marketTimeSec + 19_800) * 1000).toISOString().slice(0, 10);
      if (lastDayKey === tickDayKey) {
        candles[lastIdx] = {
          time: lastBar.time,
          open: officialBse.open > 0 ? officialBse.open : lastBar.open,
          high: round2(Math.max(lastBar.high, officialBse.high, officialBse.price)),
          low: round2(Math.min(lastBar.low, officialBse.low, officialBse.price)),
          close: officialBse.price,
          volume: lastBar.volume,
        };
      } else if (officialBse.marketTimeSec > lastBar.time) {
        candles.push({
          time: officialBse.marketTimeSec,
          open: officialBse.open,
          high: officialBse.high,
          low: officialBse.low,
          close: officialBse.price,
          volume: 0,
        });
      }
    } else {
      candles[lastIdx] = {
        ...lastBar,
        high: round2(Math.max(lastBar.high, officialBse.price)),
        low: round2(Math.min(lastBar.low, officialBse.price)),
        close: officialBse.price,
      };
    }
  }

  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : lastCandle;

  const price =
    requestedExchange === 'BSE' && officialBse
      ? officialBse.price
      : typeof metaNode?.regularMarketPrice === 'number' && Number.isFinite(metaNode.regularMarketPrice)
        ? round2(metaNode.regularMarketPrice)
        : lastCandle.close;

  // For daily/weekly charts prefer official BSE prevClose or prior completed bar close
  const previousClose =
    requestedExchange === 'BSE' && officialBse
      ? officialBse.previousClose
      : timeframe === '1D' && candles.length >= 2
        ? prevCandle.close
        : typeof metaNode?.previousClose === 'number' && Number.isFinite(metaNode.previousClose)
          ? round2(metaNode.previousClose)
          : typeof metaNode?.chartPreviousClose === 'number' && Number.isFinite(metaNode.chartPreviousClose)
            ? round2(metaNode.chartPreviousClose)
            : prevCandle.close;

  const change = round2(price - previousClose);
  const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;

  const marketTimeSec =
    requestedExchange === 'BSE' && officialBse
      ? officialBse.marketTimeSec
      : typeof metaNode?.regularMarketTime === 'number' && Number.isFinite(metaNode.regularMarketTime)
        ? metaNode.regularMarketTime
        : lastCandle.time;

  const fetchedAtUtc = new Date().toISOString();
  const chartResult: LiveChartResult = {
    meta: {
      symbol,
      upstreamTicker,
      requestedExchange,
      resolvedExchange,
      companyName:
        (requestedExchange === 'BSE' && officialBse?.companyName) ||
        metaNode?.longName ||
        metaNode?.shortName ||
        null,
      currency: metaNode?.currency ?? 'INR',
      price,
      previousClose,
      change,
      changePct,
      fiftyTwoWeekHigh:
        typeof metaNode?.fiftyTwoWeekHigh === 'number' ? round2(metaNode.fiftyTwoWeekHigh) : null,
      fiftyTwoWeekLow:
        typeof metaNode?.fiftyTwoWeekLow === 'number' ? round2(metaNode.fiftyTwoWeekLow) : null,
      marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
      fetchedAtUtc,
    },
    timeframe,
    range: resolvedRange,
    candles,
  };

  const cacheTtlMs =
    resolvedRange !== tfSpec.range && (timeframe === '1D' || timeframe === '1W')
      ? 60_000
      : tfSpec.ttlMs;

  chartCache.set(cacheKey, {
    expiresAt: now + cacheTtlMs,
    value: chartResult,
  });

  // Prevent unbounded cache growth
  if (chartCache.size > 400) {
    const oldestKey = chartCache.keys().next().value;
    if (oldestKey) chartCache.delete(oldestKey);
  }

  return chartResult;
}

export async function fetchLiveIndices(bypassCache = false): Promise<LiveIndexQuote[]> {
  const now = Date.now();
  if (!bypassCache && indicesCache && indicesCache.expiresAt > now) {
    return indicesCache.value;
  }

  const fetchedAtUtc = new Date().toISOString();
  const [officialSensex, settled] = await Promise.all([
    fetchOfficialBseSensex(TICK_TIMEOUT_MS),
    Promise.all(
      BENCHMARK_SPECS.map(async (spec): Promise<LiveIndexQuote | null> => {
        // BSE SENSEX is fetched directly from official BSE India API above; keep ^BSESN only as fallback
        if (spec.code === 'BSE SENSEX') return null;

        const payload = await fetchUpstreamChart(spec.upstream, '5d', '1d', TICK_TIMEOUT_MS);
        const resultNode = payload?.chart?.result?.[0];
        const metaNode = resultNode?.meta;
        const candles = sanitizeCandles(resultNode?.timestamp, resultNode?.indicators?.quote?.[0]);
        if (!metaNode && candles.length === 0) return null;

        const lastClose = candles[candles.length - 1]?.close ?? 0;
        const prevBarClose = candles.length >= 2 ? candles[candles.length - 2].close : lastClose;

        const value =
          typeof metaNode?.regularMarketPrice === 'number' && Number.isFinite(metaNode.regularMarketPrice)
            ? round2(metaNode.regularMarketPrice)
            : lastClose;
        const previousClose =
          candles.length >= 2
            ? prevBarClose
            : typeof metaNode?.previousClose === 'number' && Number.isFinite(metaNode.previousClose)
              ? round2(metaNode.previousClose)
              : typeof metaNode?.chartPreviousClose === 'number'
                ? round2(metaNode.chartPreviousClose)
                : value;

        if (value <= 0) return null;
        const change = round2(value - previousClose);
        const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
        const marketTimeSec =
          typeof metaNode?.regularMarketTime === 'number'
            ? metaNode.regularMarketTime
            : candles[candles.length - 1]?.time ?? Math.floor(now / 1000);

        return {
          code: spec.code,
          name: spec.name,
          exchange: spec.exchange,
          value,
          previousClose,
          change,
          changePct,
          marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
          fetchedAtUtc,
        };
      })
    ),
  ]);

  let bseSensexQuote = officialSensex;
  if (!bseSensexQuote) {
    // Fallback to ^BSESN if official BSE MktCapBoard is momentarily unreachable
    const fallbackSpec = BENCHMARK_SPECS.find((s) => s.code === 'BSE SENSEX')!;
    const payload = await fetchUpstreamChart(fallbackSpec.upstream, '5d', '1d', TICK_TIMEOUT_MS);
    const resultNode = payload?.chart?.result?.[0];
    const metaNode = resultNode?.meta;
    const candles = sanitizeCandles(resultNode?.timestamp, resultNode?.indicators?.quote?.[0]);
    const lastClose = candles[candles.length - 1]?.close ?? 0;
    const prevBarClose = candles.length >= 2 ? candles[candles.length - 2].close : lastClose;
    const value =
      typeof metaNode?.regularMarketPrice === 'number' && Number.isFinite(metaNode.regularMarketPrice)
        ? round2(metaNode.regularMarketPrice)
        : lastClose;
    if (value > 0) {
      const previousClose = candles.length >= 2 ? prevBarClose : value;
      const change = round2(value - previousClose);
      const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
      const marketTimeSec =
        typeof metaNode?.regularMarketTime === 'number'
          ? metaNode.regularMarketTime
          : candles[candles.length - 1]?.time ?? Math.floor(now / 1000);
      bseSensexQuote = {
        code: fallbackSpec.code,
        name: fallbackSpec.name,
        exchange: fallbackSpec.exchange,
        value,
        previousClose,
        change,
        changePct,
        marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
        fetchedAtUtc,
      };
    }
  }

  // Preserve original BENCHMARK_SPECS ordering (NIFTY 50, BSE SENSEX, NIFTY BANK, NIFTY IT, NIFTY 500)
  const valid: LiveIndexQuote[] = [];
  for (let i = 0; i < BENCHMARK_SPECS.length; i++) {
    if (BENCHMARK_SPECS[i].code === 'BSE SENSEX') {
      if (bseSensexQuote) valid.push(bseSensexQuote);
    } else if (settled[i]) {
      valid.push(settled[i]!);
    }
  }

  if (valid.length > 0) {
    indicesCache = {
      expiresAt: now + 2_500,
      value: valid,
    };
  }
  return valid;
}

export async function fetchLiveIndexChart(
  codeRaw: unknown,
  timeframe: MarketTimeframe,
  bypassCache = false,
  rangeRaw?: unknown
): Promise<{
  code: string;
  name: string;
  exchange: MarketExchange;
  timeframe: MarketTimeframe;
  range: MarketRange;
  value: number;
  previousClose: number;
  change: number;
  changePct: number;
  marketTimeUtc: string;
  fetchedAtUtc: string;
  candles: LiveCandle[];
} | null> {
  if (typeof codeRaw !== 'string') return null;
  const cleaned = codeRaw.trim().toUpperCase();
  const spec = BENCHMARK_SPECS.find((s) => s.code === cleaned);
  if (!spec) return null;

  const tfSpec = TIMEFRAME_QUERY[timeframe];
  const resolvedRange = normalizeRangeForTimeframe(timeframe, rangeRaw);
  const cacheKey = `INDEX:${spec.code}:${timeframe}:${resolvedRange}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = chartCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return {
        code: spec.code,
        name: spec.name,
        exchange: spec.exchange,
        timeframe,
        range: resolvedRange,
        value: cached.value.meta.price,
        previousClose: cached.value.meta.previousClose,
        change: cached.value.meta.change,
        changePct: cached.value.meta.changePct,
        marketTimeUtc: cached.value.meta.marketTimeUtc,
        fetchedAtUtc: cached.value.meta.fetchedAtUtc,
        candles: cached.value.candles,
      };
    }
  }

  const [payload, officialSensex] = await Promise.all([
    fetchUpstreamChart(spec.upstream, resolvedRange, tfSpec.interval),
    spec.code === 'BSE SENSEX' ? fetchOfficialBseSensex(TICK_TIMEOUT_MS) : Promise.resolve(null),
  ]);

  const node = payload?.chart?.result?.[0];
  const metaNode = node?.meta;
  const candles = sanitizeCandles(node?.timestamp, node?.indicators?.quote?.[0]);
  if (candles.length === 0) return null;

  // Patch latest bar with live official BSE SENSEX value so chart and KPI stay identical
  if (officialSensex) {
    const lastIdx = candles.length - 1;
    const lastBar = candles[lastIdx];
    candles[lastIdx] = {
      ...lastBar,
      high: round2(Math.max(lastBar.high, officialSensex.value)),
      low: round2(Math.min(lastBar.low, officialSensex.value)),
      close: officialSensex.value,
    };
  }

  const lastBar = candles[candles.length - 1];
  const prevBar = candles.length >= 2 ? candles[candles.length - 2] : lastBar;
  const value = officialSensex
    ? officialSensex.value
    : typeof metaNode?.regularMarketPrice === 'number' && Number.isFinite(metaNode.regularMarketPrice)
      ? round2(metaNode.regularMarketPrice)
      : lastBar.close;

  const previousClose = officialSensex
    ? officialSensex.previousClose
    : timeframe === '1D' && candles.length >= 2
      ? prevBar.close
      : typeof metaNode?.previousClose === 'number' && Number.isFinite(metaNode.previousClose)
        ? round2(metaNode.previousClose)
        : typeof metaNode?.chartPreviousClose === 'number' && Number.isFinite(metaNode.chartPreviousClose)
          ? round2(metaNode.chartPreviousClose)
          : prevBar.close;

  const change = round2(value - previousClose);
  const changePct = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
  const marketTimeUtc = officialSensex
    ? officialSensex.marketTimeUtc
    : new Date(
        (typeof metaNode?.regularMarketTime === 'number' && Number.isFinite(metaNode.regularMarketTime)
          ? metaNode.regularMarketTime
          : lastBar.time) * 1000
      ).toISOString();
  const fetchedAtUtc = new Date().toISOString();

  const cacheTtlMs =
    resolvedRange !== tfSpec.range && (timeframe === '1D' || timeframe === '1W')
      ? 60_000
      : tfSpec.ttlMs;

  chartCache.set(cacheKey, {
    expiresAt: now + cacheTtlMs,
    value: {
      meta: {
        symbol: spec.code,
        upstreamTicker: spec.upstream,
        requestedExchange: spec.exchange,
        resolvedExchange: spec.exchange,
        companyName: spec.name,
        currency: 'INR',
        price: value,
        previousClose,
        change,
        changePct,
        fiftyTwoWeekHigh: null,
        fiftyTwoWeekLow: null,
        marketTimeUtc,
        fetchedAtUtc,
      },
      timeframe,
      range: resolvedRange,
      candles,
    },
  });

  return {
    code: spec.code,
    name: spec.name,
    exchange: spec.exchange,
    timeframe,
    range: resolvedRange,
    value,
    previousClose,
    change,
    changePct,
    marketTimeUtc,
    fetchedAtUtc,
    candles,
  };
}

/**
 * Ultra-fast zero-delay live tick snapshot for up to 50 NSE/BSE symbols + 5 benchmark indices.
 * - For BSE: queries official BSE India real-time API directly (zero delay) with .BO/.NS fallback for NSE-only scrips.
 * - For NSE: queries live .NS quotes concurrently with .BO fallback.
 * - Benchmark indices include live official BSE SENSEX alongside NIFTY 50, NIFTY BANK, NIFTY IT, NIFTY 500.
 */
export async function fetchLiveTicksFast(
  symbols: string[],
  requestedExchange: MarketExchange
): Promise<{
  exchange: MarketExchange;
  fetchedAtUtc: string;
  latencyMs: number;
  indices: LiveIndexQuote[];
  ticks: Record<string, LiveTickQuote>;
}> {
  const startedAt = Date.now();
  const uniqueValid: string[] = [];
  const seen = new Set<string>();
  for (const raw of symbols) {
    const sym = normalizeSymbol(raw);
    if (sym && !seen.has(sym)) {
      seen.add(sym);
      uniqueValid.push(sym);
    }
    if (uniqueValid.length >= 50) break;
  }

  // Warm official BSE scrip-code directory once (6h cached) before parallel BSE quote fan-out
  if (requestedExchange === 'BSE') {
    await getBseScripDirectory();
  }

  const primarySuffix = requestedExchange === 'BSE' ? '.BO' : '.NS';
  const fallbackExchange: MarketExchange = requestedExchange === 'BSE' ? 'NSE' : 'BSE';
  const fallbackSuffix = fallbackExchange === 'BSE' ? '.BO' : '.NS';

  const [indices, settledTicks] = await Promise.all([
    fetchLiveIndices(true),
    Promise.all(
      uniqueValid.map(async (symbol): Promise<LiveTickQuote | null> => {
        // Primary path for BSE: Official BSE India real-time API (zero delay)
        if (requestedExchange === 'BSE') {
          const officialBse = await fetchOfficialBseQuote(symbol, TICK_TIMEOUT_MS);
          if (officialBse) {
            return {
              symbol,
              upstreamTicker: `BSE:${officialBse.scripCode}`,
              resolvedExchange: 'BSE',
              price: officialBse.price,
              open: officialBse.open,
              high: officialBse.high,
              low: officialBse.low,
              previousClose: officialBse.previousClose,
              change: officialBse.change,
              changePct: officialBse.changePct,
              volume: 0,
              marketTimeSec: officialBse.marketTimeSec,
              marketTimeUtc: officialBse.marketTimeUtc,
            };
          }
        }

        const upstreamBase = SYMBOL_ALIASES[symbol] ?? symbol;
        let resolvedExchange: MarketExchange = requestedExchange;
        let upstreamTicker = `${upstreamBase}${primarySuffix}`;
        let payload = await fetchUpstreamChart(upstreamTicker, '1d', '1d', TICK_TIMEOUT_MS);

        if (!payload) {
          resolvedExchange = fallbackExchange;
          upstreamTicker = `${upstreamBase}${fallbackSuffix}`;
          payload = await fetchUpstreamChart(upstreamTicker, '1d', '1d', TICK_TIMEOUT_MS);
        }
        if (!payload) return null;

        const node = payload.chart?.result?.[0];
        const meta = node?.meta;
        const quote = node?.indicators?.quote?.[0];
        const lastIdx = (quote?.close?.length ?? 0) - 1;

        const rawPrice =
          typeof meta?.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
            ? meta.regularMarketPrice
            : lastIdx >= 0
              ? quote?.close?.[lastIdx]
              : null;

        if (typeof rawPrice !== 'number' || !Number.isFinite(rawPrice) || rawPrice <= 0) {
          return null;
        }

        const price = round2(rawPrice);
        const prevClose =
          typeof meta?.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
            ? round2(meta.chartPreviousClose)
            : typeof meta?.previousClose === 'number' && Number.isFinite(meta.previousClose)
              ? round2(meta.previousClose)
              : price;

        const rawOpen = lastIdx >= 0 ? quote?.open?.[lastIdx] : null;
        const rawHigh = lastIdx >= 0 ? quote?.high?.[lastIdx] : null;
        const rawLow = lastIdx >= 0 ? quote?.low?.[lastIdx] : null;
        const rawVol = lastIdx >= 0 ? quote?.volume?.[lastIdx] : null;

        const open = typeof rawOpen === 'number' && rawOpen > 0 ? round2(rawOpen) : price;
        const high = round2(
          Math.max(typeof rawHigh === 'number' && rawHigh > 0 ? rawHigh : price, open, price)
        );
        const low = round2(
          Math.min(typeof rawLow === 'number' && rawLow > 0 ? rawLow : price, open, price)
        );
        const volume = typeof rawVol === 'number' && rawVol >= 0 ? Math.round(rawVol) : 0;

        const marketTimeSec =
          typeof meta?.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
            ? Math.floor(meta.regularMarketTime)
            : Math.floor(Date.now() / 1000);

        const change = round2(price - prevClose);
        const changePct = prevClose > 0 ? round2((change / prevClose) * 100) : 0;

        return {
          symbol,
          upstreamTicker,
          resolvedExchange,
          price,
          open,
          high,
          low,
          previousClose: prevClose,
          change,
          changePct,
          volume,
          marketTimeSec,
          marketTimeUtc: new Date(marketTimeSec * 1000).toISOString(),
        };
      })
    ),
  ]);

  const ticks: Record<string, LiveTickQuote> = {};
  for (const t of settledTicks) {
    if (t) ticks[t.symbol] = t;
  }

  return {
    exchange: requestedExchange,
    fetchedAtUtc: new Date().toISOString(),
    latencyMs: Date.now() - startedAt,
    indices,
    ticks,
  };
}

export async function fetchLiveBatchDaily(
  symbols: string[],
  exchange: MarketExchange,
  bypassCache = false
): Promise<{
  exchange: MarketExchange;
  fetchedAtUtc: string;
  results: Record<string, LiveChartResult>;
  failedSymbols: string[];
}> {
  const uniqueValid: string[] = [];
  const seen = new Set<string>();
  for (const raw of symbols) {
    const sym = normalizeSymbol(raw);
    if (sym && !seen.has(sym)) {
      seen.add(sym);
      uniqueValid.push(sym);
    }
    if (uniqueValid.length >= 50) break;
  }

  if (exchange === 'BSE') {
    await getBseScripDirectory();
  }

  const results: Record<string, LiveChartResult> = {};
  const failedSymbols: string[] = [];
  const concurrency = 20;

  for (let i = 0; i < uniqueValid.length; i += concurrency) {
    const chunk = uniqueValid.slice(i, i + concurrency);
    const settled = await Promise.all(
      chunk.map(async (sym) => {
        const chart = await fetchLiveChart(sym, exchange, '1D', bypassCache);
        return { sym, chart };
      })
    );
    for (const item of settled) {
      if (item.chart && item.chart.candles.length >= 20) {
        results[item.sym] = item.chart;
      } else {
        failedSymbols.push(item.sym);
      }
    }
  }

  return {
    exchange,
    fetchedAtUtc: new Date().toISOString(),
    results,
    failedSymbols,
  };
}

export interface LiveMonthlyHistoryResult {
  symbol: string;
  displayName: string;
  exchange: MarketExchange;
  upstreamTicker: string;
  isIndex: boolean;
  currency: string;
  currentPrice: number;
  marketTimeUtc: string;
  fetchedAtUtc: string;
  candles: LiveCandle[];
}

const monthlyCache = new Map<string, CacheEntry<LiveMonthlyHistoryResult>>();
const MONTHLY_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Fetch multi-year monthly OHLC candles (range=max, interval=1mo) for any NSE/BSE stock
 * or supported Indian benchmark index, powering Seasonality Monthly v2.0.
 */
export async function fetchLiveMonthlyHistory(
  symbolRaw: unknown,
  requestedExchange: MarketExchange,
  bypassCache = false
): Promise<LiveMonthlyHistoryResult | null> {
  if (typeof symbolRaw !== 'string' || !symbolRaw.trim()) return null;
  const trimmedUpper = symbolRaw.trim().toUpperCase();

  const benchmarkSpec = BENCHMARK_SPECS.find((s) => s.code === trimmedUpper);
  const isIndex = Boolean(benchmarkSpec);
  const symbol = benchmarkSpec ? benchmarkSpec.code : normalizeSymbol(trimmedUpper);
  if (!symbol) return null;

  const effectiveExchange: MarketExchange = benchmarkSpec ? benchmarkSpec.exchange : requestedExchange;
  const cacheKey = `MONTHLY:${effectiveExchange}:${symbol}`;
  const now = Date.now();
  if (!bypassCache) {
    const cached = monthlyCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
  }

  let upstreamTicker: string;
  let resolvedExchange: MarketExchange = effectiveExchange;
  let payload: UpstreamChartPayload | null = null;
  let officialBse: OfficialBseQuote | null = null;
  let officialSensex: LiveIndexQuote | null = null;

  if (benchmarkSpec) {
    upstreamTicker = benchmarkSpec.upstream;
    const [p, sensex] = await Promise.all([
      fetchUpstreamChart(upstreamTicker, 'max', '1mo', 8000),
      benchmarkSpec.code === 'BSE SENSEX' ? fetchOfficialBseSensex(TICK_TIMEOUT_MS) : Promise.resolve(null),
    ]);
    payload = p;
    officialSensex = sensex;
  } else {
    const upstreamBase = SYMBOL_ALIASES[symbol] ?? symbol;
    const primarySuffix = effectiveExchange === 'BSE' ? '.BO' : '.NS';
    const fallbackExchange: MarketExchange = effectiveExchange === 'BSE' ? 'NSE' : 'BSE';
    const fallbackSuffix = fallbackExchange === 'BSE' ? '.BO' : '.NS';
    upstreamTicker = `${upstreamBase}${primarySuffix}`;

    const [p, bseQuote] = await Promise.all([
      fetchUpstreamChart(upstreamTicker, 'max', '1mo', 8000),
      effectiveExchange === 'BSE' ? fetchOfficialBseQuote(symbol, TICK_TIMEOUT_MS) : Promise.resolve(null),
    ]);
    payload = p;
    officialBse = bseQuote;

    if (!payload) {
      upstreamTicker = `${upstreamBase}${fallbackSuffix}`;
      resolvedExchange = fallbackExchange;
      payload = await fetchUpstreamChart(upstreamTicker, 'max', '1mo', 8000);
    }
  }

  if (!payload) return null;

  const node = payload.chart?.result?.[0];
  const metaNode = node?.meta;
  let candles = sanitizeCandles(node?.timestamp, node?.indicators?.quote?.[0]);
  if (candles.length === 0) return null;

  // If a BSE (.BO) equity has truncated monthly history or an unadjusted corporate-action glitch
  // (e.g. single-month >250% spike caused by missing split adjustment on Yahoo .BO), use clean
  // split-adjusted NSE (.NS) monthly history for historical bars while keeping official live BSE spot.
  if (!isIndex && resolvedExchange === 'BSE') {
    let hasSplitGlitch = candles.length < 36;
    if (!hasSplitGlitch) {
      for (let i = 1; i < candles.length; i++) {
        const ratio = candles[i].close / candles[i - 1].close;
        if (ratio > 3.5 || ratio < 0.22) {
          hasSplitGlitch = true;
          break;
        }
      }
    }
    if (hasSplitGlitch) {
      const upstreamBase = SYMBOL_ALIASES[symbol] ?? symbol;
      const nseHistory = await fetchUpstreamChart(`${upstreamBase}.NS`, 'max', '1mo', 8000);
      const nseNode = nseHistory?.chart?.result?.[0];
      const nseCandles = sanitizeCandles(nseNode?.timestamp, nseNode?.indicators?.quote?.[0]);
      if (nseCandles.length >= Math.min(candles.length, 36)) {
        candles = nseCandles;
      }
    }
  }

  // Deduplicate by IST calendar (year, month) keeping the latest close for each month
  const byMonthKey = new Map<string, LiveCandle>();
  for (const c of candles) {
    const istDate = new Date((c.time + 19_800) * 1000);
    const key = `${istDate.getUTCFullYear()}-${String(istDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const existing = byMonthKey.get(key);
    if (!existing) {
      byMonthKey.set(key, c);
    } else {
      byMonthKey.set(key, {
        time: Math.max(existing.time, c.time),
        open: existing.open,
        high: round2(Math.max(existing.high, c.high)),
        low: round2(Math.min(existing.low, c.low)),
        close: c.close,
        volume: existing.volume + c.volume,
      });
    }
  }
  candles = Array.from(byMonthKey.values()).sort((a, b) => a.time - b.time);

  // Patch the active latest month bar with live price when available
  const liveSpotPrice =
    officialSensex?.value ??
    officialBse?.price ??
    (typeof metaNode?.regularMarketPrice === 'number' && Number.isFinite(metaNode.regularMarketPrice)
      ? round2(metaNode.regularMarketPrice)
      : null);

  if (liveSpotPrice && liveSpotPrice > 0 && candles.length > 0) {
    const lastIdx = candles.length - 1;
    const lastBar = candles[lastIdx];
    candles[lastIdx] = {
      ...lastBar,
      high: round2(Math.max(lastBar.high, liveSpotPrice)),
      low: round2(Math.min(lastBar.low, liveSpotPrice)),
      close: liveSpotPrice,
    };
  }

  if (!isIndex && effectiveExchange === 'BSE' && officialBse) {
    resolvedExchange = 'BSE';
    upstreamTicker = `BSE:${officialBse.scripCode}`;
  }

  const lastCandle = candles[candles.length - 1];
  const currentPrice = liveSpotPrice ?? lastCandle.close;
  const marketTimeUtc =
    officialSensex?.marketTimeUtc ??
    officialBse?.marketTimeUtc ??
    new Date(
      (typeof metaNode?.regularMarketTime === 'number' && Number.isFinite(metaNode.regularMarketTime)
        ? metaNode.regularMarketTime
        : lastCandle.time) * 1000
    ).toISOString();

  const result: LiveMonthlyHistoryResult = {
    symbol,
    displayName:
      benchmarkSpec?.name ??
      (effectiveExchange === 'BSE' ? officialBse?.companyName : null) ??
      metaNode?.longName ??
      metaNode?.shortName ??
      symbol,
    exchange: resolvedExchange,
    upstreamTicker,
    isIndex,
    currency: metaNode?.currency ?? 'INR',
    currentPrice,
    marketTimeUtc,
    fetchedAtUtc: new Date().toISOString(),
    candles,
  };

  monthlyCache.set(cacheKey, {
    expiresAt: now + MONTHLY_CACHE_TTL_MS,
    value: result,
  });

  if (monthlyCache.size > 120) {
    const oldestKey = monthlyCache.keys().next().value;
    if (oldestKey) monthlyCache.delete(oldestKey);
  }

  return result;
}

/* ================= LIVE NSE NIFTY 50 / 100 / 200 / 500 CONSTITUENTS ================= */

export type TrackedNiftyIndexCode = 'NIFTY_50' | 'NIFTY_100' | 'NIFTY_200' | 'NIFTY_500';

export interface LiveIndexConstituent {
  symbol: string;
  companyName: string;
  sector: string;
  isin?: string;
}

export interface LiveIndexConstituentsPayload {
  indexId: TrackedNiftyIndexCode;
  source: string;
  fetchedAtUtc: string;
  constituents: LiveIndexConstituent[];
}

const NIFTY_CONSTITUENT_URLS: Record<TrackedNiftyIndexCode, string[]> = {
  NIFTY_50: [
    'https://www.niftyindices.com/IndexConstituent/ind_nifty50list.csv',
    'https://archives.nseindia.com/content/indices/ind_nifty50list.csv',
  ],
  NIFTY_100: [
    'https://www.niftyindices.com/IndexConstituent/ind_nifty100list.csv',
    'https://archives.nseindia.com/content/indices/ind_nifty100list.csv',
  ],
  NIFTY_200: [
    'https://www.niftyindices.com/IndexConstituent/ind_nifty200list.csv',
    'https://archives.nseindia.com/content/indices/ind_nifty200list.csv',
  ],
  NIFTY_500: [
    'https://www.niftyindices.com/IndexConstituent/ind_nifty500list.csv',
    'https://archives.nseindia.com/content/indices/ind_nifty500list.csv',
  ],
};

const NIFTY_CSV_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/csv, text/plain, */*',
  Referer: 'https://www.niftyindices.com/',
};

const CONSTITUENT_CACHE_TTL_MS = 15 * 60 * 1000;
const constituentCache = new Map<
  TrackedNiftyIndexCode,
  { expiresAt: number; value: LiveIndexConstituentsPayload }
>();

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

function parseNiftyConstituentCsv(csvText: string): LiveIndexConstituent[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = parseCsvRow(lines[0]).map((h) => h.toLowerCase());
  const companyIdx = header.findIndex((h) => h.includes('company'));
  const industryIdx = header.findIndex((h) => h.includes('industry') || h.includes('sector'));
  const symbolIdx = header.findIndex((h) => h === 'symbol' || h.includes('symbol'));
  const seriesIdx = header.findIndex((h) => h.includes('series'));
  const isinIdx = header.findIndex((h) => h.includes('isin'));

  if (symbolIdx < 0) return [];

  const seen = new Set<string>();
  const out: LiveIndexConstituent[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvRow(lines[i]);
    const rawSym = (cols[symbolIdx] ?? '').trim().toUpperCase();
    if (!rawSym || !SYMBOL_REGEX.test(rawSym) || seen.has(rawSym)) continue;
    // Skip dummy/rights entries if series column explicitly marks non-EQ/BE
    const series = seriesIdx >= 0 ? (cols[seriesIdx] ?? '').trim().toUpperCase() : 'EQ';
    if (series && series !== 'EQ' && series !== 'BE' && series !== 'BZ') continue;
    seen.add(rawSym);
    out.push({
      symbol: rawSym,
      companyName: (companyIdx >= 0 ? cols[companyIdx] : '') || rawSym,
      sector: (industryIdx >= 0 ? cols[industryIdx] : '') || 'NSE Equity',
      isin: isinIdx >= 0 ? cols[isinIdx] || undefined : undefined,
    });
  }

  return out;
}

export async function fetchLiveNiftyConstituents(
  indexId: TrackedNiftyIndexCode,
  bypassCache = false
): Promise<LiveIndexConstituentsPayload | null> {
  const now = Date.now();
  const cached = constituentCache.get(indexId);
  if (!bypassCache && cached && cached.expiresAt > now) {
    return cached.value;
  }

  const urls = NIFTY_CONSTITUENT_URLS[indexId];
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, {
        headers: NIFTY_CSV_HEADERS,
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = parseNiftyConstituentCsv(text);
      if (parsed.length >= 25) {
        const value: LiveIndexConstituentsPayload = {
          indexId,
          source: url.includes('niftyindices.com') ? 'NSE Indices (niftyindices.com)' : 'NSE Archives',
          fetchedAtUtc: new Date().toISOString(),
          constituents: parsed,
        };
        constituentCache.set(indexId, {
          expiresAt: now + CONSTITUENT_CACHE_TTL_MS,
          value,
        });
        return value;
      }
    } catch {
      // Try next upstream URL
    } finally {
      clearTimeout(timer);
    }
  }

  return cached?.value ?? null;
}

export async function fetchAllNiftyConstituents(bypassCache = false): Promise<{
  fetchedAtUtc: string;
  indices: Partial<Record<TrackedNiftyIndexCode, LiveIndexConstituentsPayload>>;
  failedIndices: TrackedNiftyIndexCode[];
}> {
  const allIds: TrackedNiftyIndexCode[] = ['NIFTY_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500'];
  const settled = await Promise.all(
    allIds.map(async (id) => ({
      id,
      payload: await fetchLiveNiftyConstituents(id, bypassCache),
    }))
  );

  const indices: Partial<Record<TrackedNiftyIndexCode, LiveIndexConstituentsPayload>> = {};
  const failedIndices: TrackedNiftyIndexCode[] = [];
  for (const item of settled) {
    if (item.payload) {
      indices[item.id] = item.payload;
    } else {
      failedIndices.push(item.id);
    }
  }

  return {
    fetchedAtUtc: new Date().toISOString(),
    indices,
    failedIndices,
  };
}


