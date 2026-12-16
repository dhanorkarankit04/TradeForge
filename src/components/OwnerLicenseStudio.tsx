import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ClientLicenseStatus, LicensePlanTier } from './LicenseGate';

interface IssuedLicenseRecord {
  id: string;
  licenseId?: string;
  machineId: string;
  email: string;
  plan: string;
  issuedAtUtc: string;
  expiresAtUtc: string | null;
  licenseKeyPreview: string;
}

interface OwnerStudioInfo {
  hasPrivateKey: boolean;
  keyAlgorithm?: 'RSA-2048' | 'Ed25519' | 'none';
  publicKeyB64: string;
  publicKeyLockedInRepo: boolean;
  ownerMachineId: string;
  contactEmail: string;
  issuedKeys: IssuedLicenseRecord[];
}

type ExpiryMode = 'preset' | 'custom_days' | 'custom_date';
type BindingMode = 'any' | 'machine';

interface VerifiedKeyPayload {
  application: string;
  licenseId: string | null;
  machineId: string;
  email: string | null;
  plan: LicensePlanTier;
  planLabel: string;
  expiresAt: number | null;
}

export function OwnerLicenseStudio() {
  const [status, setStatus] = useState<ClientLicenseStatus | null>(null);
  // Bearer token is strictly held in React memory — NEVER stored in localStorage/sessionStorage
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [studio, setStudio] = useState<OwnerStudioInfo | null>(null);

  // Claim / Login fields
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Key Generator fields
  const [targetPlan, setTargetPlan] = useState<LicensePlanTier>('PRO');
  const [expiryMode, setExpiryMode] = useState<ExpiryMode>('preset');
  const [presetDuration, setPresetDuration] = useState<string>('lifetime');
  const [customDays, setCustomDays] = useState<string>('14');
  const [customDate, setCustomDate] = useState<string>('');
  const [bindingMode, setBindingMode] = useState<BindingMode>('machine');
  const [targetMachineId, setTargetMachineId] = useState('');
  const [targetEmail, setTargetEmail] = useState('');

  const [issueBusy, setIssueBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [generatedKey, setGeneratedKey] = useState<{
    key: string;
    licenseId: string;
    email: string;
    machineId: string;
    plan: string;
    expiresAtUtc: string | null;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'key' | 'machine' | null>(null);
  const [applyingGenerated, setApplyingGenerated] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<string | null>(null);

  // Built-in Key Inspector / Verifier
  const [verifyKeyInput, setVerifyKeyInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<
    { valid: true; payload: VerifiedKeyPayload } | { valid: false; error: string } | null
  >(null);

  // GitHub Public-Key Lock
  const [lockingRepo, setLockingRepo] = useState(false);
  const [lockFeedback, setLockFeedback] = useState<string | null>(null);

  // Direct License Key Activation (for activating a key right inside Settings)
  const [directKeyInput, setDirectKeyInput] = useState('');
  const [directActivating, setDirectActivating] = useState(false);
  const [directActivateMsg, setDirectActivateMsg] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/license/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as ClientLicenseStatus;
      setStatus(data);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const notifyGlobalLicenseUpdate = () => {
    window.dispatchEvent(new Event('tradeforge:license-updated'));
  };

  const applyQuickPreset = (
    preset: 'trial7' | 'pro30' | 'pro365' | 'proPermanent' | 'ownerPermanent'
  ) => {
    setIssueError(null);
    setApplyFeedback(null);
    setExpiryMode('preset');
    if (preset === 'trial7') {
      setTargetPlan('TRIAL');
      setPresetDuration('7');
      setBindingMode('machine');
    } else if (preset === 'pro30') {
      setTargetPlan('PRO');
      setPresetDuration('30');
      setBindingMode('machine');
    } else if (preset === 'pro365') {
      setTargetPlan('PRO');
      setPresetDuration('365');
      setBindingMode('machine');
    } else if (preset === 'proPermanent') {
      setTargetPlan('PRO');
      setPresetDuration('lifetime');
      setBindingMode('any');
    } else if (preset === 'ownerPermanent') {
      setTargetPlan('OWNER');
      setPresetDuration('lifetime');
      setBindingMode('machine');
      if (status?.machineId) setTargetMachineId(status.machineId);
      if (status?.contactEmail) setTargetEmail(status.contactEmail);
    }
  };

  const handleCopy = async (text: string, field: 'key' | 'machine') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password.trim().length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await fetch('/api/license/owner/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as {
        token?: string;
        status?: ClientLicenseStatus;
        studio?: OwnerStudioInfo;
        error?: string;
      };
      if (!res.ok || !json.token || !json.studio) {
        setAuthError(json.error || 'Could not claim owner access.');
        return;
      }
      setOwnerToken(json.token);
      setStudio(json.studio);
      if (json.status) setStatus(json.status);
      setPassword('');
      setConfirmPassword('');
      notifyGlobalLicenseUpdate();
    } catch {
      setAuthError('Network error while setting up Owner Access.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!password.trim()) return;

    setAuthBusy(true);
    try {
      const res = await fetch('/api/license/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as {
        token?: string;
        status?: ClientLicenseStatus;
        studio?: OwnerStudioInfo;
        error?: string;
      };
      if (!res.ok || !json.token || !json.studio) {
        setAuthError(json.error || 'Incorrect owner password.');
        return;
      }
      setOwnerToken(json.token);
      setStudio(json.studio);
      if (json.status) setStatus(json.status);
      setPassword('');
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    const tok = ownerToken;
    setOwnerToken(null);
    setStudio(null);
    setGeneratedKey(null);
    setVerifyResult(null);
    if (tok) {
      try {
        await fetch('/api/license/owner/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` },
        });
      } catch {
        // ignore
      }
    }
  };

  const handleLockForGitHub = async () => {
    if (!ownerToken || lockingRepo) return;
    setLockingRepo(true);
    setLockFeedback(null);
    try {
      const res = await fetch('/api/license/owner/lock-public-key', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const json = (await res.json()) as {
        locked?: boolean;
        status?: ClientLicenseStatus;
        studio?: OwnerStudioInfo;
        error?: string;
      };
      if (!res.ok || !json.locked) {
        setLockFeedback(json.error || 'Failed to lock public key.');
        return;
      }
      if (json.studio) setStudio(json.studio);
      if (json.status) setStatus(json.status);
      setLockFeedback(
        'Public key embedded! Downloaded copies can now ONLY be unlocked by keys you sign.'
      );
      notifyGlobalLicenseUpdate();
    } catch {
      setLockFeedback('Network error while embedding public key.');
    } finally {
      setLockingRepo(false);
    }
  };

  const handleIssueKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerToken || issueBusy) return;
    setIssueError(null);
    setApplyFeedback(null);
    setGeneratedKey(null);

    const effectiveMachineId = bindingMode === 'any' ? '*' : targetMachineId.trim();
    if (bindingMode === 'machine' && !effectiveMachineId) {
      setIssueError('Enter the user Machine ID or switch Device Lock to "Any Machine (*)".');
      return;
    }

    const requestBody: Record<string, unknown> = {
      machineId: effectiveMachineId,
      email: targetEmail.trim(),
      plan: targetPlan,
    };

    if (expiryMode === 'custom_date') {
      if (!customDate.trim()) {
        setIssueError('Choose a future expiry date.');
        return;
      }
      requestBody.customExpiresAt = customDate.trim();
    } else if (expiryMode === 'custom_days') {
      const d = Number(customDays);
      if (!Number.isFinite(d) || d < 1 || d > 3650) {
        setIssueError('Custom duration must be between 1 and 3650 days.');
        return;
      }
      requestBody.durationDays = Math.round(d);
    } else {
      requestBody.durationDays =
        presetDuration === 'lifetime' ? 'lifetime' : Number(presetDuration);
    }

    setIssueBusy(true);
    try {
      const res = await fetch('/api/license/owner/issue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify(requestBody),
      });
      const rawText = await res.text();
      let json: {
        licenseKey?: string;
        record?: IssuedLicenseRecord;
        studio?: OwnerStudioInfo;
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        setIssueError(`Server returned unexpected response (HTTP ${res.status}). Please retry.`);
        return;
      }
      if (res.status === 401) {
        setOwnerToken(null);
        setStudio(null);
        setAuthError(json.error || 'Owner session expired. Please enter your Owner Password again.');
        return;
      }
      if (!res.ok || !json.licenseKey || !json.record) {
        setIssueError(json.error || `Could not generate license key (HTTP ${res.status}).`);
        return;
      }
      if (json.studio) setStudio(json.studio);
      setGeneratedKey({
        key: json.licenseKey,
        licenseId: json.record.licenseId || json.record.id,
        email: json.record.email,
        machineId: json.record.machineId,
        plan: json.record.plan,
        expiresAtUtc: json.record.expiresAtUtc,
      });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : 'Unable to reach server';
      setIssueError(`Could not reach license server (${detail}). Please refresh and try again.`);
    } finally {
      setIssueBusy(false);
    }
  };

  const handleApplyGeneratedKey = async () => {
    if (!generatedKey || applyingGenerated) return;
    setApplyingGenerated(true);
    setApplyFeedback(null);
    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: generatedKey.key }),
      });
      const json = (await res.json()) as {
        activated?: boolean;
        status?: ClientLicenseStatus;
        error?: string;
      };
      if (!res.ok || !json.activated || !json.status) {
        setApplyFeedback(json.error || 'Could not apply this key to this machine.');
        return;
      }
      setStatus(json.status);
      setApplyFeedback(`Applied ${json.status.plan} license to this device!`);
      notifyGlobalLicenseUpdate();
    } catch {
      setApplyFeedback('Network error while applying key.');
    } finally {
      setApplyingGenerated(false);
    }
  };

  const handleVerifyKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerToken || !verifyKeyInput.trim() || verifyBusy) return;
    setVerifyBusy(true);
    setVerifyResult(null);
    try {
      const res = await fetch('/api/license/owner/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ licenseKey: verifyKeyInput.trim() }),
      });
      const rawText = await res.text();
      let json: ({ valid: true; payload: VerifiedKeyPayload } | { valid: false; error: string }) | null = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        setVerifyResult({ valid: false, error: `Unexpected server response (HTTP ${res.status}).` });
        return;
      }
      if (res.status === 401) {
        setOwnerToken(null);
        setStudio(null);
        setAuthError('Owner session expired. Please sign in again.');
        return;
      }
      setVerifyResult(json);
    } catch {
      setVerifyResult({ valid: false, error: 'Could not reach license server to verify key.' });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleDirectActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = directKeyInput.trim();
    if (!cleaned || directActivating) return;
    setDirectActivating(true);
    setDirectActivateMsg(null);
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
        setDirectActivateMsg({ tone: 'err', text: json.error || 'Could not activate license key.' });
        return;
      }
      setStatus(json.status);
      setDirectKeyInput('');
      setDirectActivateMsg({
        tone: 'ok',
        text: `Activated ${json.status.plan} license successfully!`,
      });
      notifyGlobalLicenseUpdate();
    } catch {
      setDirectActivateMsg({ tone: 'err', text: 'Network error while activating license key.' });
    } finally {
      setDirectActivating(false);
    }
  };

  if (!status) return null;

  const canApplyGeneratedToSelf =
    generatedKey &&
    (generatedKey.machineId === '*' ||
      generatedKey.machineId.toUpperCase() === status.machineId.toUpperCase());

  return (
    <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>License &amp; Owner Key Generator</span>
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Server-verified {status.keyAlgorithm !== 'none' ? status.keyAlgorithm : 'asymmetric'} cryptographic licensing — private signing keys never leave the backend.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-md border border-primary/35 bg-primary-soft/60 text-primary">
            {status.plan} ·{' '}
            {status.status === 'licensed' || status.status === 'owner'
              ? 'Verified'
              : status.planLabel}
          </span>
          {ownerToken && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="h-7 px-2.5 rounded-md border border-line text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              <span>Lock Generator</span>
            </button>
          )}
        </div>
      </div>

      {/* Verified License & Active Feature Entitlements Summary */}
      <div className="rounded-lg border border-line bg-surface-secondary/35 p-3.5 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {status.licenseId && (
              <span className="text-ink-muted">
                License ID: <strong className="font-mono text-ink select-all">{status.licenseId}</strong>
              </span>
            )}
            <span className="text-ink-muted inline-flex items-center gap-1.5">
              Machine ID: <strong className="font-mono text-ink select-all">{status.machineId}</strong>
              <button
                type="button"
                onClick={() => void handleCopy(status.machineId, 'machine')}
                className="text-primary hover:underline text-[11px] cursor-pointer"
              >
                {copiedField === 'machine' ? 'Copied' : 'Copy'}
              </button>
            </span>
            <span className="text-ink-muted">
              Valid Until:{' '}
              <strong className="font-mono text-ink">
                {status.expiresAtUtc ? status.expiresAtUtc.slice(0, 10) : 'No Expiry'}
              </strong>
            </span>
          </div>
          {status.publicKeyLockedInRepo && (
            <span className="text-success font-medium inline-flex items-center gap-1 text-[11px]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {status.keyAlgorithm !== 'none'
                ? `${status.keyAlgorithm} Public Key Active`
                : 'Public Key Active'}
            </span>
          )}
        </div>

        {status.features && (
          <div className="pt-2 border-t border-line/60 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
            {(
              [
                ['Chartink Screener', status.features.chartinkScreener],
                ['5m Intraday', status.features.intraday5m],
                ['AI Research', status.features.aiResearch],
                ['PDF Exports', status.features.pdfReports],
                ['Backtesting', status.features.backtesting],
                [`Universe (${status.features.maxUniverseSize})`, status.features.maxUniverseSize > 0],
              ] as [string, boolean][]
            ).map(([label, enabled]) => (
              <span
                key={label}
                className={
                  enabled
                    ? 'text-success font-medium inline-flex items-center gap-1'
                    : 'text-ink-muted line-through'
                }
              >
                {enabled && <Check className="h-3 w-3" />}
                {label}
              </span>
            ))}
          </div>
        )}

        {status.message && status.status === 'trial_active' && (
          <div className="pt-2 border-t border-line/60 text-[11px] text-ink-muted">
            {status.message}
          </div>
        )}
      </div>

      {/* Direct License Key Activation (for activating any key directly in Settings) */}
      {status.status === 'trial_active' && (
        <form
          onSubmit={(e) => void handleDirectActivate(e)}
          className="rounded-lg border border-line p-3.5 space-y-2 text-xs"
        >
          <label className="block font-semibold text-ink">Activate a License Key on This Device</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={directKeyInput}
              onChange={(e) => setDirectKeyInput(e.target.value)}
              placeholder="Paste your signed license key (starts with eyJ...)"
              spellCheck={false}
              className="h-9 flex-1 min-w-[240px] rounded-lg border border-line bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!directKeyInput.trim() || directActivating}
              className="h-9 px-4 rounded-lg bg-primary text-white font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer shrink-0"
            >
              {directActivating ? 'Verifying...' : 'Activate Key'}
            </button>
          </div>
          {directActivateMsg && (
            <div
              className={
                directActivateMsg.tone === 'ok'
                  ? 'text-success font-medium'
                  : 'text-danger-ink font-medium'
              }
            >
              {directActivateMsg.text}
            </div>
          )}
        </form>
      )}

      {/* State A: First-Run Owner Setup */}
      {!ownerToken && status.canClaimOwner && (
        <form
          onSubmit={(e) => void handleClaimOwner(e)}
          className="rounded-xl border border-primary/40 bg-primary-soft/20 p-4 space-y-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-ink">
                One-Time Owner Setup — Unlock License Key Generator
              </div>
              <p className="text-ink-muted mt-0.5 leading-relaxed">
                Set your Owner Password once to unlock the built-in License Key Generator and activate Lifetime Owner Access on your device. Uses your configured server RSA keypair (or generates a fresh RSA-2048 pair automatically).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create Owner Password (min 8 chars)"
              autoComplete="new-password"
              className="h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink focus:outline-none focus:border-primary"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm Owner Password"
              autoComplete="new-password"
              className="h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink focus:outline-none focus:border-primary"
            />
          </div>

          {authError && <div className="text-danger-ink font-medium">{authError}</div>}

          <button
            type="submit"
            disabled={authBusy || !password || !confirmPassword}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            {authBusy ? 'Setting Up Owner Key Studio...' : 'Set Owner Password & Open Key Generator'}
          </button>
        </form>
      )}

      {/* State B: Owner Sign-In */}
      {!ownerToken && status.ownerClaimed && (
        <form
          onSubmit={(e) => void handleOwnerLogin(e)}
          className="rounded-xl border border-line bg-surface-secondary/25 p-4 space-y-2.5 text-xs"
        >
          <div className="font-semibold text-ink">Owner Sign-In (License Key Generator)</div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your Owner Password"
                autoComplete="current-password"
                className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink focus:outline-none focus:border-primary"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy || !password.trim()}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              {authBusy ? 'Unlocking...' : 'Open Key Generator'}
            </button>
          </div>
          {authError && <div className="text-danger-ink font-medium">{authError}</div>}
        </form>
      )}

      {/* State C: Authenticated Owner License Key Generator */}
      {ownerToken && studio && (
        <div className="space-y-4 pt-1 text-xs">
          {/* Signing Readiness & GitHub Lock Banner */}
          <div className="rounded-xl border border-line bg-surface-secondary/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-xl">
              <div className="font-semibold text-ink flex items-center gap-1.5">
                {studio.hasPrivateKey ? (
                  <ShieldCheck className="h-4 w-4 text-success" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-danger-ink" />
                )}
                <span>
                  {studio.hasPrivateKey
                    ? `Server Signing Ready (${studio.keyAlgorithm ?? 'RSA-2048'} Private Key Loaded)`
                    : 'Private Signing Key Missing on Server'}
                </span>
              </div>
              <p className="text-[11px] text-ink-muted leading-relaxed">
                {studio.publicKeyLockedInRepo
                  ? 'Public verification key is active. Keys generated below are cryptographically signed on the server without exposing your private key.'
                  : 'Click "Lock Build for GitHub" once before publishing so downloaded copies only contain your public verification key.'}
              </p>
              {lockFeedback && <div className="text-success font-medium pt-0.5">{lockFeedback}</div>}
            </div>

            {!studio.publicKeyLockedInRepo && studio.hasPrivateKey && (
              <button
                type="button"
                onClick={() => void handleLockForGitHub()}
                disabled={lockingRepo}
                className="h-8 px-3 rounded-lg bg-primary text-white font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {lockingRepo ? 'Locking...' : 'Lock Build for GitHub'}
              </button>
            )}
          </div>

          {/* Interactive License Key Generator Form */}
          <form onSubmit={(e) => void handleIssueKey(e)} className="rounded-xl border border-line p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-sm text-ink">
                Generate &amp; Sign Custom License Key
              </div>
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['trial7', '7-Day Trial'],
                    ['pro30', '30-Day Pro'],
                    ['pro365', '1-Year Pro'],
                    ['proPermanent', 'Permanent Pro'],
                    ['ownerPermanent', 'My Owner Key'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyQuickPreset(id)}
                    className="h-7 px-2.5 rounded-md border border-line bg-surface-secondary/50 hover:border-primary hover:text-primary text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Plan Tier */}
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  License Plan
                </label>
                <select
                  value={targetPlan}
                  onChange={(e) => setTargetPlan(e.target.value as LicensePlanTier)}
                  className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
                >
                  <option value="TRIAL">TRIAL (Evaluation Access)</option>
                  <option value="BASIC">BASIC (Core Screener, 50 Stocks)</option>
                  <option value="PRO">PRO (All Features, 5m, AI &amp; PDF)</option>
                  <option value="ENTERPRISE">ENTERPRISE (Full Suite)</option>
                  <option value="OWNER">OWNER (Creator Lifetime)</option>
                </select>
              </div>

              {/* Expiry Mode */}
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  Duration / Expiry Type
                </label>
                <div className="inline-flex w-full rounded-lg border border-line bg-surface-secondary/50 p-0.5 text-[11px]">
                  {(
                    [
                      ['preset', 'Preset'],
                      ['custom_days', 'Custom Days'],
                      ['custom_date', 'Exact Date'],
                    ] as [ExpiryMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setExpiryMode(mode)}
                      className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                        expiryMode === mode
                          ? 'bg-surface text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Expiry Value */}
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  {expiryMode === 'preset'
                    ? 'Validity Period'
                    : expiryMode === 'custom_days'
                      ? 'Number of Days (1–3650)'
                      : 'Expiry Date (UTC)'}
                </label>
                {expiryMode === 'preset' && (
                  <select
                    value={presetDuration}
                    onChange={(e) => setPresetDuration(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
                  >
                    <option value="7">7 Days (1-Week Trial)</option>
                    <option value="14">14 Days (2-Week Trial)</option>
                    <option value="30">30 Days (1 Month)</option>
                    <option value="90">90 Days (Quarter)</option>
                    <option value="365">365 Days (1 Year)</option>
                    <option value="lifetime">Permanent (Valid Until 2099)</option>
                  </select>
                )}
                {expiryMode === 'custom_days' && (
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={customDays}
                    onChange={(e) => setCustomDays(e.target.value)}
                    placeholder="e.g. 21"
                    className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 font-mono text-xs text-ink focus:outline-none focus:border-primary"
                  />
                )}
                {expiryMode === 'custom_date' && (
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                    <input
                      type="date"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-2.5 font-mono text-xs text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              {/* Device Binding Mode */}
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  Device Lock
                </label>
                <div className="inline-flex w-full rounded-lg border border-line bg-surface-secondary/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBindingMode('machine')}
                    className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer ${
                      bindingMode === 'machine'
                        ? 'bg-surface text-primary font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Specific Machine
                  </button>
                  <button
                    type="button"
                    onClick={() => setBindingMode('any')}
                    className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer ${
                      bindingMode === 'any'
                        ? 'bg-surface text-primary font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Any Machine (*)
                  </button>
                </div>
              </div>

              {/* Machine ID Input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-ink-muted">
                    Target Machine ID
                  </label>
                  {bindingMode === 'machine' && (
                    <button
                      type="button"
                      onClick={() => setTargetMachineId(status.machineId)}
                      className="text-[10.5px] text-primary hover:underline cursor-pointer"
                    >
                      Use My Machine ID
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  disabled={bindingMode === 'any'}
                  value={bindingMode === 'any' ? '*' : targetMachineId}
                  onChange={(e) => setTargetMachineId(e.target.value)}
                  placeholder="TF-A1B2-C3D4-E5F6-7890"
                  spellCheck={false}
                  className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 font-mono text-xs text-ink focus:outline-none focus:border-primary disabled:opacity-50"
                />
              </div>

              {/* Optional Recipient Email */}
              <div>
                <label className="block text-[11px] font-medium text-ink-muted mb-1">
                  Recipient Email (optional)
                </label>
                <input
                  type="email"
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            {issueError && <div className="text-danger-ink font-medium">{issueError}</div>}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={issueBusy || !studio.hasPrivateKey}
                className="h-9 px-4 rounded-lg bg-primary text-white font-semibold hover:opacity-95 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{issueBusy ? 'Signing License Key...' : 'Generate & Sign License Key'}</span>
              </button>
              <span className="text-[11px] text-ink-muted">
                Signed on server with {studio.keyAlgorithm ?? 'RSA-2048'} SHA-256.
              </span>
            </div>

            {/* Generated Key Result Box */}
            {generatedKey && (
              <div className="mt-3 rounded-xl border border-success/45 bg-success/5 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-success flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        Signed {generatedKey.plan} Key Generated · Expires{' '}
                        {generatedKey.expiresAtUtc ? generatedKey.expiresAtUtc.slice(0, 10) : 'Never'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-ink-muted">
                      ID: {generatedKey.licenseId} · Machine: {generatedKey.machineId} · Email:{' '}
                      {generatedKey.email}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy(generatedKey.key, 'key')}
                      className="h-7 px-2.5 rounded-md border border-line bg-surface hover:border-primary hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedField === 'key' ? (
                        <Check className="h-3 w-3 text-success" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedField === 'key' ? 'Copied Key' : 'Copy Key'}</span>
                    </button>

                    {canApplyGeneratedToSelf && (
                      <button
                        type="button"
                        onClick={() => void handleApplyGeneratedKey()}
                        disabled={applyingGenerated}
                        className="h-7 px-2.5 rounded-md border border-success/50 bg-surface text-success hover:bg-success hover:text-white font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        <span>{applyingGenerated ? 'Applying...' : 'Apply to This App'}</span>
                      </button>
                    )}

                    <a
                      href={`mailto:${
                        generatedKey.email.includes('@') ? encodeURIComponent(generatedKey.email) : ''
                      }?subject=${encodeURIComponent(
                        `Your TradeForge ${generatedKey.plan} License Key`
                      )}&body=${encodeURIComponent(
                        `Hello,\n\nHere is your TradeForge ${generatedKey.plan} License Key (valid until ${
                          generatedKey.expiresAtUtc ? generatedKey.expiresAtUtc.slice(0, 10) : 'Permanent'
                        }):\n\n${generatedKey.key}\n\nOpen TradeForge -> Settings -> Activate License Key and paste this key.`
                      )}`}
                      className="h-7 px-2.5 rounded-md bg-primary text-white font-medium inline-flex items-center gap-1 hover:opacity-95"
                    >
                      <Mail className="h-3 w-3" />
                      <span>Email Key</span>
                    </a>
                  </div>
                </div>

                <textarea
                  readOnly
                  rows={3}
                  value={generatedKey.key}
                  className="w-full rounded-md border border-line bg-surface p-2 font-mono text-[11px] text-ink select-all"
                />

                {applyFeedback && (
                  <div className="text-success font-medium text-xs">{applyFeedback}</div>
                )}
              </div>
            )}
          </form>

          {/* Built-in Key Verifier / Inspector */}
          <form onSubmit={(e) => void handleVerifyKey(e)} className="rounded-xl border border-line p-4 space-y-2.5">
            <div className="font-semibold text-ink flex items-center gap-1.5">
              <SearchCheck className="h-4 w-4 text-primary" />
              <span>Verify &amp; Inspect Any License Key</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={verifyKeyInput}
                onChange={(e) => setVerifyKeyInput(e.target.value)}
                placeholder="Paste any TradeForge license key to verify signature & decode plan/expiry..."
                spellCheck={false}
                className="h-9 flex-1 min-w-[240px] rounded-lg border border-line bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={!verifyKeyInput.trim() || verifyBusy}
                className="h-9 px-3.5 rounded-lg border border-line bg-surface hover:border-primary hover:text-primary font-semibold cursor-pointer disabled:opacity-40"
              >
                {verifyBusy ? 'Checking...' : 'Verify Signature'}
              </button>
            </div>
            {verifyResult && (
              verifyResult.valid ? (
                <div className="rounded-lg border border-success/40 bg-success/5 px-3 py-2 text-[11.5px] text-success space-y-0.5">
                  <div className="font-semibold">
                    Valid Signature · Plan: {verifyResult.payload.plan} · Expires:{' '}
                    {verifyResult.payload.expiresAt
                      ? new Date(verifyResult.payload.expiresAt).toISOString().slice(0, 10)
                      : 'Permanent'}
                  </div>
                  <div className="font-mono text-ink-muted text-[11px]">
                    License ID: {verifyResult.payload.licenseId ?? '—'} · Machine:{' '}
                    {verifyResult.payload.machineId} · Email: {verifyResult.payload.email ?? '—'}
                  </div>
                </div>
              ) : (
                <div className="text-danger-ink font-medium">{verifyResult.error}</div>
              )
            )}
          </form>

          {/* Issued Keys Log */}
          {studio.issuedKeys.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Recently Generated Keys ({studio.issuedKeys.length})
              </div>
              <div className="rounded-lg border border-line divide-y divide-line/60 overflow-hidden">
                {studio.issuedKeys.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div>
                      <span className="font-semibold text-ink">{item.plan}</span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className="text-ink">{item.email}</span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className="font-mono text-ink-muted">{item.machineId}</span>
                    </div>
                    <div className="font-mono text-ink-muted">
                      Expires {item.expiresAtUtc ? item.expiresAtUtc.slice(0, 10) : 'Never'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
