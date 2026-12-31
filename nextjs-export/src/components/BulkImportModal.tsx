'use client';

import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  formatMoney,
  ParsedImportRow,
  parseProductImportText,
  triggerFileDownload,
} from '../lib/catalogRepository';

interface BulkImportModalProps {
  open: boolean;
  existingSkus: Set<string>;
  currencySymbol: string;
  onClose: () => void;
  onImport: (rows: ParsedImportRow[]) => void;
}

const SAMPLE_CSV = `title,sku,brand,category,price,compareAtPrice,stock,status,tags,description
"Weatherproof Commuter Roll-Top Pack","NMD-BPK-024","Nomad Goods","Travel & Bags",18400,21500,31,active,"backpack; travel","Water-resistant roll-top commuter backpack with padded laptop compartment."
"Heavyweight Pima Cotton Essential Tee","CAT-TEE-220","Colombo Atelier","Fashion",4650,5800,94,active,"fashion; cotton; tee","Substantial 220gsm combed Pima cotton jersey with tailored silhouette."`;

export function BulkImportModal({
  open,
  existingSkus,
  currencySymbol,
  onClose,
  onImport,
}: BulkImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  if (!open) return null;

  const validRows = rows.filter((r) => !r.error);
  const errorCount = rows.filter((r) => Boolean(r.error)).length;

  const handleFile = async (file: File) => {
    setParseError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseProductImportText(text, file.name, existingSkus);
      if (!parsed.length) {
        setParseError('No product rows were found. Check column headers and try again.');
        setRows([]);
        return;
      }
      setRows(parsed);
    } catch {
      setParseError('Could not parse file. Please upload a valid CSV or JSON product list.');
      setRows([]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const resetAndClose = () => {
    setRows([]);
    setFileName('');
    setParseError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
              Import Products
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a CSV or JSON file to bulk-add products to your catalog
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close import modal"
            className="p-1.5 text-slate-400 hover:text-orange-700 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`border border-dashed rounded-lg px-6 py-8 text-center transition-colors ${
              dragging ? 'border-slate-900 bg-slate-50' : 'border-slate-300 bg-slate-50/50'
            }`}
          >
            <div className="mx-auto w-10 h-10 rounded-md bg-white border border-slate-200 flex items-center justify-center text-slate-600 mb-3">
              <Upload size={18} />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {fileName ? fileName : 'Drop a CSV or JSON file here'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Expected fields: title, sku, brand, category, price, stock, status, tags, description
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Choose File
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload('ll-store-sample-products.csv', SAMPLE_CSV, 'text/csv')
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download size={13} />
                Download Sample CSV
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {parseError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#E40014]">
              {parseError}
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet size={14} className="text-slate-500" />
                  <span className="font-medium text-slate-900 tabular-nums">
                    {rows.length} rows parsed
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#009767] tabular-nums">{validRows.length} valid</span>
                  {errorCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#E40014] tabular-nums">
                        {errorCount} skipped
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRows([]);
                    setFileName('');
                  }}
                  className="text-slate-500 hover:text-orange-700 underline underline-offset-4 cursor-pointer"
                >
                  Clear preview
                </button>
              </div>

              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Title</th>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Stock</th>
                      <th className="py-2 px-3">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 25).map((row) => (
                      <tr key={row.rowIndex} className={row.error ? 'bg-red-50/40' : ''}>
                        <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                          {row.rowIndex}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 max-w-[180px] truncate">
                          {row.title || '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600">{row.sku}</td>
                        <td className="py-2 px-3 text-slate-600">{row.categoryName || '—'}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                          {formatMoney(row.price, currencySymbol)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                          {row.stock}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.error ? (
                            <span className="text-[#E40014] font-medium">{row.error}</span>
                          ) : row.warning ? (
                            <span className="text-[#D97706] font-medium">{row.warning}</span>
                          ) : (
                            <span className="text-[#009767] font-medium">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 25 && (
                <p className="text-xs text-slate-500">
                  Showing first 25 of {rows.length} parsed rows.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/50">
          <button
            type="button"
            onClick={resetAndClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={validRows.length === 0}
            onClick={() => {
              onImport(validRows);
              resetAndClose();
            }}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Import {validRows.length > 0 ? `${validRows.length} Products` : 'Products'}
          </button>
        </div>
      </div>
    </div>
  );
}
