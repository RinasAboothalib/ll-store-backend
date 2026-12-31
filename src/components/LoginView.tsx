'use client';

import { SignIn1 } from '@/components/ui/modern-stunning-sign-in';
import type { AuthStatus } from '@/types/catalog';

interface LoginViewProps {
  authStatus: AuthStatus;
}

export function LoginView({ authStatus }: LoginViewProps) {
  return <SignIn1 authStatus={authStatus} />;
}
