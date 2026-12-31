'use client';

import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Button, FieldLabel, ModalDialog, TextArea } from '@/components/ui/Primitives';
import { generateId, parseProductImportText, slugify } from '@/lib/catalogRepository';
import type { Category, Product } from '@/types/catalog';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  currencySymbol: string;
  onImport: (products: Product[]) => void;
}

const SAMPLE_CSV = `title,sku,price,compareAtPrice,stock,category,brand,status,tags
Minimalist Brass Desk Tray,LLS-DESK-020,6500,7900,15,Home & Living,Studio Form,active,desk;brass
Braided USB-C Studio Cable,LLS-AUD-021,2900,,40,Audio & Tech,LL Acoustic,active,cable;usb-c`;

export function BulkImportModal({
  open,
  onClose,
  categories,
  currencySymbol,
  onImport,
}: BulkImportModalProps) {
  const [rawText, setRawText] = useState('');

  const parsed = useMemo(() => {
    if (!rawText.trim()) return { rows: [], error: undefined };
    return parseProductImportText(rawText);
  }, [rawText]);

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRawText(String(reader.result || ''));
    reader.readAsText(file);
  }

  function handleConfirmImport() {
    if (parsed.rows.length === 0) return;
    const now = new Date().toISOString();
    const defaultCatId = categories[0]?.id || '';

    const imported: Product[] = parsed.rows.map((row) => {
      const matchedCat = row.category
        ? categories.find(
            (c) =>
              c.name.toLowerCase() === row.category!.toLowerCase() ||
              c.slug.toLowerCase() === row.category!.toLowerCase() ||
              c.id === row.category
          )
        : undefined;

      const title = row.title;
      return {
        id: generateId('prod'),
        title,
        slug: slugify(title),
        sku: row.sku || `LLS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        description: row.description || '',
        categoryId: matchedCat?.id || defaultCatId,
        collectionIds: [],
        brand: row.brand,
        status: row.status || 'active',
        featured: false,
        price: Number.isFinite(row.price) ? row.price : 0,
        compareAtPrice: row.compareAtPrice,
        costPerItem: row.costPerItem,
        stock: Math.max(0, Number(row.stock || 0)),
        lowStockThreshold: 5,
        trackInventory: true,
        images: row.imageUrl
          ? [{ id: generateId('img'), url: row.imageUrl, alt: title, isPrimary: true }]
          : [],
        tags: row.tags || [],
        specifications: [],
        variants: [],
        createdAt: now,
        updatedAt: now,
      };
    });

    onImport(imported);
    setRawText('');
    onClose();
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Bulk Import Products (CSV or JSON)"
      subtitle="Paste CSV rows with headers or a JSON array of products, preview them, then add to your catalog."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="min-h-[38px] px-3 inline-flex items-center gap-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Load .CSV / .JSON File
              <input
                type="file"
                accept=".csv,.json,.txt"
                className="sr-only"
                onChange={handleFileUpload}
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRawText(SAMPLE_CSV)}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Insert Sample CSV
            </Button>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="bulk-import-input">Paste CSV or JSON Payload</FieldLabel>
          <TextArea
            id="bulk-import-input"
            rows={7}
            className="font-mono text-xs"
            placeholder="title,sku,price,stock,category,status&#10;Studio Cable,LLS-001,2500,20,Audio & Tech,active"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
        </div>

        {parsed.error ? (
          <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-[#E40014]">
            {parsed.error}
          </div>
        ) : null}

        {parsed.rows.length > 0 ? (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Preview: {parsed.rows.length} product{parsed.rows.length === 1 ? '' : 's'} ready to import
            </div>
            <div className="max-h-48 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Title</th>
                    <th className="px-3 py-2 font-semibold">SKU</th>
                    <th className="px-3 py-2 font-semibold text-right">Price</th>
                    <th className="px-3 py-2 font-semibold text-right">Stock</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsed.rows.map((row, idx) => (
                    <tr key={`${row.title}-${idx}`}>
                      <td className="px-3 py-2 font-medium text-slate-900">{row.title}</td>
                      <td className="px-3 py-2 font-mono text-slate-500">{row.sku || 'Auto'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {currencySymbol}
                        {row.price.toLocaleString('en-LK')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{row.stock}</td>
                      <td className="px-3 py-2 capitalize">{row.status || 'active'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={parsed.rows.length === 0}
            onClick={handleConfirmImport}
          >
            Import {parsed.rows.length > 0 ? parsed.rows.length : ''} Products
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
