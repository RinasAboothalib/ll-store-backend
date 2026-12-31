import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Globe, KeyRound, RotateCcw, Upload } from 'lucide-react';
import {
  exportProductsToCsv,
  normalizeStoreSettings,
  triggerFileDownload,
} from '../lib/catalogRepository';
import { CatalogSnapshot, StoreSettings } from '../types/catalog';
import { AuthSession } from './LoginView';
import { ConfirmDialog } from './ui/Primitives';

interface StoreDetailsViewProps {
  snapshot: CatalogSnapshot;
  authSession?: AuthSession;
  onSessionUpdate?: (session: AuthSession) => void;
  onSaveSettings: (settings: StoreSettings) => void;
  onRestoreBackup: (backup: CatalogSnapshot) => void;
  onResetDemo: () => void;
  onNotifyError: (title: string, description?: string) => void;
  onNotifySuccess?: (title: string, description?: string) => void;
}

const CURRENCIES = [
  { code: 'LKR', symbol: 'LKR ', label: 'LKR — Sri Lankan Rupee' },
  { code: 'USD', symbol: '$', label: 'USD — US Dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR — Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP — British Pound (£)' },
  { code: 'INR', symbol: '₹', label: 'INR — Indian Rupee (₹)' },
  { code: 'AED', symbol: 'د.إ', label: 'AED — UAE Dirham' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD — Canadian Dollar (CA$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD — Australian Dollar (A$)' },
  { code: 'JPY', symbol: '¥', label: 'JPY — Japanese Yen (¥)' },
];

export function StoreDetailsView({
  snapshot,
  authSession,
  onSessionUpdate,
  onSaveSettings,
  onRestoreBackup,
  onResetDemo,
  onNotifyError,
  onNotifySuccess,
}: StoreDetailsViewProps) {
  const [form, setForm] = useState<StoreSettings>(snapshot.settings);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [copiedApiUrl, setCopiedApiUrl] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const catalogApiUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/catalog` : '/api/catalog';

  const handleCopyApiUrl = async () => {
    try {
      await navigator.clipboard.writeText(catalogApiUrl);
      setCopiedApiUrl(true);
      window.setTimeout(() => setCopiedApiUrl(false), 2000);
    } catch {
      onNotifyError('Copy failed', 'Select and copy the storefront API URL manually.');
    }
  };

  useEffect(() => {
    setForm(snapshot.settings);
  }, [snapshot.settings]);

  const isDirty = JSON.stringify(form) !== JSON.stringify(snapshot.settings);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.storeName.trim()) nextErrors.storeName = 'Store name is required.';
    if (form.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      nextErrors.contactEmail = 'Enter a valid email address.';
    }
    if (form.freeShippingThreshold < 0) {
      nextErrors.freeShippingThreshold = 'Threshold cannot be negative.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onSaveSettings(normalizeStoreSettings(form));
  };

  const handleExportBackup = () => {
    triggerFileDownload(
      'll-store-catalog-backup.json',
      JSON.stringify(snapshot, null, 2),
      'application/json'
    );
  };

  const handleExportCsv = () => {
    const csv = exportProductsToCsv(
      snapshot.products,
      snapshot.categories,
      snapshot.collections
    );
    triggerFileDownload('ll-store-products.csv', csv, 'text/csv');
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<CatalogSnapshot>;
      if (
        !Array.isArray(parsed.products) ||
        !Array.isArray(parsed.categories) ||
        !Array.isArray(parsed.collections) ||
        !parsed.settings
      ) {
        onNotifyError(
          'Invalid backup file',
          'Upload a JSON backup previously exported from LL-Store Admin.'
        );
        return;
      }
      onRestoreBackup({
        version: parsed.version ?? 1,
        products: parsed.products,
        categories: parsed.categories,
        collections: parsed.collections,
        settings: parsed.settings,
      });
    } catch {
      onNotifyError('Restore failed', 'Could not read the selected JSON backup file.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSession) return;
    setPwError(null);

    if (!currentPassword || !newPassword) {
      setPwError('Enter both your current password and new password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSubmitting(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authSession.token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        source?: 'env' | 'setup';
        error?: string;
      };
      if (!res.ok || !payload.token || !payload.username) {
        setPwError(payload.error || 'Could not update password.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSessionUpdate?.({
        token: payload.token,
        username: payload.username,
        expiresAt: payload.expiresAt ?? authSession.expiresAt,
        source: payload.source ?? authSession.source,
      });
      onNotifySuccess?.('Password updated', 'Your admin sign-in password has been changed.');
    } catch {
      setPwError('Network error while updating password.');
    } finally {
      setPwSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Store Details</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update storefront profile information, currency formatting, shipping notices, and local catalog backups
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identity */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Store Profile</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="store-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Store Name <span className="text-[#E40014]">*</span>
              </label>
              <input
                id="store-name"
                type="text"
                value={form.storeName}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, storeName: e.target.value }));
                  if (errors.storeName) setErrors((prev) => ({ ...prev, storeName: '' }));
                }}
                className={`w-full px-3 py-2 text-sm bg-white border rounded-md ${
                  errors.storeName ? 'border-[#E40014]' : 'border-slate-200'
                }`}
              />
              {errors.storeName && (
                <p className="mt-1 text-xs text-[#E40014]">{errors.storeName}</p>
              )}
            </div>

            <div>
              <label htmlFor="store-currency" className="block text-xs font-medium text-slate-700 mb-1.5">
                Currency
              </label>
              <select
                id="store-currency"
                value={form.currencyCode}
                onChange={(e) => {
                  const chosen = CURRENCIES.find((c) => c.code === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    currencyCode: e.target.value,
                    currencySymbol: chosen?.symbol ?? prev.currencySymbol,
                  }));
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md cursor-pointer"
              >
                {CURRENCIES.map((cur) => (
                  <option key={cur.code} value={cur.code}>
                    {cur.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="store-tagline" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tagline
            </label>
            <input
              id="store-tagline"
              type="text"
              value={form.tagline}
              onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="store-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Contact Email
              </label>
              <input
                id="store-email"
                type="email"
                value={form.contactEmail}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, contactEmail: e.target.value }));
                  if (errors.contactEmail) setErrors((prev) => ({ ...prev, contactEmail: '' }));
                }}
                className={`w-full px-3 py-2 text-sm bg-white border rounded-md ${
                  errors.contactEmail ? 'border-[#E40014]' : 'border-slate-200'
                }`}
              />
              {errors.contactEmail && (
                <p className="mt-1 text-xs text-[#E40014]">{errors.contactEmail}</p>
              )}
            </div>

            <div>
              <label htmlFor="store-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                WhatsApp & Support Phone
              </label>
              <input
                id="store-phone"
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
                placeholder="+94 772609586"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div>
            <label htmlFor="store-address" className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Address
            </label>
            <input
              id="store-address"
              type="text"
              value={form.address}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
            />
          </div>
        </section>

        {/* Shipping & Announcement */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Storefront Notice, Delivery & COD</h2>

          <div>
            <label htmlFor="store-announcement" className="block text-xs font-medium text-slate-700 mb-1.5">
              Announcement Banner Text
            </label>
            <input
              id="store-announcement"
              type="text"
              value={form.announcementText}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, announcementText: e.target.value }))
              }
              placeholder="Free island-wide delivery on orders over LKR 15,000 · Add to cart & order easily on WhatsApp"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="store-shipping" className="block text-xs font-medium text-slate-700 mb-1.5">
                Free Delivery Above ({form.currencyCode})
              </label>
              <input
                id="store-shipping"
                type="number"
                min={0}
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    freeShippingThreshold: Math.max(0, parseFloat(e.target.value) || 0),
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label htmlFor="store-flat-fee" className="block text-xs font-medium text-slate-700 mb-1.5">
                Flat Delivery Fee ({form.currencyCode})
              </label>
              <input
                id="store-flat-fee"
                type="number"
                min={0}
                value={form.flatShippingFee}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    flatShippingFee: Math.max(0, parseFloat(e.target.value) || 0),
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label htmlFor="store-cod-max" className="block text-xs font-medium text-slate-700 mb-1.5">
                Cash on Delivery Max ({form.currencyCode})
              </label>
              <input
                id="store-cod-max"
                type="number"
                min={0}
                value={form.codMaxAmount}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    codMaxAmount: Math.max(0, parseFloat(e.target.value) || 0),
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>
          </div>
        </section>

        {/* Social Links */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Social & Web Links</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['website', 'instagram', 'facebook', 'twitter'] as const).map((field) => (
              <div key={field}>
                <label
                  htmlFor={`social-${field}`}
                  className="block text-xs font-medium text-slate-700 mb-1.5 capitalize"
                >
                  {field === 'twitter' ? 'X / Twitter' : field}
                </label>
                <input
                  id={`social-${field}`}
                  type="url"
                  value={form.socialLinks[field]}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      socialLinks: { ...prev.socialLinks, [field]: e.target.value },
                    }))
                  }
                  placeholder="https://"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md placeholder:text-slate-400"
                />
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setForm(snapshot.settings);
                setErrors({});
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Discard
            </button>
          )}
          <button
            type="submit"
            disabled={!isDirty}
            className="px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Save Store Details
          </button>
        </div>
      </form>

      {/* Catalog Backup & Export */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Catalog Backup & Export</h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-2xl">
            Changes sync automatically across your workspace and live storefront API. Export a JSON snapshot or product CSV anytime for offline backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download size={14} />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download size={14} />
            Export Products CSV
          </button>
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload size={14} />
            Restore JSON Backup
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E40014] bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw size={14} />
            Reset Starter Catalog
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              void handleRestoreFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Storefront API Connection */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
            <Globe size={16} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Storefront API Connection</h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed max-w-2xl">
              Point your live storefront to this read-only JSON endpoint to load active products, categories, visible collections, and store settings automatically on every save.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="text"
            readOnly
            value={catalogApiUrl}
            aria-label="Public storefront catalog endpoint"
            className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-800"
          />
          <button
            type="button"
            onClick={() => void handleCopyApiUrl()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer shrink-0"
          >
            {copiedApiUrl ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            <span>{copiedApiUrl ? 'Copied' : 'Copy Endpoint'}</span>
          </button>
        </div>

        <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 rounded-md p-3.5 overflow-x-auto leading-relaxed">
{`const res = await fetch('${catalogApiUrl}');
const { products, categories, collections, settings } = await res.json();`}
        </pre>
      </section>

      {/* Admin Access & Password */}
      {authSession && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
              <KeyRound size={16} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Admin Access</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as <span className="font-mono text-slate-800">{authSession.username}</span>
                {authSession.source === 'firebase'
                  ? ' · Google Sign-In'
                  : authSession.source === 'env'
                  ? ' · Managed by server Secrets'
                  : ' · Managed by in-app setup'}
              </p>
            </div>
          </div>

          {authSession.source === 'firebase' ? (
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
              Your session is authenticated via Google Sign-In. Every catalog save updates your live store records securely on the server.
            </p>
          ) : authSession.source === 'env' ? (
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
              Your admin credentials are controlled by <span className="font-mono text-slate-900">ADMIN_USERNAME</span> and{' '}
              <span className="font-mono text-slate-900">ADMIN_PASSWORD</span> in{' '}
              <span className="font-medium text-slate-900">Settings → Secrets</span>. To change or reset the password, update{' '}
              <span className="font-mono text-slate-900">ADMIN_PASSWORD</span> there.
            </p>
          ) : (
            <form onSubmit={handlePasswordChange} className="space-y-4 pt-1 max-w-md">
              <div>
                <label
                  htmlFor="pw-current"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Current Password
                </label>
                <input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pw-new"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (pwError) setPwError(null);
                    }}
                    placeholder="8+ characters"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pw-confirm"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (pwError) setPwError(null);
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              {pwError && (
                <p className="text-xs font-medium text-[#E40014]">{pwError}</p>
              )}

              <button
                type="submit"
                disabled={pwSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {pwSubmitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Reset to starter catalog?"
        description="This replaces all current products, categories, collections, and store settings in this browser with the original sample items."
        confirmLabel="Reset Catalog"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          onResetDemo();
        }}
      />
    </div>
  );
}
