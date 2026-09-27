'use client'

import { Button } from '@industria/ui'
import { Archive, Eye, Pencil } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'

import type { DataTableColumn } from '@/components/common/data-table'
import type { AssetSummary } from '@/lib/api/contracts'

import { CriticalityBadge, StatusBadge } from '@/components/common/status-badge'

export function useAssetColumns(
  zoneById: ReadonlyMap<string, string>,
  onInspect: (assetId: string) => void,
  options: {
    canArchive: boolean
    canEdit: boolean
    onArchive(asset: AssetSummary): void
    onEdit(asset: AssetSummary): void
  },
): readonly DataTableColumn<AssetSummary>[] {
  return useMemo(
    () => [
      {
        cell: (asset) => (
          <Link
            className="text-primary font-mono text-xs font-semibold tracking-[0.04em] hover:underline"
            href={`/assets/${asset.id}`}
          >
            {asset.code}
          </Link>
        ),
        className: 'w-24',
        header: 'Code',
        id: 'code',
      },
      {
        cell: (asset) => (
          <div className="min-w-48">
            <p className="text-foreground font-medium">{asset.name}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">{asset.assetType.category}</p>
          </div>
        ),
        header: 'Asset',
        id: 'asset',
      },
      {
        cell: (asset) => asset.assetType.name,
        className: 'min-w-40 text-muted-foreground',
        header: 'Type',
        id: 'type',
      },
      {
        cell: (asset) => zoneById.get(asset.zoneId) ?? 'Unknown zone',
        className: 'min-w-32 text-muted-foreground',
        header: 'Zone',
        id: 'zone',
      },
      {
        cell: (asset) => <StatusBadge status={asset.operationalStatus} />,
        className: 'min-w-32',
        header: 'Operational',
        id: 'operationalStatus',
      },
      {
        cell: (asset) => <CriticalityBadge criticality={asset.criticality} />,
        className: 'min-w-24',
        header: 'Criticality',
        id: 'criticality',
      },
      {
        cell: (asset) => (
          <div className="flex justify-end gap-1">
            <Button
              aria-label={`Inspect ${asset.name}`}
              onClick={() => onInspect(asset.id)}
              size="icon"
              variant="ghost"
            >
              <Eye aria-hidden="true" className="size-4" />
            </Button>
            {options.canEdit ? (
              <Button
                aria-label={`Edit ${asset.name}`}
                onClick={() => options.onEdit(asset)}
                size="icon"
                variant="ghost"
              >
                <Pencil aria-hidden="true" className="size-4" />
              </Button>
            ) : null}
            {options.canArchive ? (
              <Button
                aria-label={`Archive ${asset.name}`}
                onClick={() => options.onArchive(asset)}
                size="icon"
                variant="ghost"
              >
                <Archive aria-hidden="true" className="size-4" />
              </Button>
            ) : null}
          </div>
        ),
        className: 'w-36 text-right',
        header: 'Actions',
        id: 'actions',
      },
    ],
    [onInspect, options, zoneById],
  )
}
