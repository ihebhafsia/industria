'use client'

import type { TelemetryConnectionState } from '@/features/telemetry/telemetry-realtime-provider'
import type { ComplianceTwinAssetSummary, MaintenanceTwinAssetSummary } from '@/lib/api/contracts'
import type { AssetTelemetrySnapshot, EnergyTwinAssetSummary } from '@industria/types'

import { DetailDrawer } from '@/components/common/detail-drawer'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { AssetDetail } from '@/features/assets/asset-detail'
import { EnergyAssetSummaryCard } from '@/features/energy/energy-asset-summary-card'
import { useAssetQuery } from '@/features/factory/queries'
import { ComplianceSummaryCard } from '@/features/inspections/compliance-summary-card'
import { MaintenanceSummaryCard } from '@/features/maintenance/maintenance-summary-card'
import { LiveTelemetrySummary } from '@/features/telemetry/live-telemetry-summary'

export function AssetDetailDrawer({
  assetId,
  onOpenChange,
  open,
  organizationId,
  maintenanceSummary,
  complianceSummary,
  energySharePercent,
  energySummary,
  telemetryConnectionState,
  telemetrySnapshot,
  zoneName,
}: {
  assetId: string | null
  onOpenChange(open: boolean): void
  open: boolean
  organizationId: string | undefined
  maintenanceSummary?: MaintenanceTwinAssetSummary | null
  complianceSummary?: ComplianceTwinAssetSummary | null
  energySharePercent?: number
  energySummary?: EnergyTwinAssetSummary | null
  telemetryConnectionState?: TelemetryConnectionState
  telemetrySnapshot?: AssetTelemetrySnapshot | null
  zoneName?: string | undefined
}) {
  const asset = useAssetQuery(organizationId, assetId ?? undefined)

  return (
    <DetailDrawer
      description="Registry identity, operational condition, and future scene placement."
      onOpenChange={onOpenChange}
      open={open}
      title={asset.data?.name ?? 'Asset details'}
    >
      {asset.isPending ? <TableLoadingState rows={5} /> : null}
      {asset.isError ? (
        <ErrorState onRetry={() => void asset.refetch()} title="Asset details unavailable" />
      ) : null}
      {asset.data ? (
        <>
          <AssetDetail asset={asset.data} compact zoneName={zoneName} />
          {maintenanceSummary !== undefined ? (
            <div className="px-6 pb-6">
              <MaintenanceSummaryCard summary={maintenanceSummary} />
            </div>
          ) : null}
          {complianceSummary !== undefined ? (
            <div className="px-6 pb-6">
              <ComplianceSummaryCard summary={complianceSummary} />
            </div>
          ) : null}
          {energySummary !== undefined ? (
            <div className="px-6 pb-6">
              <EnergyAssetSummaryCard
                sharePercent={energySharePercent ?? 0}
                summary={energySummary}
              />
            </div>
          ) : null}
          {telemetrySnapshot !== undefined && telemetryConnectionState !== undefined ? (
            <div className="px-6 pb-6">
              <LiveTelemetrySummary
                connectionState={telemetryConnectionState}
                snapshot={telemetrySnapshot}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </DetailDrawer>
  )
}
