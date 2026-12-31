'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, FolderPlus, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import {
  Button,
  FieldLabel,
  ModalDialog,
  StatusIndicator,
  SurfaceCard,
  TextArea,
  TextInput,
} from '@/components/ui/Primitives';
import { compressImageFile, generateId, slugify } from '@/lib/catalogRepository';
import type { Category, Collection, Product } from '@/types/catalog';

interface CategoriesViewProps {
  mode: 'categories' | 'collections';
  categories: Category[];
  collections: Collection[];
  products: Product[];
  onSaveCategories: (next: Category[]) => void;
  onSaveCollections: (next: Collection[]) => void;
}

export function CategoriesView({
  mode,
  categories,
  collections,
  products,
  onSaveCategories,
  onSaveCollections,
}: CategoriesViewProps) {
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);

  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [colModalOpen, setColModalOpen] = useState(false);

  const [catForm, setCatForm] = useState({
    name: '',
    slug: '',
    description: '',
    imageUrl: '',
    sortOrder: 0,
  });

  const [colForm, setColForm] = useState({
    title: '',
    slug: '',
    description: '',
    bannerUrl: '',
    isVisible: true,
    sortOrder: 0,
    productIds: [] as string[],
  });

  function openNewCategory() {
    setEditingCategory(null);
    setCatForm({
      name: '',
      slug: '',
      description: '',
      imageUrl: '',
      sortOrder: categories.length + 1,
    });
    setCatModalOpen(true);
  }

  function openEditCategory(cat: Category) {
    setEditingCategory(cat);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      imageUrl: cat.imageUrl || '',
      sortOrder: cat.sortOrder,
    });
    setCatModalOpen(true);
  }

  function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    const now = new Date().toISOString();
    const name = catForm.name.trim();
    if (!name) return;

    if (editingCategory) {
      onSaveCategories(
        categories.map((c) =>
          c.id === editingCategory.id
            ? {
                ...c,
                name,
                slug: slugify(catForm.slug || name),
                description: catForm.description.trim(),
                imageUrl: catForm.imageUrl.trim() || undefined,
                sortOrder: Number(catForm.sortOrder || 0),
                updatedAt: now,
              }
            : c
        )
      );
    } else {
      const next: Category = {
        id: generateId('cat'),
        name,
        slug: slugify(catForm.slug || name),
        description: catForm.description.trim(),
        imageUrl: catForm.imageUrl.trim() || undefined,
        sortOrder: Number(catForm.sortOrder || categories.length + 1),
        createdAt: now,
        updatedAt: now,
      };
      onSaveCategories([...categories, next]);
    }
    setCatModalOpen(false);
  }

  function handleDeleteCategory(id: string) {
    onSaveCategories(categories.filter((c) => c.id !== id));
  }

  function openNewCollection() {
    setEditingCollection(null);
    setColForm({
      title: '',
      slug: '',
      description: '',
      bannerUrl: '',
      isVisible: true,
      sortOrder: collections.length + 1,
      productIds: [],
    });
    setColModalOpen(true);
  }

  function openEditCollection(col: Collection) {
    setEditingCollection(col);
    setColForm({
      title: col.title,
      slug: col.slug,
      description: col.description,
      bannerUrl: col.bannerUrl || '',
      isVisible: col.isVisible,
      sortOrder: col.sortOrder,
      productIds: [...col.productIds],
    });
    setColModalOpen(true);
  }

  function handleSaveCollection(e: React.FormEvent) {
    e.preventDefault();
    const now = new Date().toISOString();
    const title = colForm.title.trim();
    if (!title) return;

    if (editingCollection) {
      onSaveCollections(
        collections.map((c) =>
          c.id === editingCollection.id
            ? {
                ...c,
                title,
                slug: slugify(colForm.slug || title),
                description: colForm.description.trim(),
                bannerUrl: colForm.bannerUrl.trim() || undefined,
                isVisible: colForm.isVisible,
                sortOrder: Number(colForm.sortOrder || 0),
                productIds: colForm.productIds,
                updatedAt: now,
              }
            : c
        )
      );
    } else {
      const next: Collection = {
        id: generateId('col'),
        title,
        slug: slugify(colForm.slug || title),
        description: colForm.description.trim(),
        bannerUrl: colForm.bannerUrl.trim() || undefined,
        isVisible: colForm.isVisible,
        sortOrder: Number(colForm.sortOrder || collections.length + 1),
        productIds: colForm.productIds,
        createdAt: now,
        updatedAt: now,
      };
      onSaveCollections([...collections, next]);
    }
    setColModalOpen(false);
  }

  function toggleCollectionVisibility(col: Collection) {
    const now = new Date().toISOString();
    onSaveCollections(
      collections.map((c) =>
        c.id === col.id ? { ...c, isVisible: !c.isVisible, updatedAt: now } : c
      )
    );
  }

  function handleDeleteCollection(id: string) {
    onSaveCollections(collections.filter((c) => c.id !== id));
  }

  async function handleImagePick(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'category' | 'collection'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 960, 0.82);
    if (target === 'category') {
      setCatForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } else {
      setColForm((prev) => ({ ...prev, bannerUrl: dataUrl }));
    }
  }

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedCollections = [...collections].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="space-y-6">
      {mode === 'categories' ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-slate-900">
                Categories
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Organize your storefront taxonomy and navigation order.
              </p>
            </div>
            <Button onClick={openNewCategory}>
              <FolderPlus className="w-4 h-4" />
              New Category
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedCategories.map((cat) => {
              const count = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <SurfaceCard key={cat.id} className="overflow-hidden flex flex-col">
                  <div className="flex items-start gap-4 p-4 sm:p-5 flex-1">
                    <img
                      src={cat.imageUrl || '/images/ll_shop_logo.jpg'}
                      alt={cat.name}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900 truncate">
                          {cat.name}
                        </h3>
                        <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                          #{cat.sortOrder}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-500 truncate mt-0.5">/{cat.slug}</p>
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                        {cat.description || 'No description added.'}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 tabular-nums">
                      {count} {count === 1 ? 'product' : 'products'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => openEditCategory(cat)}>
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteCategory(cat.id)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#E40014]" />
                      </Button>
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-slate-900">
                Curated Collections
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Group featured merchandise for storefront landing banners and campaigns.
              </p>
            </div>
            <Button onClick={openNewCollection}>
              <Plus className="w-4 h-4" />
              New Collection
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedCollections.map((col) => (
              <SurfaceCard key={col.id} className="overflow-hidden flex flex-col">
                <div className="flex items-start gap-4 p-5 flex-1">
                  <img
                    src={col.bannerUrl || '/images/ll_shop_logo.jpg'}
                    alt={col.title}
                    className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900 truncate">
                        {col.title}
                      </h3>
                      <StatusIndicator
                        tone={col.isVisible ? 'active' : 'archived'}
                        label={col.isVisible ? 'Visible' : 'Hidden'}
                      />
                    </div>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">/{col.slug}</p>
                    <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                      {col.description || 'No description provided.'}
                    </p>
                  </div>
                </div>
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    {col.productIds.length} assigned products
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleCollectionVisibility(col)}
                      aria-label={col.isVisible ? 'Hide collection' : 'Show collection'}
                    >
                      {col.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openEditCollection(col)}>
                      <Pencil className="w-3.5 h-3.5" />
                      Manage
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteCollection(col.id)}
                      aria-label={`Delete ${col.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#E40014]" />
                    </Button>
                  </div>
                </div>
              </SurfaceCard>
            ))}
          </div>
        </>
      )}

      {/* Category Modal */}
      <ModalDialog
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCategory ? 'Edit Category' : 'New Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="cat-name">Category Name</FieldLabel>
              <TextInput
                id="cat-name"
                value={catForm.name}
                onChange={(e) =>
                  setCatForm((p) => ({
                    ...p,
                    name: e.target.value,
                    slug: editingCategory ? p.slug : slugify(e.target.value),
                  }))
                }
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="cat-slug">Slug</FieldLabel>
              <TextInput
                id="cat-slug"
                value={catForm.slug}
                onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="cat-desc">Description</FieldLabel>
            <TextArea
              id="cat-desc"
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="cat-image">Image URL or Upload</FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="cat-image"
                  value={catForm.imageUrl}
                  onChange={(e) => setCatForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="/images/..."
                />
                <label className="min-h-[44px] md:min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleImagePick(e, 'category')}
                  />
                </label>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="cat-order">Sort Order</FieldLabel>
              <TextInput
                id="cat-order"
                type="number"
                value={catForm.sortOrder}
                onChange={(e) => setCatForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Category</Button>
          </div>
        </form>
      </ModalDialog>

      {/* Collection Modal */}
      <ModalDialog
        open={colModalOpen}
        onClose={() => setColModalOpen(false)}
        title={editingCollection ? 'Manage Collection' : 'New Collection'}
      >
        <form onSubmit={handleSaveCollection} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="col-title">Collection Title</FieldLabel>
              <TextInput
                id="col-title"
                value={colForm.title}
                onChange={(e) =>
                  setColForm((p) => ({
                    ...p,
                    title: e.target.value,
                    slug: editingCollection ? p.slug : slugify(e.target.value),
                  }))
                }
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="col-slug">Slug</FieldLabel>
              <TextInput
                id="col-slug"
                value={colForm.slug}
                onChange={(e) => setColForm((p) => ({ ...p, slug: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="col-desc">Description</FieldLabel>
            <TextArea
              id="col-desc"
              rows={2}
              value={colForm.description}
              onChange={(e) => setColForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="col-banner">Banner Image</FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="col-banner"
                  value={colForm.bannerUrl}
                  onChange={(e) => setColForm((p) => ({ ...p, bannerUrl: e.target.value }))}
                  placeholder="/images/..."
                />
                <label className="min-h-[44px] md:min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleImagePick(e, 'collection')}
                  />
                </label>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="col-order">Sort Order</FieldLabel>
              <TextInput
                id="col-order"
                type="number"
                value={colForm.sortOrder}
                onChange={(e) => setColForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={colForm.isVisible}
              onChange={(e) => setColForm((p) => ({ ...p, isVisible: e.target.checked }))}
              className="w-4 h-4 rounded border-slate-300 text-slate-900"
            />
            Visible on public storefront API
          </label>

          <div>
            <FieldLabel hint={`${colForm.productIds.length} selected`}>
              Assigned Products
            </FieldLabel>
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
              {products.map((prod) => {
                const checked = colForm.productIds.includes(prod.id);
                return (
                  <label
                    key={prod.id}
                    className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setColForm((prev) => ({
                          ...prev,
                          productIds: checked
                            ? prev.productIds.filter((id) => id !== prod.id)
                            : [...prev.productIds, prod.id],
                        }))
                      }
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    <span className="truncate flex-1 text-slate-800">{prod.title}</span>
                    <span className="text-xs font-mono text-slate-400">{prod.sku}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setColModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Collection</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
