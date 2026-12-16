import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { EMBEDDED_PUBLIC_KEY_B64 } from './licensePublicKey.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LICENSE_CONTACT_EMAIL =
  process.env.TRADEFORGE_CONTACT_EMAIL?.trim() || 'dhanorkarankit04@gmail.com';

const EXPECTED_APPLICATION = 'TradeForge';
const TRIAL_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes
const MACHINE_ID_SALT = 'TradeForge-NSE-Trial-v2';
const OWNER_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export type LicenseStatusCode =
  | 'owner'
  | 'licensed'
  | 'trial_active'
  | 'trial_expired'
  | 'tampered';

export type LicensePlanTier = 'FREE' | 'BASIC' | 'TRIAL' | 'PRO' | 'ENTERPRISE' | 'OWNER';

export interface LicenseFeatures {
  chartinkScreener: boolean;
  aiResearch: boolean;
  pdfReports: boolean;
  backtesting: boolean;
  intraday5m: boolean;
  liveStreaming: boolean;
  maxUniverseSize: number;
}

export interface PublicLicenseStatus {
  status: LicenseStatusCode;
  allowed: boolean;
  machineId: string;
  contactEmail: string;
  licenseId: string | null;
  plan: LicensePlanTier;
  planLabel: string;
  keyAlgorithm: 'RSA-2048' | 'Ed25519' | 'none';
  features: LicenseFeatures;
  trialStartedAtUtc: string | null;
  expiresAtUtc: string | null;
  daysRemaining: number;
  hoursRemaining: number;
  licensedToEmail: string | null;
  message: string;
  ownerClaimed: boolean;
  canClaimOwner: boolean;
  publicKeyLockedInRepo: boolean;
}

export interface IssuedLicenseRecord {
  id: string;
  licenseId: string;
  machineId: string;
  email: string;
  plan: string;
  issuedAtUtc: string;
  expiresAtUtc: string | null;
  licenseKeyPreview: string;
}

interface StoredTrialVault {
  version: 2;
  machineId: string;
  firstRunAt: number;
  expiresAt: number;
  lastSeenAt: number;
  licenseKey?: string;
  licensedToEmail?: string;
  licensePlan?: string;
  licenseExpiresAt?: number | null;
  sig: string;
}

interface StoredOwnerAuthority {
  version: 1;
  ownerMachineId: string;
  passwordSaltHex: string;
  passwordHashHex: string;
  publicKeyB64: string;
  privateKeyB64: string;
  createdAtUtc: string;
  issuedKeys: IssuedLicenseRecord[];
}

interface NormalizedLicensePayload {
  application: string;
  licenseId: string | null;
  machineId: string;
  email: string | null;
  plan: LicensePlanTier;
  planLabel: string;
  role: 'owner' | 'user';
  issuedAt: number | null;
  expiresAt: number | null;
}

interface OwnerSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

let cachedMachineId: string | null = null;
let runtimePublicKeyB64: string = EMBEDDED_PUBLIC_KEY_B64.trim();
const ephemeralSessionKey = crypto.randomBytes(32);
const revokedOwnerTokens = new Set<string>();
const runtimeIssuedKeys: IssuedLicenseRecord[] = [];

// ---------------------------------------------------------------------------
// Plan Tier Normalization & Feature Entitlements
// ---------------------------------------------------------------------------

export function normalizePlanTier(rawPlan: unknown, role?: string): LicensePlanTier {
  if (role === 'owner') return 'OWNER';
  const upper = typeof rawPlan === 'string' ? rawPlan.trim().toUpperCase() : '';
  if (upper === 'OWNER' || upper.includes('OWNER')) return 'OWNER';
  if (upper === 'ENTERPRISE' || upper.includes('ENTERPRISE')) return 'ENTERPRISE';
  if (upper === 'PRO' || upper.includes('PRO') || upper.includes('LIFETIME')) return 'PRO';
  if (upper === 'BASIC' || upper === 'STARTER') return 'BASIC';
  if (upper === 'TRIAL' || upper.includes('TRIAL')) return 'TRIAL';
  return 'FREE';
}

export function getFeaturesForPlan(plan: LicensePlanTier, allowed: boolean): LicenseFeatures {
  if (!allowed) {
    return {
      chartinkScreener: false,
      aiResearch: false,
      pdfReports: false,
      backtesting: false,
      intraday5m: false,
      liveStreaming: false,
      maxUniverseSize: 0,
    };
  }

  switch (plan) {
    case 'OWNER':
    case 'ENTERPRISE':
    case 'PRO':
    case 'TRIAL':
      return {
        chartinkScreener: true,
        aiResearch: true,
        pdfReports: true,
        backtesting: true,
        intraday5m: true,
        liveStreaming: true,
        maxUniverseSize: 200,
      };
    case 'BASIC':
      return {
        chartinkScreener: true,
        aiResearch: false,
        pdfReports: false,
        backtesting: true,
        intraday5m: false,
        liveStreaming: true,
        maxUniverseSize: 50,
      };
    case 'FREE':
    default:
      return {
        chartinkScreener: false,
        aiResearch: false,
        pdfReports: false,
        backtesting: false,
        intraday5m: false,
        liveStreaming: true,
        maxUniverseSize: 25,
      };
  }
}

// ---------------------------------------------------------------------------
// Machine Fingerprinting & OS-Level Persistent Vault Paths (outside repo!)
// ---------------------------------------------------------------------------

