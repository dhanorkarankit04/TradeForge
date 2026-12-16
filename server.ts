import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  fetchAllNiftyConstituents,
  fetchLiveBatchDaily,
  fetchLiveChart,
  fetchLiveIndexChart,
  fetchLiveIndices,
  fetchLiveMonthlyHistory,
  fetchLiveNiftyConstituents,
  fetchLiveTicksFast,
  normalizeExchange,
  normalizeSymbol,
  normalizeTimeframe,
  TrackedNiftyIndexCode,
} from './server/marketData.ts';
import {
  generateAllDocsPackPdf,
  generateSingleDocPdf,
  getDocEntryById,
  listDocSummaries,
  readDocMarkdown,
} from './server/docsPdf.ts';
import {
  generateResearchDigestPdf,
  sanitizeResearchDigestInput,
} from './server/researchReportPdf.ts';
import {
  activateLicenseKey,
  claimOwnerAuthority,
  evaluateLicenseStatus,
  getMachineId,
  getOwnerStudioInfo,
  issueSignedLicenseKey,
  LICENSE_CONTACT_EMAIL,
  lockPublicKeyIntoRepo,
  loginOwnerAuthority,
  revokeOwnerSessionToken,
  verifyOwnerSessionToken,
  verifySignedLicenseKey,
} from './server/licenseManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      liveMarketFeed: 'NSE / BSE',
      timestampUtc: new Date().toISOString(),
    });
  });

  // === TradeForge 7-Day Machine-Bound Trial & License Endpoints ===
  const activationAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/license/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = evaluateLicenseStatus();
    res.json(status);
  });

  app.post('/api/license/activate', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket.remoteAddress || 'local';
    const now = Date.now();
    const bucket = activationAttemptsByIp.get(ip);
    if (bucket && now < bucket.resetAt && bucket.count >= 10) {
      res.status(429).json({
        error: `Too many activation attempts. Please wait 5 minutes or contact ${LICENSE_CONTACT_EMAIL}.`,
      });
      return;
    }

    const nextCount = bucket && now < bucket.resetAt ? bucket.count + 1 : 1;
    activationAttemptsByIp.set(ip, {
      count: nextCount,
      resetAt: bucket && now < bucket.resetAt ? bucket.resetAt : now + 5 * 60 * 1000,
    });

    const rawKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    if (!rawKey.trim()) {
      res.status(400).json({ error: 'Please paste a valid TradeForge license key.' });
      return;
    }

    const result = activateLicenseKey(rawKey);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    activationAttemptsByIp.delete(ip);
    res.json({ activated: true, status: result.status });
  });

  // === Owner License Studio Endpoints (Zero-Terminal Key Generation & GitHub Public-Key Lock) ===
  const ownerAuthAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

  const checkOwnerRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const bucket = ownerAuthAttemptsByIp.get(ip);
    if (bucket && now < bucket.resetAt && bucket.count >= 8) {
      return false;
    }
    ownerAuthAttemptsByIp.set(ip, {
      count: bucket && now < bucket.resetAt ? bucket.count + 1 : 1,
      resetAt: bucket && now < bucket.resetAt ? bucket.resetAt : now + 5 * 60 * 1000,
    });
    return true;
  };

  app.post('/api/license/owner/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket.remoteAddress || 'local';
    if (!checkOwnerRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait 5 minutes.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = claimOwnerAuthority(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    ownerAuthAttemptsByIp.delete(ip);
    res.json({
      token: result.token,
      status: result.status,
      studio: getOwnerStudioInfo(),
    });
  });

  app.post('/api/license/owner/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket.remoteAddress || 'local';
    if (!checkOwnerRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 5 minutes.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = loginOwnerAuthority(password);
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    ownerAuthAttemptsByIp.delete(ip);
    res.json({
      token: result.token,
      status: result.status,
      studio: getOwnerStudioInfo(),
    });
  });

  app.post('/api/license/owner/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    revokeOwnerSessionToken(req.headers.authorization);
    res.json({ ok: true });
  });

  app.get('/api/license/owner/info', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyOwnerSessionToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Owner session required.' });
      return;
    }
    res.json({
      status: evaluateLicenseStatus(),
      studio: getOwnerStudioInfo(),
    });
  });

  app.post('/api/license/owner/issue', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!verifyOwnerSessionToken(req.headers.authorization)) {
        res.status(401).json({ error: 'Owner session expired. Please sign in again.' });
        return;
      }
      const machineId = typeof req.body?.machineId === 'string' ? req.body.machineId : '*';
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const plan = typeof req.body?.plan === 'string' ? req.body.plan : 'PRO';
      const customExpiresAt =
        typeof req.body?.customExpiresAt === 'string' ? req.body.customExpiresAt : undefined;
      const rawDuration = req.body?.durationDays;
      const durationDays: number | 'lifetime' | undefined =
        rawDuration === 'lifetime'
          ? 'lifetime'
          : rawDuration !== undefined && rawDuration !== ''
            ? Number(rawDuration)
            : undefined;

      const result = issueSignedLicenseKey({
        machineId,
        email,
        plan,
        durationDays,
        customExpiresAt,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        licenseKey: result.licenseKey,
        record: result.record,
        studio: getOwnerStudioInfo(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error while signing key.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/license/owner/verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!verifyOwnerSessionToken(req.headers.authorization)) {
        res.status(401).json({ error: 'Owner session expired. Please sign in again.' });
        return;
      }
      const rawKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
      if (!rawKey.trim()) {
        res.status(400).json({ error: 'Paste a license key to inspect and verify.' });
        return;
      }
      const machineCheck =
        typeof req.body?.machineId === 'string' && req.body.machineId.trim()
          ? req.body.machineId.trim()
          : getMachineId();
      const check = verifySignedLicenseKey(rawKey, machineCheck);
      if (!check.valid) {
        res.json({ valid: false, error: check.error });
        return;
      }
      res.json({ valid: true, payload: check.payload });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error while verifying key.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/license/owner/lock-public-key', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!verifyOwnerSessionToken(req.headers.authorization)) {
        res.status(401).json({ error: 'Owner session expired. Please sign in again.' });
        return;
      }
      const result = lockPublicKeyIntoRepo();
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        locked: true,
        publicKeyB64: result.publicKeyB64,
        status: evaluateLicenseStatus(),
        studio: getOwnerStudioInfo(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error while locking public key.';
      res.status(500).json({ error: msg });
    }
  });

  // Enforce license verification, expiry, and plan-based feature entitlements across all /api routes
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/license')) {
      next();
      return;
    }
    const status = evaluateLicenseStatus();
    if (!status.allowed) {
      res.status(402).json({
        code: 'LICENSE_EXPIRED',
        status: status.status,
        plan: status.plan,
        machineId: status.machineId,
        contactEmail: status.contactEmail,
        error: status.message,
      });
      return;
    }

    // Plan-based backend feature gating
    if (req.path.startsWith('/ai/') && !status.features.aiResearch) {
      res.status(403).json({
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredPlan: 'PRO',
        currentPlan: status.plan,
        contactEmail: status.contactEmail,
        error: `AI Research Assistant requires a PRO license (current plan: ${status.plan}).`,
      });
      return;
    }

    if ((req.path === '/reports/research-pdf' || req.path.endsWith('/pdf')) && !status.features.pdfReports) {
      res.status(403).json({
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredPlan: 'PRO',
        currentPlan: status.plan,
        contactEmail: status.contactEmail,
        error: `PDF Report Exports require a PRO license (current plan: ${status.plan}).`,
      });
      return;
    }

    if (
      req.path === '/market/chart' &&
      req.query.timeframe === '5m' &&
      !status.features.intraday5m
    ) {
      res.status(403).json({
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredPlan: 'PRO',
        currentPlan: status.plan,
        contactEmail: status.contactEmail,
        error: `5-minute intraday charting requires a PRO license (current plan: ${status.plan}).`,
      });
      return;
    }

    next();
  });

  app.get('/api/market/indices', async (req, res) => {
    try {
      const bypassCache = req.query.refresh === '1';
      const indices = await fetchLiveIndices(bypassCache);
      if (indices.length === 0) {
        res.status(502).json({ error: 'Unable to fetch live NSE/BSE benchmark indices right now.' });
        return;
      }
      res.json({
        indices,
        fetchedAtUtc: new Date().toISOString(),
      });
    } catch {
      res.status(502).json({ error: 'Failed to retrieve live NSE/BSE index quotes.' });
    }
  });

  app.get('/api/market/index-chart', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const timeframe = normalizeTimeframe(req.query.timeframe);
    const bypassCache = req.query.refresh === '1';
    const rangeParam = typeof req.query.range === 'string' ? req.query.range : undefined;

    try {
      const result = await fetchLiveIndexChart(code, timeframe, bypassCache, rangeParam);
      if (!result) {
        res.status(400).json({
          error:
            'Unsupported benchmark index code. Supported: NIFTY 50, BSE SENSEX, NIFTY BANK, NIFTY IT, NIFTY 500.',
        });
        return;
      }
      res.json(result);
    } catch {
      res.status(502).json({ error: 'Failed to load live NSE/BSE benchmark index chart.' });
    }
  });

  app.get('/api/market/index-constituents', async (req, res) => {
    const rawIndex = typeof req.query.index === 'string' ? req.query.index.trim().toUpperCase() : 'ALL';
    const bypassCache = req.query.refresh === '1';
    const validIds: TrackedNiftyIndexCode[] = ['NIFTY_50', 'NIFTY_100', 'NIFTY_200', 'NIFTY_500'];

    try {
      if (rawIndex !== 'ALL') {
        if (!validIds.includes(rawIndex as TrackedNiftyIndexCode)) {
          res.status(400).json({
            error: 'Unsupported index. Use NIFTY_50, NIFTY_100, NIFTY_200, NIFTY_500, or ALL.',
          });
          return;
        }
        const single = await fetchLiveNiftyConstituents(
          rawIndex as TrackedNiftyIndexCode,
          bypassCache
        );
        if (!single) {
          res.status(502).json({
            error: `Unable to fetch live NSE constituent CSV for ${rawIndex} right now.`,
          });
          return;
        }
        res.json({
          fetchedAtUtc: single.fetchedAtUtc,
          indices: { [single.indexId]: single },
          failedIndices: [],
        });
        return;
      }

      const payload = await fetchAllNiftyConstituents(bypassCache);
      if (Object.keys(payload.indices).length === 0) {
        res.status(502).json({
          error: 'Unable to reach official NSE Indices constituent CSV feed right now.',
        });
        return;
      }
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Failed to fetch live NSE index constituent lists.' });
    }
  });

  app.get('/api/market/chart', async (req, res) => {
    const symbol = normalizeSymbol(req.query.symbol);
    if (!symbol) {
      res.status(400).json({ error: 'Valid NSE/BSE stock symbol is required (e.g. RELIANCE, TCS, M&M).' });
      return;
    }

    const exchange = normalizeExchange(req.query.exchange);
    const timeframe = normalizeTimeframe(req.query.timeframe);
    const bypassCache = req.query.refresh === '1';
    const rangeParam = typeof req.query.range === 'string' ? req.query.range : undefined;

    try {
      const chart = await fetchLiveChart(symbol, exchange, timeframe, bypassCache, rangeParam);
      if (!chart) {
        res.status(404).json({
          error: `No live ${exchange} market data found for symbol "${symbol}".`,
        });
        return;
      }
      res.json(chart);
    } catch {
      res.status(502).json({ error: 'Failed to load live NSE/BSE candles.' });
    }
  });

  app.get('/api/market/monthly', async (req, res) => {
    const rawSymbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim() : '';
    if (!rawSymbol) {
      res.status(400).json({
        error: 'A valid NSE/BSE stock symbol or benchmark index (e.g. NIFTY 50, BSE SENSEX, RELIANCE) is required.',
      });
      return;
    }

    const exchange = normalizeExchange(req.query.exchange);
    const bypassCache = req.query.refresh === '1';

    try {
      const history = await fetchLiveMonthlyHistory(rawSymbol, exchange, bypassCache);
      if (!history) {
        res.status(404).json({
          error: `No monthly historical data found for "${rawSymbol}" on ${exchange}.`,
        });
        return;
      }
      res.json(history);
    } catch {
      res.status(502).json({ error: 'Failed to load live monthly seasonality history.' });
    }
  });

  app.post('/api/market/batch', async (req, res) => {
    const rawSymbols = req.body?.symbols;
    if (!Array.isArray(rawSymbols) || rawSymbols.length === 0) {
      res.status(400).json({ error: 'A non-empty symbols array is required.' });
      return;
    }
    if (rawSymbols.length > 50) {
      res.status(400).json({ error: 'Batch request supports up to 50 symbols per call.' });
      return;
    }

    const exchange = normalizeExchange(req.body?.exchange);
    const bypassCache = Boolean(req.body?.refresh);

    try {
      const batch = await fetchLiveBatchDaily(rawSymbols, exchange, bypassCache);
      res.json(batch);
    } catch {
      res.status(502).json({ error: 'Failed to sync live NSE/BSE batch quotes.' });
    }
  });

  app.post('/api/market/ticks', async (req, res) => {
    const rawSymbols = req.body?.symbols;
    if (!Array.isArray(rawSymbols) || rawSymbols.length === 0) {
      res.status(400).json({ error: 'A non-empty symbols array is required.' });
      return;
    }
    if (rawSymbols.length > 50) {
      res.status(400).json({ error: 'Tick request supports up to 50 symbols per call.' });
      return;
    }
    const exchange = normalizeExchange(req.body?.exchange);
    try {
      res.setHeader('Cache-Control', 'no-store');
      const snapshot = await fetchLiveTicksFast(rawSymbols, exchange);
      res.json(snapshot);
    } catch {
      res.status(502).json({ error: 'Failed to fetch live NSE/BSE ticks.' });
    }
  });

  // Real-time Server-Sent Events (SSE) stream pushing zero-delay NSE/BSE ticks continuously
  app.get('/api/market/stream', (req, res) => {
    const exchange = normalizeExchange(req.query.exchange);
    const rawSymbolsStr = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const requestedSymbols = rawSymbolsStr
      .split(',')
      .map((s) => normalizeSymbol(s))
      .filter((s): s is string => Boolean(s))
      .slice(0, 50);

    if (requestedSymbols.length === 0) {
      res.status(400).json({ error: 'At least one valid symbol is required for live streaming.' });
      return;
    }

    const rawInterval = Number(req.query.interval);
    const intervalSec =
      rawInterval === 3 || rawInterval === 5 || rawInterval === 10 || rawInterval === 30
        ? rawInterval
        : 3;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const sendEvent = (event: string, data: unknown) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const scheduleNext = () => {
      if (closed) return;
      timer = setTimeout(() => {
        void pushTick();
      }, intervalSec * 1000);
    };

    const pushTick = async () => {
      if (closed || inFlight) return;
      inFlight = true;
      try {
        const snapshot = await fetchLiveTicksFast(requestedSymbols, exchange);
        sendEvent('tick', snapshot);
      } catch {
        sendEvent('feed_error', { message: `Transient ${exchange} tick error` });
      } finally {
        inFlight = false;
        scheduleNext();
      }
    };

    sendEvent('connected', {
      exchange,
      symbolCount: requestedSymbols.length,
      intervalSec,
      connectedAtUtc: new Date().toISOString(),
    });

    // Push first live tick immediately without waiting for the interval
    void pushTick();

    req.on('close', () => {
      closed = true;
      if (timer) clearTimeout(timer);
      res.end();
    });
  });

  app.post('/api/ai/explain-stock', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Optional AI Research Assistant is not configured with a Gemini API key in Settings > Secrets. All deterministic technical analysis continues working normally.',
      });
      return;
    }

    const { stockSummary, userQuestion } = req.body ?? {};
    if (!stockSummary || typeof stockSummary !== 'object') {
      res.status(400).json({ error: 'Valid deterministic stockSummary payload is required.' });
      return;
    }

    const safeQuestion =
      typeof userQuestion === 'string' && userQuestion.trim().length > 0
        ? userQuestion.trim().slice(0, 600)
        : 'Provide a structured technical and risk research brief based strictly on the computed indicators and patterns.';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `User Research Question: ${safeQuestion}`,
          `Deterministic TradeForge Analysis Snapshot (JSON):\n${JSON.stringify(stockSummary, null, 2)}`,
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are TradeForge AI Research Assistant for Indian equities (NSE). ' +
            'Strictly use ONLY the deterministic numbers provided in the JSON snapshot. ' +
            'Never invent prices, financial ratios, news events, or profit probabilities. ' +
            'Never give guaranteed buy/sell advice or claim a setup is profitable. ' +
            'Keep the response concise (under 240 words), structured into: 1) Technical Alignment, 2) Conflicting Signals & Risks, 3) Key Price Levels to Monitor, and 4) Research Questions to Verify before any manual execution on Groww.',
        },
      });

      res.json({
        explanation: response.text ?? '',
        model: 'gemini-4-hydrogen',
        generatedAtUtc: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error';
      res.status(502).json({
        error: `AI analysis request failed: ${message}`,
      });
    }
  });

  app.post('/api/ai/draft-strategy', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Optional AI Strategy Drafter requires GEMINI_API_KEY in Settings > Secrets. You can still build and save strategies directly in the visual builder.',
      });
      return;
    }

    const { description } = req.body ?? {};
    if (typeof description !== 'string' || description.trim().length < 6) {
      res.status(400).json({ error: 'Please enter a strategy description of at least 6 characters.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Convert this Indian equity screening idea into a validated TradeForge strategy JSON draft:\n"${description.trim().slice(0, 1000)}"`,
        config: {
          systemInstruction:
            'You convert natural-language Indian stock research ideas into strict TradeForge strategy JSON drafts. ' +
            'Use only supported universes (NIFTY_50, NIFTY_100, NIFTY_200, NIFTY_500), timeframes (15m, 1H, 1D, 1W), ' +
            'operators (greater_than, less_than, between, crosses_above, crosses_below), ' +
            'indicator names (EMA, SMA, RSI, RVOL, ADX, MACD_HIST, BB_WIDTH, PRICE_52W_HIGH_PCT, SUPERTREND_DIR, PE, ROE, ROCE, DEBT_TO_EQUITY), ' +
            'stop_loss methods (swing_low, atr, fixed_pct, support, supertrend), and target methods (risk_reward, resistance, atr_multiple). ' +
            'Never promise profitability. Return a clean, sensible draft for user review.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
              description: { type: Type.STRING },
              universe: { type: Type.STRING },
              timeframe: { type: Type.STRING },
              logic: { type: Type.STRING },
              rules: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    leftType: { type: Type.STRING, description: 'price or indicator' },
                    leftField: { type: Type.STRING, description: 'close, open, high, low, volume or indicator name' },
                    leftPeriod: { type: Type.NUMBER },
                    operator: { type: Type.STRING },
                    rightType: { type: Type.STRING, description: 'number, indicator, or range' },
                    rightField: { type: Type.STRING },
                    rightPeriod: { type: Type.NUMBER },
                    rightValue: { type: Type.NUMBER },
                    rightMin: { type: Type.NUMBER },
                    rightMax: { type: Type.NUMBER },
                  },
                  required: ['leftType', 'leftField', 'operator', 'rightType'],
                },
              },
              stopLossMethod: { type: Type.STRING },
              stopLossValue: { type: Type.NUMBER },
              targetMethod: { type: Type.STRING },
              targetRatio: { type: Type.NUMBER },
              rationale: { type: Type.STRING },
            },
            required: ['name', 'description', 'universe', 'timeframe', 'logic', 'rules'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json({
        draft: parsed,
        model: 'gemini-4-hydrogen',
        generatedAtUtc: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to draft strategy JSON';
      res.status(502).json({
        error: `AI strategy drafting failed: ${message}`,
      });
    }
  });

  // === TradeForge Documentation & PDF Export Endpoints ===
  app.get('/api/docs', async (_req, res) => {
    try {
      const documents = await listDocSummaries(__dirname);
      res.json({
        documents,
        totalCount: documents.length,
        generatedAtUtc: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load TradeForge documentation catalog.' });
    }
  });

  app.get('/api/docs/all/pdf', async (_req, res) => {
    try {
      const pdfBuffer = await generateAllDocsPackPdf(__dirname);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="TradeForge-Complete-Documentation-Pack.pdf"'
      );
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate complete documentation PDF pack.' });
    }
  });

  app.get('/api/docs/:id', async (req, res) => {
    const entry = getDocEntryById(req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const content = await readDocMarkdown(__dirname, entry);
    if (content === null) {
      res.status(404).json({ error: 'Document source file unavailable.' });
      return;
    }
    res.json({
      id: entry.id,
      title: entry.title,
      subtitle: entry.subtitle,
      category: entry.category,
      pdfFilename: entry.pdfFilename,
      sourceLabel: entry.relativePath,
      content,
    });
  });

  app.get('/api/docs/:id/pdf', async (req, res) => {
    const entry = getDocEntryById(req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    try {
      const pdfBuffer = await generateSingleDocPdf(__dirname, entry);
      if (!pdfBuffer) {
        res.status(404).json({ error: 'Document source file unavailable.' });
        return;
      }
      const safeName = entry.pdfFilename.replace(/[^A-Za-z0-9._-]/g, '-');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: `Failed to generate PDF for ${entry.title}.` });
    }
  });

  app.post('/api/reports/research-pdf', async (req, res) => {
    const sanitized = sanitizeResearchDigestInput(req.body);
    if (!sanitized) {
      res.status(400).json({ error: 'Valid research digest snapshot payload is required.' });
      return;
    }
    try {
      const pdfBuffer = await generateResearchDigestPdf(sanitized);
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="TradeForge-Research-Digest-${dateStamp}.pdf"`
      );
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate daily research digest PDF.' });
    }
  });

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TradeForge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TradeForge server:', err);
  process.exit(1);
});
