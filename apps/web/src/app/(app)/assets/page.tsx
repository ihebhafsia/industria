import type { Metadata } from 'next'

import { AssetsWorkspace } from '@/features/assets/assets-workspace'

export const metadata: Metadata = { title: 'Assets' }

export default function AssetsPage() {
  return (
    <div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8">
      <AssetsWorkspace />
    </div>
  )
}
