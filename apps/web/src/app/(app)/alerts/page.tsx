import type { Metadata } from 'next'

import { AlertsWorkspace } from '@/features/alerts/alerts-workspace'

export const metadata: Metadata = { title: 'Alerts' }

export default function AlertsPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <AlertsWorkspace />
    </div>
  )
}
