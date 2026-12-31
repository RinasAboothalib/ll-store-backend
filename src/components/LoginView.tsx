'use client';

import React, { useState } from 'react';
import { Lock, ShieldCheck, Store } from 'lucide-react';
import { Button, FieldLabel, SurfaceCard, TextInput } from '@/components/ui/Primitives';
import type { AuthStatus, AuthUser } from '@/types/catalog';

interface LoginViewProps {
  authStatus: AuthStatus;
  onSuccess: (user: AuthUser) => void;
}

export function LoginView({ authStatus, onSuccess }: LoginViewProps) {
  const isSetupMode = authStatus.needsSetup;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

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
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.user) {
        setError(data.error || 'Authentication failed.');
        return;
      }

      onSuccess(data.user);
    } catch {
      setError('Network error while contacting authentication server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center gap-3.5 justify-center">
          <img
            src="/images/ll_shop_logo.jpg"
            alt="LL Shop Online shop"
            className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white"
          />
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-xl font-bold text-slate-900 tracking-tight">
              LL Shop Online shop
            </h1>
            <p className="text-xs text-slate-500">Catalog &amp; Storefront Console</p>
          </div>
        </div>

        <SurfaceCard className="p-6 sm:p-7">
          <div className="flex items-center gap-2.5 mb-5 pb-4 border-b border-slate-100">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              {isSetupMode ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                {isSetupMode ? 'Create Initial Admin Account' : 'Admin Sign In'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSetupMode
                  ? 'No environment credentials detected. Configure your primary store admin login.'
                  : 'Authenticate to edit products, pricing, and storefront settings.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="admin-username">Username</FieldLabel>
              <TextInput
                id="admin-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="Enter admin username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div>
              <FieldLabel htmlFor="admin-password">Password</FieldLabel>
              <TextInput
                id="admin-password"
                name="password"
                type="password"
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {isSetupMode ? (
              <div>
                <FieldLabel htmlFor="admin-confirm-password">Confirm Password</FieldLabel>
                <TextInput
                  id="admin-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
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
                  ? 'Create Admin & Continue'
                  : 'Sign In to Dashboard'}
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-slate-400" />
              Public Storefront
            </span>
            <a
              href="https://ll-store-shoping.vercel.app"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-slate-700 hover:text-orange-700 underline underline-offset-2"
            >
              ll-store-shoping.vercel.app
            </a>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
