'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'

import { AuthProvider } from '@/features/auth/auth-provider'
import { TelemetryRealtimeProvider } from '@/features/telemetry/telemetry-realtime-provider'

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TelemetryRealtimeProvider>{children}</TelemetryRealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
