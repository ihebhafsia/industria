import type { ReactNode } from 'react'

import { AppShell } from '@/components/shell/app-shell'
import { AuthBoundary } from '@/features/auth/auth-boundary'

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return (
    <AuthBoundary>
      <AppShell>{children}</AppShell>
    </AuthBoundary>
  )
}
