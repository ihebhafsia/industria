import { IncidentRootCauseCategory, IncidentSeverity, IncidentStatus } from '@prisma/client'
import { z } from 'zod'

import { paginationQuerySchema } from '../../common/pagination/cursor-pagination'

export const incidentListQuerySchema = paginationQuerySchema
  .extend({
    assetId: z.string().uuid().optional(),
    assignedToUserId: z.string().uuid().optional(),
    dateFrom: z.coerce.date().optional(),
    dateTo: z.coerce.date().optional(),
    rootCauseCategory: z.nativeEnum(IncidentRootCauseCategory).optional(),
    severity: z.nativeEnum(IncidentSeverity).optional(),
    siteId: z.string().uuid().optional(),
    status: z.nativeEnum(IncidentStatus).optional(),
  })
  .superRefine((value, context) => {
    if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
      context.addIssue({ code: 'custom', message: 'dateFrom must not be after dateTo.' })
    }
  })

export const incidentCorrelationQuerySchema = z.object({ alertId: z.string().uuid() }).strict()

export const incidentReplayQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    maxPointsPerSeries: z.coerce.number().int().min(20).max(500).default(180),
    to: z.coerce.date().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({ code: 'custom', message: 'from must not be after to.' })
    }
    if (value.from && value.to && value.to.getTime() - value.from.getTime() > 7 * 86_400_000) {
      context.addIssue({ code: 'custom', message: 'Replay windows cannot exceed seven days.' })
    }
  })

export type IncidentCorrelationQuery = z.output<typeof incidentCorrelationQuerySchema>
export type IncidentListQuery = z.output<typeof incidentListQuerySchema>
export type IncidentReplayQuery = z.output<typeof incidentReplayQuerySchema>
