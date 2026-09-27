import { IncidentRootCauseCategory, IncidentSeverity, WorkOrderPriority } from '@prisma/client'
import { z } from 'zod'

const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable().optional()
const expectedVersion = z.number().int().positive()

export const createIncidentSchema = z
  .object({
    alertIds: z.array(z.string().uuid()).max(20).default([]),
    assetIds: z.array(z.string().uuid()).max(20).default([]),
    assignedToUserId: z.string().uuid().nullable().optional(),
    description: optionalText(10_000),
    detectedAt: z.iso.datetime({ offset: true }),
    primaryAssetId: z.string().uuid(),
    severity: z.nativeEnum(IncidentSeverity),
    siteId: z.string().uuid(),
    startedAt: z.iso.datetime({ offset: true }).optional(),
    title: z.string().trim().min(3).max(240),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.startedAt && new Date(value.startedAt) > new Date(value.detectedAt)) {
      context.addIssue({ code: 'custom', message: 'startedAt must not be after detectedAt.' })
    }
  })

export const acknowledgeIncidentSchema = z.object({ expectedVersion }).strict()

export const assignIncidentSchema = z
  .object({ assignedToUserId: z.string().uuid(), expectedVersion })
  .strict()

export const transitionIncidentSchema = z.object({ expectedVersion }).strict()

export const attachIncidentAssetSchema = z
  .object({ assetId: z.string().uuid(), expectedVersion })
  .strict()

export const attachIncidentAlertSchema = z
  .object({ alertId: z.string().uuid(), expectedVersion })
  .strict()

export const addIncidentNoteSchema = z
  .object({
    effectiveAt: z.iso.datetime({ offset: true }).optional(),
    expectedVersion,
    note: z.string().trim().min(1).max(5_000),
  })
  .strict()

export const startMitigationSchema = z
  .object({ expectedVersion, note: z.string().trim().min(3).max(5_000) })
  .strict()

export const mitigateIncidentSchema = z
  .object({ expectedVersion, summary: z.string().trim().min(3).max(5_000) })
  .strict()

export const identifyRootCauseSchema = z
  .object({
    category: z.nativeEnum(IncidentRootCauseCategory),
    expectedVersion,
    summary: z.string().trim().min(3).max(10_000),
  })
  .strict()

export const resolveIncidentSchema = z
  .object({ expectedVersion, resolutionSummary: z.string().trim().min(3).max(10_000) })
  .strict()

export const createIncidentWorkOrderSchema = z
  .object({
    assetId: z.string().uuid().optional(),
    assignedMembershipId: z.string().uuid().nullable().optional(),
    checklist: z
      .array(z.object({ label: z.string().trim().min(1).max(240), required: z.boolean() }).strict())
      .max(100)
      .default([]),
    description: optionalText(5_000),
    dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
    expectedVersion,
    priority: z.nativeEnum(WorkOrderPriority).default(WorkOrderPriority.HIGH),
    scheduledAt: z.iso.datetime({ offset: true }).nullable().optional(),
    title: z.string().trim().min(3).max(200),
  })
  .strict()

export type AcknowledgeIncidentInput = z.output<typeof acknowledgeIncidentSchema>
export type AddIncidentNoteInput = z.output<typeof addIncidentNoteSchema>
export type AssignIncidentInput = z.output<typeof assignIncidentSchema>
export type AttachIncidentAlertInput = z.output<typeof attachIncidentAlertSchema>
export type AttachIncidentAssetInput = z.output<typeof attachIncidentAssetSchema>
export type CreateIncidentInput = z.output<typeof createIncidentSchema>
export type CreateIncidentWorkOrderInput = z.output<typeof createIncidentWorkOrderSchema>
export type IdentifyRootCauseInput = z.output<typeof identifyRootCauseSchema>
export type MitigateIncidentInput = z.output<typeof mitigateIncidentSchema>
export type ResolveIncidentInput = z.output<typeof resolveIncidentSchema>
export type StartMitigationInput = z.output<typeof startMitigationSchema>
export type TransitionIncidentInput = z.output<typeof transitionIncidentSchema>
