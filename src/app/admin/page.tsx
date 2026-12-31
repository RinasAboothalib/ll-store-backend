import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export default async function AdminIndexPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (user) {
    redirect('/admin/dashboard');
  }

  redirect('/admin/login');
}
