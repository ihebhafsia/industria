'use client'

import { Badge, Button, Input } from '@industria/ui'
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
  ComplianceDocumentType,
  CreateInspectionTypeInput,
  InspectionResult,
  InspectionSummary,
  InspectionTypeSummary,
  ScheduleInspectionInput,
} from '@/lib/api/contracts'

import {
  formatInspectionDate,
  inspectionDeadlinePresentation,
  inspectionResultPresentation,
} from '@/features/inspections/presentation'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
const labelClassName = 'grid gap-1.5 text-xs font-medium text-foreground'

function lines(value: FormDataEntryValue | null) {
  return String(value ?? '')
    .split('\n')
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label) => ({ label, required: true }))
}

function nullable(value: FormDataEntryValue | null) {
  const text = String(value ?? '').trim()
  return text || null
}

export function InspectionTypeDialog({
  onOpenChange,
  onSubmit,
  open,
  submitting,
}: {
  onOpenChange(open: boolean): void
  onSubmit(input: CreateInspectionTypeInput): Promise<void>
  open: boolean
  submitting: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    try {
      await onSubmit({
        category: String(data.get('category')) as CreateInspectionTypeInput['category'],
        checklist: lines(data.get('checklist')),
        code: String(data.get('code')).trim().toLocaleUpperCase(),
        description: nullable(data.get('description')),
        dueSoonDays: Number(data.get('dueSoonDays')),
        evidenceRequired: data.get('evidenceRequired') === 'on',
        frequencyUnit: String(
          data.get('frequencyUnit'),
        ) as CreateInspectionTypeInput['frequencyUnit'],
        frequencyValue: Number(data.get('frequencyValue')),
        name: String(data.get('name')).trim(),
        recurrenceBasis: String(
          data.get('recurrenceBasis'),
        ) as CreateInspectionTypeInput['recurrenceBasis'],
        regulatoryBasis: nullable(data.get('regulatoryBasis')),
        warningDays: Number(data.get('warningDays')),
      })
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The inspection type could not be created.')
    }
  }
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create inspection type</DialogTitle>
          <DialogDescription>
            Configure a reusable obligation. Legal wording remains tenant-owned configuration.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Name
              <Input maxLength={160} name="name" required />
            </label>
            <label className={labelClassName}>
              Code
              <Input maxLength={80} name="code" pattern="[A-Za-z0-9][A-Za-z0-9_-]+" required />
            </label>
            <label className={labelClassName}>
              Category
              <select className={fieldClassName} name="category">
                <option value="PERIODIC_CONTROL">Periodic control</option>
                <option value="VERIFICATION">Verification</option>
                <option value="REQUALIFICATION">Requalification</option>
                <option value="INTERNAL_INSPECTION">Internal inspection</option>
              </select>
            </label>
            <label className={labelClassName}>
              Frequency
              <div className="grid grid-cols-[1fr_1.4fr] gap-2">
                <Input defaultValue="12" min="1" name="frequencyValue" required type="number" />
                <select className={fieldClassName} defaultValue="MONTH" name="frequencyUnit">
                  <option value="DAY">Days</option>
                  <option value="MONTH">Months</option>
                  <option value="YEAR">Years</option>
                </select>
              </div>
            </label>
            <label className={labelClassName}>
              Due soon at (days)
              <Input defaultValue="30" min="0" name="dueSoonDays" required type="number" />
            </label>
            <label className={labelClassName}>
              Warning at (days)
              <Input defaultValue="60" min="1" name="warningDays" required type="number" />
            </label>
            <label className={labelClassName}>
              Cadence basis
              <select className={fieldClassName} name="recurrenceBasis">
                <option value="COMPLETION_DATE">Completion date</option>
                <option value="PREVIOUS_DUE_DATE">Previous due date</option>
              </select>
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input className="size-4" name="evidenceRequired" type="checkbox" /> Verified evidence
              required
            </label>
          </div>
          <label className={labelClassName}>
            Regulatory basis
            <textarea
              className={`${fieldClassName} min-h-20 py-2`}
              name="regulatoryBasis"
              placeholder="Tenant-configured reference, authority, or internal standard"
            />
          </label>
          <label className={labelClassName}>
            Description
            <textarea className={`${fieldClassName} min-h-20 py-2`} name="description" />
          </label>
          <label className={labelClassName}>
            Checklist — one required item per line
            <textarea
              className={`${fieldClassName} min-h-24 py-2`}
              defaultValue={'Verify safe access\nRecord findings and measurements'}
              name="checklist"
            />
          </label>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={submitting} type="submit">
              {submitting ? 'Creating…' : 'Create type'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ScheduleInspectionDialog({
  assets,
  onOpenChange,
  onSubmit,
  open,
  submitting,
  types,
}: {
  assets: readonly AssetSummary[]
  onOpenChange(open: boolean): void
  onSubmit(input: ScheduleInspectionInput): Promise<void>
  open: boolean
  submitting: boolean
  types: readonly InspectionTypeSummary[]
}) {
  const [error, setError] = useState<string | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    try {
      await onSubmit({
        assetId: String(data.get('assetId')),
        dueAt: new Date(`${String(data.get('dueAt'))}T09:00:00`).toISOString(),
        inspectionTypeId: String(data.get('inspectionTypeId')),
      })
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The inspection could not be scheduled.')
    }
  }
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule inspection</DialogTitle>
          <DialogDescription>Assign one configured obligation to one Asset.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <label className={labelClassName}>
            Asset
            <select className={fieldClassName} name="assetId" required>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.code} — {asset.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClassName}>
            Inspection type
            <select className={fieldClassName} name="inspectionTypeId" required>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.code} — {type.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClassName}>
            Due date
            <Input name="dueAt" required type="date" />
          </label>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
              Cancel
            </Button>
            <Button
              disabled={submitting || assets.length === 0 || types.length === 0}
              type="submit"
            >
              Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function InspectionDetailDialog({
  canExecute,
  canManage,
  inspection,
  onAddDocument,
  onOpenChange,
  onRecord,
  onVerifyDocument,
  open,
  submitting,
}: {
  canExecute: boolean
  canManage: boolean
  inspection: InspectionSummary | null
  onAddDocument(input: {
    documentType: ComplianceDocumentType
    externalUrl?: string
    file?: File
    title: string
  }): Promise<void>
  onOpenChange(open: boolean): void
  onRecord(input: {
    checklist: { completed: boolean; id: string; note?: string | null }[]
    observations: string | null
    result: InspectionResult
  }): Promise<void>
  onVerifyDocument(input: {
    documentId: string
    expectedVersion: number
    verificationStatus: 'VERIFIED' | 'REJECTED'
  }): Promise<void>
  open: boolean
  submitting: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  if (!inspection) return null
  const currentInspection = inspection
  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    try {
      await onRecord({
        checklist: currentInspection.checklist.map((item) => ({
          completed: data.get(`item-${item.id}`) === 'on',
          id: item.id,
        })),
        observations: nullable(data.get('observations')),
        result: String(data.get('result')) as InspectionResult,
      })
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The inspection could not be recorded.')
    }
  }
  async function addDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    const file = data.get('file')
    try {
      await onAddDocument({
        documentType: String(data.get('documentType')) as ComplianceDocumentType,
        ...(nullable(data.get('externalUrl'))
          ? { externalUrl: String(data.get('externalUrl')).trim() }
          : {}),
        ...(file instanceof File && file.size > 0 ? { file } : {}),
        title: String(data.get('title')).trim(),
      })
      event.currentTarget.reset()
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : 'The compliance evidence could not be added.',
      )
    }
  }
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{inspection.inspectionType.name}</DialogTitle>
          <DialogDescription>
            {inspection.asset?.code} — due {formatInspectionDate(inspection.dueAt)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-lg border p-4">
            <div className="flex flex-wrap gap-2">
              {inspection.deadlineCategory ? (
                <Badge
                  className={inspectionDeadlinePresentation[inspection.deadlineCategory].className}
                  variant="outline"
                >
                  {inspectionDeadlinePresentation[inspection.deadlineCategory].label}
                </Badge>
              ) : null}
              {inspection.result ? (
                <Badge
                  className={inspectionResultPresentation[inspection.result].className}
                  variant="outline"
                >
                  {inspectionResultPresentation[inspection.result].label}
                </Badge>
              ) : null}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground text-xs">Last completed</dt>
                <dd className="mt-1 font-medium">{formatInspectionDate(inspection.completedAt)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Evidence</dt>
                <dd className="mt-1 font-medium">
                  {inspection.complianceDocuments.length} document(s)
                </dd>
              </div>
            </dl>
            {inspection.observations ? (
              <p className="bg-muted/50 mt-4 rounded-md p-3 text-sm leading-6">
                {inspection.observations}
              </p>
            ) : null}
          </section>
          <section className="rounded-lg border p-4">
            <h3 className="text-sm font-semibold">Compliance evidence</h3>
            <ul className="mt-3 space-y-2 text-xs">
              {inspection.complianceDocuments.map((document) => (
                <li className="bg-muted/50 rounded-md p-3" key={document.id}>
                  <span className="font-medium">{document.documentType.replaceAll('_', ' ')}</span>
                  <span className="text-muted-foreground mt-1 block">
                    {document.verificationStatus} · {document.documentVersion.status}
                  </span>
                  {canManage &&
                  document.verificationStatus === 'PENDING' &&
                  document.documentVersion.status === 'AVAILABLE' ? (
                    <span className="mt-2 flex gap-2">
                      <Button
                        disabled={submitting}
                        onClick={() => {
                          setError(null)
                          void onVerifyDocument({
                            documentId: document.id,
                            expectedVersion: document.version,
                            verificationStatus: 'VERIFIED',
                          }).catch((cause: unknown) =>
                            setError(
                              cause instanceof Error
                                ? cause.message
                                : 'The evidence could not be verified.',
                            ),
                          )
                        }}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Verify
                      </Button>
                      <Button
                        disabled={submitting}
                        onClick={() => {
                          setError(null)
                          void onVerifyDocument({
                            documentId: document.id,
                            expectedVersion: document.version,
                            verificationStatus: 'REJECTED',
                          }).catch((cause: unknown) =>
                            setError(
                              cause instanceof Error
                                ? cause.message
                                : 'The evidence could not be rejected.',
                            ),
                          )
                        }}
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        Reject
                      </Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            {canExecute ? (
              <form className="mt-4 grid gap-3" onSubmit={addDocument}>
                <Input maxLength={200} name="title" placeholder="Document title" required />
                <select className={fieldClassName} name="documentType">
                  <option value="INSPECTION_REPORT">Inspection report</option>
                  <option value="CERTIFICATE">Certificate</option>
                  <option value="PERMIT">Permit</option>
                  <option value="CALIBRATION_RECORD">Calibration record</option>
                  <option value="DECLARATION">Declaration</option>
                  <option value="OTHER">Other</option>
                </select>
                <Input accept="application/pdf,image/jpeg,image/png" name="file" type="file" />
                <Input name="externalUrl" placeholder="or HTTPS reference URL" type="url" />
                <Button disabled={submitting} type="submit" variant="outline">
                  Add evidence
                </Button>
              </form>
            ) : null}
          </section>
        </div>
        {inspection.status === 'SCHEDULED' && canExecute ? (
          <form className="grid gap-4 rounded-lg border p-4" onSubmit={record}>
            <h3 className="text-sm font-semibold">Record inspection outcome</h3>
            {inspection.checklist.map((item) => (
              <label className="flex gap-3 text-sm" key={item.id}>
                <input
                  className="mt-0.5 size-4"
                  defaultChecked={item.completed}
                  name={`item-${item.id}`}
                  type="checkbox"
                />
                <span>
                  {item.label}
                  {item.required ? <span className="text-destructive"> *</span> : null}
                </span>
              </label>
            ))}
            <label className={labelClassName}>
              Result
              <select className={fieldClassName} name="result">
                {(
                  [
                    'COMPLIANT',
                    'COMPLIANT_WITH_OBSERVATION',
                    'NON_COMPLIANT',
                    'TO_SCHEDULE',
                    'OUT_OF_SERVICE',
                  ] as const
                ).map((result) => (
                  <option key={result} value={result}>
                    {inspectionResultPresentation[result].label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Observations
              <textarea className={`${fieldClassName} min-h-24 py-2`} name="observations" />
            </label>
            <Button disabled={submitting} type="submit">
              Record and schedule next
            </Button>
          </form>
        ) : null}
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
