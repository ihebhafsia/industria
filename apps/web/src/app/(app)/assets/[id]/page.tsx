import type { Metadata } from 'next'

import { AssetRecord } from '@/features/assets/asset-record'

export const metadata: Metadata = { title: 'Asset record' }

export default async function AssetRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
      <AssetRecord assetId={id} />
    </div>
  )
}
