import React, { useEffect, useState } from 'react';
import { ExternalLink, Eye, EyeOff, Lock } from 'lucide-react';
import { STORE_LOGO_URL } from '../data/seedCatalog';
import { signInWithGoogle } from '../lib/firebase';

export interface AuthSession {
  token: string;
  username: string;
  expiresAt: number;
  source?: 'env' | 'setup' | 'firebase';
}

interface LoginViewProps {
  storeName: string;
  storefrontUrl: string;
  onAuthenticated: (session: AuthSession) => void;
}

interface AuthStatus {
  configured: boolean;
  source: 'env' | 'setup' | 'none';
}

export function LoginView({ storeName, storefrontUrl, onAuthenticated }: LoginViewProps) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('Unable to reach auth service');
        const data = (await res.json()) as AuthStatus;
        if (active) setStatus(data);
      } catch {
        if (active) {
          setError('Could not connect to the sign-in service. Please refresh and try again.');
          setStatus({ configured: true, source: 'env' });
        }
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const isSetupMode = status !== null && !status.configured;

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const credential = await signInWithGoogle();
      const idToken = await credential.user.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const payload = (await res.json().catch(() => ({}))) as {
        username?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error || 'Could not verify Google sign-in.');
        return;
      }

      onAuthenticated({
        token: '',
        username: payload.username || credential.user.email || 'Admin',
        expiresAt: payload.expiresAt ?? Date.now() + 60 * 60 * 1000,
        source: 'firebase',
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Google sign-in popup was closed before completing.'
          : 'Google sign-in failed. Please try again or use your admin credentials below.';
      setError(message);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Enter both username and password.');
      return;
    }

    if (isSetupMode) {
      if (trimmedUser.length < 3) {
        setError('Username must be at least 3 characters.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isSetupMode ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUser, password }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        source?: 'env' | 'setup';
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.username) {
        setError(payload.error || 'Sign-in failed. Check your credentials and try again.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated({
        token: payload.token,
        username: payload.username,
        expiresAt: payload.expiresAt ?? Date.now() + 12 * 60 * 60 * 1000,
        source: payload.source,
      });
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F8FAFC] px-4 py-8 text-slate-900">
      <div className="w-full max-w-sm mx-auto space-y-6">
        <div className="flex flex-col items-center text-center">
          <img
            src={STORE_LOGO_URL}
            alt="LL Shop logo"
            className="h-14 w-auto object-contain rounded-md mb-4"
          />
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            {isSetupMode ? 'Set Up Admin Sign-In' : 'Admin Sign In'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {isSetupMode
              ? `Create the administrator account for ${storeName}.`
              : `Sign in to manage ${storeName} products, collections, and store details.`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <button
            type="button"
            disabled={googleLoading || submitting}
            onClick={() => void handleGoogleSignIn()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.02v3.14C3.03 21.16 7.19 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.02 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.02C.37 7.51 0 8.97 0 10.69s.37 3.18 1.02 4.48l4-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.8c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.84 1.02 6.89l4 3.14c.98-2.95 3.73-5.23 6.98-5.23z"
              />
            </svg>
            <span>{googleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Or use admin credentials
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {status === null ? (
            <div className="py-6 text-center text-sm text-slate-500">Checking sign-in status...</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {isSetupMode && (
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
                  No server secrets are configured yet. Create your admin login below, or set{' '}
                  <span className="font-mono text-slate-900">ADMIN_USERNAME</span> and{' '}
                  <span className="font-mono text-slate-900">ADMIN_PASSWORD</span> in Secrets before sharing.
                </p>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter admin username"
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={isSetupMode ? 'At least 8 characters' : 'Enter password'}
                    className="w-full min-h-[46px] pl-3.5 pr-11 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {isSetupMode && (
                <div>
                  <label
                    htmlFor="login-confirm"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="login-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Re-enter password"
                    className="w-full min-h-[46px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="text-xs font-medium text-[#E40014] bg-red-50 border border-red-200 rounded-md px-3 py-2.5 leading-snug"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-orange-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Lock size={14} />
                <span>
                  {submitting
                    ? isSetupMode
                      ? 'Saving...'
                      : 'Signing in...'
                    : isSetupMode
                    ? 'Save Admin & Continue'
                    : 'Sign In'}
                </span>
              </button>
            </form>
          )}
        </div>

        <div className="text-center">
          <a
            href={
              /^https?:\/\//i.test(storefrontUrl)
                ? storefrontUrl
                : 'https://ll-store-shoping.vercel.app/'
            }
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-orange-700 transition-colors"
          >
            <span>Back to live storefront</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>
    </div>
  );
}
