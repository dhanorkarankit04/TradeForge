import { BenchmarkIndex, Instrument, OHLCVCandle, Timeframe, UniverseId } from '../types/tradeforge';

const DEMO_UPDATED_UTC = '2026-12-08T10:00:00.000Z'; // 15:30 IST close of NSE demo session

const ALL_N50: UniverseId[] = ['NIFTY_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500'];
const ALL_NEXT50: UniverseId[] = ['NIFTY_NEXT_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500'];
const ALL_N200: UniverseId[] = ['NIFTY_200', 'NIFTY_500'];
const ALL_N500: UniverseId[] = ['NIFTY_500'];

export const INITIAL_NSE_INSTRUMENTS: Instrument[] = [
  {
    symbol: 'RELIANCE',
    companyName: 'Reliance Industries Ltd.',
    exchange: 'NSE',
    sector: 'Energy',
    industry: 'Oil, Gas & Retail Conglomerate',
    marketCapCr: 1985000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1295,
    seed: 101,
    profileBias: 'breakout',
    fundamentals: { pe: 26.4, pb: 2.35, roe: 9.8, roce: 11.2, debtToEquity: 0.42, operatingMargin: 17.8, revenueGrowthYoY: 11.4, profitGrowthYoY: 9.6, promoterHolding: 50.3, promoterPledge: 0, dividendYield: 0.35, publishedDate: '2026-10-20', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TCS',
    companyName: 'Tata Consultancy Services Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Consulting',
    marketCapCr: 1520000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 4160,
    seed: 102,
    profileBias: 'pullback',
    fundamentals: { pe: 30.2, pb: 14.8, roe: 51.2, roce: 63.4, debtToEquity: 0.08, operatingMargin: 24.6, revenueGrowthYoY: 7.8, profitGrowthYoY: 10.4, promoterHolding: 71.8, promoterPledge: 0, dividendYield: 1.42, publishedDate: '2026-10-12', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'HDFCBANK',
    companyName: 'HDFC Bank Ltd.',
    exchange: 'NSE',
    sector: 'Banking',
    industry: 'Private Sector Bank',
    marketCapCr: 1365000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1785,
    seed: 103,
    profileBias: 'breakout',
    fundamentals: { pe: 19.6, pb: 2.85, roe: 16.4, roce: null, debtToEquity: null, operatingMargin: 31.2, revenueGrowthYoY: 14.2, profitGrowthYoY: 15.8, promoterHolding: 0, promoterPledge: 0, dividendYield: 1.09, publishedDate: '2026-10-18', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'ICICIBANK',
    companyName: 'ICICI Bank Ltd.',
    exchange: 'NSE',
    sector: 'Banking',
    industry: 'Private Sector Bank',
    marketCapCr: 942000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1320,
    seed: 104,
    profileBias: 'breakout',
    fundamentals: { pe: 20.1, pb: 3.4, roe: 18.7, roce: null, debtToEquity: null, operatingMargin: 34.0, revenueGrowthYoY: 16.5, profitGrowthYoY: 18.9, promoterHolding: 0, promoterPledge: 0, dividendYield: 0.76, publishedDate: '2026-10-22', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'INFY',
    companyName: 'Infosys Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Consulting',
    marketCapCr: 795000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1895,
    seed: 105,
    profileBias: 'squeeze',
    fundamentals: { pe: 28.5, pb: 8.6, roe: 31.8, roce: 40.5, debtToEquity: 0.1, operatingMargin: 21.3, revenueGrowthYoY: 6.4, profitGrowthYoY: 8.2, promoterHolding: 14.6, promoterPledge: 0, dividendYield: 2.05, publishedDate: '2026-10-16', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'BHARTIARTL',
    companyName: 'Bharti Airtel Ltd.',
    exchange: 'NSE',
    sector: 'Telecom',
    industry: 'Telecom Services',
    marketCapCr: 960000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1655,
    seed: 106,
    profileBias: 'breakout',
    fundamentals: { pe: 54.8, pb: 10.2, roe: 19.4, roce: 15.8, debtToEquity: 1.95, operatingMargin: 52.4, revenueGrowthYoY: 15.2, profitGrowthYoY: 42.1, promoterHolding: 53.1, promoterPledge: 0, dividendYield: 0.48, publishedDate: '2026-10-28', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'SBIN',
    companyName: 'State Bank of India',
    exchange: 'NSE',
    sector: 'Banking',
    industry: 'Public Sector Bank',
    marketCapCr: 760000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 848,
    seed: 107,
    profileBias: 'pullback',
    fundamentals: { pe: 10.8, pb: 1.85, roe: 18.2, roce: null, debtToEquity: null, operatingMargin: 26.8, revenueGrowthYoY: 13.8, profitGrowthYoY: 21.4, promoterHolding: 57.5, promoterPledge: 0, dividendYield: 1.62, publishedDate: '2026-11-04', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'LT',
    companyName: 'Larsen & Toubro Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Engineering & Construction',
    marketCapCr: 512000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 3680,
    seed: 108,
    profileBias: 'breakout',
    fundamentals: { pe: 36.2, pb: 5.7, roe: 15.6, roce: 14.9, debtToEquity: 1.18, operatingMargin: 12.1, revenueGrowthYoY: 18.6, profitGrowthYoY: 16.4, promoterHolding: 0, promoterPledge: 0, dividendYield: 0.78, publishedDate: '2026-10-30', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'ITC',
    companyName: 'ITC Ltd.',
    exchange: 'NSE',
    sector: 'FMCG',
    industry: 'Diversified FMCG',
    marketCapCr: 598000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 476,
    seed: 109,
    profileBias: 'squeeze',
    fundamentals: { pe: 28.4, pb: 8.1, roe: 28.6, roce: 37.2, debtToEquity: 0.01, operatingMargin: 35.8, revenueGrowthYoY: 8.5, profitGrowthYoY: 7.4, promoterHolding: 0, promoterPledge: 0, dividendYield: 2.88, publishedDate: '2026-10-24', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'SUNPHARMA',
    companyName: 'Sun Pharmaceutical Industries Ltd.',
    exchange: 'NSE',
    sector: 'Pharma',
    industry: 'Pharmaceuticals',
    marketCapCr: 446000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1860,
    seed: 110,
    profileBias: 'breakout',
    fundamentals: { pe: 39.8, pb: 6.7, roe: 17.1, roce: 20.6, debtToEquity: 0.05, operatingMargin: 27.9, revenueGrowthYoY: 12.3, profitGrowthYoY: 22.8, promoterHolding: 54.5, promoterPledge: 0.8, dividendYield: 0.72, publishedDate: '2026-10-29', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'M&M',
    companyName: 'Mahindra & Mahindra Ltd.',
    exchange: 'NSE',
    sector: 'Auto',
    industry: 'Automobiles & Farm Equipment',
    marketCapCr: 378000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 3040,
    seed: 111,
    profileBias: 'breakout',
    fundamentals: { pe: 31.4, pb: 5.4, roe: 19.8, roce: 16.4, debtToEquity: 1.45, operatingMargin: 19.6, revenueGrowthYoY: 16.1, profitGrowthYoY: 20.2, promoterHolding: 18.6, promoterPledge: 0, dividendYield: 0.69, publishedDate: '2026-11-05', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TATAMOTORS',
    companyName: 'Tata Motors Ltd.',
    exchange: 'NSE',
    sector: 'Auto',
    industry: 'Commercial & Passenger Vehicles',
    marketCapCr: 312000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 842,
    seed: 112,
    profileBias: 'reversal',
    fundamentals: { pe: 11.4, pb: 3.1, roe: 29.4, roce: 19.8, debtToEquity: 0.92, operatingMargin: 13.8, revenueGrowthYoY: 6.2, profitGrowthYoY: 14.5, promoterHolding: 42.6, promoterPledge: 0, dividendYield: 0.71, publishedDate: '2026-11-07', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'BAJFINANCE',
    companyName: 'Bajaj Finance Ltd.',
    exchange: 'NSE',
    sector: 'Financial Services',
    industry: 'NBFC Consumer Lending',
    marketCapCr: 438000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 7080,
    seed: 113,
    profileBias: 'pullback',
    fundamentals: { pe: 28.9, pb: 5.3, roe: 21.6, roce: 12.1, debtToEquity: 3.6, operatingMargin: 69.5, revenueGrowthYoY: 22.8, profitGrowthYoY: 18.4, promoterHolding: 54.7, promoterPledge: 0, dividendYield: 0.51, publishedDate: '2026-10-21', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'HCLTECH',
    companyName: 'HCL Technologies Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Engineering',
    marketCapCr: 505000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1865,
    seed: 114,
    profileBias: 'breakout',
    fundamentals: { pe: 30.1, pb: 7.4, roe: 24.2, roce: 30.8, debtToEquity: 0.09, operatingMargin: 21.8, revenueGrowthYoY: 8.9, profitGrowthYoY: 11.6, promoterHolding: 60.8, promoterPledge: 0, dividendYield: 2.78, publishedDate: '2026-10-14', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'KOTAKBANK',
    companyName: 'Kotak Mahindra Bank Ltd.',
    exchange: 'NSE',
    sector: 'Banking',
    industry: 'Private Sector Bank',
    marketCapCr: 356000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1790,
    seed: 115,
    profileBias: 'reversal',
    fundamentals: { pe: 18.9, pb: 2.55, roe: 14.9, roce: null, debtToEquity: null, operatingMargin: 29.8, revenueGrowthYoY: 12.6, profitGrowthYoY: 11.8, promoterHolding: 25.9, promoterPledge: 0, dividendYield: 0.11, publishedDate: '2026-10-19', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'AXISBANK',
    companyName: 'Axis Bank Ltd.',
    exchange: 'NSE',
    sector: 'Banking',
    industry: 'Private Sector Bank',
    marketCapCr: 365000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1175,
    seed: 116,
    profileBias: 'squeeze',
    fundamentals: { pe: 13.8, pb: 2.24, roe: 17.6, roce: null, debtToEquity: null, operatingMargin: 28.4, revenueGrowthYoY: 14.9, profitGrowthYoY: 16.1, promoterHolding: 8.2, promoterPledge: 0, dividendYield: 0.09, publishedDate: '2026-10-17', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'NTPC',
    companyName: 'NTPC Ltd.',
    exchange: 'NSE',
    sector: 'Energy',
    industry: 'Power Generation',
    marketCapCr: 382000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 392,
    seed: 117,
    profileBias: 'pullback',
    fundamentals: { pe: 17.9, pb: 2.32, roe: 13.5, roce: 10.8, debtToEquity: 1.48, operatingMargin: 28.6, revenueGrowthYoY: 8.4, profitGrowthYoY: 13.7, promoterHolding: 51.1, promoterPledge: 0, dividendYield: 2.02, publishedDate: '2026-10-25', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'MARUTI',
    companyName: 'Maruti Suzuki India Ltd.',
    exchange: 'NSE',
    sector: 'Auto',
    industry: 'Passenger Vehicles',
    marketCapCr: 375000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 11920,
    seed: 118,
    profileBias: 'downtrend',
    fundamentals: { pe: 26.8, pb: 4.3, roe: 16.4, roce: 21.8, debtToEquity: 0.01, operatingMargin: 12.9, revenueGrowthYoY: 9.8, profitGrowthYoY: 15.2, promoterHolding: 58.2, promoterPledge: 0, dividendYield: 1.05, publishedDate: '2026-10-29', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'HINDUNILVR',
    companyName: 'Hindustan Unilever Ltd.',
    exchange: 'NSE',
    sector: 'FMCG',
    industry: 'Household & Personal Products',
    marketCapCr: 582000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 2480,
    seed: 119,
    profileBias: 'downtrend',
    fundamentals: { pe: 55.4, pb: 11.4, roe: 20.6, roce: 27.8, debtToEquity: 0.03, operatingMargin: 23.6, revenueGrowthYoY: 3.1, profitGrowthYoY: 2.8, promoterHolding: 61.9, promoterPledge: 0, dividendYield: 1.69, publishedDate: '2026-10-23', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TATASTEEL',
    companyName: 'Tata Steel Ltd.',
    exchange: 'NSE',
    sector: 'Metals',
    industry: 'Iron & Steel',
    marketCapCr: 188000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 151,
    seed: 120,
    profileBias: 'reversal',
    fundamentals: { pe: 41.2, pb: 2.05, roe: 5.4, roce: 7.9, debtToEquity: 0.96, operatingMargin: 10.6, revenueGrowthYoY: 2.4, profitGrowthYoY: 18.2, promoterHolding: 33.2, promoterPledge: 0.4, dividendYield: 2.38, publishedDate: '2026-11-06', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'HINDALCO',
    companyName: 'Hindalco Industries Ltd.',
    exchange: 'NSE',
    sector: 'Metals',
    industry: 'Aluminium & Copper',
    marketCapCr: 156000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 695,
    seed: 121,
    profileBias: 'breakout',
    fundamentals: { pe: 13.6, pb: 1.44, roe: 11.2, roce: 12.6, debtToEquity: 0.52, operatingMargin: 12.4, revenueGrowthYoY: 9.2, profitGrowthYoY: 28.4, promoterHolding: 34.6, promoterPledge: 0, dividendYield: 0.5, publishedDate: '2026-11-11', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'DRREDDY',
    companyName: "Dr. Reddy's Laboratories Ltd.",
    exchange: 'NSE',
    sector: 'Pharma',
    industry: 'Pharmaceuticals',
    marketCapCr: 108000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1292,
    seed: 122,
    profileBias: 'pullback',
    fundamentals: { pe: 19.2, pb: 3.6, roe: 20.1, roce: 24.8, debtToEquity: 0.08, operatingMargin: 28.5, revenueGrowthYoY: 13.4, profitGrowthYoY: 12.1, promoterHolding: 26.6, promoterPledge: 0, dividendYield: 0.62, publishedDate: '2026-11-05', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'CIPLA',
    companyName: 'Cipla Ltd.',
    exchange: 'NSE',
    sector: 'Pharma',
    industry: 'Pharmaceuticals',
    marketCapCr: 126000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1562,
    seed: 123,
    profileBias: 'squeeze',
    fundamentals: { pe: 27.6, pb: 4.5, roe: 16.9, roce: 22.8, debtToEquity: 0.02, operatingMargin: 25.1, revenueGrowthYoY: 10.6, profitGrowthYoY: 17.5, promoterHolding: 31.7, promoterPledge: 0, dividendYield: 0.83, publishedDate: '2026-10-29', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'WIPRO',
    companyName: 'Wipro Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Consulting',
    marketCapCr: 302000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 289,
    seed: 124,
    profileBias: 'breakout',
    fundamentals: { pe: 24.8, pb: 3.85, roe: 15.8, roce: 19.4, debtToEquity: 0.21, operatingMargin: 16.9, revenueGrowthYoY: 2.2, profitGrowthYoY: 14.3, promoterHolding: 72.8, promoterPledge: 0, dividendYield: 0.35, publishedDate: '2026-10-17', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TECHM',
    companyName: 'Tech Mahindra Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Telecom Tech',
    marketCapCr: 168000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1715,
    seed: 125,
    profileBias: 'breakout',
    fundamentals: { pe: 43.5, pb: 6.1, roe: 13.2, roce: 16.8, debtToEquity: 0.1, operatingMargin: 12.2, revenueGrowthYoY: 4.5, profitGrowthYoY: 31.2, promoterHolding: 35.1, promoterPledge: 0, dividendYield: 2.33, publishedDate: '2026-10-19', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TRENT',
    companyName: 'Trent Ltd.',
    exchange: 'NSE',
    sector: 'FMCG',
    industry: 'Specialty Retail',
    marketCapCr: 245000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 6890,
    seed: 126,
    profileBias: 'pullback',
    fundamentals: { pe: 142.0, pb: 48.2, roe: 34.8, roce: 31.5, debtToEquity: 0.38, operatingMargin: 16.4, revenueGrowthYoY: 44.2, profitGrowthYoY: 56.8, promoterHolding: 37.0, promoterPledge: 0, dividendYield: 0.05, publishedDate: '2026-11-07', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'BEL',
    companyName: 'Bharat Electronics Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Aerospace & Defence Electronics',
    marketCapCr: 224000,
    indexes: ALL_N50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 306,
    seed: 127,
    profileBias: 'breakout',
    fundamentals: { pe: 48.2, pb: 13.4, roe: 26.8, roce: 35.4, debtToEquity: 0.0, operatingMargin: 26.5, revenueGrowthYoY: 19.4, profitGrowthYoY: 32.6, promoterHolding: 51.1, promoterPledge: 0, dividendYield: 0.72, publishedDate: '2026-10-26', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'HAL',
    companyName: 'Hindustan Aeronautics Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Aerospace & Defence',
    marketCapCr: 296000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 4430,
    seed: 128,
    profileBias: 'pullback',
    fundamentals: { pe: 36.4, pb: 9.8, roe: 28.4, roce: 38.6, debtToEquity: 0.0, operatingMargin: 31.8, revenueGrowthYoY: 14.6, profitGrowthYoY: 26.2, promoterHolding: 71.6, promoterPledge: 0, dividendYield: 0.79, publishedDate: '2026-11-12', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'ZOMATO',
    companyName: 'Zomato Ltd.',
    exchange: 'NSE',
    sector: 'FMCG',
    industry: 'Consumer Internet & Quick Commerce',
    marketCapCr: 252000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 284,
    seed: 129,
    profileBias: 'breakout',
    fundamentals: { pe: 195.0, pb: 11.2, roe: 4.9, roce: 5.2, debtToEquity: 0.04, operatingMargin: 4.8, revenueGrowthYoY: 64.0, profitGrowthYoY: 185.0, promoterHolding: 0, promoterPledge: 0, dividendYield: 0, publishedDate: '2026-10-22', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'DLF',
    companyName: 'DLF Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Real Estate Development',
    marketCapCr: 204000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 824,
    seed: 130,
    profileBias: 'squeeze',
    fundamentals: { pe: 68.4, pb: 5.0, roe: 7.5, roce: 7.9, debtToEquity: 0.12, operatingMargin: 32.4, revenueGrowthYoY: 18.2, profitGrowthYoY: 29.4, promoterHolding: 74.1, promoterPledge: 0, dividendYield: 0.61, publishedDate: '2026-10-25', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'CHOLAFIN',
    companyName: 'Cholamandalam Investment & Finance',
    exchange: 'NSE',
    sector: 'Financial Services',
    industry: 'Vehicle & Home Finance NBFC',
    marketCapCr: 112000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1332,
    seed: 131,
    profileBias: 'pullback',
    fundamentals: { pe: 29.2, pb: 5.4, roe: 20.4, roce: 11.6, debtToEquity: 6.4, operatingMargin: 64.2, revenueGrowthYoY: 28.4, profitGrowthYoY: 24.6, promoterHolding: 50.3, promoterPledge: 0, dividendYield: 0.15, publishedDate: '2026-10-25', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TVSMOTOR',
    companyName: 'TVS Motor Company Ltd.',
    exchange: 'NSE',
    sector: 'Auto',
    industry: 'Two & Three Wheelers',
    marketCapCr: 118000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 2485,
    seed: 132,
    profileBias: 'pullback',
    fundamentals: { pe: 51.6, pb: 14.2, roe: 28.1, roce: 24.4, debtToEquity: 1.62, operatingMargin: 14.2, revenueGrowthYoY: 16.8, profitGrowthYoY: 24.1, promoterHolding: 50.3, promoterPledge: 0, dividendYield: 0.32, publishedDate: '2026-10-23', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'SIEMENS',
    companyName: 'Siemens Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Industrial Automation & Energy',
    marketCapCr: 262000,
    indexes: ALL_NEXT50,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 7360,
    seed: 133,
    profileBias: 'breakout',
    fundamentals: { pe: 94.2, pb: 17.6, roe: 18.9, roce: 25.4, debtToEquity: 0.01, operatingMargin: 14.5, revenueGrowthYoY: 15.6, profitGrowthYoY: 29.1, promoterHolding: 75.0, promoterPledge: 0, dividendYield: 0.16, publishedDate: '2026-11-26', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'PERSISTENT',
    companyName: 'Persistent Systems Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'Digital Product Engineering',
    marketCapCr: 94000,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 6080,
    seed: 134,
    profileBias: 'breakout',
    fundamentals: { pe: 74.2, pb: 18.1, roe: 25.4, roce: 31.2, debtToEquity: 0.06, operatingMargin: 17.2, revenueGrowthYoY: 19.8, profitGrowthYoY: 23.4, promoterHolding: 30.7, promoterPledge: 0, dividendYield: 0.43, publishedDate: '2026-10-22', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'COFORGE',
    companyName: 'Coforge Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'IT Services & Solutions',
    marketCapCr: 57000,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 8540,
    seed: 135,
    profileBias: 'breakout',
    fundamentals: { pe: 64.5, pb: 11.8, roe: 21.8, roce: 24.6, debtToEquity: 0.14, operatingMargin: 16.1, revenueGrowthYoY: 24.5, profitGrowthYoY: 19.8, promoterHolding: 0, promoterPledge: 0, dividendYield: 0.89, publishedDate: '2026-10-23', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'DIXON',
    companyName: 'Dixon Technologies (India) Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Electronics Manufacturing Services',
    marketCapCr: 102000,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 17050,
    seed: 136,
    profileBias: 'breakout',
    fundamentals: { pe: 148.0, pb: 44.5, roe: 28.9, roce: 34.2, debtToEquity: 0.24, operatingMargin: 4.1, revenueGrowthYoY: 88.4, profitGrowthYoY: 74.2, promoterHolding: 33.2, promoterPledge: 0, dividendYield: 0.03, publishedDate: '2026-10-24', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'KPITTECH',
    companyName: 'KPIT Technologies Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'Automotive Embedded Software',
    marketCapCr: 39800,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1450,
    seed: 137,
    profileBias: 'reversal',
    fundamentals: { pe: 53.2, pb: 16.4, roe: 32.1, roce: 39.4, debtToEquity: 0.12, operatingMargin: 20.8, revenueGrowthYoY: 22.1, profitGrowthYoY: 36.4, promoterHolding: 39.5, promoterPledge: 0, dividendYield: 0.46, publishedDate: '2026-10-23', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'LUPIN',
    companyName: 'Lupin Ltd.',
    exchange: 'NSE',
    sector: 'Pharma',
    industry: 'Pharmaceuticals',
    marketCapCr: 98000,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 2145,
    seed: 138,
    profileBias: 'pullback',
    fundamentals: { pe: 37.4, pb: 6.4, roe: 17.8, roce: 20.1, debtToEquity: 0.19, operatingMargin: 22.8, revenueGrowthYoY: 14.1, profitGrowthYoY: 48.2, promoterHolding: 47.0, promoterPledge: 0, dividendYield: 0.37, publishedDate: '2026-11-07', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'POLYCAB',
    companyName: 'Polycab India Ltd.',
    exchange: 'NSE',
    sector: 'Infrastructure',
    industry: 'Cables, Wires & FMEG',
    marketCapCr: 109000,
    indexes: ALL_N200,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 7240,
    seed: 139,
    profileBias: 'squeeze',
    fundamentals: { pe: 56.2, pb: 12.1, roe: 22.4, roce: 29.8, debtToEquity: 0.02, operatingMargin: 13.6, revenueGrowthYoY: 24.8, profitGrowthYoY: 18.6, promoterHolding: 63.1, promoterPledge: 0, dividendYield: 0.41, publishedDate: '2026-10-17', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'CDSL',
    companyName: 'Central Depository Services (India) Ltd.',
    exchange: 'NSE',
    sector: 'Financial Services',
    industry: 'Capital Market Infrastructure',
    marketCapCr: 37200,
    indexes: ALL_N500,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 1780,
    seed: 140,
    profileBias: 'breakout',
    fundamentals: { pe: 66.8, pb: 23.4, roe: 34.5, roce: 44.2, debtToEquity: 0.0, operatingMargin: 61.2, revenueGrowthYoY: 42.6, profitGrowthYoY: 49.4, promoterHolding: 15.0, promoterPledge: 0, dividendYield: 0.62, publishedDate: '2026-10-26', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'SUZLON',
    companyName: 'Suzlon Energy Ltd.',
    exchange: 'NSE',
    sector: 'Energy',
    industry: 'Renewable Wind Energy',
    marketCapCr: 88500,
    indexes: ALL_N500,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 65.4,
    seed: 141,
    profileBias: 'reversal',
    fundamentals: { pe: 78.4, pb: 20.6, roe: 24.8, roce: 27.6, debtToEquity: 0.06, operatingMargin: 15.8, revenueGrowthYoY: 48.2, profitGrowthYoY: 96.0, promoterHolding: 13.3, promoterPledge: 0, dividendYield: 0, publishedDate: '2026-10-28', sourceLabel: 'Demo Snapshot' },
  },
  {
    symbol: 'TATAELXSI',
    companyName: 'Tata Elxsi Ltd.',
    exchange: 'NSE',
    sector: 'IT',
    industry: 'Design & Embedded Tech Services',
    marketCapCr: 43400,
    indexes: ALL_N500,
    dataSource: 'Demo NSE Dataset',
    updatedAtUtc: DEMO_UPDATED_UTC,
    basePrice: 6970,
    seed: 142,
    profileBias: 'downtrend',
    fundamentals: { pe: 54.2, pb: 17.1, roe: 33.4, roce: 43.2, debtToEquity: 0.08, operatingMargin: 27.9, revenueGrowthYoY: 6.1, profitGrowthYoY: 4.8, promoterHolding: 43.9, promoterPledge: 0, dividendYield: 1.0, publishedDate: '2026-10-10', sourceLabel: 'Demo Snapshot' },
  },
];

// Deterministic PRNG (Mulberry32) so sample data is 100% reproducible
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundPrice(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Generates 260 completed NSE daily OHLCV candles ending on 2026-12-08 (UTC 10:00 = 15:30 IST)
 * shaped realistically according to each stock's demonstration profile so users see genuine
 * breakouts, pullbacks, squeezes, reversals, and downtrends on first launch.
 */
export function generateDemoDailyCandles(instrument: Instrument): OHLCVCandle[] {
  const rand = mulberry32(instrument.seed * 7919 + 17);
  const count = 260;
  const candles: OHLCVCandle[] = [];

  // Build list of 260 weekday timestamps ending 2026-12-08 10:00 UTC
  const timestamps: number[] = [];
  const cursor = new Date(Date.UTC(2026, 11, 8, 10, 0, 0));
  while (timestamps.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      timestamps.push(Math.floor(cursor.getTime() / 1000));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  timestamps.reverse();

  const bias = instrument.profileBias ?? 'steady';
  let price = instrument.basePrice * (bias === 'downtrend' ? 1.18 : bias === 'breakout' ? 0.78 : 0.88);
  const avgVol = Math.round(
    (instrument.marketCapCr > 400000 ? 6_500_000 : instrument.marketCapCr > 150000 ? 2_400_000 : 1_100_000) *
      (0.8 + rand() * 0.6)
  );

  let resistanceCap = 0;

  for (let i = 0; i < count; i++) {
    const progress = i / count;
    const noise = (rand() - 0.5) * 0.024;
    let drift = 0.0004;
    let volMult = 0.75 + rand() * 0.65;

    if (bias === 'breakout') {
      if (i < 200) {
        drift = 0.0012;
      } else if (i < 252) {
        // Tight consolidation just below resistance
        if (i === 200) resistanceCap = price * 1.02;
        drift = ((resistanceCap * 0.985 - price) / price) * 0.25;
        volMult = 0.65 + rand() * 0.35;
      } else {
        // High-volume breakout in the final 8 sessions
        drift = 0.0085 + (i >= 256 ? 0.004 : 0);
        volMult = i >= 257 ? 1.85 + rand() * 0.7 : 1.35 + rand() * 0.5;
      }
    } else if (bias === 'pullback') {
      if (i < 238) {
        drift = 0.0011;
      } else if (i < 255) {
        // Controlled pullback toward EMA 20/50
        drift = -0.0042;
        volMult = 0.7 + rand() * 0.3;
      } else {
        // Bounce off support/EMA with rising volume
        drift = 0.0068;
        volMult = 1.45 + rand() * 0.55;
      }
    } else if (bias === 'reversal') {
      if (i < 215) {
        drift = -0.0011;
      } else if (i < 245) {
        // Double-bottom base formation
        const wave = Math.sin(((i - 215) / 30) * Math.PI * 2) * 0.006;
        drift = wave;
        volMult = 0.9 + rand() * 0.4;
      } else {
        // Oversold recovery / reversal ignition
        drift = 0.0055;
        volMult = i >= 256 ? 1.7 + rand() * 0.6 : 1.15 + rand() * 0.4;
      }
    } else if (bias === 'squeeze') {
      if (i < 225) {
        drift = 0.0007;
      } else {
        // Ultra-tight volatility contraction (Bollinger Squeeze)
        drift = (rand() - 0.48) * 0.004;
        volMult = 0.6 + rand() * 0.35;
      }
    } else if (bias === 'downtrend') {
      drift = i > 200 ? -0.0022 : -0.0003;
      volMult = i >= 255 ? 1.35 + rand() * 0.5 : 0.85 + rand() * 0.5;
    }

    const effectiveNoise = bias === 'squeeze' && i >= 225 ? noise * 0.32 : noise;
    const open = roundPrice(price * (1 + (rand() - 0.5) * 0.006));
    const close = roundPrice(Math.max(10, open * (1 + drift + effectiveNoise)));
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickScale = bias === 'squeeze' && i >= 225 ? 0.003 : 0.011;
    const high = roundPrice(bodyMax * (1 + rand() * wickScale));
    const low = roundPrice(Math.max(5, bodyMin * (1 - rand() * wickScale)));
    const volume = Math.max(10000, Math.round(avgVol * volMult * (1 + Math.abs(progress - 0.5) * 0.1)));

    candles.push({
      time: timestamps[i],
      open,
      high,
      low,
      close,
      volume,
    });
    price = close;
  }

  return candles;
}

export function buildTimeframeCandles(
  dailyCandles: OHLCVCandle[],
  timeframe: Timeframe,
  seed: number
): OHLCVCandle[] {
  if (timeframe === '1D' || dailyCandles.length === 0) return dailyCandles;

  if (timeframe === '1W') {
    const weekly: OHLCVCandle[] = [];
    for (let i = 0; i < dailyCandles.length; i += 5) {
      const slice = dailyCandles.slice(i, i + 5);
      if (slice.length === 0) continue;
      weekly.push({
        time: slice[slice.length - 1].time,
        open: slice[0].open,
        high: Math.max(...slice.map((c) => c.high)),
        low: Math.min(...slice.map((c) => c.low)),
        close: slice[slice.length - 1].close,
        volume: slice.reduce((acc, c) => acc + c.volume, 0),
      });
    }
    return weekly;
  }

  // Synthesize intraday 1H (last 35 sessions * 6 bars), 15m (last 10 sessions * 24 bars), or 5m (last 5 sessions * 75 bars)
  const rand = mulberry32(
    seed * 3571 + (timeframe === '1H' ? 60 : timeframe === '15m' ? 15 : 5)
  );
  const barsPerDay = timeframe === '1H' ? 6 : timeframe === '15m' ? 24 : 75;
  const daysToUse = timeframe === '1H' ? 35 : timeframe === '15m' ? 10 : 5;
  const stepSec = timeframe === '1H' ? 3600 : timeframe === '15m' ? 900 : 300;
  const recentDays = dailyCandles.slice(-daysToUse);
  const result: OHLCVCandle[] = [];

  for (const day of recentDays) {
    // Anchor intraday bars to 09:15 IST (03:45 UTC) of the daily candle's IST calendar date
    const istDate = new Date((day.time + 19_800) * 1000);
    const sessionStartUtc = Math.floor(
      Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate(), 3, 45, 0) / 1000
    );
    let cur = day.open;
    const totalMove = day.close - day.open;
    for (let b = 0; b < barsPerDay; b++) {
      const isLast = b === barsPerDay - 1;
      const frac = (b + 1) / barsPerDay;
      const target = day.open + totalMove * frac;
      const jitter = (rand() - 0.5) * (day.high - day.low) * 0.28;
      const open = roundPrice(cur);
      const rawClose = isLast ? day.close : target + jitter;
      const close = roundPrice(Math.min(day.high, Math.max(day.low, rawClose)));
      const hi = roundPrice(Math.min(day.high, Math.max(open, close) + rand() * (day.high - day.low) * 0.14));
      const lo = roundPrice(Math.max(day.low, Math.min(open, close) - rand() * (day.high - day.low) * 0.14));
      const vol = Math.max(1000, Math.round((day.volume / barsPerDay) * (0.65 + rand() * 0.75)));
      result.push({
        time: sessionStartUtc + b * stepSec,
        open,
        high: hi,
        low: lo,
        close,
        volume: vol,
      });
      cur = close;
    }
  }

  return result;
}

export const DEMO_BENCHMARK_INDICES: BenchmarkIndex[] = [
  { code: 'NIFTY 50', name: 'NSE Nifty 50', exchange: 'NSE', value: 24685.4, change: 142.85, changePct: 0.58, advances: 34, declines: 16, isLive: false },
  { code: 'BSE SENSEX', name: 'BSE Sensex 30', exchange: 'BSE', value: 81420.5, change: 465.2, changePct: 0.57, advances: 21, declines: 9, isLive: false },
  { code: 'NIFTY BANK', name: 'NSE Nifty Bank', exchange: 'NSE', value: 53412.2, change: 384.6, changePct: 0.73, advances: 9, declines: 3, isLive: false },
  { code: 'NIFTY IT', name: 'NSE Nifty IT', exchange: 'NSE', value: 44128.75, change: 512.4, changePct: 1.17, advances: 8, declines: 2, isLive: false },
  { code: 'NIFTY 500', name: 'NSE Nifty 500', exchange: 'NSE', value: 23142.9, change: 118.25, changePct: 0.51, advances: 318, declines: 182, isLive: false },
];
