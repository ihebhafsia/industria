import type { Metadata } from 'next'

import { InspectionWorkspace } from '@/features/inspections/inspection-workspace'

export const metadata: Metadata = { title: 'Inspections' }

export default function InspectionsPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <InspectionWorkspace />
    </div>
  )
}
