'use client';

import { ArrowRight, FolderPlus, Plus } from 'lucide-react';
import {
  formatMoney,
  formatRelativeDate,
  getPrimaryImage,
  isLowStock,
  isOutOfStock,
} from '../lib/catalogRepository';
import { Category, Collection, Product, StoreSettings } from '../types/catalog';
import { MediaThumbnail, ProductStatusText, StockStatusText } from './ui/Primitives';

interface OverviewViewProps {
  products: Product[];
  categories: Category[];
  collections: Collection[];
  settings: StoreSettings;
  onAddProduct: () => void;
  onOpenProducts: (filter?: { categoryId?: string; status?: 'all' | 'active' | 'draft' | 'archived' }) => void;
  onEditProduct: (productId: string) => void;
  onOpenCollections: () => void;
}

export function OverviewView({
  products,
  categories,
  collections,
  settings,
  onAddProduct,
  onOpenProducts,
  onEditProduct,
  onOpenCollections,
}: OverviewViewProps) {
  const activeCount = products.filter((p) => p.status === 'active').length;
  const draftCount = products.filter((p) => p.status === 'draft').length;
  const attentionCount = products.filter((p) => isLowStock(p) || isOutOfStock(p)).length;
  const totalUnits = products.reduce((sum, p) => sum + (p.status === 'archived' ? 0 : p.stock), 0);

  const inventoryValue = products.reduce(
    (sum, p) => sum + (p.status === 'archived' ? 0 : p.price * p.stock),
    0
  );

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const recentProducts = [...products]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  const attentionProducts = products
    .filter((p) => isLowStock(p) || isOutOfStock(p))
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 5);

  const categoryBreakdown = categories
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((cat) => {
      const catProducts = products.filter((p) => p.categoryId === cat.id);
      const activeInCat = catProducts.filter((p) => p.status === 'active').length;
      return {
        category: cat,
        count: catProducts.length,
        activeCount: activeInCat,
        share: products.length ? Math.round((catProducts.length / products.length) * 100) : 0,
      };
    });

  const uncategorizedCount = products.filter((p) => !p.categoryId).length;

  return (
    <div className="space-y-8">
      {/* Intro & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Catalog Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {settings.storeName} · {products.length} listings · {totalUnits} units in stock · Free delivery above {formatMoney(settings.freeShippingThreshold, settings.currencySymbol)}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCollections}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus size={15} />
            Manage Collections
          </button>
          <button
            type="button"
            onClick={onAddProduct}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus size={15} />
            Add Product
          </button>
        </div>
      </div>

      {/* Live Catalog KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenProducts({ status: 'all' })}
          className="text-left p-4 sm:p-5 border-b border-r border-slate-200 lg:border-b-0 hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Total Products</p>
          <p className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-medium text-slate-900 tabular-nums">
            {products.length}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            {draftCount} draft · {categories.length} cats
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenProducts({ status: 'active' })}
          className="text-left p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Active Listings</p>
          <p className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-medium text-slate-900 tabular-nums">
            {activeCount}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            {formatMoney(inventoryValue, settings.currencySymbol)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenProducts({ status: 'all' })}
          className="text-left p-4 sm:p-5 border-r border-slate-200 hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Stock Alerts</p>
          <p
            className={`mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-medium tabular-nums ${
              attentionCount > 0 ? 'text-[#D97706]' : 'text-slate-900'
            }`}
          >
            {attentionCount}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 truncate">
            {attentionCount > 0 ? 'Needs restock' : 'All stocked'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenCollections}
          className="text-left p-4 sm:p-5 hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Collections</p>
          <p className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-medium text-slate-900 tabular-nums">
            {collections.length}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            {collections.filter((c) => c.isVisible).length} visible
          </p>
        </button>
      </div>

      {/* Main Split: Recently Updated & Side Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Recently Updated Products */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recently Updated</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any item to edit details, images, or inventory
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenProducts({ status: 'all' })}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all
              <ArrowRight size={13} />
            </button>
          </div>

          {recentProducts.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm text-slate-500">No products in the catalog yet.</p>
              <button
                type="button"
                onClick={onAddProduct}
                className="mt-3 text-sm font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700 cursor-pointer"
              >
                Add your first product
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Touch List */}
              <div className="sm:hidden divide-y divide-slate-200/80">
                {recentProducts.map((product) => {
                  const primary = getPrimaryImage(product);
                  const catName = product.categoryId
                    ? categoryMap.get(product.categoryId) ?? 'Uncategorized'
                    : 'Uncategorized';
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => onEditProduct(product.id)}
                      className="w-full px-4 py-3 flex items-center gap-3 text-left active:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <MediaThumbnail
                        src={primary?.url}
                        alt={primary?.alt ?? product.title}
                        className="w-12 h-12"
                        iconSize={16}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {product.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                          <ProductStatusText status={product.status} />
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{catName}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatMoney(product.price, settings.currencySymbol)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {product.stock} left
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Desktop / Tablet Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-5 pr-3">Product</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Price</th>
                      <th className="py-2.5 px-3 text-right">Stock</th>
                      <th className="py-2.5 pl-3 pr-5 text-right hidden md:table-cell">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {recentProducts.map((product) => {
                      const primary = getPrimaryImage(product);
                      const catName = product.categoryId
                        ? categoryMap.get(product.categoryId) ?? 'Uncategorized'
                        : 'Uncategorized';
                      return (
                        <tr
                          key={product.id}
                          onClick={() => onEditProduct(product.id)}
                          className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                        >
                          <td className="py-3 pl-5 pr-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <MediaThumbnail
                                src={primary?.url}
                                alt={primary?.alt ?? product.title}
                                className="w-10 h-10"
                                iconSize={15}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 truncate max-w-[220px] sm:max-w-[280px]">
                                  {product.title}
                                </p>
                                <p className="text-xs text-slate-500 truncate mt-0.5">
                                  {catName}
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-mono">{product.sku}</span>
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <ProductStatusText status={product.status} />
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-sm text-slate-900 tabular-nums whitespace-nowrap">
                            {formatMoney(product.price, settings.currencySymbol)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-sm text-slate-700 tabular-nums whitespace-nowrap">
                            {product.stock}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap hidden md:table-cell">
                            {formatRelativeDate(product.updatedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Right Column: Categories + Attention */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Categories</h2>
              <button
                type="button"
                onClick={() => onOpenProducts({ status: 'all' })}
                className="text-xs font-medium text-slate-500 hover:text-orange-700 transition-colors cursor-pointer"
              >
                Browse
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {categoryBreakdown.map(({ category, count, activeCount: activeInCat, share }) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => onOpenProducts({ categoryId: category.id })}
                  className="w-full py-2.5 flex flex-col gap-1.5 text-left hover:bg-slate-50/80 -mx-2 px-2 rounded-md transition-colors cursor-pointer"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {category.name}
                    </span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {count} items
                    </span>
                  </div>
                  <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 rounded-full"
                      style={{ width: `${Math.max(count > 0 ? 6 : 0, share)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {activeInCat} active · {share}% of catalog
                  </p>
                </button>
              ))}
              {uncategorizedCount > 0 && (
                <div className="py-2.5 flex items-center justify-between text-xs text-slate-500">
                  <span>Uncategorized</span>
                  <span className="font-mono tabular-nums">{uncategorizedCount} items</span>
                </div>
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Needs Attention</h2>
            {attentionProducts.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                All active and draft items currently meet their configured stock thresholds.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {attentionProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => onEditProduct(product.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 -mx-2 px-2 rounded-md transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {product.title}
                      </p>
                      <StockStatusText
                        stock={product.stock}
                        threshold={product.lowStockThreshold}
                        archived={false}
                      />
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                      {product.stock} left
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
