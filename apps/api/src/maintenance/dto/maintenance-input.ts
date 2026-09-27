import {
  CalendarIntervalUnit,
  MaintenanceScheduleType,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@prisma/client'
import { z } from 'zod'

const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable().optional()
const checklistDefinitionSchema = z
  .object({ label: z.string().trim().min(1).max(240), required: z.boolean().default(false) })
  .strict()

const commonPlanShape = {
  assetId: z.string().uuid(),
  checklist: z.array(checklistDefinitionSchema).max(100).default([]),
  defaultAssigneeMembershipId: z.string().uuid().nullable().optional(),
  defaultPriority: z.nativeEnum(WorkOrderPriority).default(WorkOrderPriority.MEDIUM),
  description: optionalText(5_000),
  name: z.string().trim().min(1).max(160),
}

export const createMaintenancePlanSchema = z.discriminatedUnion('scheduleType', [
  z
    .object({
      ...commonPlanShape,
      calendarIntervalUnit: z.nativeEnum(CalendarIntervalUnit),
      calendarIntervalValue: z.number().int().min(1).max(1_000),
      leadTimeDays: z.number().int().min(0).max(3_650).default(14),
      scheduleType: z.literal(MaintenanceScheduleType.CALENDAR),
      startsAt: z.iso.datetime({ offset: true }).optional(),
    })
    .strict(),
  z
    .object({
      ...commonPlanShape,
      currentRuntimeHours: z.number().finite().min(0).max(999_999_999).default(0),
      runtimeIntervalHours: z.number().finite().positive().max(999_999_999),
      runtimeLeadHours: z.number().finite().min(0).max(999_999_999).default(0),
      scheduleType: z.literal(MaintenanceScheduleType.RUNTIME),
    })
    .strict()
    .refine((value) => value.runtimeLeadHours < value.runtimeIntervalHours, {
      message: 'Runtime lead hours must be lower than the maintenance interval.',
      path: ['runtimeLeadHours'],
    }),
  z
    .object({
      ...commonPlanShape,
      scheduleType: z.literal(MaintenanceScheduleType.MANUAL),
    })
    .strict(),
])

export const updateRuntimeSchema = z
  .object({
    currentRuntimeHours: z.number().finite().min(0).max(999_999_999),
    expectedVersion: z.number().int().positive(),
  })
  .strict()

export const createManualWorkOrderSchema = z
  .object({
    assetId: z.string().uuid(),
    assignedMembershipId: z.string().uuid().nullable().optional(),
    checklist: z.array(checklistDefinitionSchema).max(100).default([]),
    description: optionalText(5_000),
    dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
    priority: z.nativeEnum(WorkOrderPriority).default(WorkOrderPriority.MEDIUM),
    scheduledAt: z.iso.datetime({ offset: true }).nullable().optional(),
    title: z.string().trim().min(1).max(200),
  })
  .strict()

export const assignWorkOrderSchema = z
  .object({
    assignedMembershipId: z.string().uuid().nullable(),
    expectedVersion: z.number().int().positive(),
    scheduledAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict()

export const updateChecklistSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    items: z
      .array(z.object({ completed: z.boolean(), id: z.string().uuid() }).strict())
      .min(1)
      .max(100),
  })
  .strict()

export const transitionWorkOrderSchema = z
  .object({
    completionSummary: z.string().trim().min(3).max(5_000).optional(),
    expectedVersion: z.number().int().positive(),
    status: z.nativeEnum(WorkOrderStatus),
  })
  .strict()

export const addMaintenanceNoteSchema = z
  .object({ note: z.string().trim().min(1).max(5_000) })
  .strict()

export type AddMaintenanceNoteInput = z.output<typeof addMaintenanceNoteSchema>
export type AssignWorkOrderInput = z.output<typeof assignWorkOrderSchema>
export type CreateMaintenancePlanInput = z.output<typeof createMaintenancePlanSchema>
export type CreateManualWorkOrderInput = z.output<typeof createManualWorkOrderSchema>
export type TransitionWorkOrderInput = z.output<typeof transitionWorkOrderSchema>
export type UpdateChecklistInput = z.output<typeof updateChecklistSchema>
export type UpdateRuntimeInput = z.output<typeof updateRuntimeSchema>
