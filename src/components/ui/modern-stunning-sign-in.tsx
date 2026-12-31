'use client';

import * as React from 'react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpRight, Eye, EyeOff, Lock, ShieldCheck, Store } from 'lucide-react';
import type { AuthStatus, AuthUser } from '@/types/catalog';

export interface SignIn1Props {
  authStatus?: AuthStatus;
  storeName?: string;
  storefrontUrl?: string;
}

const DEFAULT_AUTH_STATUS: AuthStatus = {
  authenticated: false,
  needsSetup: false,
  user: null,
  hasEnvCredentials: true,
};

const SignIn1 = ({
  authStatus = DEFAULT_AUTH_STATUS,
  storeName = 'LL Shop Online shop',
  storefrontUrl = 'https://ll-store-shoping.vercel.app',
}: SignIn1Props) => {
  const router = useRouter();
  const isSetupMode = authStatus.needsSetup;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();

    if (!trimmedUser || !password) {
      setError('Please enter both username/email and password.');
      return;
    }

    if (isSetupMode && trimmedUser.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }

    if (isSetupMode && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (isSetupMode && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const endpoint = isSetupMode ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUser, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error || 'Invalid username or password.');
        return;
      }

      router.replace('/admin/dashboard');
      router.refresh();
    } catch {
      setError('Unable to reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#121212] text-white relative overflow-hidden flex flex-col items-center justify-center px-4 py-10">
      {/* Ambient backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[540px] h-[540px] rounded-full bg-white/[0.04] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 right-1/4 w-[420px] h-[420px] rounded-full bg-orange-500/[0.06] blur-3xl"
      />

      {/* Centered glass card */}
      <div className="relative z-10 w-full max-w-sm rounded-3xl bg-gradient-to-b from-white/[0.10] via-white/[0.05] to-[#121212]/90 border border-white/10 backdrop-blur-md shadow-2xl p-7 sm:p-8 flex flex-col items-center">
        {/* Brand Logo */}
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-white/10 border border-white/15 mb-5 shadow-lg overflow-hidden">
          <img
            src="/images/ll_shop_logo.jpg"
            alt={storeName}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Title & Context */}
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400 mb-1.5">
          {isSetupMode ? (
            <ShieldCheck className="w-3.5 h-3.5 text-orange-400" />
          ) : (
            <Lock className="w-3.5 h-3.5 text-zinc-300" />
          )}
          <span>{isSetupMode ? 'Initial Admin Setup' : 'Admin Console'}</span>
        </div>

        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-white mb-1.5 text-center tracking-tight">
          {storeName}
        </h1>
        <p className="text-xs text-zinc-400 text-center mb-6">
          {isSetupMode
            ? 'Create your primary administrator credentials to get started.'
            : 'Sign in to manage products, categories, and storefront settings.'}
        </p>

        {/* Form */}
        <form onSubmit={handleSignIn} noValidate className="flex flex-col w-full gap-4">
          <div className="w-full flex flex-col gap-3">
            <div>
              <label htmlFor="admin-username" className="sr-only">
                Username or Email
              </label>
              <input
                id="admin-username"
                name="username"
                type="text"
                autoComplete="username"
                autoFocus
                placeholder="Username or email"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-white/10 border border-white/10 text-white placeholder-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/25 transition"
                required
              />
            </div>

            <div className="relative">
              <label htmlFor="admin-password" className="sr-only">
                Password
              </label>
              <input
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                placeholder="Password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                className="w-full min-h-[46px] pl-4 pr-12 py-3 rounded-xl bg-white/10 border border-white/10 text-white placeholder-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/25 transition"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-0 top-0 bottom-0 min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer rounded-r-xl transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            {isSetupMode ? (
              <div className="relative">
                <label htmlFor="admin-confirm-password" className="sr-only">
                  Confirm Password
                </label>
                <input
                  id="admin-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full min-h-[46px] pl-4 pr-12 py-3 rounded-xl bg-white/10 border border-white/10 text-white placeholder-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/25 transition"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  aria-pressed={showConfirmPassword}
                  className="absolute right-0 top-0 bottom-0 min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer rounded-r-xl transition-colors"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-400/30 text-xs font-medium text-red-300 text-left"
              >
                {error}
              </div>
            ) : null}
          </div>

          <hr className="border-white/10 my-0.5" />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 bg-white text-zinc-950 font-semibold px-5 py-3 rounded-full shadow-lg hover:bg-zinc-200 active:scale-[0.99] transition text-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span>
              {submitting
                ? isSetupMode
                  ? 'Creating Account...'
                  : 'Signing In...'
                : isSetupMode
                  ? 'Create Admin & Continue'
                  : 'Sign In to Dashboard'}
            </span>
            {!submitting ? <ArrowRight className="w-4 h-4" /> : null}
          </button>
        </form>
      </div>

      {/* Storefront Footer Link */}
      <div className="relative z-10 mt-8 flex flex-col items-center text-center gap-2">
        <p className="text-zinc-500 text-xs">
          Protected PostgreSQL session &bull; {storeName}
        </p>
        <a
          href={storefrontUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
        >
          <Store className="w-3.5 h-3.5 text-zinc-400" />
          <span>Open Public Storefront</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
        </a>
      </div>
    </div>
  );
};

export { SignIn1 };
export default SignIn1;
