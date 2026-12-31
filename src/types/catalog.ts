export type ProductStatus = 'active' | 'draft' | 'archived';

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  isPrimary: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  value: string;
  sku: string;
  priceOverride?: number;
  stock: number;
}

export interface ProductSpec {
  id: string;
  label: string;
  value: string;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  sku: string;
  brand: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  costPerItem?: number;
  stock: number;
  lowStockThreshold: number;
  status: ProductStatus;
  categoryId: string | null;
  collectionIds: string[];
  images: ProductImage[];
  variants: ProductVariant[];
  specs: ProductSpec[];
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  displayOrder: number;
  updatedAt: string;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImageUrl: string;
  isVisible: boolean;
  productIds: string[];
  updatedAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  contactEmail: string;
  contactPhone: string;
  currencyCode: string;
  currencySymbol: string;
  address: string;
  announcementText: string;
  freeShippingThreshold: number;
  flatShippingFee: number;
  codMaxAmount: number;
  socialLinks: {
    instagram: string;
    facebook: string;
    twitter: string;
    website: string;
  };
  updatedAt: string;
}

export interface CatalogSnapshot {
  version: number;
  products: Product[];
  categories: Category[];
  collections: Collection[];
  settings: StoreSettings;
}

export type WorkspaceView = 'overview' | 'products' | 'categories' | 'settings';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}
