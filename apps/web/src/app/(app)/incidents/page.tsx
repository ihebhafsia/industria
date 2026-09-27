import { Suspense } from 'react'

import type { Metadata } from 'next'

import { IncidentsWorkspace } from '@/features/incidents/incidents-workspace'

export const metadata: Metadata = { title: 'Incidents' }

export default function IncidentsPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <Suspense fallback={<div className="bg-card h-96 animate-pulse rounded-xl border" />}>
        <IncidentsWorkspace />
      </Suspense>
    </div>
  )
}
