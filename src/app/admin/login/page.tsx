import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignIn1 } from '@/components/ui/modern-stunning-sign-in';
import { getAuthStatusForToken, SESSION_COOKIE_NAME } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const status = await getAuthStatusForToken(token);

  if (status.authenticated) {
    redirect('/admin/dashboard');
  }

  return <SignIn1 authStatus={status} />;
}
