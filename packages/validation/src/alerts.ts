import {
  ALERT_COMPARISON_OPERATORS,
  ALERT_LOGICAL_OPERATORS,
  ALERT_REALTIME_EVENTS,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  TELEMETRY_MEASUREMENTS,
  TELEMETRY_UNITS,
} from '@industria/types'
import { z } from 'zod'

const conditionSchema = z
  .object({
    metric: z.enum(TELEMETRY_MEASUREMENTS),
    operator: z.enum(ALERT_COMPARISON_OPERATORS),
    unit: z.enum(TELEMETRY_UNITS),
    value: z.number().finite(),
  })
  .strict()

export type ConditionGroupInput = {
  conditions: (z.infer<typeof conditionSchema> | ConditionGroupInput)[]
  logic: (typeof ALERT_LOGICAL_OPERATORS)[number]
}

const conditionNodeSchema: z.ZodType<z.infer<typeof conditionSchema> | ConditionGroupInput> =
  z.lazy(() => z.union([conditionSchema, conditionGroupSchema]))

const conditionGroupSchema: z.ZodType<ConditionGroupInput> = z.lazy(() =>
  z
    .object({
      conditions: z.array(conditionNodeSchema).min(1).max(10),
      logic: z.enum(ALERT_LOGICAL_OPERATORS),
    })
    .strict(),
)

function conditionDepth(node: z.infer<typeof conditionNodeSchema>): number {
  if ('metric' in node) return 1
  return 1 + Math.max(...node.conditions.map(conditionDepth))
}

export const alertConditionGroupSchema = conditionGroupSchema.superRefine((value, context) => {
  if (conditionDepth(value) > 3) {
    context.addIssue({ code: 'custom', message: 'Rule condition depth cannot exceed 3.' })
  }
})

const alertRealtimePayloadSchema = z
  .object({
    alertId: z.string().uuid(),
    assetId: z.string().uuid(),
    ruleId: z.string().uuid(),
    severity: z.enum(ALERT_SEVERITIES),
    status: z.enum(ALERT_STATUSES),
    title: z.string().min(1).max(240),
    triggeredAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
    version: z.number().int().positive(),
  })
  .strict()

export const alertRealtimeEnvelopeSchema = z
  .object({
    assetId: z.string().uuid(),
    correlationId: z.string().uuid(),
    eventId: z.string().uuid(),
    occurredAt: z.iso.datetime({ offset: true }),
    organizationId: z.string().uuid(),
    payload: alertRealtimePayloadSchema,
    schemaVersion: z.literal(1),
    siteId: z.string().uuid(),
    type: z.enum(ALERT_REALTIME_EVENTS),
  })
  .strict()
