'use client'

import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'

import { ErrorState } from '@/components/common/error-state'
import { LoadingState } from '@/components/common/loading-state'
import { useAuth } from '@/features/auth/auth-provider'

export function AuthBoundary({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { error, retryBootstrap, status } = useAuth()

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace('/login')
    }
  }, [router, status])

  if (status === 'unavailable') {
    return (
      <main className="bg-background grid min-h-svh place-items-center p-6" id="main-content">
        <div className="bg-card w-full max-w-xl rounded-xl border shadow-sm">
          <ErrorState
            description={error ?? undefined}
            onRetry={retryBootstrap}
            title="Identity service unavailable"
          />
        </div>
      </main>
    )
  }

  if (status !== 'authenticated') {
    return (
      <main className="bg-background min-h-svh p-6" id="main-content">
        <div className="mx-auto max-w-7xl py-16">
          <LoadingState label="Restoring secure session" />
        </div>
      </main>
    )
  }

  return children
}
