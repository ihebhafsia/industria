import { alertConditionGroupSchema, expectedUnitForMeasurement } from '@industria/validation'
import { AlertScopeType, AlertSeverity } from '@prisma/client'
import { z } from 'zod'

const nullableText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable().optional()

const ruleShape = {
  assetId: z.string().uuid().nullable().optional(),
  assetTypeId: z.string().uuid().nullable().optional(),
  autoResolve: z.boolean().default(true),
  conditions: alertConditionGroupSchema,
  cooldownSeconds: z.number().int().min(0).max(2_592_000).default(0),
  description: nullableText(5_000),
  durationSeconds: z.number().int().min(0).max(2_592_000).default(0),
  enabled: z.boolean().default(true),
  name: z.string().trim().min(1).max(160),
  recoveryDurationSeconds: z.number().int().min(0).max(2_592_000).default(0),
  scopeType: z.nativeEnum(AlertScopeType),
  severity: z.nativeEnum(AlertSeverity),
  siteId: z.string().uuid(),
  zoneId: z.string().uuid().nullable().optional(),
}

function validateRule(
  value: {
    assetId?: string | null | undefined
    assetTypeId?: string | null | undefined
    conditions?: z.infer<typeof alertConditionGroupSchema> | undefined
    scopeType?: AlertScopeType | undefined
    zoneId?: string | null | undefined
  },
  context: z.RefinementCtx,
) {
  const expected = {
    [AlertScopeType.ASSET]: Boolean(value.assetId) && !value.zoneId && !value.assetTypeId,
    [AlertScopeType.ASSET_TYPE]: Boolean(value.assetTypeId) && !value.assetId && !value.zoneId,
    [AlertScopeType.SITE]: !value.assetId && !value.zoneId && !value.assetTypeId,
    [AlertScopeType.ZONE]: Boolean(value.zoneId) && !value.assetId && !value.assetTypeId,
  }
  if (value.scopeType && !expected[value.scopeType]) {
    context.addIssue({ code: 'custom', message: 'Scope identifiers do not match scopeType.' })
  }
  if (value.conditions) validateUnits(value.conditions, context)
}

function validateUnits(group: z.infer<typeof alertConditionGroupSchema>, context: z.RefinementCtx) {
  for (const condition of group.conditions) {
    if ('metric' in condition) {
      const expected = expectedUnitForMeasurement(condition.metric)
      if (condition.unit !== expected) {
        context.addIssue({
          code: 'custom',
          message: `${condition.metric} conditions must use ${expected}.`,
          path: ['conditions'],
        })
      }
    } else {
      validateUnits(condition, context)
    }
  }
}

const alertRuleObjectSchema = z.object(ruleShape).strict()

export const createAlertRuleSchema = alertRuleObjectSchema.superRefine(validateRule)

export const updateAlertRuleSchema = z
  .object({
    ...alertRuleObjectSchema.partial().shape,
    expectedVersion: z.number().int().positive(),
  })
  .strict()
  .superRefine((value, context) => {
    if (Object.keys(value).every((key) => key === 'expectedVersion')) {
      context.addIssue({ code: 'custom', message: 'At least one rule field must change.' })
    }
    if (value.scopeType !== undefined) validateRule(value, context)
    if (value.conditions !== undefined) validateUnits(value.conditions, context)
  })

export const acknowledgeAlertSchema = z
  .object({ expectedVersion: z.number().int().positive() })
  .strict()

export const resolveAlertSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    resolutionNote: z.string().trim().min(3).max(1_000),
  })
  .strict()

export type AcknowledgeAlertInput = z.output<typeof acknowledgeAlertSchema>
export type CreateAlertRuleInput = z.output<typeof createAlertRuleSchema>
export type ResolveAlertInput = z.output<typeof resolveAlertSchema>
export type UpdateAlertRuleInput = z.output<typeof updateAlertRuleSchema>
