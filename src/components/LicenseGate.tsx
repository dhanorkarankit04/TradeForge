import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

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

export interface ClientLicenseStatus {
  status: 'owner' | 'licensed' | 'trial_active' | 'trial_expired' | 'tampered';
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
  ownerClaimed?: boolean;
  canClaimOwner?: boolean;
  publicKeyLockedInRepo?: boolean;
}

const LicenseContext = createContext<ClientLicenseStatus | null>(null);

export function useLicenseStatus(): ClientLicenseStatus | null {
  return useContext(LicenseContext);
}

const BROWSER_ANCHOR_KEY = 'tradeforge_eval_anchor_v1';

function readBrowserAnchor(): number | null {
  try {
    const raw = window.localStorage.getItem(BROWSER_ANCHOR_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 1_700_000_000_000 ? parsed : null;
  } catch {
    return null;
  }
}

function writeBrowserAnchor(ms: number): void {
  try {
    const existing = readBrowserAnchor();
    const earliest = existing !== null ? Math.min(existing, ms) : ms;
    window.localStorage.setItem(BROWSER_ANCHOR_KEY, String(earliest));
  } catch {
    // Ignore storage restriction errors
  }
}

function buildMailtoHref(contactEmail: string, machineId: string): string {
  const subject = encodeURIComponent(`TradeForge License Key Request (${machineId})`);
  const body = encodeURIComponent(
    `Hello,\n\nMy 7-day TradeForge evaluation trial has ended and I would like to request a full license key.\n\nMachine ID: ${machineId}\n\nThank you.`
  );
  return `mailto:${contactEmail}?subject=${subject}&body=${body}`;
}

interface LicenseGateProps {
  children: React.ReactNode;
}

export function LicenseGate({ children }: LicenseGateProps) {
  const [license, setLicense] = useState<ClientLicenseStatus | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'email' | null>(null);

  const fetchLicenseStatus = useCallback(async () => {
    if (import.meta.env.VITE_STATIC_PAGES === 'true') return;
    try {
      const res = await fetch('/api/license/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as ClientLicenseStatus;

      // Secondary client-side anchor: if the browser already exhausted a 7-day trial
      // and the copy is not activated/owner, enforce expiry even after local folder resets.
      if (data.status === 'trial_active') {
        const anchor = readBrowserAnchor();
        const serverStart = data.trialStartedAtUtc ? Date.parse(data.trialStartedAtUtc) : Date.now();
        const earliest =
          anchor !== null && Number.isFinite(serverStart)
            ? Math.min(anchor, serverStart)
            : Number.isFinite(serverStart)
              ? serverStart
              : Date.now();
        writeBrowserAnchor(earliest);

        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        if (Date.now() > earliest + sevenDaysMs) {
          setLicense({
            ...data,
            status: 'trial_expired',
            allowed: false,
            daysRemaining: 0,
            hoursRemaining: 0,
            planLabel: '7-Day Trial Ended',
            message: `Your one-time 7-day evaluation license has expired. Re-downloading does not reset the trial. Contact ${data.contactEmail} to request full access.`,
          });
          return;
        }
      }

      setLicense(data);
    } catch {
      // Keep app usable on transient network glitch; server middleware remains authoritative
    }
  }, []);

  useEffect(() => {
    void fetchLicenseStatus();
    const handleExternalUpdate = () => {
      void fetchLicenseStatus();
    };
    window.addEventListener('tradeforge:license-updated', handleExternalUpdate);
    // Re-check periodically so expiry takes effect live without requiring reload
    const timer = window.setInterval(() => {
      void fetchLicenseStatus();
    }, 5 * 60 * 1000);
    return () => {
      window.removeEventListener('tradeforge:license-updated', handleExternalUpdate);
      window.clearInterval(timer);
    };
  }, [fetchLicenseStatus]);

  const handleCopy = async (value: string, field: 'id' | 'email') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = licenseKeyInput.trim();
    if (!cleaned || activating) return;
    setActivating(true);
    setActivationError(null);
    setActivationSuccess(null);

    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: cleaned }),
      });
      const json = (await res.json()) as {
        activated?: boolean;
        status?: ClientLicenseStatus;
        error?: string;
      };
      if (!res.ok || !json.activated || !json.status) {
        setActivationError(json.error || 'Unable to verify license key.');
        return;
      }
      setLicense(json.status);
      setLicenseKeyInput('');
      setActivationSuccess('License activated! Full TradeForge access unlocked.');
      window.setTimeout(() => {
        setShowLicenseModal(false);
        setActivationSuccess(null);
      }, 1400);
    } catch {
      setActivationError('Network error while activating license key.');
    } finally {
      setActivating(false);
    }
  };

  // Full-Screen Authoritative Lock Gate when 7-day trial has ended or been tampered with
  if (license && !license.allowed) {
    const isTampered = license.status === 'tampered';
    const mailtoUrl = buildMailtoHref(license.contactEmail, license.machineId);

    return (
      <div className="min-h-screen bg-bg text-ink flex items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-2xl border border-line bg-surface shadow-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-line bg-surface-secondary/50 flex items-start gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-danger/10 text-danger-ink flex items-center justify-center shrink-0">
              {isTampered ? <ShieldAlert className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-base font-bold text-ink">
                {isTampered ? 'TradeForge License Verification Locked' : '7-Day Evaluation Trial Ended'}
              </h1>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {license.message}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5 text-xs">
            {/* Machine ID & Owner Contact */}
            <div className="rounded-xl border border-line bg-surface-secondary/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-ink-muted uppercase tracking-wide">
                    Your Machine ID
                  </div>
                  <div className="font-mono text-sm font-bold text-ink mt-0.5 select-all">
                    {license.machineId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(license.machineId, 'id')}
                  className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:border-primary hover:text-primary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedField === 'id' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-ink-muted uppercase tracking-wide">
                    Contact Owner for Full Access
                  </div>
                  <div className="font-mono text-xs font-semibold text-primary mt-0.5 select-all">
                    {license.contactEmail}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(license.contactEmail, 'email')}
                    className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:border-primary hover:text-primary text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedField === 'email' ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedField === 'email' ? 'Copied' : 'Copy Email'}</span>
                  </button>
                  <a
                    href={mailtoUrl}
                    className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Email Owner</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Activate License Key Form */}
            <form onSubmit={(e) => void handleActivate(e)} className="space-y-2.5">
              <label className="block text-xs font-semibold text-ink">
                Already received a License Key?
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                  <input
                    type="text"
                    value={licenseKeyInput}
                    onChange={(e) => setLicenseKeyInput(e.target.value)}
                    placeholder="Paste signed TradeForge license key..."
                    spellCheck={false}
                    className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!licenseKeyInput.trim() || activating}
                  className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  {activating ? 'Verifying...' : 'Activate'}
                </button>
              </div>
              {activationError && (
                <div className="text-xs text-danger-ink font-medium">{activationError}</div>
              )}
              {activationSuccess && (
                <div className="text-xs text-success font-medium flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{activationSuccess}</span>
                </div>
              )}
            </form>

            <div className="text-[11px] text-ink-muted border-t border-line pt-3">
              One-time 7-day evaluation per machine. Re-downloading from GitHub does not reset expired trials.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LicenseContext.Provider value={license}>
      {/* Subtle 7-Day Trial Strip (only shown during active evaluation trial; hidden for licensed/owner) */}
      {license && license.status === 'trial_active' && !bannerDismissed && (
        <div className="bg-surface-secondary/80 border-b border-line px-4 py-1.5 text-[11.5px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-ink-muted">
            <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>
              <strong className="text-ink">TradeForge 7-Day Evaluation</strong> ·{' '}
              <span className="font-mono font-semibold text-primary">
                {license.daysRemaining} day{license.daysRemaining === 1 ? '' : 's'} left
              </span>{' '}
              (one-time trial per machine · contact{' '}
              <a
                href={buildMailtoHref(license.contactEmail, license.machineId)}
                className="text-primary hover:underline font-medium"
              >
                {license.contactEmail}
              </a>{' '}
              for full license)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLicenseModal(true)}
              className="h-6 px-2.5 rounded border border-primary/40 bg-primary-soft text-primary font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-primary hover:text-white transition-colors cursor-pointer"
            >
              <KeyRound className="h-3 w-3" />
              <span>Activate License</span>
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss trial banner"
              className="text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {children}

      {/* License Activation Modal (available during trial) */}
      {showLicenseModal && license && (
        <div className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-line bg-surface-secondary/50 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm text-ink">
                <KeyRound className="h-4 w-4 text-primary" />
                <span>TradeForge License Activation</span>
              </div>
              <button
                type="button"
                onClick={() => setShowLicenseModal(false)}
                aria-label="Close license modal"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-lg border border-line bg-surface-secondary/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Status</span>
                  <span className="font-semibold text-ink">
                    {license.planLabel} ({license.daysRemaining}d left)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Machine ID</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-ink">{license.machineId}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(license.machineId, 'id')}
                      className="text-primary hover:underline cursor-pointer"
                    >
                      {copiedField === 'id' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Owner Email</span>
                  <a
                    href={buildMailtoHref(license.contactEmail, license.machineId)}
                    className="font-mono text-primary hover:underline"
                  >
                    {license.contactEmail}
                  </a>
                </div>
              </div>

              <form onSubmit={(e) => void handleActivate(e)} className="space-y-2.5">
                <label className="block font-medium text-ink">Enter License Key</label>
                <input
                  type="text"
                  value={licenseKeyInput}
                  onChange={(e) => setLicenseKeyInput(e.target.value)}
                  placeholder="Paste signed TradeForge license key..."
                  spellCheck={false}
                  className="h-9 w-full rounded-lg border border-line bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
                />
                {activationError && <div className="text-danger-ink">{activationError}</div>}
                {activationSuccess && (
                  <div className="text-success font-medium flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{activationSuccess}</span>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowLicenseModal(false)}
                    className="h-8 px-3 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!licenseKeyInput.trim() || activating}
                    className="h-8 px-4 rounded-lg bg-primary text-white font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                  >
                    {activating ? 'Activating...' : 'Activate License'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </LicenseContext.Provider>
  );
}
