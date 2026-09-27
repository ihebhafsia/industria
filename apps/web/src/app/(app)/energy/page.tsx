import type { Metadata } from 'next'

import { EnergyWorkspace } from '@/features/energy/energy-workspace'

export const metadata: Metadata = { title: 'Energy' }

export default function EnergyPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <EnergyWorkspace />
    </div>
  )
}
