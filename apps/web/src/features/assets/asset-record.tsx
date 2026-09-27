'use client'

import { Button } from '@industria/ui'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { ErrorState } from '@/components/common/error-state'
import { LoadingState } from '@/components/common/loading-state'
import { PageHeader } from '@/components/common/page-header'
import { AssetDetail } from '@/features/assets/asset-detail'
import { useAssetQuery, useFactoryScope, useZonesQuery } from '@/features/factory/queries'
import { AssetInspectionHistory } from '@/features/inspections/asset-inspection-history'
import { AssetMaintenanceHistory } from '@/features/maintenance/asset-maintenance-history'

export function AssetRecord({ assetId }: { assetId: string }) {
  const scope = useFactoryScope()
  const asset = useAssetQuery(scope.organization?.id, assetId)
  const zones = useZonesQuery(scope.organization?.id, scope.site?.id)

  if (scope.currentUser.isPending || scope.sites.isPending || asset.isPending || zones.isPending) {
    return <LoadingState label="Loading asset record" />
  }

  if (
    scope.currentUser.isError ||
    scope.sites.isError ||
    asset.isError ||
    zones.isError ||
    !asset.data
  ) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          description="This asset could not be found in your authorized organization and site scope."
          onRetry={() => void asset.refetch()}
          title="Asset record unavailable"
        />
      </div>
    )
  }

  const zoneName = zones.data?.data.find((zone) => zone.id === asset.data.zoneId)?.name

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild variant="outline">
            <Link href="/assets">
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to Assets
            </Link>
          </Button>
        }
        description="Canonical registry identity and current operational condition."
        eyebrow={asset.data.code}
        title={asset.data.name}
      />
      <div className="bg-card rounded-lg border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.025)] sm:p-6">
        <AssetDetail asset={asset.data} zoneName={zoneName} />
      </div>
      {scope.organization && scope.site ? (
        <AssetMaintenanceHistory
          assetId={asset.data.id}
          organizationId={scope.organization.id}
          siteId={scope.site.id}
        />
      ) : null}
      {scope.organization && scope.site ? (
        <AssetInspectionHistory
          assetId={asset.data.id}
          organizationId={scope.organization.id}
          siteId={scope.site.id}
        />
      ) : null}
    </div>
  )
}
