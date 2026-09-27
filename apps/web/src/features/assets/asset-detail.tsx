import { Button, Separator } from '@industria/ui'
import { Box, ExternalLink, Factory, MapPin } from 'lucide-react'
import Link from 'next/link'

import type { AssetSummary } from '@/lib/api/contracts'

import { CriticalityBadge, StatusBadge } from '@/components/common/status-badge'
import { createTwinHref } from '@/features/twin/twin-navigation'

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string
  mono?: boolean
  value: string
}) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono text-xs font-medium break-all' : 'font-medium'}>{value}</dd>
    </div>
  )
}

export function AssetDetail({
  asset,
  compact = false,
  zoneName,
}: {
  asset: AssetSummary
  compact?: boolean
  zoneName?: string | undefined
}) {
  return (
    <div className={compact ? 'p-6' : 'space-y-6'}>
      <div className="flex items-start gap-4">
        <div className="bg-muted/65 text-muted-foreground grid size-11 shrink-0 place-items-center rounded-lg border">
          <Box aria-hidden="true" className="size-5" strokeWidth={1.7} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-primary font-mono text-xs font-semibold tracking-[0.06em]">
              {asset.code}
            </span>
            <StatusBadge status={asset.operationalStatus} />
            <CriticalityBadge criticality={asset.criticality} />
          </div>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            {asset.description ?? 'No asset description has been recorded.'}
          </p>
        </div>
      </div>

      <Separator className="my-5" />

      <section aria-labelledby={`identity-${asset.id}`}>
        <h3
          className="text-muted-foreground text-xs font-semibold tracking-[0.08em] uppercase"
          id={`identity-${asset.id}`}
        >
          Asset identity
        </h3>
        <dl className="mt-2 divide-y">
          <DetailRow label="Type" value={asset.assetType.name} />
          <DetailRow label="Category" value={asset.assetType.category} />
          <DetailRow label="Zone" value={zoneName ?? asset.zoneId} />
          <DetailRow label="Manufacturer" value={asset.manufacturer ?? 'Not recorded'} />
          <DetailRow label="Model" value={asset.model ?? 'Not recorded'} />
          <DetailRow label="Serial number" mono value={asset.serialNumber ?? 'Not recorded'} />
        </dl>
      </section>

      <section
        className="bg-muted/40 mt-6 rounded-md border p-4"
        aria-labelledby={`placement-${asset.id}`}
      >
        <div className="flex items-center gap-2">
          <MapPin aria-hidden="true" className="text-primary size-4" />
          <h3 className="text-sm font-semibold" id={`placement-${asset.id}`}>
            Digital Twin placement
          </h3>
        </div>
        <p className="text-muted-foreground mt-2 text-xs leading-5">
          Placement is stored in the database-owned binding for the active procedural Site scene.
          The 3D primitive remains a visualization, not Asset business truth.
        </p>
        {asset.twinBinding ? (
          <div className="text-muted-foreground mt-3 grid grid-cols-3 gap-2 font-mono text-[0.6875rem]">
            <span>X {asset.twinBinding.positionX}</span>
            <span>Y {asset.twinBinding.positionY}</span>
            <span>Z {asset.twinBinding.positionZ}</span>
          </div>
        ) : (
          <p className="mt-3 text-xs font-medium text-amber-700">Not placed in the Twin</p>
        )}
      </section>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild className={compact ? 'flex-1' : undefined}>
          <Link href={createTwinHref(asset.id)}>
            <Factory aria-hidden="true" className="size-4" />
            View in Digital Twin
          </Link>
        </Button>
        {compact ? (
          <Button asChild className="flex-1" variant="outline">
            <Link href={`/assets/${asset.id}`}>
              Open full record
              <ExternalLink aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
