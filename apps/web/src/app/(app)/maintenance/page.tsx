import type { Metadata } from 'next'

import { MaintenanceWorkspace } from '@/features/maintenance/maintenance-workspace'

export const metadata: Metadata = { title: 'Maintenance' }

export default function MaintenancePage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <MaintenanceWorkspace />
    </div>
  )
}
