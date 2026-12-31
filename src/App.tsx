/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Store,
  X,
} from 'lucide-react';
import { BulkImportModal } from './components/BulkImportModal';
import { CategoriesView } from './components/CategoriesView';
import { AuthSession, LoginView } from './components/LoginView';
import { OverviewView } from './components/OverviewView';
import { ProductEditor } from './components/ProductEditor';
import { ProductFilterPreset, ProductsView } from './components/ProductsView';
import { StoreDetailsView } from './components/StoreDetailsView';
import { ConfirmDialog, ToastViewport } from './components/ui/Primitives';
import { STORE_LOGO_URL } from './data/seedCatalog';
import { auth, logOutFirebase } from './lib/firebase';
import {
  catalogRepository,
  generateId,
  ParsedImportRow,
  slugify,
} from './lib/catalogRepository';
import {
  CatalogSnapshot,
  Category,
  Collection,
  Product,
  ProductStatus,
  StoreSettings,
  ToastKind,
  ToastMessage,
  WorkspaceView,
} from './types/catalog';

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderKanban },
  { id: 'settings', label: 'Store Details', icon: Store },
];

export default function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [snapshot, setSnapshot] = useState<CatalogSnapshot>(() => catalogRepository.load());
  const [view, setView] = useState<WorkspaceView>('overview');
  const [categoriesTab, setCategoriesTab] = useState<'categories' | 'collections'>('categories');
  const [editingProductId, setEditingProductId] = useState<string | 'new' | null>(null);
  const [productFilterPreset, setProductFilterPreset] = useState<ProductFilterPreset | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Unsaved editor guard
  const editorDirtyRef = useRef(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  // Delete product confirmation state
  const [deleteTargetIds, setDeleteTargetIds] = useState<string[] | null>(null);

  const pushToast = useCallback((kind: ToastKind, title: string, description?: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, kind, title, description }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const getAuthToken = useCallback(async (session: AuthSession | null): Promise<string | null> => {
    if (!session) return null;
    if (session.source === 'firebase') {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) return null;
      return user.getIdToken();
    }
    return session.token || null;
  }, []);

  const syncSnapshotToServer = useCallback(
    async (next: CatalogSnapshot, sessionOverride?: AuthSession | null) => {
      const activeSession = sessionOverride ?? authSession;
      if (!activeSession) return;
      try {
        const token = await getAuthToken(activeSession);
        if (!token) return;
        const res = await fetch('/api/admin/catalog', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(next),
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          pushToast('error', 'Server sync failed', payload.error || 'Could not save to database.');
        }
      } catch {
        pushToast('error', 'Server sync failed', 'Changes saved locally; could not reach server.');
      }
    },
    [authSession, getAuthToken, pushToast]
  );

  const commitSnapshot = useCallback(
    (updater: (prev: CatalogSnapshot) => CatalogSnapshot) => {
      setSnapshot((prev) => {
        const next = updater(prev);
        const result = catalogRepository.save(next);
        if (!result.ok) {
          pushToast('error', 'Save failed', result.error);
          return prev;
        }
        void syncSnapshotToServer(next);
        return next;
      });
    },
    [pushToast, syncSnapshotToServer]
  );

  // Hydrate catalog from PostgreSQL whenever admin signs in
  useEffect(() => {
    if (!authSession) return;
    let active = true;
    const loadFromDb = async () => {
      try {
        const token = await getAuthToken(authSession);
        if (!token) return;
        const res = await fetch('/api/admin/catalog', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const remote = (await res.json()) as CatalogSnapshot;
        if (
          active &&
          Array.isArray(remote.products) &&
          Array.isArray(remote.categories) &&
          Array.isArray(remote.collections) &&
          remote.settings
        ) {
          catalogRepository.save(remote);
          setSnapshot(remote);
        }
      } catch {
        // Keep local preview cache if server is temporarily unreachable
      }
    };
    void loadFromDb();
    return () => {
      active = false;
    };
  }, [authSession, getAuthToken]);

  // Sync browser document title with edited store name
  useEffect(() => {
    document.title = `${snapshot.settings.storeName} Admin`;
  }, [snapshot.settings.storeName]);

  const handleSignOut = useCallback(async () => {
    const current = authSession;
    setAuthSession(null);
    editorDirtyRef.current = false;
    setEditingProductId(null);
    setMobileNavOpen(false);
    if (current?.source === 'firebase') {
      try {
        await logOutFirebase();
      } catch {
        // Session cleared regardless of Firebase signOut outcome
      }
      return;
    }
    if (current?.token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${current.token}` },
        });
      } catch {
        // Session cleared client-side regardless of network failure
      }
    }
  }, [authSession]);

  const runWithUnsavedGuard = useCallback((action: () => void) => {
    if (editingProductId !== null && editorDirtyRef.current) {
      setPendingNavAction(() => action);
      return;
    }
    action();
  }, [editingProductId]);

  const navigateTo = useCallback(
    (nextView: WorkspaceView) => {
      runWithUnsavedGuard(() => {
        editorDirtyRef.current = false;
        setEditingProductId(null);
        setMobileNavOpen(false);
        setView(nextView);
      });
    },
    [runWithUnsavedGuard]
  );

  const openNewProduct = useCallback(() => {
    runWithUnsavedGuard(() => {
      editorDirtyRef.current = false;
      setMobileNavOpen(false);
      setView('products');
      setEditingProductId('new');
    });
  }, [runWithUnsavedGuard]);

  const openEditProduct = useCallback(
    (productId: string) => {
      runWithUnsavedGuard(() => {
        editorDirtyRef.current = false;
        setView('products');
        setEditingProductId(productId);
      });
    },
    [runWithUnsavedGuard]
  );

  const editingProduct = useMemo(() => {
    if (!editingProductId || editingProductId === 'new') return null;
    return snapshot.products.find((p) => p.id === editingProductId) ?? null;
  }, [editingProductId, snapshot.products]);

  const existingSkus = useMemo(
    () => new Set(snapshot.products.map((p) => p.sku)),
    [snapshot.products]
  );

  // Product CRUD
  const handleSaveProduct = (product: Product, isNew: boolean) => {
    commitSnapshot((prev) => {
      const nextProducts = isNew
        ? [product, ...prev.products]
        : prev.products.map((p) => (p.id === product.id ? product : p));

      // Keep collection productIds in sync bidirectionally
      const nextCollections = prev.collections.map((col) => {
        const shouldContain = product.collectionIds.includes(col.id);
        const alreadyContains = col.productIds.includes(product.id);
        if (shouldContain && !alreadyContains) {
          return {
            ...col,
            productIds: [...col.productIds, product.id],
            updatedAt: new Date().toISOString(),
          };
        }
        if (!shouldContain && alreadyContains) {
          return {
            ...col,
            productIds: col.productIds.filter((id) => id !== product.id),
            updatedAt: new Date().toISOString(),
          };
        }
        return col;
      });

      return { ...prev, products: nextProducts, collections: nextCollections };
    });

    editorDirtyRef.current = false;
    setEditingProductId(null);
    pushToast(
      'success',
      isNew ? 'Product created' : 'Product updated',
      `"${product.title}" has been saved.`
    );
  };

  const handleDuplicateProduct = (productId: string) => {
    const source = snapshot.products.find((p) => p.id === productId);
    if (!source) return;
    const now = new Date().toISOString();
    const copyId = generateId('prod');
    const copySku = `${source.sku}-COPY`;
    const copy: Product = {
      ...source,
      id: copyId,
      title: `${source.title} (Copy)`,
      slug: `${source.slug}-copy`,
      sku: copySku,
      status: 'draft',
      images: source.images.map((img) => ({ ...img, id: generateId('img') })),
      variants: source.variants.map((v) => ({
        ...v,
        id: generateId('var'),
        sku: v.sku ? `${v.sku}-COPY` : '',
      })),
      specs: source.specs.map((s) => ({ ...s, id: generateId('spec') })),
      createdAt: now,
      updatedAt: now,
    };

    commitSnapshot((prev) => ({
      ...prev,
      products: [copy, ...prev.products],
      collections: prev.collections.map((col) =>
        copy.collectionIds.includes(col.id)
          ? { ...col, productIds: [...col.productIds, copy.id], updatedAt: now }
          : col
      ),
    }));

    editorDirtyRef.current = false;
    setView('products');
    setEditingProductId(copy.id);
    pushToast('info', 'Product duplicated', 'Opened copy as a draft for editing.');
  };

  const executeDeleteProducts = (ids: string[]) => {
    const idSet = new Set(ids);
    commitSnapshot((prev) => ({
      ...prev,
      products: prev.products.filter((p) => !idSet.has(p.id)),
      collections: prev.collections.map((col) => ({
        ...col,
        productIds: col.productIds.filter((pid) => !idSet.has(pid)),
      })),
    }));

    if (editingProductId && idSet.has(editingProductId)) {
      editorDirtyRef.current = false;
      setEditingProductId(null);
    }
    pushToast(
      'success',
      ids.length === 1 ? 'Product deleted' : `${ids.length} products deleted`
    );
  };

  const handleBulkStatus = (ids: string[], status: ProductStatus) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    commitSnapshot((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        idSet.has(p.id) ? { ...p, status, updatedAt: now } : p
      ),
    }));
    pushToast(
      'success',
      'Status updated',
      `Set ${ids.length} product${ids.length === 1 ? '' : 's'} to ${status}.`
    );
  };

  const handleBulkCategory = (ids: string[], categoryId: string | null) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    commitSnapshot((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        idSet.has(p.id) ? { ...p, categoryId, updatedAt: now } : p
      ),
    }));
    pushToast(
      'success',
      'Category updated',
      `Reassigned ${ids.length} product${ids.length === 1 ? '' : 's'}.`
    );
  };

  const handleBulkImport = (rows: ParsedImportRow[]) => {
    const now = new Date().toISOString();
    commitSnapshot((prev) => {
      const nextCategories = [...prev.categories];
      const catByName = new Map(
        nextCategories.map((c) => [c.name.toLowerCase(), c.id])
      );

      const addedProducts: Product[] = rows.map((row) => {
        let categoryId: string | null = null;
        if (row.categoryName) {
          const existing = catByName.get(row.categoryName.toLowerCase());
          if (existing) {
            categoryId = existing;
          } else {
            const newCatId = generateId('cat');
            nextCategories.push({
              id: newCatId,
              name: row.categoryName,
              slug: slugify(row.categoryName) || newCatId,
              description: '',
              imageUrl: '',
              displayOrder: nextCategories.length + 1,
              updatedAt: now,
            });
            catByName.set(row.categoryName.toLowerCase(), newCatId);
            categoryId = newCatId;
          }
        }

        const id = generateId('prod');
        return {
          id,
          title: row.title,
          slug: slugify(row.title) || id,
          sku: row.sku,
          brand: row.brand,
          description: row.description,
          price: row.price,
          compareAtPrice: row.compareAtPrice,
          stock: row.stock,
          lowStockThreshold: 5,
          status: row.status,
          categoryId,
          collectionIds: [],
          images: [],
          variants: [],
          specs: [],
          tags: row.tags,
          seoTitle: '',
          seoDescription: '',
          createdAt: now,
          updatedAt: now,
        };
      });

      return {
        ...prev,
        categories: nextCategories,
        products: [...addedProducts, ...prev.products],
      };
    });

    pushToast(
      'success',
      'Import complete',
      `Added ${rows.length} product${rows.length === 1 ? '' : 's'} to your catalog.`
    );
  };

  // Categories CRUD
  const handleSaveCategory = (category: Category, isNew: boolean) => {
    commitSnapshot((prev) => ({
      ...prev,
      categories: isNew
        ? [...prev.categories, category]
        : prev.categories.map((c) => (c.id === category.id ? category : c)),
    }));
    pushToast('success', isNew ? 'Category created' : 'Category updated', category.name);
  };

  const handleReorderCategories = (ordered: Category[]) => {
    commitSnapshot((prev) => ({ ...prev, categories: ordered }));
  };

  const handleDeleteCategory = (categoryId: string, reassignToId: string | null) => {
    const now = new Date().toISOString();
    commitSnapshot((prev) => ({
      ...prev,
      categories: prev.categories
        .filter((c) => c.id !== categoryId)
        .map((c, idx) => ({ ...c, displayOrder: idx + 1 })),
      products: prev.products.map((p) =>
        p.categoryId === categoryId
          ? { ...p, categoryId: reassignToId, updatedAt: now }
          : p
      ),
    }));
    pushToast('success', 'Category deleted');
  };

  // Collections CRUD
  const handleSaveCollection = (collection: Collection, isNew: boolean) => {
    const now = new Date().toISOString();
    commitSnapshot((prev) => {
      const nextCollections = isNew
        ? [...prev.collections, collection]
        : prev.collections.map((c) => (c.id === collection.id ? collection : c));

      const includedSet = new Set(collection.productIds);
      const nextProducts = prev.products.map((p) => {
        const shouldHave = includedSet.has(p.id);
        const alreadyHas = p.collectionIds.includes(collection.id);
        if (shouldHave && !alreadyHas) {
          return { ...p, collectionIds: [...p.collectionIds, collection.id], updatedAt: now };
        }
        if (!shouldHave && alreadyHas) {
          return {
            ...p,
            collectionIds: p.collectionIds.filter((id) => id !== collection.id),
            updatedAt: now,
          };
        }
        return p;
      });

      return { ...prev, collections: nextCollections, products: nextProducts };
    });

    pushToast('success', isNew ? 'Collection created' : 'Collection updated', collection.name);
  };

  const handleDeleteCollection = (collectionId: string) => {
    commitSnapshot((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== collectionId),
      products: prev.products.map((p) => ({
        ...p,
        collectionIds: p.collectionIds.filter((id) => id !== collectionId),
      })),
    }));
    pushToast('success', 'Collection deleted');
  };

  // Store Settings & Backups
  const handleSaveSettings = (settings: StoreSettings) => {
    commitSnapshot((prev) => ({ ...prev, settings }));
    pushToast('success', 'Store details saved');
  };

  const handleRestoreBackup = (backup: CatalogSnapshot) => {
    const res = catalogRepository.save(backup);
    if (!res.ok) {
      pushToast('error', 'Restore failed', res.error);
      return;
    }
    setSnapshot(backup);
    void syncSnapshotToServer(backup);
    pushToast(
      'success',
      'Backup restored',
      `Loaded ${backup.products.length} products and ${backup.categories.length} categories.`
    );
  };

  const handleResetDemo = () => {
    const seed = catalogRepository.reset();
    setSnapshot(seed);
    void syncSnapshotToServer(seed);
    setEditingProductId(null);
    editorDirtyRef.current = false;
    pushToast('info', 'Starter catalog restored');
  };

  // Breadcrumb label
  const breadcrumbLabel =
    view === 'overview'
      ? 'Overview'
      : view === 'products'
      ? editingProductId === 'new'
        ? 'Add Product'
        : editingProduct
        ? editingProduct.title
        : 'All Products'
      : view === 'categories'
      ? 'Categories & Collections'
      : 'Store Details';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Official LL Shop Brand Logo */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('overview')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          aria-label={`${snapshot.settings.storeName} Admin Home`}
        >
          <img
            src={STORE_LOGO_URL}
            alt="LL Shop logo"
            className="h-9 w-auto object-contain rounded shrink-0"
          />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1 text-slate-500 hover:text-orange-700 cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-orange-700 hover:bg-slate-100'
              }`}
            >
              <Icon size={16} strokeWidth={1.75} className="shrink-0" />
              <span>{item.label}</span>
              {item.id === 'products' && (
                <span
                  className={`ml-auto font-mono text-[11px] tabular-nums ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {snapshot.products.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet Footer Summary, Live Storefront Link & Sign Out */}
      <div className="px-5 py-4 border-t border-slate-200 text-xs text-slate-500 space-y-2.5">
        <div>
          <p className="font-medium text-slate-800 truncate">
            {authSession?.username ?? 'Admin'}
          </p>
          <p className="truncate mt-0.5 font-mono text-[11px] text-emerald-700">
            WhatsApp · {snapshot.settings.contactPhone || '+94 772609586'}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <a
            href={snapshot.settings.socialLinks.website || 'https://ll-store-shoping.vercel.app/'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-orange-700 transition-colors"
          >
            <span>Live Store</span>
            <ExternalLink size={12} />
          </a>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#E40014] transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (!authSession) {
    return (
      <LoginView
        storeName={snapshot.settings.storeName}
        storefrontUrl={
          snapshot.settings.socialLinks.website || 'https://ll-store-shoping.vercel.app/'
        }
        onAuthenticated={(session) => {
          setAuthSession(session);
          pushToast('success', `Welcome, ${session.username}`);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Desktop Fixed Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-950/35"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[260px] h-full bg-white border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 h-12 lg:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1.5 flex items-center justify-center text-slate-600 hover:text-orange-700 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu size={19} />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 text-sm min-w-0 whitespace-nowrap">
              <button
                type="button"
                onClick={() => navigateTo('overview')}
                className="hidden sm:inline text-slate-500 hover:text-orange-700 transition-colors cursor-pointer shrink-0"
              >
                {snapshot.settings.storeName}
              </button>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              {view === 'products' && editingProductId !== null ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      runWithUnsavedGuard(() => {
                        editorDirtyRef.current = false;
                        setEditingProductId(null);
                      })
                    }
                    className="text-slate-500 hover:text-orange-700 transition-colors cursor-pointer shrink-0"
                  >
                    Products
                  </button>
                  <span className="text-slate-300" aria-hidden="true">
                    /
                  </span>
                  <span className="font-medium text-slate-900 truncate max-w-[160px] sm:max-w-[280px]">
                    {breadcrumbLabel}
                  </span>
                </>
              ) : (
                <span className="font-display font-semibold text-slate-900 truncate">
                  {breadcrumbLabel}
                </span>
              )}
            </div>
          </div>

          {!(view === 'products' && editingProductId !== null) && (
            <button
              type="button"
              onClick={openNewProduct}
              className="inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-0 px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span className="hidden sm:inline">Add Product</span>
              <span className="sm:hidden">Add</span>
            </button>
          )}
        </header>

        {/* Active Workspace Viewport */}
        <main
          className={`flex-1 w-full max-w-[1280px] mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 ${
            view === 'products' && editingProductId !== null ? 'pb-28 lg:pb-8' : 'pb-24 lg:pb-8'
          }`}
        >
          {view === 'overview' && (
            <OverviewView
              products={snapshot.products}
              categories={snapshot.categories}
              collections={snapshot.collections}
              settings={snapshot.settings}
              onAddProduct={openNewProduct}
              onOpenProducts={(preset) => {
                setProductFilterPreset(preset ?? null);
                setEditingProductId(null);
                setView('products');
              }}
              onEditProduct={openEditProduct}
              onOpenCollections={() => {
                setCategoriesTab('collections');
                setView('categories');
              }}
            />
          )}

          {view === 'products' && editingProductId === null && (
            <ProductsView
              products={snapshot.products}
              categories={snapshot.categories}
              collections={snapshot.collections}
              settings={snapshot.settings}
              filterPreset={productFilterPreset}
              onClearPreset={() => setProductFilterPreset(null)}
              onAddProduct={openNewProduct}
              onEditProduct={openEditProduct}
              onDuplicateProduct={handleDuplicateProduct}
              onDeleteProduct={(id) => setDeleteTargetIds([id])}
              onBulkStatus={handleBulkStatus}
              onBulkCategory={handleBulkCategory}
              onBulkDelete={(ids) => setDeleteTargetIds(ids)}
              onOpenImport={() => setImportOpen(true)}
            />
          )}

          {view === 'products' && editingProductId !== null && (
            <ProductEditor
              initialProduct={editingProductId === 'new' ? null : editingProduct}
              allProducts={snapshot.products}
              categories={snapshot.categories}
              collections={snapshot.collections}
              settings={snapshot.settings}
              onSave={handleSaveProduct}
              onDuplicate={handleDuplicateProduct}
              onDelete={(id) => setDeleteTargetIds([id])}
              onBack={() =>
                runWithUnsavedGuard(() => {
                  editorDirtyRef.current = false;
                  setEditingProductId(null);
                })
              }
              onDirtyChange={(dirty) => {
                editorDirtyRef.current = dirty;
              }}
              onNotifyError={(title, desc) => pushToast('error', title, desc)}
            />
          )}

          {view === 'categories' && (
            <CategoriesView
              key={categoriesTab}
              initialTab={categoriesTab}
              categories={snapshot.categories}
              collections={snapshot.collections}
              products={snapshot.products}
              onSaveCategory={handleSaveCategory}
              onReorderCategories={handleReorderCategories}
              onDeleteCategory={handleDeleteCategory}
              onSaveCollection={handleSaveCollection}
              onDeleteCollection={handleDeleteCollection}
              onBrowseProducts={(filter) => {
                setProductFilterPreset(filter);
                setEditingProductId(null);
                setView('products');
              }}
              onNotifyError={(title, desc) => pushToast('error', title, desc)}
            />
          )}

          {view === 'settings' && (
            <StoreDetailsView
              snapshot={snapshot}
              authSession={authSession}
              onSessionUpdate={setAuthSession}
              onSaveSettings={handleSaveSettings}
              onRestoreBackup={handleRestoreBackup}
              onResetDemo={handleResetDemo}
              onNotifyError={(title, desc) => pushToast('error', title, desc)}
              onNotifySuccess={(title, desc) => pushToast('success', title, desc)}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Navigation) */}
      {!(view === 'products' && editingProductId !== null) && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 h-16 items-stretch">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              const shortLabel = item.id === 'settings' ? 'Store' : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                    active ? 'text-orange-700' : 'text-slate-500 active:text-slate-900'
                  }`}
                >
                  <Icon size={20} strokeWidth={active ? 2.1 : 1.75} />
                  <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                    {shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Bulk CSV/JSON Import Modal */}
      <BulkImportModal
        open={importOpen}
        existingSkus={existingSkus}
        currencySymbol={snapshot.settings.currencySymbol}
        onClose={() => setImportOpen(false)}
        onImport={handleBulkImport}
      />

      {/* Delete Product(s) Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTargetIds && deleteTargetIds.length > 0)}
        title={
          deleteTargetIds && deleteTargetIds.length > 1
            ? `Delete ${deleteTargetIds.length} products?`
            : 'Delete product?'
        }
        description="This permanently removes the selected listing and detaches it from any assigned collections."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTargetIds(null)}
        onConfirm={() => {
          if (deleteTargetIds) executeDeleteProducts(deleteTargetIds);
          setDeleteTargetIds(null);
        }}
      />

      {/* Unsaved Changes Guard */}
      <ConfirmDialog
        open={Boolean(pendingNavAction)}
        title="Discard unsaved changes?"
        description="You have unsaved edits on this product. Leaving now will discard those changes."
        confirmLabel="Discard Changes"
        cancelLabel="Keep Editing"
        destructive
        onCancel={() => setPendingNavAction(null)}
        onConfirm={() => {
          const action = pendingNavAction;
          setPendingNavAction(null);
          editorDirtyRef.current = false;
          if (action) action();
        }}
      />

      {/* Toast Notifications */}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
