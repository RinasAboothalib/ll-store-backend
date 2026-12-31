export type ProductStatus = 'active' | 'draft' | 'archived';

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  option1Label?: string;
  option1Value?: string;
  option2Label?: string;
  option2Value?: string;
}

export interface ProductSpecification {
  key: string;
  value: string;
}

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  isPrimary?: boolean;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  sku: string;
  barcode?: string;
  description: string;
  shortDescription?: string;
  categoryId: string;
  collectionIds: string[];
  brand?: string;
  status: ProductStatus;
  featured: boolean;
  price: number;
  compareAtPrice?: number;
  costPerItem?: number;
  stock: number;
  lowStockThreshold: number;
  trackInventory: boolean;
  weightGrams?: number;
  images: ProductImage[];
  tags: string[];
  specifications: ProductSpecification[];
  variants: ProductVariant[];
  seoTitle?: string;
  seoDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Collection {
  id: string;
  title: string;
  slug: string;
  description: string;
  bannerUrl?: string;
  isVisible: boolean;
  productIds: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  storefrontUrl: string;
  logoUrl: string;
  supportEmail: string;
  supportPhone: string;
  whatsappNumber: string;
  address: string;
  city: string;
  country: string;
  currency: string;
  currencySymbol: string;
  taxRatePercent: number;
  freeShippingThreshold: number;
  flatShippingFee: number;
  codMaxLimit: number;
  announcementText: string;
  updatedAt: string;
}

export interface CatalogState {
  version: number;
  products: Product[];
  categories: Category[];
  collections: Collection[];
  store: StoreSettings;
  lastSyncedAt: string;
}

export interface PublicProduct extends Omit<Product, 'costPerItem'> {}

export interface PublicCatalogState {
  version: number;
  products: PublicProduct[];
  categories: Category[];
  collections: Collection[];
  store: StoreSettings;
  lastSyncedAt: string;
}

export type AdminTab = 'overview' | 'products' | 'categories' | 'collections' | 'store';

export interface AuthUser {
  username: string;
  role: 'admin';
  source: 'env' | 'database' | 'memory';
}

export interface AuthStatus {
  authenticated: boolean;
  needsSetup: boolean;
  user: AuthUser | null;
  hasEnvCredentials: boolean;
}

export interface BulkImportRow {
  title: string;
  sku?: string;
  price: number;
  compareAtPrice?: number;
  costPerItem?: number;
  stock: number;
  category?: string;
  brand?: string;
  status?: ProductStatus;
  description?: string;
  imageUrl?: string;
  tags?: string[];
}
