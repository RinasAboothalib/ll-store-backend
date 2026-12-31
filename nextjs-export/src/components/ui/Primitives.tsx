'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Package, X } from 'lucide-react';
import { ProductStatus, ToastMessage } from '../../types/catalog';

interface ThumbnailProps {
  src?: string | null;
  alt: string;
  className?: string;
  iconSize?: number;
  fallbackLabel?: string;
}

export function MediaThumbnail({
  src,
  alt,
  className = 'w-11 h-11',
  iconSize = 16,
  fallbackLabel,
}: ThumbnailProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-slate-100 to-slate-200/70 border border-slate-200 text-slate-400 shrink-0 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package size={iconSize} strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="mt-1.5 text-[11px] font-medium text-slate-500 px-2 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-md bg-slate-100 border border-slate-200 shrink-0 ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function ProductStatusText({ status }: { status: ProductStatus }) {
  const meta: Record<ProductStatus, { label: string; colorClass: string }> = {
    active: { label: 'Active', colorClass: 'text-[#009767]' },
    draft: { label: 'Draft', colorClass: 'text-[#D97706]' },
    archived: { label: 'Archived', colorClass: 'text-slate-500' },
  };
  const current = meta[status];
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${current.colorClass}`}>
      {current.label}
    </span>
  );
}

export function StockStatusText({
  stock,
  threshold,
  archived,
}: {
  stock: number;
  threshold: number;
  archived?: boolean;
}) {
  if (archived) {
    return <span className="text-xs text-slate-500 whitespace-nowrap">Archived</span>;
  }
  if (stock === 0) {
    return (
      <span className="text-xs font-medium text-[#E40014] whitespace-nowrap">
        Out of stock
      </span>
    );
  }
  if (stock <= threshold) {
    return (
      <span className="text-xs font-medium text-[#D97706] whitespace-nowrap">
        Low stock
      </span>
    );
  }
  return <span className="text-xs text-slate-600 whitespace-nowrap">In stock</span>;
}

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 bg-white border border-slate-200 rounded-lg">
      <div className="w-11 h-11 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-500 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  extraContent?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  extraContent,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="text-base font-semibold text-slate-900">
          {title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{description}</p>
        {extraContent && <div className="mt-4">{extraContent}</div>}
        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              destructive
                ? 'bg-[#E40014] hover:bg-red-700'
                : 'bg-slate-900 hover:bg-orange-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;

  return (
    <div
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.kind === 'success' ? (
            <CheckCircle2 size={16} className="text-[#009767] shrink-0 mt-0.5" />
          ) : toast.kind === 'error' ? (
            <AlertCircle size={16} className="text-[#E40014] shrink-0 mt-0.5" />
          ) : (
            <Info size={16} className="text-slate-600 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto animate-toast-enter flex items-start gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 transition-colors p-0.5 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
