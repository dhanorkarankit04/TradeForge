export type ScreenerUniverseKey =
  | 'TRACKED'
  | 'NIFTY_50'
  | 'NIFTY_NEXT_50'
  | 'NIFTY_100'
  | 'NIFTY_200'
  | 'NIFTY_BANK'
  | 'NIFTY_IT'
  | 'NIFTY_PHARMA'
  | 'NIFTY_AUTO'
  | 'CUSTOM';

export interface UniverseStockMeta {
  symbol: string;
  name: string;
  sector: string;
}

export const NIFTY_50_SYMBOLS: UniverseStockMeta[] = [
  { symbol: 'RELIANCE', name: 'Reliance Industries', sector: 'Energy' },
  { symbol: 'TCS', name: 'Tata Consultancy Services', sector: 'IT' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', sector: 'Banking' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', sector: 'Banking' },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel', sector: 'Telecom' },
  { symbol: 'INFY', name: 'Infosys', sector: 'IT' },
  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking' },
  { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG' },
  { symbol: 'LT', name: 'Larsen & Toubro', sector: 'Infrastructure' },
  { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', sector: 'FMCG' },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance', sector: 'Financials' },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India', sector: 'Auto' },
  { symbol: 'M&M', name: 'Mahindra & Mahindra', sector: 'Auto' },
  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical', sector: 'Pharma' },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking' },
  { symbol: 'AXISBANK', name: 'Axis Bank', sector: 'Banking' },
  { symbol: 'HCLTECH', name: 'HCL Technologies', sector: 'IT' },
  { symbol: 'NTPC', name: 'NTPC Ltd', sector: 'Power' },
  { symbol: 'TITAN', name: 'Titan Company', sector: 'Consumer' },
  { symbol: 'ULTRACEMCO', name: 'UltraTech Cement', sector: 'Cement' },
  { symbol: 'ADANIPORTS', name: 'Adani Ports & SEZ', sector: 'Infrastructure' },
  { symbol: 'ADANIENT', name: 'Adani Enterprises', sector: 'Conglomerate' },
  { symbol: 'ONGC', name: 'Oil & Natural Gas Corp', sector: 'Energy' },
  { symbol: 'POWERGRID', name: 'Power Grid Corp', sector: 'Power' },
  { symbol: 'COALINDIA', name: 'Coal India', sector: 'Metals & Mining' },
  { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv', sector: 'Financials' },
  { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto', sector: 'Auto' },
  { symbol: 'ASIANPAINT', name: 'Asian Paints', sector: 'Consumer' },
  { symbol: 'TATAMOTORS', name: 'Tata Motors', sector: 'Auto' },
  { symbol: 'TATASTEEL', name: 'Tata Steel', sector: 'Metals & Mining' },
  { symbol: 'JSWSTEEL', name: 'JSW Steel', sector: 'Metals & Mining' },
  { symbol: 'HINDALCO', name: 'Hindalco Industries', sector: 'Metals & Mining' },
  { symbol: 'WIPRO', name: 'Wipro Ltd', sector: 'IT' },
  { symbol: 'TECHM', name: 'Tech Mahindra', sector: 'IT' },
  { symbol: 'TRENT', name: 'Trent Ltd', sector: 'Retail' },
  { symbol: 'BEL', name: 'Bharat Electronics', sector: 'Defence' },
  { symbol: 'NESTLEIND', name: 'Nestle India', sector: 'FMCG' },
  { symbol: 'GRASIM', name: 'Grasim Industries', sector: 'Cement' },
  { symbol: 'CIPLA', name: 'Cipla Ltd', sector: 'Pharma' },
  { symbol: 'DRREDDY', name: "Dr. Reddy's Laboratories", sector: 'Pharma' },
  { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals', sector: 'Healthcare' },
  { symbol: 'SBILIFE', name: 'SBI Life Insurance', sector: 'Financials' },
  { symbol: 'HDFCLIFE', name: 'HDFC Life Insurance', sector: 'Financials' },
  { symbol: 'SHRIRAMFIN', name: 'Shriram Finance', sector: 'Financials' },
  { symbol: 'EICHERMOT', name: 'Eicher Motors', sector: 'Auto' },
  { symbol: 'INDUSINDBK', name: 'IndusInd Bank', sector: 'Banking' },
  { symbol: 'TATACONSUM', name: 'Tata Consumer Products', sector: 'FMCG' },
  { symbol: 'HEROMOTOCO', name: 'Hero MotoCorp', sector: 'Auto' },
  { symbol: 'JIOFIN', name: 'Jio Financial Services', sector: 'Financials' },
  { symbol: 'ZOMATO', name: 'Eternal (Zomato)', sector: 'Consumer Tech' },
];

export const NIFTY_NEXT_50_SYMBOLS: UniverseStockMeta[] = [
  { symbol: 'HAL', name: 'Hindustan Aeronautics', sector: 'Defence' },
  { symbol: 'DLF', name: 'DLF Ltd', sector: 'Realty' },
  { symbol: 'SIEMENS', name: 'Siemens India', sector: 'Capital Goods' },
  { symbol: 'ABB', name: 'ABB India', sector: 'Capital Goods' },
  { symbol: 'INDIGO', name: 'InterGlobe Aviation', sector: 'Aviation' },
  { symbol: 'VBL', name: 'Varun Beverages', sector: 'FMCG' },
  { symbol: 'DIVISLAB', name: "Divi's Laboratories", sector: 'Pharma' },
  { symbol: 'PIDILITIND', name: 'Pidilite Industries', sector: 'Chemicals' },
  { symbol: 'HAVELLS', name: 'Havells India', sector: 'Consumer Durables' },
  { symbol: 'GODREJCP', name: 'Godrej Consumer Products', sector: 'FMCG' },
  { symbol: 'DABUR', name: 'Dabur India', sector: 'FMCG' },
  { symbol: 'AMBUJACEM', name: 'Ambuja Cements', sector: 'Cement' },
  { symbol: 'SHREECEM', name: 'Shree Cement', sector: 'Cement' },
  { symbol: 'VEDL', name: 'Vedanta Ltd', sector: 'Metals & Mining' },
  { symbol: 'GAIL', name: 'GAIL (India)', sector: 'Energy' },
  { symbol: 'IOC', name: 'Indian Oil Corp', sector: 'Energy' },
  { symbol: 'BPCL', name: 'Bharat Petroleum', sector: 'Energy' },
  { symbol: 'PFC', name: 'Power Finance Corp', sector: 'Financials' },
  { symbol: 'RECLTD', name: 'REC Ltd', sector: 'Financials' },
  { symbol: 'IRFC', name: 'Indian Railway Finance', sector: 'Financials' },
  { symbol: 'BANKBARODA', name: 'Bank of Baroda', sector: 'Banking' },
  { symbol: 'PNB', name: 'Punjab National Bank', sector: 'Banking' },
  { symbol: 'CANBK', name: 'Canara Bank', sector: 'Banking' },
  { symbol: 'CHOLAFIN', name: 'Cholamandalam Investment', sector: 'Financials' },
  { symbol: 'TVSMOTOR', name: 'TVS Motor Company', sector: 'Auto' },
  { symbol: 'BAJAJHLDNG', name: 'Bajaj Holdings', sector: 'Financials' },
  { symbol: 'ICICIGI', name: 'ICICI Lombard General', sector: 'Financials' },
  { symbol: 'ICICIPRULI', name: 'ICICI Prudential Life', sector: 'Financials' },
  { symbol: 'LICI', name: 'Life Insurance Corp', sector: 'Financials' },
  { symbol: 'DMART', name: 'Avenue Supermarts', sector: 'Retail' },
  { symbol: 'NAUKRI', name: 'Info Edge (India)', sector: 'Consumer Tech' },
  { symbol: 'UNITDSPR', name: 'United Spirits', sector: 'FMCG' },
  { symbol: 'TORNTPHARM', name: 'Torrent Pharmaceuticals', sector: 'Pharma' },
  { symbol: 'ZYDUSLIFE', name: 'Zydus Lifesciences', sector: 'Pharma' },
  { symbol: 'LUPIN', name: 'Lupin Ltd', sector: 'Pharma' },
  { symbol: 'BOSCHLTD', name: 'Bosch Ltd', sector: 'Auto' },
  { symbol: 'MOTHERSON', name: 'Samvardhana Motherson', sector: 'Auto' },
  { symbol: 'CGPOWER', name: 'CG Power & Industrial', sector: 'Capital Goods' },
  { symbol: 'JSWENERGY', name: 'JSW Energy', sector: 'Power' },
  { symbol: 'TATAPOWER', name: 'Tata Power', sector: 'Power' },
  { symbol: 'ADANIGREEN', name: 'Adani Green Energy', sector: 'Power' },
  { symbol: 'ADANIPOWER', name: 'Adani Power', sector: 'Power' },
  { symbol: 'ADANIENSOL', name: 'Adani Energy Solutions', sector: 'Power' },
  { symbol: 'ATGL', name: 'Adani Total Gas', sector: 'Energy' },
  { symbol: 'JINDALSTEL', name: 'Jindal Steel & Power', sector: 'Metals & Mining' },
  { symbol: 'LODHA', name: 'Macrotech Developers', sector: 'Realty' },
  { symbol: 'NHPC', name: 'NHPC Ltd', sector: 'Power' },
  { symbol: 'MAZDOCK', name: 'Mazagon Dock Shipbuilders', sector: 'Defence' },
  { symbol: 'HYUNDAI', name: 'Hyundai Motor India', sector: 'Auto' },
  { symbol: 'SWIGGY', name: 'Swiggy Ltd', sector: 'Consumer Tech' },
];

export const NIFTY_MIDCAP_100_EXTRA: UniverseStockMeta[] = [
  { symbol: 'PERSISTENT', name: 'Persistent Systems', sector: 'IT' },
  { symbol: 'COFORGE', name: 'Coforge Ltd', sector: 'IT' },
  { symbol: 'DIXON', name: 'Dixon Technologies', sector: 'Consumer Durables' },
  { symbol: 'KPITTECH', name: 'KPIT Technologies', sector: 'IT' },
  { symbol: 'POLYCAB', name: 'Polycab India', sector: 'Capital Goods' },
  { symbol: 'CDSL', name: 'Central Depository Services', sector: 'Financials' },
  { symbol: 'SUZLON', name: 'Suzlon Energy', sector: 'Power' },
  { symbol: 'TATAELXSI', name: 'Tata Elxsi', sector: 'IT' },
  { symbol: 'MPHASIS', name: 'Mphasis Ltd', sector: 'IT' },
  { symbol: 'LTIM', name: 'LTIMindtree', sector: 'IT' },
  { symbol: 'OFSS', name: 'Oracle Financial Services', sector: 'IT' },
  { symbol: 'ASTRAL', name: 'Astral Ltd', sector: 'Building Materials' },
  { symbol: 'ASHOKLEY', name: 'Ashok Leyland', sector: 'Auto' },
  { symbol: 'AUBANK', name: 'AU Small Finance Bank', sector: 'Banking' },
  { symbol: 'AUROPHARMA', name: 'Aurobindo Pharma', sector: 'Pharma' },
  { symbol: 'BALKRISIND', name: 'Balkrishna Industries', sector: 'Auto' },
  { symbol: 'BANDHANBNK', name: 'Bandhan Bank', sector: 'Banking' },
  { symbol: 'BHARATFORG', name: 'Bharat Forge', sector: 'Auto' },
  { symbol: 'BHEL', name: 'Bharat Heavy Electricals', sector: 'Capital Goods' },
  { symbol: 'BIOCON', name: 'Biocon Ltd', sector: 'Pharma' },
  { symbol: 'BSE', name: 'BSE Ltd', sector: 'Financials' },
  { symbol: 'CUMMINSIND', name: 'Cummins India', sector: 'Capital Goods' },
  { symbol: 'DEEPAKNTR', name: 'Deepak Nitrite', sector: 'Chemicals' },
  { symbol: 'DELHIVERY', name: 'Delhivery Ltd', sector: 'Logistics' },
  { symbol: 'ESCORTS', name: 'Escorts Kubota', sector: 'Auto' },
  { symbol: 'EXIDEIND', name: 'Exide Industries', sector: 'Auto' },
  { symbol: 'FEDERALBNK', name: 'Federal Bank', sector: 'Banking' },
  { symbol: 'FORTIS', name: 'Fortis Healthcare', sector: 'Healthcare' },
  { symbol: 'GLENMARK', name: 'Glenmark Pharma', sector: 'Pharma' },
  { symbol: 'GMRAIRPORT', name: 'GMR Airports', sector: 'Infrastructure' },
  { symbol: 'GODREJPROP', name: 'Godrej Properties', sector: 'Realty' },
  { symbol: 'GUJGASLTD', name: 'Gujarat Gas', sector: 'Energy' },
  { symbol: 'HDFCAMC', name: 'HDFC AMC', sector: 'Financials' },
  { symbol: 'HINDPETRO', name: 'Hindustan Petroleum', sector: 'Energy' },
  { symbol: 'HUDCO', name: 'HUDCO', sector: 'Financials' },
  { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank', sector: 'Banking' },
  { symbol: 'IGL', name: 'Indraprastha Gas', sector: 'Energy' },
  { symbol: 'INDHOTEL', name: 'Indian Hotels Co', sector: 'Hospitality' },
  { symbol: 'INDUSTOWER', name: 'Indus Towers', sector: 'Telecom' },
  { symbol: 'IPCALAB', name: 'Ipca Laboratories', sector: 'Pharma' },
  { symbol: 'IRCTC', name: 'IRCTC Ltd', sector: 'Hospitality' },
  { symbol: 'IREDA', name: 'IREDA', sector: 'Financials' },
  { symbol: 'JUBLFOOD', name: 'Jubilant FoodWorks', sector: 'Consumer' },
  { symbol: 'KALYANKJIL', name: 'Kalyan Jewellers', sector: 'Consumer' },
  { symbol: 'KEI', name: 'KEI Industries', sector: 'Capital Goods' },
  { symbol: 'KPIL', name: 'Kalpataru Projects', sector: 'Infrastructure' },
  { symbol: 'LAURUSLABS', name: 'Laurus Labs', sector: 'Pharma' },
  { symbol: 'LICHSGFIN', name: 'LIC Housing Finance', sector: 'Financials' },
  { symbol: 'LTTS', name: 'L&T Technology Services', sector: 'IT' },
  { symbol: 'MANKIND', name: 'Mankind Pharma', sector: 'Pharma' },
  { symbol: 'MARICO', name: 'Marico Ltd', sector: 'FMCG' },
  { symbol: 'MAXHEALTH', name: 'Max Healthcare', sector: 'Healthcare' },
  { symbol: 'MFSL', name: 'Max Financial Services', sector: 'Financials' },
  { symbol: 'MGL', name: 'Mahanagar Gas', sector: 'Energy' },
  { symbol: 'MUTHOOTFIN', name: 'Muthoot Finance', sector: 'Financials' },
  { symbol: 'NATIONALUM', name: 'NALCO', sector: 'Metals & Mining' },
  { symbol: 'NAVINFLUOR', name: 'Navin Fluorine', sector: 'Chemicals' },
  { symbol: 'NMDC', name: 'NMDC Ltd', sector: 'Metals & Mining' },
  { symbol: 'NYKAA', name: 'FSN E-Commerce (Nykaa)', sector: 'Consumer Tech' },
  { symbol: 'OBEROIRLTY', name: 'Oberoi Realty', sector: 'Realty' },
  { symbol: 'OIL', name: 'Oil India', sector: 'Energy' },
  { symbol: 'PAGEIND', name: 'Page Industries', sector: 'Consumer' },
  { symbol: 'PATANJALI', name: 'Patanjali Foods', sector: 'FMCG' },
  { symbol: 'PAYTM', name: 'One 97 Communications', sector: 'Consumer Tech' },
  { symbol: 'PETRONET', name: 'Petronet LNG', sector: 'Energy' },
  { symbol: 'PHOENIXLTD', name: 'Phoenix Mills', sector: 'Realty' },
  { symbol: 'PIIND', name: 'PI Industries', sector: 'Chemicals' },
  { symbol: 'POLICYBZR', name: 'PB Fintech', sector: 'Consumer Tech' },
  { symbol: 'PRESTIGE', name: 'Prestige Estates', sector: 'Realty' },
  { symbol: 'RVNL', name: 'Rail Vikas Nigam', sector: 'Infrastructure' },
  { symbol: 'SAIL', name: 'Steel Authority of India', sector: 'Metals & Mining' },
  { symbol: 'SBICARD', name: 'SBI Cards', sector: 'Financials' },
  { symbol: 'SCHAEFFLER', name: 'Schaeffler India', sector: 'Auto' },
  { symbol: 'SJVN', name: 'SJVN Ltd', sector: 'Power' },
  { symbol: 'SOLARINDS', name: 'Solar Industries', sector: 'Chemicals' },
  { symbol: 'SONACOMS', name: 'Sona BLW Precision', sector: 'Auto' },
  { symbol: 'SRF', name: 'SRF Ltd', sector: 'Chemicals' },
  { symbol: 'SUNDARMFIN', name: 'Sundaram Finance', sector: 'Financials' },
  { symbol: 'SUNDRMFAST', name: 'Sundram Fasteners', sector: 'Auto' },
  { symbol: 'SUPREMEIND', name: 'Supreme Industries', sector: 'Building Materials' },
  { symbol: 'SYNGENE', name: 'Syngene International', sector: 'Healthcare' },
  { symbol: 'TATACHEM', name: 'Tata Chemicals', sector: 'Chemicals' },
  { symbol: 'TATACOMM', name: 'Tata Communications', sector: 'Telecom' },
  { symbol: 'TATAINVEST', name: 'Tata Investment Corp', sector: 'Financials' },
  { symbol: 'TATATECH', name: 'Tata Technologies', sector: 'IT' },
  { symbol: 'THERMAX', name: 'Thermax Ltd', sector: 'Capital Goods' },
  { symbol: 'TIINDIA', name: 'Tube Investments', sector: 'Auto' },
  { symbol: 'TORNTPOWER', name: 'Torrent Power', sector: 'Power' },
  { symbol: 'UPL', name: 'UPL Ltd', sector: 'Chemicals' },
  { symbol: 'UNIONBANK', name: 'Union Bank of India', sector: 'Banking' },
  { symbol: 'VOLTAS', name: 'Voltas Ltd', sector: 'Consumer Durables' },
  { symbol: 'YESBANK', name: 'Yes Bank', sector: 'Banking' },
  { symbol: 'APLAPOLLO', name: 'APL Apollo Tubes', sector: 'Metals & Mining' },
  { symbol: 'ALKEM', name: 'Alkem Laboratories', sector: 'Pharma' },
  { symbol: 'CONCOR', name: 'Container Corp of India', sector: 'Logistics' },
  { symbol: 'COLPAL', name: 'Colgate-Palmolive', sector: 'FMCG' },
  { symbol: 'COROMANDEL', name: 'Coromandel International', sector: 'Chemicals' },
  { symbol: 'FACT', name: 'FACT Ltd', sector: 'Chemicals' },
  { symbol: 'GICRE', name: 'General Insurance Corp', sector: 'Financials' },
  { symbol: 'IOB', name: 'Indian Overseas Bank', sector: 'Banking' },
];

export const NIFTY_100_SYMBOLS: UniverseStockMeta[] = [
  ...NIFTY_50_SYMBOLS,
  ...NIFTY_NEXT_50_SYMBOLS,
];

export const NIFTY_200_SYMBOLS: UniverseStockMeta[] = [
  ...NIFTY_100_SYMBOLS,
  ...NIFTY_MIDCAP_100_EXTRA,
];

export const NIFTY_BANK_SYMBOLS: UniverseStockMeta[] = NIFTY_200_SYMBOLS.filter((s) =>
  [
    'HDFCBANK',
    'ICICIBANK',
    'SBIN',
    'KOTAKBANK',
    'AXISBANK',
    'INDUSINDBK',
    'BANKBARODA',
    'PNB',
    'CANBK',
    'AUBANK',
    'FEDERALBNK',
    'IDFCFIRSTB',
  ].includes(s.symbol)
);

export const NIFTY_IT_SYMBOLS: UniverseStockMeta[] = NIFTY_200_SYMBOLS.filter(
  (s) => s.sector === 'IT'
);

export const NIFTY_PHARMA_SYMBOLS: UniverseStockMeta[] = NIFTY_200_SYMBOLS.filter(
  (s) => s.sector === 'Pharma'
);

export const NIFTY_AUTO_SYMBOLS: UniverseStockMeta[] = NIFTY_200_SYMBOLS.filter(
  (s) => s.sector === 'Auto'
);

export const UNIVERSE_LABELS: Array<{ key: ScreenerUniverseKey; label: string; badge: string }> = [
  { key: 'NIFTY_50', label: 'NIFTY 50', badge: '50' },
  { key: 'NIFTY_NEXT_50', label: 'NIFTY NEXT 50', badge: '50' },
  { key: 'NIFTY_100', label: 'NIFTY 100', badge: '100' },
  { key: 'NIFTY_200', label: 'NIFTY 200', badge: '200' },
  { key: 'NIFTY_BANK', label: 'NIFTY BANK', badge: '12' },
  { key: 'NIFTY_IT', label: 'NIFTY IT', badge: String(NIFTY_IT_SYMBOLS.length) },
  { key: 'NIFTY_PHARMA', label: 'NIFTY PHARMA', badge: String(NIFTY_PHARMA_SYMBOLS.length) },
  { key: 'NIFTY_AUTO', label: 'NIFTY AUTO', badge: String(NIFTY_AUTO_SYMBOLS.length) },
  { key: 'TRACKED', label: 'Tracked Watchlist', badge: '42+' },
  { key: 'CUSTOM', label: 'Custom Symbols', badge: 'Edit' },
];

const CUSTOM_UNIVERSE_STORAGE_KEY = 'tradeforge_chartink_custom_universe_v1';

export function loadCustomUniverseSymbols(): UniverseStockMeta[] {
  try {
    const raw = localStorage.getItem(CUSTOM_UNIVERSE_STORAGE_KEY);
    if (!raw) return NIFTY_50_SYMBOLS.slice(0, 20);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return NIFTY_50_SYMBOLS.slice(0, 20);
    return parsed.filter(
      (x): x is UniverseStockMeta =>
        x && typeof x.symbol === 'string' && x.symbol.trim().length > 0
    );
  } catch {
    return NIFTY_50_SYMBOLS.slice(0, 20);
  }
}

export function saveCustomUniverseSymbols(items: UniverseStockMeta[]): void {
  try {
    localStorage.setItem(CUSTOM_UNIVERSE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function lookupUniverseMeta(symbol: string): UniverseStockMeta {
  const clean = symbol.trim().toUpperCase();
  const found = NIFTY_200_SYMBOLS.find((s) => s.symbol === clean);
  return found ?? { symbol: clean, name: clean, sector: 'Custom' };
}
