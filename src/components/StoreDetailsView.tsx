'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  Button,
  FieldLabel,
  SurfaceCard,
  TextArea,
  TextInput,
} from '@/components/ui/Primitives';
import { compressImageFile, triggerFileDownload } from '@/lib/catalogRepository';
import type { CatalogState, StoreSettings } from '@/types/catalog';

interface StoreDetailsViewProps {
  catalog: CatalogState;
  onSaveStore: (nextStore: StoreSettings) => void;
  onRestoreCatalogJson: (nextCatalog: CatalogState) => void;
  onResetToSeed: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function StoreDetailsView({
  catalog,
  onSaveStore,
  onRestoreCatalogJson,
  onResetToSeed,
  onNotify,
}: StoreDetailsViewProps) {
  const [form, setForm] = useState<StoreSettings>(catalog.store);
  const [copiedApi, setCopiedApi] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [updatingPw, setUpdatingPw] = useState(false);

  const publicApiUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/catalog` : '/api/catalog';

  const fetchSnippet = `const res = await fetch("${publicApiUrl}");
const { products, categories, collections, store } = await res.json();`;

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 512, 0.85);
    setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onSaveStore({
      ...form,
      updatedAt: new Date().toISOString(),
    });
  }

  function handleCopySnippet() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fetchSnippet);
      setCopiedApi(true);
      setTimeout(() => setCopiedApi(false), 1800);
    }
  }

  function handleDownloadBackup() {
    triggerFileDownload(
      `ll-shop-catalog-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(catalog, null, 2),
      'application/json'
    );
    onNotify('Full catalog backup downloaded.');
  }

  function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as CatalogState;
        if (!Array.isArray(parsed.products) || !parsed.store) {
          onNotify('Invalid catalog backup JSON file.', 'err');
          return;
        }
        onRestoreCatalogJson(parsed);
      } catch {
        onNotify('Could not parse JSON backup file.', 'err');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      onNotify('New passwords do not match.', 'err');
      return;
    }
    setUpdatingPw(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        onNotify(data.error || 'Failed to update password.', 'err');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify('Admin password updated successfully.');
    } catch {
      onNotify('Network error updating password.', 'err');
    } finally {
      setUpdatingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-slate-900">
          Store Settings &amp; API
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage LL Shop Online shop storefront configuration, Sri Lanka delivery rules, backups, and security.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SurfaceCard className="lg:col-span-2 p-5 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
            Store Identity &amp; Contact
          </h2>

          <div className="flex items-center gap-4 pb-2">
            <img
              src={form.logoUrl || '/images/ll_shop_logo.jpg'}
              alt={form.storeName}
              className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2">
              <FieldLabel htmlFor="store-logo">Brand Logo URL</FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="store-logo"
                  value={form.logoUrl}
                  onChange={(e) => setForm((p) => ({ ...p, logoUrl: e.target.value }))}
                />
                <label className="min-h-[44px] md:min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input type="file" accept="image/*" className="sr-only" onChange={handleLogoUpload} />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="store-name">Store Name</FieldLabel>
              <TextInput
                id="store-name"
                value={form.storeName}
                onChange={(e) => setForm((p) => ({ ...p, storeName: e.target.value }))}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="store-url">Storefront URL</FieldLabel>
              <TextInput
                id="store-url"
                value={form.storefrontUrl}
                onChange={(e) => setForm((p) => ({ ...p, storefrontUrl: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="store-tagline">Tagline</FieldLabel>
            <TextInput
              id="store-tagline"
              value={form.tagline}
              onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
            />
          </div>

          <div>
            <FieldLabel htmlFor="store-announcement">Top Announcement Banner</FieldLabel>
            <TextArea
              id="store-announcement"
              rows={2}
              value={form.announcementText}
              onChange={(e) => setForm((p) => ({ ...p, announcementText: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel htmlFor="store-email">Support Email</FieldLabel>
              <TextInput
                id="store-email"
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm((p) => ({ ...p, supportEmail: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="store-phone">Phone</FieldLabel>
              <TextInput
                id="store-phone"
                value={form.supportPhone}
                onChange={(e) => setForm((p) => ({ ...p, supportPhone: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="store-whatsapp">WhatsApp Order Number</FieldLabel>
              <TextInput
                id="store-whatsapp"
                value={form.whatsappNumber}
                onChange={(e) => setForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="store-address">Address</FieldLabel>
              <TextInput
                id="store-address"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="store-city">City</FieldLabel>
              <TextInput
                id="store-city"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              />
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Pricing &amp; Sri Lanka Delivery
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="store-currency">Currency</FieldLabel>
                <TextInput
                  id="store-currency"
                  value={form.currency}
                  onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="store-symbol">Symbol</FieldLabel>
                <TextInput
                  id="store-symbol"
                  value={form.currencySymbol}
                  onChange={(e) => setForm((p) => ({ ...p, currencySymbol: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="store-free-ship">Free Delivery Over</FieldLabel>
              <TextInput
                id="store-free-ship"
                type="number"
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm((p) => ({ ...p, freeShippingThreshold: Number(e.target.value) }))
                }
                className="font-mono tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="store-flat-ship">Flat Delivery Fee</FieldLabel>
                <TextInput
                  id="store-flat-ship"
                  type="number"
                  value={form.flatShippingFee}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, flatShippingFee: Number(e.target.value) }))
                  }
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="store-cod">COD Limit</FieldLabel>
                <TextInput
                  id="store-cod"
                  type="number"
                  value={form.codMaxLimit}
                  onChange={(e) => setForm((p) => ({ ...p, codMaxLimit: Number(e.target.value) }))}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="store-tax">Tax Rate (%)</FieldLabel>
              <TextInput
                id="store-tax"
                type="number"
                step="any"
                value={form.taxRatePercent}
                onChange={(e) => setForm((p) => ({ ...p, taxRatePercent: Number(e.target.value) }))}
                className="font-mono tabular-nums"
              />
            </div>
          </div>

          <Button type="submit" className="w-full">
            Save Store Configuration
          </Button>
        </SurfaceCard>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Storefront API Connection */}
        <SurfaceCard className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                Storefront API Connection
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                CORS-enabled public endpoint returning active products (cost prices stripped).
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={handleCopySnippet}>
              {copiedApi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedApi ? 'Copied' : 'Copy Snippet'}
            </Button>
          </div>
          <pre className="p-3.5 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
            {fetchSnippet}
          </pre>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handleDownloadBackup}>
              <Download className="w-3.5 h-3.5" />
              Export JSON Backup
            </Button>
            <label className="min-h-[38px] md:min-h-[34px] px-3 inline-flex items-center gap-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Restore JSON
              <input type="file" accept=".json" className="sr-only" onChange={handleRestoreFile} />
            </label>
            <Button type="button" variant="ghost" size="sm" onClick={onResetToSeed}>
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default Seed
            </Button>
          </div>
        </SurfaceCard>

        {/* Admin Password Change */}
        <SurfaceCard className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-500" />
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                Admin Access Security
              </h2>
              <p className="text-xs text-slate-500">
                Update your stored administrator password (hashed with scrypt).
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <FieldLabel htmlFor="pw-current">Current Password</FieldLabel>
              <TextInput
                id="pw-current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="pw-new">New Password</FieldLabel>
                <TextInput
                  id="pw-new"
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="pw-confirm">Confirm New</FieldLabel>
                <TextInput
                  id="pw-confirm"
                  type="password"
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" variant="secondary" disabled={updatingPw}>
              {updatingPw ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </SurfaceCard>
      </div>
    </div>
  );
}
