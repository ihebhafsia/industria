import { AlertSeverity, AlertStatus } from '@prisma/client'
import { z } from 'zod'

import { paginationQuerySchema } from '../../common/pagination/cursor-pagination'

const optionalDate = z.coerce.date().optional()

export const alertRuleListQuerySchema = paginationQuerySchema.extend({
  enabled: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  siteId: z.string().uuid().optional(),
})

export const alertListQuerySchema = paginationQuerySchema
  .extend({
    assetId: z.string().uuid().optional(),
    dateFrom: optionalDate,
    dateTo: optionalDate,
    ruleId: z.string().uuid().optional(),
    severity: z.nativeEnum(AlertSeverity).optional(),
    siteId: z.string().uuid().optional(),
    status: z.nativeEnum(AlertStatus).optional(),
    zoneId: z.string().uuid().optional(),
  })
  .superRefine((value, context) => {
    if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
      context.addIssue({ code: 'custom', message: 'dateFrom must not be after dateTo.' })
    }
  })

export type AlertListQuery = z.output<typeof alertListQuerySchema>
export type AlertRuleListQuery = z.output<typeof alertRuleListQuerySchema>
