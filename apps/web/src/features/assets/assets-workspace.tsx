'use client'

import { Button } from '@industria/ui'
import { Boxes, Factory, Plus } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useDeferredValue, useMemo, useState } from 'react'

import type {
  AssetCriticality,
  AssetSummary,
  CreateAssetInput,
  OperationalStatus,
  UpdateAssetInput,
} from '@/lib/api/contracts'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DataTable } from '@/components/common/data-table'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { PageHeader } from '@/components/common/page-header'
import { AssetDetailDrawer } from '@/features/assets/asset-detail-drawer'
import { AssetFilters } from '@/features/assets/asset-filters'
import { AssetFormDialog } from '@/features/assets/asset-form-dialog'
import {
  useArchiveAssetMutation,
  useCreateAssetMutation,
  useUpdateAssetMutation,
} from '@/features/assets/mutations'
import { useAssetColumns } from '@/features/assets/use-asset-columns'
import {
  useAssetsQuery,
  useAssetTypesQuery,
  useFactoryScope,
  useZonesQuery,
} from '@/features/factory/queries'

export function AssetsWorkspace() {
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id ?? ''
  const [siteId, setSiteId] = useState('')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim())
  const [status, setStatus] = useState<OperationalStatus | 'ALL'>('ALL')
  const [criticality, setCriticality] = useState<AssetCriticality | 'ALL'>('ALL')
  const [zoneId, setZoneId] = useState('ALL')
  const [assetTypeId, setAssetTypeId] = useState('ALL')
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const [editingAsset, setEditingAsset] = useState<AssetSummary | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<AssetSummary | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const activeSiteId = siteId || scope.site?.id || ''

  const filters = useMemo(
    () => ({
      ...(assetTypeId !== 'ALL' ? { assetTypeId } : {}),
      ...(criticality !== 'ALL' ? { criticality } : {}),
      ...(deferredQuery ? { search: deferredQuery } : {}),
      ...(status !== 'ALL' ? { operationalStatus: status } : {}),
      ...(zoneId !== 'ALL' ? { zoneId } : {}),
    }),
    [assetTypeId, criticality, deferredQuery, status, zoneId],
  )
  const assets = useAssetsQuery(scope.organization?.id, activeSiteId || undefined, filters)
  const zones = useZonesQuery(scope.organization?.id, activeSiteId || undefined)
  const types = useAssetTypesQuery(scope.organization?.id)
  const createAsset = useCreateAssetMutation(organizationId, activeSiteId)
  const updateAsset = useUpdateAssetMutation(organizationId, activeSiteId)
  const archiveAsset = useArchiveAssetMutation(organizationId, activeSiteId)
  const permissions = scope.membership?.permissions ?? []
  const canCreate = permissions.includes('asset.create')
  const canEdit = permissions.includes('asset.update')
  const canArchive = permissions.includes('asset.delete')

  const zoneById = useMemo(
    () => new Map((zones.data?.data ?? []).map((zone) => [zone.id, zone.name])),
    [zones.data?.data],
  )
  const inspectAsset = useCallback((assetId: string) => setSelectedAssetId(assetId), [])
  const columnOptions = useMemo(
    () => ({
      canArchive,
      canEdit,
      onArchive: setArchiveTarget,
      onEdit: setEditingAsset,
    }),
    [canArchive, canEdit],
  )
  const columns = useAssetColumns(zoneById, inspectAsset, columnOptions)
  const hasActiveFilters =
    query.length > 0 ||
    status !== 'ALL' ||
    criticality !== 'ALL' ||
    zoneId !== 'ALL' ||
    assetTypeId !== 'ALL'

  function clearFilters() {
    setQuery('')
    setStatus('ALL')
    setCriticality('ALL')
    setZoneId('ALL')
    setAssetTypeId('ALL')
  }

  function changeSite(nextSiteId: string) {
    setSiteId(nextSiteId)
    setZoneId('ALL')
    setSelectedAssetId(null)
  }

  async function create(input: CreateAssetInput | UpdateAssetInput) {
    const created = await createAsset.mutateAsync(input as CreateAssetInput)
    setNotice(`${created.code} was created.`)
  }

  async function update(input: CreateAssetInput | UpdateAssetInput) {
    if (!editingAsset) return
    const updated = await updateAsset.mutateAsync({
      assetId: editingAsset.id,
      input: input as UpdateAssetInput,
    })
    setNotice(`${updated.code} was updated.`)
    setEditingAsset(null)
  }

  async function archive() {
    if (!archiveTarget) return
    try {
      await archiveAsset.mutateAsync({
        assetId: archiveTarget.id,
        expectedVersion: archiveTarget.version,
      })
      setNotice(`${archiveTarget.code} was archived and removed from active Twin views.`)
      setSelectedAssetId(null)
      setArchiveTarget(null)
    } catch (cause: unknown) {
      setNotice(cause instanceof Error ? cause.message : 'The Asset could not be archived.')
    }
  }

  const selectedAsset = assets.data?.data.find((asset) => asset.id === selectedAssetId)
  const loading =
    scope.currentUser.isPending || scope.sites.isPending || assets.isPending || zones.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    assets.isError ||
    zones.isError ||
    types.isError

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/twin">
                <Factory aria-hidden="true" className="size-4" />
                Locate in Twin
              </Link>
            </Button>
            {canCreate ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" className="size-4" />
                Create Asset
              </Button>
            ) : null}
          </div>
        }
        description="The canonical equipment registry for the active Site. Changes are tenant-scoped, version checked, and reflected by the Digital Twin."
        eyebrow="Asset registry"
        title="Assets"
      />

      {notice ? (
        <div
          className="bg-card flex items-center justify-between rounded-md border px-4 py-3 text-sm"
          role="status"
        >
          <span>{notice}</span>
          <Button onClick={() => setNotice(null)} size="sm" variant="ghost">
            Dismiss
          </Button>
        </div>
      ) : null}

      <section
        className="bg-card overflow-hidden rounded-lg border shadow-[0_1px_2px_rgba(15,23,42,0.025)]"
        aria-label="Asset registry"
      >
        <AssetFilters
          assetTypeId={assetTypeId}
          criticality={criticality}
          hasActiveFilters={hasActiveFilters}
          onClear={clearFilters}
          onCriticalityChange={setCriticality}
          onQueryChange={setQuery}
          onSiteChange={changeSite}
          onStatusChange={setStatus}
          onTypeChange={setAssetTypeId}
          onZoneChange={setZoneId}
          query={query}
          resultLabel={`${assets.data?.data.length ?? 0} assets`}
          siteId={activeSiteId}
          sites={scope.sites.data?.data ?? []}
          status={status}
          types={types.data?.data ?? []}
          zoneId={zoneId}
          zones={zones.data?.data ?? []}
        />

        {loading ? <TableLoadingState /> : null}
        {failed ? (
          <ErrorState
            onRetry={() => {
              void scope.currentUser.refetch()
              void scope.sites.refetch()
              void assets.refetch()
              void zones.refetch()
              void types.refetch()
            }}
          />
        ) : null}
        {!loading && !failed && (assets.data?.data.length ?? 0) > 0 ? (
          <DataTable
            caption="Assets in the selected factory Site"
            columns={columns}
            data={assets.data?.data ?? []}
            getRowKey={(asset) => asset.id}
          />
        ) : null}
        {!loading && !failed && assets.data?.data.length === 0 ? (
          <EmptyState
            action={
              hasActiveFilters ? (
                <Button onClick={clearFilters} variant="outline">
                  Clear filters
                </Button>
              ) : undefined
            }
            description={
              hasActiveFilters
                ? 'No registry record matches the current search and filters.'
                : 'No active Assets are registered for this Site.'
            }
            icon={Boxes}
            title={hasActiveFilters ? 'No matching Assets' : 'Asset registry is empty'}
          />
        ) : null}
      </section>

      <AssetDetailDrawer
        assetId={selectedAssetId}
        onOpenChange={(open) => {
          if (!open) setSelectedAssetId(null)
        }}
        open={selectedAssetId !== null}
        organizationId={scope.organization?.id}
        zoneName={selectedAsset ? zoneById.get(selectedAsset.zoneId) : undefined}
      />
      <AssetFormDialog
        error={createAsset.error?.message ?? null}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) createAsset.reset()
        }}
        onSubmit={create}
        open={createOpen}
        submitting={createAsset.isPending}
        types={types.data?.data ?? []}
        zones={zones.data?.data ?? []}
      />
      <AssetFormDialog
        asset={editingAsset}
        error={updateAsset.error?.message ?? null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingAsset(null)
            updateAsset.reset()
          }
        }}
        onSubmit={update}
        open={editingAsset !== null}
        submitting={updateAsset.isPending}
        types={types.data?.data ?? []}
        zones={zones.data?.data ?? []}
      />
      {archiveTarget ? (
        <ConfirmDialog
          confirmLabel={archiveAsset.isPending ? 'Archiving…' : 'Archive Asset'}
          description={`${archiveTarget.code} will leave active registry and Twin views but remain available for historical references. This is not a hard delete.`}
          onConfirm={() => void archive()}
          onOpenChange={(open) => {
            if (!open) setArchiveTarget(null)
          }}
          open
          title={`Archive ${archiveTarget.name}?`}
        />
      ) : null}
    </div>
  )
}