export function getMachineId(): string {
  if (cachedMachineId) return cachedMachineId;
  const cpus = os.cpus();
  const cpuModel = cpus?.[0]?.model ?? 'generic-cpu';
  const rawIdentity = [
    MACHINE_ID_SALT,
    os.hostname(),
    os.platform(),
    os.arch(),
    os.homedir(),
    cpuModel,
  ].join('|');

  const digest = crypto.createHash('sha256').update(rawIdentity).digest('hex').toUpperCase();
  cachedMachineId = `TF-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
  return cachedMachineId;
}

function getOwnerAuthorityPath(): string {
  return path.join(os.homedir(), '.tradeforge', 'owner-authority.json');
}

function getTrialVaultPaths(machineId: string): [string, string] {
  const shortTag = crypto.createHash('sha256').update(machineId).digest('hex').slice(0, 12);
  const primaryPath = path.join(os.homedir(), '.tradeforge', 'license-vault.json');
  const mirrorPath = path.join(os.tmpdir(), `.tf-eval-${shortTag}.dat`);
  return [primaryPath, mirrorPath];
}

function ensurePrivateDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function timingSafeStrEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// Asymmetric Key Loading (Supports RSA-2048 PEM Base64 & Ed25519 PEM Base64)
// Private key stays strictly server-side — NEVER logged or returned via API.
// ---------------------------------------------------------------------------

function stripEnvPrefixAndQuotes(raw: string | undefined, expectedVarName?: string): string {
  if (!raw) return '';
  let val = raw.trim();
  if (expectedVarName) {
    const prefix = `${expectedVarName}=`;
    if (val.startsWith(prefix)) {
      val = val.slice(prefix.length).trim();
    }
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function sanitizeLicenseTokenInput(raw: string | undefined): string {
  const cleaned = stripEnvPrefixAndQuotes(raw, 'TRADEFORGE_LICENSE_KEY');
  // Remove accidental spaces/line breaks introduced when copying multi-line tokens
  return cleaned.replace(/\s+/g, '');
}

function decodePemFromBase64OrRaw(raw: string | undefined, expectedVarName?: string): string | null {
  const cleaned = stripEnvPrefixAndQuotes(raw, expectedVarName);
  if (!cleaned) return null;

  // Support raw PEM (including escaped \n sequences from .env files)
  const unescaped = cleaned.includes('\\n') ? cleaned.replace(/\\n/g, '\n') : cleaned;
  if (unescaped.includes('-----BEGIN ')) {
    return unescaped;
  }

  // Support Base64-encoded PEM (stripping stray whitespace/newlines before decoding)
  try {
    const compactB64 = cleaned.replace(/\s+/g, '');
    const decoded = Buffer.from(compactB64, 'base64').toString('utf8').trim();
    if (decoded.includes('-----BEGIN ')) {
      return decoded;
    }
  } catch {
    return null;
  }
  return null;
}

function readOwnerAuthority(): StoredOwnerAuthority | null {
  try {
    const filePath = getOwnerAuthorityPath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredOwnerAuthority;
    if (
      parsed.version !== 1 ||
      typeof parsed.publicKeyB64 !== 'string' ||
      typeof parsed.privateKeyB64 !== 'string' ||
      typeof parsed.passwordSaltHex !== 'string' ||
      typeof parsed.passwordHashHex !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeOwnerAuthority(authority: StoredOwnerAuthority): void {
  const filePath = getOwnerAuthorityPath();
  ensurePrivateDir(filePath);
  fs.writeFileSync(filePath, JSON.stringify(authority, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
}

function getActivePublicKeyB64(): string {
  return (
    process.env.TRADEFORGE_PUBLIC_KEY?.trim() ||
    runtimePublicKeyB64 ||
    readOwnerAuthority()?.publicKeyB64 ||
    ''
  );
}

function getActivePublicKeyObject(): crypto.KeyObject | null {
  const pem = decodePemFromBase64OrRaw(getActivePublicKeyB64(), 'TRADEFORGE_PUBLIC_KEY');
  if (!pem) return null;
  try {
    return crypto.createPublicKey(pem);
  } catch {
    return null;
  }
}

function getActivePrivateKeyObject(): crypto.KeyObject | null {
  const raw =
    process.env.TRADEFORGE_PRIVATE_KEY?.trim() ||
    readOwnerAuthority()?.privateKeyB64 ||
    '';
  const pem = decodePemFromBase64OrRaw(raw, 'TRADEFORGE_PRIVATE_KEY');
  if (!pem) return null;
  try {
    return crypto.createPrivateKey(pem);
  } catch {
    return null;
  }
}

function getActiveKeyAlgorithmLabel(pubKey: crypto.KeyObject | null): 'RSA-2048' | 'Ed25519' | 'none' {
  if (!pubKey) return 'none';
  if (pubKey.asymmetricKeyType === 'rsa') return 'RSA-2048';
  if (pubKey.asymmetricKeyType === 'ed25519') return 'Ed25519';
  return 'none';
}

function isOwnerPasswordConfigured(): boolean {
  return Boolean(process.env.TRADEFORGE_OWNER_PASSWORD?.trim()) || Boolean(readOwnerAuthority());
}

/**
 * Owner claim is available on first run when no owner password exists yet AND
 * either (a) no public key is embedded yet, OR (b) this server has the private signing key configured.
 * Client downloads that only contain a public key (no private key) can NEVER claim owner access.
 */
export function canClaimOwnerAccess(): boolean {
  if (isOwnerPasswordConfigured()) return false;
  const hasServerPrivateKey = Boolean(decodePemFromBase64OrRaw(process.env.TRADEFORGE_PRIVATE_KEY, 'TRADEFORGE_PRIVATE_KEY'));
  if (hasServerPrivateKey) return true;
  if (runtimePublicKeyB64.length > 0 || Boolean(process.env.TRADEFORGE_PUBLIC_KEY?.trim())) {
    return false;
  }
  return true;
}

function getOwnerSessionSigningKey(): Buffer {
  const envPass = process.env.TRADEFORGE_OWNER_PASSWORD?.trim() || '';
  const envPriv = process.env.TRADEFORGE_PRIVATE_KEY?.trim() || '';
  const auth = readOwnerAuthority();
  const material = `${envPass}|${envPriv.slice(0, 64)}|${auth?.passwordHashHex ?? ''}`;
  if (material.replace(/\|/g, '').length === 0) {
    return ephemeralSessionKey;
  }
  return crypto
    .createHash('sha256')
    .update(`tf-owner-sess-v1|${material}`)
    .digest();
}

function createOwnerSessionToken(): string {
  const exp = Date.now() + OWNER_SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('base64url');
  const body = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getOwnerSessionSigningKey())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyOwnerSessionToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token || revokedOwnerTokens.has(token)) return false;

  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, providedSig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !nonce) return false;

  const expectedSig = crypto
    .createHmac('sha256', getOwnerSessionSigningKey())
    .update(`${expStr}.${nonce}`)
    .digest('base64url');
  return timingSafeStrEqual(providedSig, expectedSig);
}

export function revokeOwnerSessionToken(authHeader: string | undefined): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice(7).trim();
  if (token) {
    revokedOwnerTokens.add(token);
    if (revokedOwnerTokens.size > 200) {
      revokedOwnerTokens.clear();
    }
  }
}

// ---------------------------------------------------------------------------
// License Key Signing & Verification (RSA-2048 SHA-256 + Ed25519 Compatible)
// Supports:
//   1. Standard RSA-2048 format: <base64url(JSON)>.<base64url(RSA-SHA256 sig)>
//   2. Prefixed TF2 format:      TF2.<base64url(JSON)>.<base64url(sig)>
// ---------------------------------------------------------------------------

function parseExpiryTimestamp(rawExpiry: unknown): { valid: boolean; expiresAtMs: number | null } {
  if (rawExpiry === null || rawExpiry === undefined || rawExpiry === '') {
    return { valid: true, expiresAtMs: null };
  }
  if (typeof rawExpiry === 'number') {
    if (!Number.isFinite(rawExpiry) || rawExpiry <= 0) {
      return { valid: false, expiresAtMs: null };
    }
    return { valid: true, expiresAtMs: rawExpiry };
  }
  if (typeof rawExpiry === 'string') {
    const ms = Date.parse(rawExpiry.trim());
    if (!Number.isFinite(ms)) {
      return { valid: false, expiresAtMs: null };
    }
    return { valid: true, expiresAtMs: ms };
  }
  return { valid: false, expiresAtMs: null };
}

function decodeSignatureBuffer(sigStr: string): Buffer | null {
  try {
    // Support both base64url (no padding, -/_) and standard base64
    const normalized = sigStr.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const buf = Buffer.from(normalized + '='.repeat(padLen), 'base64');
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

function signLicenseWithActivePrivateKey(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject
): string {
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson, 'utf8').toString('base64url');

  if (privateKey.asymmetricKeyType === 'rsa' || privateKey.asymmetricKeyType === 'rsa-pss') {
    // Standard TradeForge RSA-2048 SHA-256 format: <payloadB64Url>.<rsaSha256SigB64Url>
    const sigBuf = crypto.sign('sha256', Buffer.from(payloadB64, 'utf8'), privateKey);
    return `${payloadB64}.${sigBuf.toString('base64url')}`;
  }

  if (privateKey.asymmetricKeyType === 'ed25519') {
    // Ed25519 format: TF2.<payloadB64Url>.<ed25519SigB64Url>
    const sigBuf = crypto.sign(null, Buffer.from(`TF2.${payloadB64}`, 'utf8'), privateKey);
    return `TF2.${payloadB64}.${sigBuf.toString('base64url')}`;
  }

  // Fallback for EC or other digest-based keys
  const sigBuf = crypto.sign('sha256', Buffer.from(payloadB64, 'utf8'), privateKey);
  return `${payloadB64}.${sigBuf.toString('base64url')}`;
}

export function verifySignedLicenseKey(
  rawKey: string,
  expectedMachineId: string
): { valid: true; payload: NormalizedLicensePayload } | { valid: false; error: string } {
  const publicKey = getActivePublicKeyObject();
  if (!publicKey) {
    return {
      valid: false,
      error: `No verification public key is configured on this server. Contact ${LICENSE_CONTACT_EMAIL}.`,
    };
  }

  const trimmed = sanitizeLicenseTokenInput(rawKey);
  if (trimmed.length < 24 || trimmed.length > 4096) {
    return {
      valid: false,
      error: `Invalid license key length (${trimmed.length} chars). Paste the full <payload>.<signature> token.`,
    };
  }

  const parts = trimmed.split('.');
  let payloadB64 = '';
  let sigStr = '';
  let signedPrefix = '';

  if (parts.length === 2) {
    // Standard RSA-2048 format: <payloadB64Url>.<signatureB64Url>
    [payloadB64, sigStr] = parts;
  } else if (parts.length === 3 && parts[0] === 'TF2') {
    // Legacy/Ed25519 prefixed format: TF2.<payloadB64Url>.<signatureB64Url>
    signedPrefix = 'TF2.';
    [, payloadB64, sigStr] = parts;
  } else {
    return {
      valid: false,
      error: `Invalid license key format (expected <payload>.<signature> with 2 dot-separated parts, received ${parts.length} part${parts.length === 1 ? '' : 's'}). Check TRADEFORGE_LICENSE_KEY in Settings > Secrets or activate a valid key below.`,
    };
  }

  if (!payloadB64 || !sigStr) {
    return { valid: false, error: 'Malformed license key structure.' };
  }

  const sigBuf = decodeSignatureBuffer(sigStr);
  if (!sigBuf) {
    return { valid: false, error: 'Malformed license key signature encoding.' };
  }

  let rawPayloadBuf: Buffer;
  try {
    rawPayloadBuf = Buffer.from(payloadB64, 'base64url');
  } catch {
    return { valid: false, error: 'License key payload encoding is invalid.' };
  }

  let verified = false;
  try {
    if (publicKey.asymmetricKeyType === 'rsa') {
      // RSA-SHA256 verification: supports both PKCS#1 v1.5 and RSA-PSS over base64url or decoded JSON bytes
      const signedInput = Buffer.from(`${signedPrefix}${payloadB64}`, 'utf8');
      const pssKey = { key: publicKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING };
      verified =
        crypto.verify('sha256', signedInput, publicKey, sigBuf) ||
        (!signedPrefix && crypto.verify('sha256', rawPayloadBuf, publicKey, sigBuf)) ||
        crypto.verify('sha256', signedInput, pssKey, sigBuf) ||
        (!signedPrefix && crypto.verify('sha256', rawPayloadBuf, pssKey, sigBuf));
    } else if (publicKey.asymmetricKeyType === 'ed25519') {
      const signedInput = Buffer.from(`${signedPrefix}${payloadB64}`, 'utf8');
      verified =
        crypto.verify(null, signedInput, publicKey, sigBuf) ||
        (!signedPrefix && crypto.verify(null, rawPayloadBuf, publicKey, sigBuf));
    }
  } catch {
    verified = false;
  }

  if (!verified) {
    return { valid: false, error: 'License key cryptographic signature is invalid.' };
  }

  let parsed: Record<string, unknown>;
  try {
    const jsonVal = JSON.parse(rawPayloadBuf.toString('utf8')) as unknown;
    if (!jsonVal || typeof jsonVal !== 'object' || Array.isArray(jsonVal)) {
      return { valid: false, error: 'License payload must be a JSON object.' };
    }
    parsed = jsonVal as Record<string, unknown>;
  } catch {
    return { valid: false, error: 'License key payload could not be decoded.' };
  }

  // Validate application field when present
  if (
    parsed.application !== undefined &&
    (typeof parsed.application !== 'string' ||
      parsed.application.trim().toLowerCase() !== EXPECTED_APPLICATION.toLowerCase())
  ) {
    return { valid: false, error: 'License key was issued for a different application.' };
  }

  // Validate machine binding when explicitly specified in the payload
  const payloadMachineId =
    typeof parsed.machineId === 'string' && parsed.machineId.trim()
      ? parsed.machineId.trim()
      : '*';

  if (
    payloadMachineId !== '*' &&
    payloadMachineId.toUpperCase() !== expectedMachineId.toUpperCase()
  ) {
    return {
      valid: false,
      error: `This license key is locked to another machine. Email your Machine ID (${expectedMachineId}) to ${LICENSE_CONTACT_EMAIL}.`,
    };
  }

  // Validate expiry timestamp (supports ISO-8601 string, epoch ms, or null for lifetime)
  const expiryCheck = parseExpiryTimestamp(parsed.expiresAt);
  if (!expiryCheck.valid) {
    return { valid: false, error: 'License key contains an invalid expiry date.' };
  }
  if (expiryCheck.expiresAtMs !== null && Date.now() > expiryCheck.expiresAtMs) {
    return {
      valid: false,
      error: `This license key expired on ${new Date(expiryCheck.expiresAtMs).toISOString().slice(0, 10)}. Contact ${LICENSE_CONTACT_EMAIL} to renew.`,
    };
  }

  const role: 'owner' | 'user' = parsed.role === 'owner' ? 'owner' : 'user';
  const planTier = normalizePlanTier(parsed.plan, role);
  const planLabel =
    typeof parsed.plan === 'string' && parsed.plan.trim()
      ? parsed.plan.trim().length <= 14
        ? `${parsed.plan.trim().toUpperCase()} Plan`
        : parsed.plan.trim()
      : `${planTier} Plan`;

  const issuedCheck = parseExpiryTimestamp(parsed.issuedAt);

  return {
    valid: true,
    payload: {
      application: EXPECTED_APPLICATION,
      licenseId: typeof parsed.licenseId === 'string' && parsed.licenseId.trim() ? parsed.licenseId.trim() : null,
      machineId: payloadMachineId,
      email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : null,
      plan: planTier,
      planLabel,
      role,
      issuedAt: issuedCheck.valid ? issuedCheck.expiresAtMs : null,
      expiresAt: expiryCheck.expiresAtMs,
    },
  };
}

// ---------------------------------------------------------------------------
// Trial Vault Persistence & Integrity Sealing
// ---------------------------------------------------------------------------

function getVaultSealKey(machineId: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`|${machineId}|${os.homedir()}|tf-vault-seal-v2`)
    .digest();
}

function signTrialVault(record: Omit<StoredTrialVault, 'sig'>): string {
  const canonical = JSON.stringify({
    version: record.version,
    machineId: record.machineId,
    firstRunAt: record.firstRunAt,
    expiresAt: record.expiresAt,
    lastSeenAt: record.lastSeenAt,
    licenseKey: record.licenseKey ?? null,
    licensedToEmail: record.licensedToEmail ?? null,
    licensePlan: record.licensePlan ?? null,
    licenseExpiresAt: record.licenseExpiresAt ?? null,
  });
  return crypto
    .createHmac('sha256', getVaultSealKey(record.machineId))
    .update(canonical)
    .digest('hex');
}

function verifyTrialVault(record: StoredTrialVault): boolean {
  if (
    !record ||
    record.version !== 2 ||
    typeof record.machineId !== 'string' ||
    typeof record.firstRunAt !== 'number' ||
    typeof record.expiresAt !== 'number' ||
    typeof record.lastSeenAt !== 'number' ||
    typeof record.sig !== 'string'
  ) {
    return false;
  }
  const expected = signTrialVault({
    version: record.version,
    machineId: record.machineId,
    firstRunAt: record.firstRunAt,
    expiresAt: record.expiresAt,
    lastSeenAt: record.lastSeenAt,
    licenseKey: record.licenseKey,
    licensedToEmail: record.licensedToEmail,
    licensePlan: record.licensePlan,
    licenseExpiresAt: record.licenseExpiresAt ?? null,
  });
  return timingSafeStrEqual(record.sig, expected);
}

function readTrialVaultFile(filePath: string): {
  exists: boolean;
  record: StoredTrialVault | null;
  corrupted: boolean;
} {
  try {
    if (!fs.existsSync(filePath)) {
      return { exists: false, record: null, corrupted: false };
    }
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (!raw) return { exists: true, record: null, corrupted: true };
    const parsed = JSON.parse(raw) as StoredTrialVault;
    if ((parsed as unknown as { version?: number }).version === 1) {
      const legacy = parsed as unknown as {
        firstRunAt?: number;
        expiresAt?: number;
        lastSeenAt?: number;
      };
      if (
        typeof legacy.firstRunAt === 'number' &&
        typeof legacy.expiresAt === 'number' &&
        typeof legacy.lastSeenAt === 'number'
      ) {
        const machineId = getMachineId();
        const upgradedBase: Omit<StoredTrialVault, 'sig'> = {
          version: 2,
          machineId,
          firstRunAt: legacy.firstRunAt,
          expiresAt: legacy.firstRunAt + TRIAL_DURATION_MS,
          lastSeenAt: legacy.lastSeenAt,
          licenseExpiresAt: null,
        };
        const upgraded: StoredTrialVault = {
          ...upgradedBase,
          sig: signTrialVault(upgradedBase),
        };
        return { exists: true, record: upgraded, corrupted: false };
      }
    }
    if (!verifyTrialVault(parsed)) {
      return { exists: true, record: null, corrupted: true };
    }
    return { exists: true, record: parsed, corrupted: false };
  } catch {
    return { exists: true, record: null, corrupted: true };
  }
}

function writeTrialVaultFiles(record: StoredTrialVault): void {
  const [primaryPath, mirrorPath] = getTrialVaultPaths(record.machineId);
  const serialized = JSON.stringify(record, null, 2);

  for (const targetPath of [primaryPath, mirrorPath]) {
    try {
      ensurePrivateDir(targetPath);
      fs.writeFileSync(targetPath, serialized, { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Ignore secondary mirror failure on restricted paths
    }
  }
}

function buildStatusFromVerifiedPayload(
  payload: NormalizedLicensePayload,
  machineId: string,
  now: number,
  trialStartedAtMs: number | null
): PublicLicenseStatus {
  const pubKey = getActivePublicKeyObject();
  const keyAlgorithm = getActiveKeyAlgorithmLabel(pubKey);
  const exp = payload.expiresAt;
  const msLeft = typeof exp === 'number' ? Math.max(0, exp - now) : Number.POSITIVE_INFINITY;
  const isOwnerRole = payload.role === 'owner' || payload.plan === 'OWNER';

  return {
    status: isOwnerRole ? 'owner' : 'licensed',
    allowed: true,
    machineId,
    contactEmail: LICENSE_CONTACT_EMAIL,
    licenseId: payload.licenseId,
    plan: payload.plan,
    planLabel: payload.planLabel,
    keyAlgorithm,
    features: getFeaturesForPlan(payload.plan, true),
    trialStartedAtUtc: trialStartedAtMs ? new Date(trialStartedAtMs).toISOString() : null,
    expiresAtUtc: typeof exp === 'number' ? new Date(exp).toISOString() : null,
    daysRemaining: Number.isFinite(msLeft) ? Math.ceil(msLeft / (24 * 60 * 60 * 1000)) : 9999,
    hoursRemaining: Number.isFinite(msLeft) ? Math.ceil(msLeft / (60 * 60 * 1000)) : 99999,
    licensedToEmail: payload.email,
    message: `${payload.planLabel} verified (${keyAlgorithm}).`,
    ownerClaimed: isOwnerPasswordConfigured(),
    canClaimOwner: canClaimOwnerAccess(),
    publicKeyLockedInRepo: runtimePublicKeyB64.length > 0 || Boolean(process.env.TRADEFORGE_PUBLIC_KEY?.trim()),
  };
}

function buildStatusFromVault(vault: StoredTrialVault, now: number): PublicLicenseStatus {
  const pubKey = getActivePublicKeyObject();
  const keyAlgorithm = getActiveKeyAlgorithmLabel(pubKey);
  const ownerClaimed = isOwnerPasswordConfigured();
  const canClaim = canClaimOwnerAccess();
  const publicKeyLockedInRepo =
    runtimePublicKeyB64.length > 0 || Boolean(process.env.TRADEFORGE_PUBLIC_KEY?.trim());

  // 1. Check signed license key stored in the vault
  if (vault.licenseKey) {
    const check = verifySignedLicenseKey(vault.licenseKey, vault.machineId);
    if (check.valid) {
      return buildStatusFromVerifiedPayload(check.payload, vault.machineId, now, vault.firstRunAt);
    }
  }

  // 2. Clock rollback detection
  if (now + CLOCK_ROLLBACK_TOLERANCE_MS < vault.lastSeenAt) {
    return {
      status: 'tampered',
      allowed: false,
      machineId: vault.machineId,
      contactEmail: LICENSE_CONTACT_EMAIL,
      licenseId: null,
      plan: 'FREE',
      planLabel: 'Trial Locked',
      keyAlgorithm,
      features: getFeaturesForPlan('FREE', false),
      trialStartedAtUtc: new Date(vault.firstRunAt).toISOString(),
      expiresAtUtc: new Date(vault.expiresAt).toISOString(),
      daysRemaining: 0,
      hoursRemaining: 0,
      licensedToEmail: null,
      message: `System clock manipulation detected. Please email ${LICENSE_CONTACT_EMAIL} with your Machine ID for a valid license key.`,
      ownerClaimed,
      canClaimOwner: canClaim,
      publicKeyLockedInRepo,
    };
  }

  // 3. One-time 7-day trial window
  const msRemaining = vault.expiresAt - now;
  if (msRemaining <= 0) {
    return {
      status: 'trial_expired',
      allowed: false,
      machineId: vault.machineId,
      contactEmail: LICENSE_CONTACT_EMAIL,
      licenseId: null,
      plan: 'FREE',
      planLabel: '7-Day Trial Ended',
      keyAlgorithm,
      features: getFeaturesForPlan('FREE', false),
      trialStartedAtUtc: new Date(vault.firstRunAt).toISOString(),
      expiresAtUtc: new Date(vault.expiresAt).toISOString(),
      daysRemaining: 0,
      hoursRemaining: 0,
      licensedToEmail: null,
      message: `Your one-time 7-day evaluation license has expired. Re-downloading does not reset the trial. Contact ${LICENSE_CONTACT_EMAIL} to request a license key.`,
      ownerClaimed,
      canClaimOwner: canClaim,
      publicKeyLockedInRepo,
    };
  }

  const hoursRemaining = Math.max(1, Math.ceil(msRemaining / (60 * 60 * 1000)));
  const daysRemaining = Math.max(1, Math.ceil(msRemaining / (24 * 60 * 60 * 1000)));

  return {
    status: 'trial_active',
    allowed: true,
    machineId: vault.machineId,
    contactEmail: LICENSE_CONTACT_EMAIL,
    licenseId: null,
    plan: 'TRIAL',
    planLabel: '7-Day Evaluation Trial',
    keyAlgorithm,
    features: getFeaturesForPlan('TRIAL', true),
    trialStartedAtUtc: new Date(vault.firstRunAt).toISOString(),
    expiresAtUtc: new Date(vault.expiresAt).toISOString(),
    daysRemaining,
    hoursRemaining,
    licensedToEmail: null,
    message: `One-time 7-day trial active (${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining).`,
    ownerClaimed,
    canClaimOwner: canClaim,
    publicKeyLockedInRepo,
  };
}

export function evaluateLicenseStatus(): PublicLicenseStatus {
  const machineId = getMachineId();
  const now = Date.now();
  const pubKey = getActivePublicKeyObject();
  const keyAlgorithm = getActiveKeyAlgorithmLabel(pubKey);
  const ownerClaimed = isOwnerPasswordConfigured();
  const canClaim = canClaimOwnerAccess();
  const publicKeyLockedInRepo =
    runtimePublicKeyB64.length > 0 || Boolean(process.env.TRADEFORGE_PUBLIC_KEY?.trim());

  // 1. Verify environment-configured license key (TRADEFORGE_LICENSE_KEY + TRADEFORGE_PUBLIC_KEY)
  const envKey = sanitizeLicenseTokenInput(process.env.TRADEFORGE_LICENSE_KEY);
  let envKeyFailureReason: string | null = null;
  if (envKey) {
    const check = verifySignedLicenseKey(envKey, machineId);
    if (check.valid) {
      return buildStatusFromVerifiedPayload(check.payload, machineId, now, null);
    }
    envKeyFailureReason = check.error;
  }

  // 2. Reconcile persistent OS-level trial/license vault
  const [primaryPath, mirrorPath] = getTrialVaultPaths(machineId);
  const primary = readTrialVaultFile(primaryPath);
  const mirror = readTrialVaultFile(mirrorPath);

  const validRecords = [primary.record, mirror.record].filter(
    (r): r is StoredTrialVault => r !== null && r.machineId === machineId
  );

  // If a valid activated license key is already stored in the OS vault, honor it
  // even if TRADEFORGE_LICENSE_KEY in environment has a formatting typo.
  const vaultLicensed = validRecords.find((r) => Boolean(r.licenseKey));
  if (vaultLicensed?.licenseKey) {
    const vaultCheck = verifySignedLicenseKey(vaultLicensed.licenseKey, machineId);
    if (vaultCheck.valid) {
      return buildStatusFromVerifiedPayload(
        vaultCheck.payload,
        machineId,
        now,
        vaultLicensed.firstRunAt
      );
    }
  }

  // If TRADEFORGE_LICENSE_KEY was cryptographically valid but EXPIRED, fail closed immediately.
  // If it only had a formatting typo/placeholder while the 7-day trial is still active, allow the
  // 7-day trial to continue and surface the diagnostic message so the user isn't locked out while configuring secrets.
  if (envKeyFailureReason && envKeyFailureReason.toLowerCase().includes('expired')) {
    return {
      status: 'trial_expired',
      allowed: false,
      machineId,
      contactEmail: LICENSE_CONTACT_EMAIL,
      licenseId: null,
      plan: 'FREE',
      planLabel: 'License Expired',
      keyAlgorithm,
      features: getFeaturesForPlan('FREE', false),
      trialStartedAtUtc: null,
      expiresAtUtc: null,
      daysRemaining: 0,
      hoursRemaining: 0,
      licensedToEmail: null,
      message: envKeyFailureReason,
      ownerClaimed,
      canClaimOwner: canClaim,
      publicKeyLockedInRepo,
    };
  }

  if ((primary.corrupted || mirror.corrupted) && validRecords.length === 0) {
    return {
      status: 'tampered',
      allowed: false,
      machineId,
      contactEmail: LICENSE_CONTACT_EMAIL,
      licenseId: null,
      plan: 'FREE',
      planLabel: 'License Tampered',
      keyAlgorithm,
      features: getFeaturesForPlan('FREE', false),
      trialStartedAtUtc: null,
      expiresAtUtc: null,
      daysRemaining: 0,
      hoursRemaining: 0,
      licensedToEmail: null,
      message: `Local license vault was modified or corrupted. Email ${LICENSE_CONTACT_EMAIL} with your Machine ID for a signed license key.`,
      ownerClaimed,
      canClaimOwner: canClaim,
      publicKeyLockedInRepo,
    };
  }

  let activeVault: StoredTrialVault;
  if (validRecords.length === 0) {
    const base: Omit<StoredTrialVault, 'sig'> = {
      version: 2,
      machineId,
      firstRunAt: now,
      expiresAt: now + TRIAL_DURATION_MS,
      lastSeenAt: now,
      licenseExpiresAt: null,
    };
    activeVault = { ...base, sig: signTrialVault(base) };
    writeTrialVaultFiles(activeVault);
  } else {
    const earliestFirstRun = Math.min(...validRecords.map((r) => r.firstRunAt));
    const latestSeen = Math.max(...validRecords.map((r) => r.lastSeenAt));
    const licensedRecord = validRecords.find((r) => Boolean(r.licenseKey));

    const updatedBase: Omit<StoredTrialVault, 'sig'> = {
      version: 2,
      machineId,
      firstRunAt: earliestFirstRun,
      expiresAt: earliestFirstRun + TRIAL_DURATION_MS,
      lastSeenAt: now >= latestSeen ? now : latestSeen,
      licenseKey: licensedRecord?.licenseKey,
      licensedToEmail: licensedRecord?.licensedToEmail,
      licensePlan: licensedRecord?.licensePlan,
      licenseExpiresAt: licensedRecord?.licenseExpiresAt ?? null,
    };
    activeVault = { ...updatedBase, sig: signTrialVault(updatedBase) };

    if (!primary.record || !mirror.record || now - latestSeen > 10 * 60 * 1000) {
      writeTrialVaultFiles(activeVault);
    }
  }

  const vaultStatus = buildStatusFromVault(activeVault, now);
  if (envKeyFailureReason && vaultStatus.status === 'trial_active') {
    return {
      ...vaultStatus,
      message: `${vaultStatus.message} (Note: ${envKeyFailureReason})`,
    };
  }
  return vaultStatus;
}

export function activateLicenseKey(
  rawKey: string
): { ok: true; status: PublicLicenseStatus } | { ok: false; error: string } {
  const machineId = getMachineId();
  const cleanKey = sanitizeLicenseTokenInput(rawKey);
  const check = verifySignedLicenseKey(cleanKey, machineId);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const now = Date.now();
  const [primaryPath, mirrorPath] = getTrialVaultPaths(machineId);
  const existing = readTrialVaultFile(primaryPath).record ?? readTrialVaultFile(mirrorPath).record;
  const firstRunAt = existing?.firstRunAt ?? now;

  const nextBase: Omit<StoredTrialVault, 'sig'> = {
    version: 2,
    machineId,
    firstRunAt,
    expiresAt: firstRunAt + TRIAL_DURATION_MS,
    lastSeenAt: now,
    licenseKey: cleanKey,
    licensedToEmail: check.payload.email ?? undefined,
    licensePlan: check.payload.plan,
    licenseExpiresAt: check.payload.expiresAt ?? null,
  };

  const sealed: StoredTrialVault = { ...nextBase, sig: signTrialVault(nextBase) };
  writeTrialVaultFiles(sealed);

  return { ok: true, status: buildStatusFromVault(sealed, now) };
}

// ---------------------------------------------------------------------------
// Owner Studio Actions (Claim, Login, Key Issuing & Public-Key GitHub Lock)
// Private key NEVER leaves server memory/vault.
// ---------------------------------------------------------------------------

export function claimOwnerAuthority(
  password: string
): { ok: true; token: string; status: PublicLicenseStatus; publicKeyB64: string } | { ok: false; error: string } {
  if (!canClaimOwnerAccess()) {
    return { ok: false, error: 'Owner access has already been claimed or locked on this build.' };
  }
  const cleanPassword = password.trim();
  if (cleanPassword.length < 8 || cleanPassword.length > 128) {
    return { ok: false, error: 'Choose an Owner Password between 8 and 128 characters.' };
  }

  // Reuse configured server RSA/Ed25519 keypair from process.env if present; otherwise generate a fresh RSA-2048 keypair
  const existingEnvPriv = decodePemFromBase64OrRaw(process.env.TRADEFORGE_PRIVATE_KEY, 'TRADEFORGE_PRIVATE_KEY');
  const existingEnvPub = decodePemFromBase64OrRaw(process.env.TRADEFORGE_PUBLIC_KEY, 'TRADEFORGE_PUBLIC_KEY');

  let publicKeyPem: string;
  let privateKeyPem: string;
  if (existingEnvPriv && existingEnvPub) {
    publicKeyPem = existingEnvPub;
    privateKeyPem = existingEnvPriv;
  } else {
    const generated = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    publicKeyPem = generated.publicKey;
    privateKeyPem = generated.privateKey;
  }

  const publicKeyB64 = Buffer.from(publicKeyPem, 'utf8').toString('base64');
  const privateKeyB64 = Buffer.from(privateKeyPem, 'utf8').toString('base64');

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasswordScrypt(cleanPassword, saltHex);
  const machineId = getMachineId();

  const authority: StoredOwnerAuthority = {
    version: 1,
    ownerMachineId: machineId,
    passwordSaltHex: saltHex,
    passwordHashHex: hashHex,
    publicKeyB64,
    privateKeyB64,
    createdAtUtc: new Date().toISOString(),
    issuedKeys: [],
  };
  writeOwnerAuthority(authority);

  const privateKeyObj = crypto.createPrivateKey(privateKeyPem);
  const ownerKey = signLicenseWithActivePrivateKey(
    {
      application: EXPECTED_APPLICATION,
      plan: 'OWNER',
      licenseId: crypto.randomUUID(),
      machineId,
      email: LICENSE_CONTACT_EMAIL,
      role: 'owner',
      issuedAt: new Date().toISOString(),
      expiresAt: '2099-12-31T23:59:59Z',
    },
    privateKeyObj
  );
  activateLicenseKey(ownerKey);

  const token = createOwnerSessionToken();
  return {
    ok: true,
    token,
    status: evaluateLicenseStatus(),
    publicKeyB64,
  };
}

export function loginOwnerAuthority(
  password: string
): { ok: true; token: string; status: PublicLicenseStatus } | { ok: false; error: string } {
  const cleanPassword = password.trim();
  if (!cleanPassword) {
    return { ok: false, error: 'Enter your Owner Password.' };
  }

  const envPassword = process.env.TRADEFORGE_OWNER_PASSWORD?.trim();
  if (envPassword) {
    if (!timingSafeStrEqual(cleanPassword, envPassword)) {
      return { ok: false, error: 'Incorrect Owner Password.' };
    }
    return { ok: true, token: createOwnerSessionToken(), status: evaluateLicenseStatus() };
  }

  const authority = readOwnerAuthority();
  if (!authority) {
    return { ok: false, error: 'Owner authority has not been set up on this machine.' };
  }

  const computed = hashPasswordScrypt(cleanPassword, authority.passwordSaltHex);
  if (!timingSafeStrEqual(computed, authority.passwordHashHex)) {
    return { ok: false, error: 'Incorrect Owner Password.' };
  }

  return { ok: true, token: createOwnerSessionToken(), status: evaluateLicenseStatus() };
}

export function getOwnerStudioInfo(): {
  hasPrivateKey: boolean;
  keyAlgorithm: 'RSA-2048' | 'Ed25519' | 'none';
  publicKeyB64: string;
  publicKeyLockedInRepo: boolean;
  ownerMachineId: string;
  contactEmail: string;
  issuedKeys: IssuedLicenseRecord[];
} {
  const authority = readOwnerAuthority();
  const pubKey = getActivePublicKeyObject();
  const mergedKeys = [
    ...runtimeIssuedKeys,
    ...(Array.isArray(authority?.issuedKeys) ? authority.issuedKeys : []),
  ];
  const dedupedKeys: IssuedLicenseRecord[] = [];
  const seen = new Set<string>();
  for (const k of mergedKeys) {
    if (k && !seen.has(k.id)) {
      seen.add(k.id);
      dedupedKeys.push(k);
    }
  }
  return {
    hasPrivateKey: Boolean(getActivePrivateKeyObject()),
    keyAlgorithm: getActiveKeyAlgorithmLabel(pubKey),
    publicKeyB64: getActivePublicKeyB64(),
    publicKeyLockedInRepo:
      runtimePublicKeyB64.length > 0 || Boolean(process.env.TRADEFORGE_PUBLIC_KEY?.trim()),
    ownerMachineId: getMachineId(),
    contactEmail: LICENSE_CONTACT_EMAIL,
    issuedKeys: dedupedKeys.slice(0, 50),
  };
}

export function issueSignedLicenseKey(params: {
  machineId?: string;
  email?: string;
  plan?: string;
  durationDays?: number | 'lifetime';
  customExpiresAt?: string;
}):
  | {
      ok: true;
      licenseKey: string;
      record: IssuedLicenseRecord;
    }
  | { ok: false; error: string } {
  const privateKeyObj = getActivePrivateKeyObject();
  if (!privateKeyObj) {
    return {
      ok: false,
      error: 'Private signing key is not configured on this server. Add TRADEFORGE_PRIVATE_KEY in Settings > Secrets or claim Owner Access.',
    };
  }

  const rawMachine = (params.machineId ?? '*').trim().toUpperCase() || '*';
  if (!/^(\*|TF-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4})$/.test(rawMachine)) {
    return {
      ok: false,
      error: 'Enter a valid Machine ID (e.g. TF-A1B2-C3D4-E5F6-7890) or * for any machine.',
    };
  }

  const rawEmail = (params.email ?? '').trim().toLowerCase();
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return { ok: false, error: 'Enter a valid recipient email address (or leave blank).' };
  }

  const planTier = normalizePlanTier(params.plan ?? 'PRO');
  const now = Date.now();
  let expiresAtIso = '2099-12-31T23:59:59Z';

  if (params.customExpiresAt && params.customExpiresAt.trim()) {
    const trimmedDate = params.customExpiresAt.trim();
    const candidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)
      ? `${trimmedDate}T23:59:59Z`
      : trimmedDate;
    const parsedMs = Date.parse(candidate);
    if (!Number.isFinite(parsedMs) || parsedMs <= now) {
      return { ok: false, error: 'Custom expiry date must be a valid future date.' };
    }
    expiresAtIso = new Date(parsedMs).toISOString();
  } else if (params.durationDays !== undefined && params.durationDays !== 'lifetime') {
    const days = Number(params.durationDays);
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      return { ok: false, error: 'Duration must be between 1 and 3650 days (or permanent).' };
    }
    expiresAtIso = new Date(now + Math.round(days * 24 * 60 * 60 * 1000)).toISOString();
  }

  const licenseId = crypto.randomUUID();
  const payload: Record<string, unknown> = {
    application: EXPECTED_APPLICATION,
    plan: planTier,
    licenseId,
    expiresAt: expiresAtIso,
  };
  if (rawMachine !== '*') {
    payload.machineId = rawMachine;
  }
  if (rawEmail) {
    payload.email = rawEmail;
  }
  if (planTier === 'OWNER') {
    payload.role = 'owner';
  }

  let licenseKey: string;
  try {
    licenseKey = signLicenseWithActivePrivateKey(payload, privateKeyObj);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : 'Cryptographic signing failed';
    return {
      ok: false,
      error: `Unable to sign license key with the configured private key (${detail}). Check TRADEFORGE_PRIVATE_KEY in Settings > Secrets.`,
    };
  }

  const record: IssuedLicenseRecord = {
    id: crypto.randomUUID(),
    licenseId,
    machineId: rawMachine,
    email: rawEmail || 'Any / Unassigned',
    plan: planTier,
    issuedAtUtc: new Date(now).toISOString(),
    expiresAtUtc: expiresAtIso,
    licenseKeyPreview: `${licenseKey.slice(0, 18)}...${licenseKey.slice(-10)}`,
  };

  runtimeIssuedKeys.unshift(record);
  if (runtimeIssuedKeys.length > 50) runtimeIssuedKeys.length = 50;

  try {
    const authority = readOwnerAuthority();
    if (authority) {
      const prevList = Array.isArray(authority.issuedKeys) ? authority.issuedKeys : [];
      authority.issuedKeys = [record, ...prevList].slice(0, 100);
      writeOwnerAuthority(authority);
    }
  } catch {
    // Non-fatal: key is already signed and returned even if disk history is read-only
  }

  return { ok: true, licenseKey, record };
}

export function lockPublicKeyIntoRepo(): { ok: true; publicKeyB64: string } | { ok: false; error: string } {
  const pubB64 = getActivePublicKeyB64();
  if (!pubB64 || !/^[A-Za-z0-9+/=]+$/.test(pubB64)) {
    return { ok: false, error: 'No valid public verification key found.' };
  }

  const targetPath = path.resolve(__dirname, 'licensePublicKey.ts');
  const fileBody = `/**
 * TradeForge Public Verification Key (Safe for GitHub).
 *
 * This key can ONLY verify license keys — it CANNOT generate or forge them.
 * Your private signing key stays strictly in server environment secrets.
 */
export const EMBEDDED_PUBLIC_KEY_B64 = '${pubB64}';
`;

  try {
    fs.writeFileSync(targetPath, fileBody, 'utf8');
    runtimePublicKeyB64 = pubB64;
    return { ok: true, publicKeyB64: pubB64 };
  } catch {
    return { ok: false, error: 'Unable to update server/licensePublicKey.ts on this filesystem.' };
  }
}
