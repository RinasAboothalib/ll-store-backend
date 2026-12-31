'use client';

import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressImageFile,
  generateId,
  getPrimaryImage,
  slugify,
} from '../lib/catalogRepository';
import { Category, Collection, Product } from '../types/catalog';
import { ConfirmDialog, EmptyState, MediaThumbnail } from './ui/Primitives';

interface CategoriesViewProps {
  initialTab?: 'categories' | 'collections';
  categories: Category[];
  collections: Collection[];
  products: Product[];
  onSaveCategory: (category: Category, isNew: boolean) => void;
  onReorderCategories: (categories: Category[]) => void;
  onDeleteCategory: (categoryId: string, reassignToId: string | null) => void;
  onSaveCollection: (collection: Collection, isNew: boolean) => void;
  onDeleteCollection: (collectionId: string) => void;
  onBrowseProducts: (filter: { categoryId?: string; collectionId?: string }) => void;
  onNotifyError: (title: string, description?: string) => void;
}

export function CategoriesView({
  initialTab = 'categories',
  categories,
  collections,
  products,
  onSaveCategory,
  onReorderCategories,
  onDeleteCategory,
  onSaveCollection,
  onDeleteCollection,
  onBrowseProducts,
  onNotifyError,
}: CategoriesViewProps) {
  const [tab, setTab] = useState<'categories' | 'collections'>(initialTab);

  // Category drawer state
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [catSlugLocked, setCatSlugLocked] = useState(false);
  const [catError, setCatError] = useState('');
  const catFileRef = useRef<HTMLInputElement | null>(null);

  // Category delete state
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>('none');

  // Collection drawer state
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [isNewCollection, setIsNewCollection] = useState(false);
  const [colSlugLocked, setColSlugLocked] = useState(false);
  const [colError, setColError] = useState('');
  const [pickerSearch, setPickerSearch] = useState('');
  const colFileRef = useRef<HTMLInputElement | null>(null);

  // Collection delete state
  const [deletingCollection, setDeletingCollection] = useState<Collection | null>(null);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.displayOrder - b.displayOrder),
    [categories]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.categoryId) {
        map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  const openNewCategory = () => {
    setIsNewCategory(true);
    setCatSlugLocked(false);
    setCatError('');
    setEditingCategory({
      id: generateId('cat'),
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      displayOrder: categories.length + 1,
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditCategory = (cat: Category) => {
    setIsNewCategory(false);
    setCatSlugLocked(true);
    setCatError('');
    setEditingCategory({ ...cat });
  };

  const moveCategory = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sortedCategories.length) return;
    const next = [...sortedCategories];
    [next[index], next[target]] = [next[target], next[index]];
    const normalized = next.map((c, idx) => ({ ...c, displayOrder: idx + 1 }));
    onReorderCategories(normalized);
  };

  const submitCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    if (!editingCategory.name.trim()) {
      setCatError('Category name is required.');
      return;
    }
    onSaveCategory(
      {
        ...editingCategory,
        name: editingCategory.name.trim(),
        slug: slugify(editingCategory.slug || editingCategory.name),
        description: editingCategory.description.trim(),
        updatedAt: new Date().toISOString(),
      },
      isNewCategory
    );
    setEditingCategory(null);
  };

  const openNewCollection = () => {
    setIsNewCollection(true);
    setColSlugLocked(false);
    setColError('');
    setPickerSearch('');
    setEditingCollection({
      id: generateId('col'),
      name: '',
      slug: '',
      description: '',
      coverImageUrl: '',
      isVisible: true,
      productIds: [],
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditCollection = (col: Collection) => {
    setIsNewCollection(false);
    setColSlugLocked(true);
    setColError('');
    setPickerSearch('');
    setEditingCollection({ ...col, productIds: [...col.productIds] });
  };

  const toggleCollectionProduct = (productId: string) => {
    setEditingCollection((prev) => {
      if (!prev) return prev;
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : [...prev.productIds, productId],
      };
    });
  };

  const submitCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCollection) return;
    if (!editingCollection.name.trim()) {
      setColError('Collection name is required.');
      return;
    }
    onSaveCollection(
      {
        ...editingCollection,
        name: editingCollection.name.trim(),
        slug: slugify(editingCollection.slug || editingCollection.name),
        description: editingCollection.description.trim(),
        updatedAt: new Date().toISOString(),
      },
      isNewCollection
    );
    setEditingCollection(null);
  };

  const uploadSingleImage = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const url = await compressImageFile(file, 900, 0.78);
      onDone(url);
    } catch (err) {
      onNotifyError(
        'Image upload failed',
        err instanceof Error ? err.message : 'Please select a valid image.'
      );
    }
  };

  const pickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
    );
  }, [products, pickerSearch]);

  const affectedDeleteCount = deletingCategory
    ? categoryCounts.get(deletingCategory.id) ?? 0
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Categories & Collections
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Structure navigation departments and curate seasonal storefront groupings
          </p>
        </div>

        <button
          type="button"
          onClick={tab === 'categories' ? openNewCategory : openNewCollection}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus size={15} />
          {tab === 'categories' ? 'Add Category' : 'Add Collection'}
        </button>
      </div>

      {/* Segmented Switcher */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md border border-slate-200/80">
        <button
          type="button"
          onClick={() => setTab('categories')}
          className={`px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'categories'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-orange-700'
          }`}
        >
          Categories
          <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
            {categories.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('collections')}
          className={`px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'collections'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-orange-700'
          }`}
        >
          Collections
          <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
            {collections.length}
          </span>
        </button>
      </div>

      {/* CATEGORIES TAB */}
      {tab === 'categories' ? (
        sortedCategories.length === 0 ? (
          <EmptyState
            icon={<Plus size={18} />}
            title="No categories yet"
            description="Create categories such as Home & Living, Electronics, or Apparel to organize your catalog."
            actionLabel="Add Category"
            onAction={openNewCategory}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {/* Mobile Touch Card List */}
            <div className="md:hidden divide-y divide-slate-200/80">
              {sortedCategories.map((cat, idx) => {
                const count = categoryCounts.get(cat.id) ?? 0;
                return (
                  <div key={cat.id} className="p-3.5 space-y-2.5">
                    <div
                      onClick={() => openEditCategory(cat)}
                      className="flex items-center gap-3 cursor-pointer"
                    >
                      <MediaThumbnail
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-12 h-12"
                        iconSize={16}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {cat.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          /{cat.slug} · <span className="font-mono tabular-nums">{count} items</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveCategory(idx, -1)}
                          aria-label={`Move ${cat.name} up`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-slate-200 rounded-md text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedCategories.length - 1}
                          onClick={() => moveCategory(idx, 1)}
                          aria-label={`Move ${cat.name} down`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-slate-200 rounded-md text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md cursor-pointer"
                        >
                          <Pencil size={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReassignTarget('none');
                            setDeletingCategory(cat);
                          }}
                          aria-label={`Delete ${cat.name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#E40014] border border-red-200 rounded-md cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3 w-20">Order</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3 hidden md:table-cell">Slug</th>
                    <th className="py-3 px-3 text-right">Products</th>
                    <th className="py-3 pl-3 pr-5 text-right w-28">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {sortedCategories.map((cat, idx) => {
                    const count = categoryCounts.get(cat.id) ?? 0;
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 pl-5 pr-3">
                          <div className="inline-flex items-center gap-1">
                            <span className="font-mono text-xs text-slate-500 tabular-nums w-4">
                              {idx + 1}
                            </span>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveCategory(idx, -1)}
                                aria-label={`Move ${cat.name} up`}
                                className="text-slate-400 hover:text-orange-700 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === sortedCategories.length - 1}
                                onClick={() => moveCategory(idx, 1)}
                                aria-label={`Move ${cat.name} down`}
                                className="text-slate-400 hover:text-orange-700 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown size={12} />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td
                          className="py-3 px-3 cursor-pointer"
                          onClick={() => openEditCategory(cat)}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <MediaThumbnail
                              src={cat.imageUrl}
                              alt={cat.name}
                              className="w-11 h-11"
                              iconSize={15}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {cat.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                                {cat.description || 'No description'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-500 hidden md:table-cell">
                          /{cat.slug}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onBrowseProducts({ categoryId: cat.id })}
                            className="font-mono text-sm text-slate-900 tabular-nums hover:underline underline-offset-4 cursor-pointer"
                          >
                            {count}
                          </button>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCategory(cat)}
                              aria-label={`Edit ${cat.name}`}
                              className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReassignTarget('none');
                                setDeletingCategory(cat);
                              }}
                              aria-label={`Delete ${cat.name}`}
                              className="p-1.5 text-slate-500 hover:text-[#E40014] hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : /* COLLECTIONS TAB */
      collections.length === 0 ? (
        <EmptyState
          icon={<Plus size={18} />}
          title="No collections yet"
          description="Group products into curated edits like Featured Essentials, New Arrivals, or Seasonal Highlights."
          actionLabel="Add Collection"
          onAction={openNewCollection}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {collections.map((col) => (
            <article
              key={col.id}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
            >
              <div
                className="aspect-[16/10] bg-slate-100 cursor-pointer overflow-hidden"
                onClick={() => openEditCollection(col)}
              >
                <MediaThumbnail
                  src={col.coverImageUrl}
                  alt={col.name}
                  className="w-full h-full border-0 rounded-none"
                  iconSize={22}
                  fallbackLabel="Add cover photo"
                />
              </div>

              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openEditCollection(col)}
                      className="text-left text-base font-semibold text-slate-900 hover:underline underline-offset-4 truncate block max-w-full cursor-pointer"
                    >
                      {col.name}
                    </button>
                    <p className="font-mono text-[11px] text-slate-500 mt-0.5 truncate">
                      /{col.slug}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      col.isVisible ? 'text-[#009767]' : 'text-slate-500'
                    }`}
                  >
                    {col.isVisible ? 'Visible' : 'Hidden'}
                  </span>
                </div>

                <p className="mt-2.5 text-xs text-slate-600 leading-relaxed line-clamp-2 flex-1">
                  {col.description || 'No description added.'}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onBrowseProducts({ collectionId: col.id })}
                    className="font-mono text-xs text-slate-700 hover:text-orange-700 hover:underline underline-offset-4 tabular-nums cursor-pointer"
                  >
                    {col.productIds.length} products
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveCollection(
                          { ...col, isVisible: !col.isVisible, updatedAt: new Date().toISOString() },
                          false
                        )
                      }
                      title={col.isVisible ? 'Hide collection' : 'Show collection'}
                      aria-label={col.isVisible ? `Hide ${col.name}` : `Show ${col.name}`}
                      className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      {col.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCollection(col)}
                      aria-label={`Edit ${col.name}`}
                      className="p-1.5 text-slate-500 hover:text-orange-700 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCollection(col)}
                      aria-label={`Delete ${col.name}`}
                      className="p-1.5 text-slate-500 hover:text-[#E40014] hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* CATEGORY SLIDE-OVER DRAWER / MOBILE SHEET */}
      {editingCategory && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-950/35"
          onClick={() => setEditingCategory(null)}
        >
          <form
            onSubmit={submitCategory}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-enter sm:animate-drawer-enter w-full sm:max-w-md max-h-[92vh] sm:max-h-none sm:h-full bg-white rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {isNewCategory ? 'New Category' : 'Edit Category'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                aria-label="Close drawer"
                className="p-1.5 text-slate-400 hover:text-orange-700 rounded cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Category Image
                </label>
                <div className="flex items-center gap-4">
                  <MediaThumbnail
                    src={editingCategory.imageUrl}
                    alt={editingCategory.name || 'Category'}
                    className="w-20 h-20"
                    iconSize={20}
                  />
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => catFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      <ImagePlus size={13} />
                      Upload Image
                    </button>
                    {editingCategory.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCategory((prev) =>
                            prev ? { ...prev, imageUrl: '' } : prev
                          )
                        }
                        className="block text-xs text-slate-500 hover:text-[#E40014] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={catFileRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      void uploadSingleImage(e.target.files?.[0], (url) =>
                        setEditingCategory((prev) => (prev ? { ...prev, imageUrl: url } : prev))
                      );
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cat-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Name <span className="text-[#E40014]">*</span>
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={editingCategory.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCatError('');
                    setEditingCategory((prev) =>
                      prev
                        ? {
                            ...prev,
                            name,
                            slug: catSlugLocked ? prev.slug : slugify(name),
                          }
                        : prev
                    );
                  }}
                  placeholder="e.g. Kitchen & Dining"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                />
                {catError && <p className="mt-1 text-xs text-[#E40014]">{catError}</p>}
              </div>

              <div>
                <label htmlFor="cat-slug" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Slug
                </label>
                <input
                  id="cat-slug"
                  type="text"
                  value={editingCategory.slug}
                  onChange={(e) => {
                    setCatSlugLocked(true);
                    setEditingCategory((prev) =>
                      prev ? { ...prev, slug: slugify(e.target.value) } : prev
                    );
                  }}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  id="cat-desc"
                  rows={3}
                  value={editingCategory.description}
                  onChange={(e) =>
                    setEditingCategory((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  placeholder="Short description shown on category landing views..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 cursor-pointer"
              >
                {isNewCategory ? 'Create Category' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* COLLECTION SLIDE-OVER DRAWER / MOBILE SHEET */}
      {editingCollection && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-950/35"
          onClick={() => setEditingCollection(null)}
        >
          <form
            onSubmit={submitCollection}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-enter sm:animate-drawer-enter w-full sm:max-w-lg max-h-[92vh] sm:max-h-none sm:h-full bg-white rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {isNewCollection ? 'New Collection' : 'Edit Collection'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingCollection(null)}
                aria-label="Close drawer"
                className="p-1.5 text-slate-400 hover:text-orange-700 rounded cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Cover Image
                </label>
                <div className="flex items-center gap-4">
                  <MediaThumbnail
                    src={editingCollection.coverImageUrl}
                    alt={editingCollection.name || 'Collection'}
                    className="w-28 h-18"
                    iconSize={18}
                  />
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => colFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      <ImagePlus size={13} />
                      Upload Cover
                    </button>
                    {editingCollection.coverImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCollection((prev) =>
                            prev ? { ...prev, coverImageUrl: '' } : prev
                          )
                        }
                        className="block text-xs text-slate-500 hover:text-[#E40014] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={colFileRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      void uploadSingleImage(e.target.files?.[0], (url) =>
                        setEditingCollection((prev) =>
                          prev ? { ...prev, coverImageUrl: url } : prev
                        )
                      );
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="col-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Name <span className="text-[#E40014]">*</span>
                  </label>
                  <input
                    id="col-name"
                    type="text"
                    value={editingCollection.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setColError('');
                      setEditingCollection((prev) =>
                        prev
                          ? {
                              ...prev,
                              name,
                              slug: colSlugLocked ? prev.slug : slugify(name),
                            }
                          : prev
                      );
                    }}
                    placeholder="e.g. Seasonal Favorites"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                  />
                  {colError && <p className="mt-1 text-xs text-[#E40014]">{colError}</p>}
                </div>

                <div>
                  <label htmlFor="col-slug" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Slug
                  </label>
                  <input
                    id="col-slug"
                    type="text"
                    value={editingCollection.slug}
                    onChange={(e) => {
                      setColSlugLocked(true);
                      setEditingCollection((prev) =>
                        prev ? { ...prev, slug: slugify(e.target.value) } : prev
                      );
                    }}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="col-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  id="col-desc"
                  rows={2}
                  value={editingCollection.description}
                  onChange={(e) =>
                    setEditingCollection((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  placeholder="Describe the theme of this curated grouping..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md resize-none"
                />
              </div>

              <label className="flex items-center justify-between gap-4 py-3 px-3.5 border border-slate-200 rounded-md cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-slate-900">Visible on storefront</p>
                  <p className="text-xs text-slate-500">
                    Hidden collections remain editable in admin only
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={editingCollection.isVisible}
                  onChange={(e) =>
                    setEditingCollection((prev) =>
                      prev ? { ...prev, isVisible: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 accent-slate-900 cursor-pointer"
                />
              </label>

              {/* Curated Product Picker */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-700">Assigned Products</p>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {editingCollection.productIds.length} selected
                  </span>
                </div>

                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Filter products to assign..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
                  {pickerProducts.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">No matching products.</p>
                  ) : (
                    pickerProducts.map((p) => {
                      const img = getPrimaryImage(p);
                      const checked = editingCollection.productIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCollectionProduct(p.id)}
                            className="rounded border-slate-300 accent-slate-900 cursor-pointer shrink-0"
                          />
                          <MediaThumbnail
                            src={img?.url}
                            alt={img?.alt ?? p.title}
                            className="w-8 h-8"
                            iconSize={12}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-900 truncate">{p.title}</p>
                            <p className="text-[11px] font-mono text-slate-500">{p.sku}</p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setEditingCollection(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 cursor-pointer"
              >
                {isNewCollection ? 'Create Collection' : 'Save Collection'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete Category Dialog */}
      <ConfirmDialog
        open={Boolean(deletingCategory)}
        title={`Delete "${deletingCategory?.name ?? ''}"?`}
        description={
          affectedDeleteCount > 0
            ? `${affectedDeleteCount} product${
                affectedDeleteCount === 1 ? ' is' : 's are'
              } currently assigned to this category. Choose where to move them before deleting.`
            : 'This category has no assigned products and will be removed permanently.'
        }
        confirmLabel="Delete Category"
        destructive
        extraContent={
          affectedDeleteCount > 0 && deletingCategory ? (
            <div>
              <label
                htmlFor="reassign-cat"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Reassign affected products to
              </label>
              <select
                id="reassign-cat"
                value={reassignTarget}
                onChange={(e) => setReassignTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
              >
                <option value="none">Leave uncategorized</option>
                {categories
                  .filter((c) => c.id !== deletingCategory.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : undefined
        }
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => {
          if (deletingCategory) {
            onDeleteCategory(
              deletingCategory.id,
              reassignTarget === 'none' ? null : reassignTarget
            );
          }
          setDeletingCategory(null);
        }}
      />

      {/* Delete Collection Dialog */}
      <ConfirmDialog
        open={Boolean(deletingCollection)}
        title={`Delete "${deletingCollection?.name ?? ''}"?`}
        description="Products inside this collection will remain in your catalog; only the collection grouping will be removed."
        confirmLabel="Delete Collection"
        destructive
        onCancel={() => setDeletingCollection(null)}
        onConfirm={() => {
          if (deletingCollection) {
            onDeleteCollection(deletingCollection.id);
          }
          setDeletingCollection(null);
        }}
      />
    </div>
  );
}
