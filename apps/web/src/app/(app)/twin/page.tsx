import { Suspense } from 'react'

import type { Metadata } from 'next'

import { TwinWorkspace } from '@/features/twin/twin-workspace'

export const metadata: Metadata = { title: 'Digital Twin' }

export default function TwinPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[calc(100svh-4rem)] min-h-[38rem] p-3 sm:p-4">
          <div className="twin-grid grid size-full place-items-center rounded-xl border border-slate-600/70 text-sm text-slate-400">
            Preparing Digital Twin workspace…
          </div>
        </div>
      }
    >
      <TwinWorkspace />
    </Suspense>
  )
}
