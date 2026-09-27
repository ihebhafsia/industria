'use client'

import { Button, Input } from '@industria/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@industria/ui/components/dialog'
import { useState, type FormEvent } from 'react'

import type {
  AssetSummary,
  AssetTypeSummary,
  CreateAssetInput,
  UpdateAssetInput,
  ZoneSummary,
} from '@/lib/api/contracts'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
const labelClassName = 'grid gap-1.5 text-xs font-medium text-foreground'

function optionalValue(data: FormData, name: string): string | null {
  const value = String(data.get(name) ?? '').trim()
  return value.length === 0 ? null : value
}

export function AssetFormDialog({
  asset,
  error,
  onOpenChange,
  onSubmit,
  open,
  submitting,
  types,
  zones,
}: {
  asset?: AssetSummary | null
  error?: string | null
  onOpenChange(open: boolean): void
  onSubmit(input: CreateAssetInput | UpdateAssetInput): Promise<void>
  open: boolean
  submitting: boolean
  types: readonly AssetTypeSummary[]
  zones: readonly ZoneSummary[]
}) {
  const [clientError, setClientError] = useState<string | null>(null)
  const editing = asset !== undefined && asset !== null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setClientError(null)
    const data = new FormData(event.currentTarget)
    const commissionedDate = optionalValue(data, 'commissionedAt')
    const base = {
      assetTypeId: String(data.get('assetTypeId')),
      code: String(data.get('code')).trim().toUpperCase(),
      commissionedAt: commissionedDate ? `${commissionedDate}T00:00:00.000Z` : null,
      criticality: String(data.get('criticality')) as CreateAssetInput['criticality'],
      description: optionalValue(data, 'description'),
      manufacturer: optionalValue(data, 'manufacturer'),
      model: optionalValue(data, 'model'),
      name: String(data.get('name')).trim(),
      operationalStatus: String(
        data.get('operationalStatus'),
      ) as CreateAssetInput['operationalStatus'],
      serialNumber: optionalValue(data, 'serialNumber'),
      zoneId: String(data.get('zoneId')),
    }

    try {
      if (editing) {
        await onSubmit({ ...base, expectedVersion: asset.version })
      } else {
        const placeInTwin = data.get('placeInTwin') === 'on'
        await onSubmit({
          ...base,
          ...(placeInTwin
            ? {
                twinBinding: {
                  model3dId: `asset-${base.code.toLowerCase()}`,
                  transform: {
                    position: [0, 0, 0] as [number, number, number],
                    rotation: [0, 0, 0] as [number, number, number],
                    scale: [1, 1, 1] as [number, number, number],
                  },
                },
              }
            : {}),
        })
      }
      onOpenChange(false)
    } catch (cause: unknown) {
      setClientError(cause instanceof Error ? cause.message : 'The Asset could not be saved.')
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit Asset' : 'Create Asset'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Update registry metadata. Site ownership cannot be changed through this form.'
              : 'Register equipment in the active Site. Placement can then be refined in Twin Edit Mode.'}
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-5" key={asset?.version ?? 'create'} onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Asset code
              <Input defaultValue={asset?.code} maxLength={50} name="code" required />
            </label>
            <label className={labelClassName}>
              Asset name
              <Input defaultValue={asset?.name} maxLength={160} name="name" required />
            </label>
            <label className={labelClassName}>
              Type
              <select
                className={fieldClassName}
                defaultValue={asset?.assetTypeId ?? types[0]?.id}
                name="assetTypeId"
                required
              >
                {types.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name} ({type.category})
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Zone
              <select
                className={fieldClassName}
                defaultValue={asset?.zoneId ?? zones[0]?.id}
                name="zoneId"
                required
              >
                {zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Operational condition
              <select
                className={fieldClassName}
                defaultValue={asset?.operationalStatus ?? 'OFFLINE'}
                name="operationalStatus"
              >
                {['RUNNING', 'STOPPED', 'WARNING', 'FAULT', 'MAINTENANCE', 'OFFLINE'].map(
                  (status) => (
                    <option key={status} value={status}>
                      {status.replace('_', ' ')}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className={labelClassName}>
              Criticality
              <select
                className={fieldClassName}
                defaultValue={asset?.criticality ?? 'MEDIUM'}
                name="criticality"
              >
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((criticality) => (
                  <option key={criticality} value={criticality}>
                    {criticality}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Manufacturer
              <Input defaultValue={asset?.manufacturer ?? ''} maxLength={120} name="manufacturer" />
            </label>
            <label className={labelClassName}>
              Model
              <Input defaultValue={asset?.model ?? ''} maxLength={120} name="model" />
            </label>
            <label className={labelClassName}>
              Serial number
              <Input defaultValue={asset?.serialNumber ?? ''} maxLength={120} name="serialNumber" />
            </label>
            <label className={labelClassName}>
              Commissioned date
              <Input
                defaultValue={asset?.commissionedAt?.slice(0, 10) ?? ''}
                name="commissionedAt"
                type="date"
              />
            </label>
          </div>

          <label className={labelClassName}>
            Description
            <textarea
              className={`${fieldClassName} min-h-24 resize-y py-2`}
              defaultValue={asset?.description ?? ''}
              maxLength={5000}
              name="description"
            />
          </label>

          {!editing ? (
            <label className="bg-muted/45 flex items-start gap-3 rounded-md border p-3 text-sm">
              <input className="mt-0.5 size-4" defaultChecked name="placeInTwin" type="checkbox" />
              <span>
                <span className="block font-medium">Create a Twin binding</span>
                <span className="text-muted-foreground mt-0.5 block text-xs leading-5">
                  Starts at the factory origin. Use authorized Twin Edit Mode to position it safely.
                </span>
              </span>
            </label>
          ) : null}

          {(clientError ?? error) ? (
            <p className="text-destructive text-sm" role="alert">
              {clientError ?? error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={submitting || types.length === 0 || zones.length === 0} type="submit">
              {submitting ? 'Saving…' : editing ? 'Save changes' : 'Create Asset'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
