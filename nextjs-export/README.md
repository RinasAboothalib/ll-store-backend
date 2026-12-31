# LL Shop Admin — Next.js App Router Export

Drop-in Next.js App Router version of the **LL Shop Online shop** admin dashboard, ready to run standalone or merge directly into your `ll-store-shoping` Vercel repository.

## Quick Setup

1. **Copy into your Next.js repo** (or run directly inside `nextjs-export/`):
   - `src/app/admin/page.tsx` → admin dashboard route at `/admin`
   - `src/app/api/auth/*` → server-side admin login, one-time setup, session check, and logout
   - `src/app/api/catalog/route.ts` → public storefront `GET` (active items only, internal cost fields stripped) and admin-authenticated `PUT`
   - `src/components/*`, `src/data/*`, `src/lib/*`, `src/types/*`
   - `public/images/*` → official LL Shop logo and studio product photography
2. **Configure environment variables** in `.env.local` (or **Vercel → Project Settings → Environment Variables**):
   ```bash
   ADMIN_USERNAME=your_admin_username
   ADMIN_PASSWORD=your_strong_password
   ```
   Do not commit real passwords or prefix them with `NEXT_PUBLIC_`.
3. **Run locally**:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000/admin`.

## Connecting to Your Storefront

- Your customer storefront can fetch live active products, categories, visible collections, and store settings from `GET /api/catalog`.
- For permanent cross-device persistence on Vercel (which uses stateless serverless functions), replace the in-memory `g.__llShopCatalog` object in `src/app/api/catalog/route.ts` and `src/lib/serverAuth.ts` with your preferred database (such as Firebase Firestore, Supabase, or Vercel Postgres).
