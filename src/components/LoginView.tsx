'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { Button, FieldLabel, SurfaceCard, TextInput } from '@/components/ui/Primitives';
import type { AuthStatus, AuthUser } from '@/types/catalog';

interface LoginViewProps {
  authStatus: AuthStatus;
}

export function LoginView({ authStatus }: LoginViewProps) {
  const router = useRouter();
  const isSetupMode = authStatus.needsSetup;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setError('Please enter your admin username or email.');
      return;
    }

    if (isSetupMode && trimmedUsername.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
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

    setSubmitting(true);
    try {
      const endpoint = isSetupMode ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUsername, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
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
      setError('Unable to reach authentication service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Minimal Brand Bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/images/ll_shop_logo.jpg"
              alt="LL Shop Online shop"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900 truncate">
                LL Shop Online shop
              </p>
              <p className="text-[11px] text-slate-500">Staff &amp; Admin Portal</p>
            </div>
          </div>

          <a
            href="https://ll-store-shoping.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-medium text-slate-700 hover:text-orange-700 whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Visit Storefront</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </a>
        </div>
      </header>

      {/* Main Standalone Authentication Canvas */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Editorial Store Context */}
          <div className="lg:col-span-5 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-700">
              <span className="w-2 h-2 rounded-full bg-orange-600" aria-hidden="true" />
              Admin Authentication
            </div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              {isSetupMode
                ? 'Initialize Store Administrator Access'
                : 'Sign in to manage LL Shop'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isSetupMode
                ? 'Set up your primary administrator credentials to manage products, LKR pricing, categories, and live storefront inventory.'
                : 'Protected catalog management for LL Shop Online shop. All sessions are encrypted and verified server-side.'}
            </p>
            <div className="hidden lg:block pt-2 border-t border-slate-200 space-y-2 text-xs text-slate-500">
              <p>Protected access for catalog, inventory, and store settings.</p>
              <p>Connected to PostgreSQL session and catalog storage.</p>
            </div>
          </div>

          {/* Dedicated Login Card */}
          <div className="lg:col-span-7">
            <SurfaceCard className="p-6 sm:p-8 shadow-xs">
              <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  {isSetupMode ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="font-[family-name:var(--font-display)] text-base sm:text-lg font-bold text-slate-900">
                    {isSetupMode ? 'Create Admin Account' : 'Administrator Login'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isSetupMode
                      ? 'Choose a username and a strong password (minimum 8 characters).'
                      : 'Enter your staff username or email and password to continue.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <FieldLabel htmlFor="admin-username">Username or Email</FieldLabel>
                  <TextInput
                    id="admin-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    placeholder="admin or staff@llshop.lk"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError(null);
                    }}
                    required
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="admin-password">Password</FieldLabel>
                  <div className="relative">
                    <TextInput
                      id="admin-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      className="pr-12"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute right-0 top-0 bottom-0 min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer rounded-r-lg"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isSetupMode ? (
                  <div>
                    <FieldLabel htmlFor="admin-confirm-password">Confirm Password</FieldLabel>
                    <div className="relative">
                      <TextInput
                        id="admin-confirm-password"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        className="pr-12"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        aria-pressed={showConfirmPassword}
                        className="absolute right-0 top-0 bottom-0 min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer rounded-r-lg"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-[#E40014]"
                  >
                    {error}
                  </div>
                ) : null}

                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting
                    ? isSetupMode
                      ? 'Creating Account...'
                      : 'Signing In...'
                    : isSetupMode
                      ? 'Create Admin & Open Dashboard'
                      : 'Sign In to Dashboard'}
                </Button>
              </form>
            </SurfaceCard>
          </div>
        </div>
      </main>
    </div>
  );
}
