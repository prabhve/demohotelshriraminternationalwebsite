import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  firebaseProjectId,
  googleProvider,
  signInWithPopup,
} from '../../lib/firebase';
import { ADMIN_AUTHORIZED_EMAIL } from '../../types/admin';
import { formatGoogleSignInError } from '../../utils/authErrors';

interface AdminStatusPayload {
  ok?: boolean;
  adminEmail?: string;
  hasEnvPasscode?: boolean;
  vercelRuntime?: boolean;
  passcodeConfigured?: boolean;
  configured?: boolean;
  needsBootstrap?: boolean;
}

export interface AdminLoginGateProps {
  onServerAuthenticated: (token: string, email: string) => void;
  firebaseNotice?: string | null;
}

export function AdminLoginGate({
  onServerAuthenticated,
  firebaseNotice,
}: AdminLoginGateProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);
  const [vercelRuntime, setVercelRuntime] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(true);

  const [email, setEmail] = useState(ADMIN_AUTHORIZED_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [unauthorizedDomain, setUnauthorizedDomain] = useState('');
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/status', {
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!res.ok) {
          if (active) setApiAvailable(false);
          return;
        }
        const data = (await res.json()) as AdminStatusPayload;
        if (!active) return;
        setApiAvailable(true);
        setNeedsBootstrap(Boolean(data.needsBootstrap));
        setHasEnvPasscode(Boolean(data.hasEnvPasscode));
        setVercelRuntime(Boolean(data.vercelRuntime));
        setPasscodeConfigured(Boolean(data.passcodeConfigured ?? data.configured));
        if (data.adminEmail) {
          setEmail(data.adminEmail);
        }
      } catch {
        if (active) setApiAvailable(false);
      } finally {
        if (active) setStatusLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setErrorCode('');
    setUnauthorizedDomain('');
    setCopiedDomain(false);

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== ADMIN_AUTHORIZED_EMAIL.toLowerCase()) {
      setError(
        `Server passcode login is limited to ${ADMIN_AUTHORIZED_EMAIL}. Staff members should use Google Sign-In above.`
      );
      return;
    }

    if (!password) {
      setError('Please enter the configured admin passcode.');
      return;
    }

    if (needsBootstrap) {
      if (password.length < 6) {
        setError('Admin passcode must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passcodes do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (!apiAvailable) {
        setError(
          'Server authentication route is unavailable here. Use Google Sign-In above for full Cloud access.'
        );
        return;
      }

      const endpoint = needsBootstrap ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        token?: string;
        email?: string;
        needsBootstrap?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token) {
        if (data?.needsBootstrap) {
          setNeedsBootstrap(true);
          setError('First-time setup is required: enter a passcode below or sign in with Google.');
          return;
        }
        setError(data?.error || 'Invalid admin email or passcode.');
        return;
      }

      onServerAuthenticated(data.token, normalizedEmail);
    } catch {
      setError('Unable to reach server authentication. Use Google Sign-In above.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setError('');
    setErrorCode('');
    setUnauthorizedDomain('');
    setCopiedDomain(false);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const formatted = formatGoogleSignInError(err, {
        hostname: typeof window !== 'undefined' ? window.location.hostname : '',
        projectId: firebaseProjectId,
      });
      setError(formatted.message);
      setErrorCode(formatted.code);
      setUnauthorizedDomain(formatted.hostname || '');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(unauthorizedDomain);
        setCopiedDomain(true);
        window.setTimeout(() => setCopiedDomain(false), 2000);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      setError((prev) =>
        prev.includes('Select and copy')
          ? prev
          : `${prev} Select and copy the domain manually: ${unauthorizedDomain}`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2421] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto pt-4 sm:pt-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium text-[#525852] hover:text-[#202D29] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Hotel Website</span>
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-[#202D29]/12 shadow-[0_12px_36px_rgba(32,45,41,0.06)] p-6 sm:p-8 my-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#202D29]/10">
          <div>
            <p className="text-xs font-medium text-[#8C7046]">
              Hotel Shri Ram International
            </p>
            <h1 className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1">
              Operations &amp; CMS Console
            </h1>
          </div>
          <span className="w-10 h-10 bg-[#202D29] text-[#D6BE96] inline-flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </span>
        </div>

        <p className="text-xs sm:text-sm text-[#525852] leading-relaxed mt-4">
          Authorized access for hotel owner and verified staff roles (Manager,
          Reception, Housekeeping, and Content Editor).
        </p>

        {firebaseNotice && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{firebaseNotice}</span>
          </div>
        )}

        {error && (
          <div
            className="mt-4 p-3 bg-red-50 border border-red-200 text-xs text-red-800 space-y-2"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="leading-relaxed break-words">{error}</p>
                {errorCode && (
                  <p className="text-[11px] font-mono text-red-700/90">
                    Error code: {errorCode}
                  </p>
                )}
              </div>
            </div>
            {unauthorizedDomain && (
              <div className="pl-6">
                <button
                  type="button"
                  onClick={handleCopyDomain}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-red-300 hover:bg-red-100/60 text-[11px] font-medium text-red-900 transition-colors cursor-pointer"
                >
                  {copiedDomain ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied domain</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy {unauthorizedDomain}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-5">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full min-h-[48px] px-4 py-3 bg-[#202D29] hover:bg-[#2F413B] text-[#FCFAF6] text-sm font-medium transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
          >
            {googleLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening Google Sign-In...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#D6BE96]" />
                <span>Continue with Google (Owner &amp; Staff)</span>
              </>
            )}
          </button>
          <p className="mt-2 text-[11px] text-[#6F7D70] leading-relaxed">
            Recommended: Google authentication verifies your email, resolves your assigned role
            from Cloud Firestore, and unlocks persistent PMS, Enquiries, CMS, and Media access.
          </p>
        </div>

        <div className="my-5 flex items-center gap-3 text-[11px] text-[#6F7D70]">
          <span className="flex-1 h-px bg-[#202D29]/12" />
          <span>Or Owner Server Passcode</span>
          <span className="flex-1 h-px bg-[#202D29]/12" />
        </div>

        {statusLoading ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#525852]">
            <Loader2 className="w-4 h-4 animate-spin text-[#8C7046]" />
            <span>Checking server session configuration...</span>
          </div>
        ) : vercelRuntime && !passcodeConfigured ? (
          <div className="p-3.5 bg-[#F6F4EF] border border-[#202D29]/12 text-xs text-[#525852] space-y-1.5">
            <p className="font-medium text-[#202D29]">
              Passcode Login Disabled Without Env Variable
            </p>
            <p>
              To enable Owner server passcode sign-in on Vercel, add{' '}
              <code>ADMIN_PASSCODE</code> in Vercel Environment Variables. Otherwise use Google
              Sign-In above.
            </p>
          </div>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
            {needsBootstrap && (
              <div className="p-3 bg-[#F2EEE5] border border-[#A88A5C]/40 text-xs text-[#202D29] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#8C7046] shrink-0 mt-0.5" />
                <span>
                  Optional local preview passcode setup for <strong>{ADMIN_AUTHORIZED_EMAIL}</strong>.
                  In Vercel production, set <code>ADMIN_PASSCODE</code> in environment settings or
                  rely on Google Sign-In above.
                </span>
              </div>
            )}

            {hasEnvPasscode && (
              <p className="text-[11px] text-[#525852]">
                Server environment passcode configured for owner diagnostics.
              </p>
            )}

            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-medium text-[#242724] mb-1.5"
              >
                Owner Email ID
              </label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-medium text-[#242724] mb-1.5"
              >
                {needsBootstrap ? 'Set Server Passcode' : 'Server Passcode'}
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter configured passcode"
                  required
                  className="w-full h-11 pl-3.5 pr-11 bg-[#FCFAF6] border border-[#202D29]/20 text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-[#525852] hover:text-[#202D29] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsBootstrap && (
              <div>
                <label
                  htmlFor="admin-login-confirm"
                  className="block text-xs font-medium text-[#242724] mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-login-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter passcode"
                  required
                  className="w-full h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-5 py-2.5 border border-[#202D29]/25 bg-[#FCFAF6] hover:bg-[#F2EEE5] text-[#202D29] text-xs font-medium disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>
                  {needsBootstrap ? 'Initialize Server Passcode' : 'Sign In via Server Passcode'}
                </span>
              )}
            </button>
          </form>
        )}
      </div>

      <p className="max-w-md w-full mx-auto text-center text-[11px] text-[#6F7D70] pb-4">
        Hotel Shri Ram International · Protected Operations Console
      </p>
    </div>
  );
}
