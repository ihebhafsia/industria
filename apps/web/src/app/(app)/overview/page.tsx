import type { Metadata } from 'next'

import { OverviewWorkspace } from '@/features/overview/overview-workspace'

export const metadata: Metadata = { title: 'Overview' }

export default function OverviewPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <OverviewWorkspace />
    </div>
  )
}
