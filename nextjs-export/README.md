# LL Shop Admin — Next.js App Router Export

Drop-in Next.js App Router version of the **LL Shop Online shop** admin dashboard, ready to deploy to Vercel with PostgreSQL / Neon persistence and cross-origin storefront sync.

## Quick Setup

1. **Copy into your Next.js repo** (or deploy `nextjs-export/` directly to Vercel):
   - `src/app/admin/page.tsx` → admin dashboard route at `/admin`
   - `src/app/api/auth/*` → server-side admin login, one-time setup, password change, session check, and logout
   - `src/app/api/catalog/route.ts` → CORS-enabled public storefront `GET` / `OPTIONS` (active items only, internal cost fields stripped) and admin-authenticated `PUT`
   - `src/app/api/admin/catalog/route.ts` → admin-authenticated full catalog `GET` / `PUT`
   - `src/lib/db.ts`, `src/lib/catalogStore.ts`, `src/lib/serverAuth.ts` → PostgreSQL (`DATABASE_URL`) persistence with automatic table initialization and serverless session storage
   - `src/components/*`, `src/data/*`, `src/types/*`, `public/images/*`
2. **Configure environment variables** in `.env.local` (or **Vercel → Project Settings → Environment Variables**):
   ```bash
   ADMIN_USERNAME=your_admin_username
   ADMIN_PASSWORD=your_strong_password
   DATABASE_URL=postgresql://...
   ```
   Do not commit real secrets or prefix them with `NEXT_PUBLIC_`.
3. **Run locally**:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000/admin`.

## Connecting to Your Storefront

- Your customer storefront (such as `https://ll-store-shoping.vercel.app`) can fetch live active products, categories, visible collections, and store settings directly from `GET /api/catalog` (CORS-enabled for cross-origin `GET` requests).
- Every save in `/admin` writes atomically to PostgreSQL via `PUT /api/admin/catalog` and updates `/api/catalog` immediately.
