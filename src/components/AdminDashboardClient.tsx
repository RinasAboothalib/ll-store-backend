'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  FolderTree,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { BulkImportModal } from '@/components/BulkImportModal';
import { CategoriesView } from '@/components/CategoriesView';
import { LoginView } from '@/components/LoginView';
import { OverviewView } from '@/components/OverviewView';
import { ProductEditor } from '@/components/ProductEditor';
import { ProductsView } from '@/components/ProductsView';
import { StoreDetailsView } from '@/components/StoreDetailsView';
import { createSeedCatalog } from '@/data/seedCatalog';
import {
  formatRelativeDate,
  loadLocalCatalog,
  saveLocalCatalog,
} from '@/lib/catalogRepository';
import type {
  AdminTab,
  AuthStatus,
  AuthUser,
  CatalogState,
  Category,
  Collection,
  Product,
  ProductStatus,
  StoreSettings,
} from '@/types/catalog';

interface ToastState {
  message: string;
  tone: 'ok' | 'err';
}

export function AdminDashboardClient() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [catalog, setCatalog] = useState<CatalogState>(() => loadLocalCatalog());
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  }, []);

  const fetchCatalogFromServer = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch('/api/admin/catalog', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as CatalogState;
      if (data && Array.isArray(data.products)) {
        setCatalog(data);
        saveLocalCatalog(data);
      }
    } catch {
      // Keep local cache if offline
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        const status = (await res.json()) as AuthStatus;
        if (!active) return;
        setAuthStatus(status);
        if (status.authenticated) {
          await fetchCatalogFromServer();
        }
      } catch {
        if (active) {
          setAuthStatus({
            authenticated: false,
            needsSetup: false,
            user: null,
            hasEnvCredentials: false,
          });
        }
      } finally {
        if (active) setLoadingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchCatalogFromServer]);

  const persistCatalog = useCallback(
    async (next: CatalogState, successMessage: string) => {
      const updated: CatalogState = {
        ...next,
        lastSyncedAt: new Date().toISOString(),
      };
      setCatalog(updated);
      saveLocalCatalog(updated);
      setSyncing(true);

      try {
        const res = await fetch('/api/admin/catalog', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updated),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          notify(err.error || 'Saved locally, but cloud sync returned an error.', 'err');
          return;
        }
        const saved = (await res.json()) as CatalogState;
        setCatalog(saved);
        saveLocalCatalog(saved);
        notify(successMessage, 'ok');
      } catch {
        notify('Saved locally. Cloud sync failed due to network error.', 'err');
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  async function handleLoginSuccess(user: AuthUser) {
    setAuthStatus({
      authenticated: true,
      needsSetup: false,
      user,
      hasEnvCredentials: user.source === 'env',
    });
    await fetchCatalogFromServer();
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    setAuthStatus((prev) =>
      prev
        ? { ...prev, authenticated: false, user: null }
        : { authenticated: false, needsSetup: false, user: null, hasEnvCredentials: false }
    );
    setEditingProduct(undefined);
  }

  function handleSaveProduct(product: Product) {
    const exists = catalog.products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? catalog.products.map((p) => (p.id === product.id ? product : p))
      : [product, ...catalog.products];

    const nextCollections = catalog.collections.map((col) => {
      const shouldContain = product.collectionIds.includes(col.id);
      const currentlyContains = col.productIds.includes(product.id);
      if (shouldContain && !currentlyContains) {
        return { ...col, productIds: [...col.productIds, product.id] };
      }
      if (!shouldContain && currentlyContains) {
        return { ...col, productIds: col.productIds.filter((id) => id !== product.id) };
      }
      return col;
    });

    setEditingProduct(undefined);
    setActiveTab('products');
    void persistCatalog(
      { ...catalog, products: nextProducts, collections: nextCollections },
      exists ? `Updated "${product.title}".` : `Created "${product.title}".`
    );
  }

  function handleDeleteProducts(ids: string[]) {
    const idSet = new Set(ids);
    const nextProducts = catalog.products.filter((p) => !idSet.has(p.id));
    const nextCollections = catalog.collections.map((c) => ({
      ...c,
      productIds: c.productIds.filter((pid) => !idSet.has(pid)),
    }));
    setEditingProduct(undefined);
    void persistCatalog(
      { ...catalog, products: nextProducts, collections: nextCollections },
      `Deleted ${ids.length} product${ids.length === 1 ? '' : 's'}.`
    );
  }

  function handleBulkStatus(ids: string[], status: ProductStatus) {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    const nextProducts = catalog.products.map((p) =>
      idSet.has(p.id) ? { ...p, status, updatedAt: now } : p
    );
    void persistCatalog(
      { ...catalog, products: nextProducts },
      `Updated ${ids.length} product${ids.length === 1 ? '' : 's'} to ${status}.`
    );
  }

  function handleImportProducts(imported: Product[]) {
    void persistCatalog(
      { ...catalog, products: [...imported, ...catalog.products] },
      `Imported ${imported.length} products.`
    );
  }

  function handleSaveCategories(nextCategories: Category[]) {
    void persistCatalog({ ...catalog, categories: nextCategories }, 'Categories updated.');
  }

  function handleSaveCollections(nextCollections: Collection[]) {
    void persistCatalog({ ...catalog, collections: nextCollections }, 'Collections updated.');
  }

  function handleSaveStore(nextStore: StoreSettings) {
    void persistCatalog({ ...catalog, store: nextStore }, 'Store settings saved.');
  }

  function handleRestoreCatalogJson(nextCatalog: CatalogState) {
    void persistCatalog(nextCatalog, 'Catalog restored from JSON backup.');
  }

  function handleResetToSeed() {
    void persistCatalog(createSeedCatalog(), 'Catalog reset to default LL Shop seed.');
  }

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
          Loading LL Shop Admin...
        </div>
      </div>
    );
  }

  if (!authStatus?.authenticated) {
    return <LoginView authStatus={authStatus!} onSuccess={handleLoginSuccess} />;
  }

  const navItems: { id: AdminTab; label: string; shortLabel: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'products', label: 'Products', shortLabel: 'Products', icon: Package },
    { id: 'categories', label: 'Categories', shortLabel: 'Categories', icon: FolderTree },
    { id: 'collections', label: 'Collections', shortLabel: 'Collections', icon: Layers },
    { id: 'store', label: 'Store & API', shortLabel: 'Settings', icon: Settings },
  ];

  function selectTab(tab: AdminTab) {
    setActiveTab(tab);
    setEditingProduct(undefined);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src={catalog.store.logoUrl || '/images/ll_shop_logo.jpg'}
            alt={catalog.store.storeName}
            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900 truncate">
              {catalog.store.storeName}
            </p>
            <p className="text-[11px] text-slate-500">Admin Console</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === 'products' ? (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {catalog.products.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <a
            href={catalog.store.storefrontUrl || 'https://ll-store-shoping.vercel.app'}
            target="_blank"
            rel="noreferrer"
            className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span>Open Storefront</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-[#E40014] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out ({authStatus.user?.username})
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={catalog.store.logoUrl || '/images/ll_shop_logo.jpg'}
            alt={catalog.store.storeName}
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
          />
          <span className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900 truncate">
            {catalog.store.storeName}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
          className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-white h-full border-l border-slate-200 p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="font-[family-name:var(--font-display)] font-bold text-sm text-slate-900">
                  Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 rounded-lg text-sm font-medium ${
                        activeTab === item.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2 pt-4 border-t border-slate-100">
              <a
                href={catalog.store.storefrontUrl || 'https://ll-store-shoping.vercel.app'}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] flex items-center justify-between px-3.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-50"
              >
                Open Public Storefront
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] flex items-center gap-2 px-3.5 rounded-lg text-xs font-medium text-[#E40014] hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content Viewport */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        {/* Desktop Top Utility Bar */}
        <div className="hidden lg:flex items-center justify-between px-8 py-3.5 bg-white border-b border-slate-200 sticky top-0 z-20">
          <div className="text-xs text-slate-500">
            Admin <span className="mx-1.5 text-slate-300">/</span>{' '}
            <span className="font-semibold text-slate-900 capitalize">
              {editingProduct !== undefined
                ? editingProduct
                  ? `Edit: ${editingProduct.title}`
                  : 'New Product'
                : activeTab}
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span>
              {syncing
                ? 'Syncing changes...'
                : loadingCatalog
                  ? 'Refreshing catalog...'
                  : `Last synced ${formatRelativeDate(catalog.lastSyncedAt)}`}
            </span>
            <button
              type="button"
              onClick={() => void fetchCatalogFromServer()}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-orange-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCatalog ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {editingProduct !== undefined ? (
            <ProductEditor
              initialProduct={editingProduct}
              categories={catalog.categories}
              collections={catalog.collections}
              currencySymbol={catalog.store.currencySymbol}
              onSave={handleSaveProduct}
              onDelete={(id) => handleDeleteProducts([id])}
              onCancel={() => setEditingProduct(undefined)}
            />
          ) : activeTab === 'overview' ? (
            <OverviewView
              catalog={catalog}
              onNavigate={selectTab}
              onEditProduct={(product) => {
                setActiveTab('products');
                setEditingProduct(product);
              }}
              onCreateProduct={() => {
                setActiveTab('products');
                setEditingProduct(null);
              }}
            />
          ) : activeTab === 'products' ? (
            <ProductsView
              products={catalog.products}
              categories={catalog.categories}
              currencySymbol={catalog.store.currencySymbol}
              onAddProduct={() => setEditingProduct(null)}
              onEditProduct={(product) => setEditingProduct(product)}
              onDeleteProducts={handleDeleteProducts}
              onBulkStatus={handleBulkStatus}
              onOpenImport={() => setImportModalOpen(true)}
            />
          ) : activeTab === 'categories' || activeTab === 'collections' ? (
            <CategoriesView
              mode={activeTab}
              categories={catalog.categories}
              collections={catalog.collections}
              products={catalog.products}
              onSaveCategories={handleSaveCategories}
              onSaveCollections={handleSaveCollections}
            />
          ) : (
            <StoreDetailsView
              catalog={catalog}
              onSaveStore={handleSaveStore}
              onRestoreCatalogJson={handleRestoreCatalogJson}
              onResetToSeed={handleResetToSeed}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16 pb-safe"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] ${
                active ? 'text-orange-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight mt-0.5">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bulk Import Modal */}
      <BulkImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        categories={catalog.categories}
        currencySymbol={catalog.store.currencySymbol}
        onImport={handleImportProducts}
      />

      {/* Toast Notification */}
      {toast ? (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 rounded-xl border text-xs font-semibold shadow-lg ${
            toast.tone === 'err'
              ? 'bg-red-50 border-red-200 text-[#E40014]'
              : 'bg-slate-900 border-slate-900 text-white'
          }`}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
