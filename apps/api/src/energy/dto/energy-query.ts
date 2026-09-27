import { energyIntervalSchema, energyTwinMetricSchema } from '@industria/validation'
import { z } from 'zod'

const rangeFields = {
  assetId: z.string().uuid().optional(),
  dateFrom: z.iso.datetime({ offset: true }).optional(),
  dateTo: z.iso.datetime({ offset: true }).optional(),
  interval: energyIntervalSchema.default('hour'),
  zoneId: z.string().uuid().optional(),
}

export const energyRangeQuerySchema = z
  .object(rangeFields)
  .strict()
  .superRefine((query, context) => {
    if (!query.dateFrom || !query.dateTo) return
    const from = new Date(query.dateFrom)
    const to = new Date(query.dateTo)
    if (from >= to) {
      context.addIssue({ code: 'custom', message: 'dateFrom must be before dateTo.' })
    }
    if (to.getTime() - from.getTime() > 366 * 86_400_000) {
      context.addIssue({ code: 'custom', message: 'Energy ranges cannot exceed 366 days.' })
    }
  })
  .transform((query) => ({
    ...query,
    dateFrom: query.dateFrom ? new Date(query.dateFrom) : undefined,
    dateTo: query.dateTo ? new Date(query.dateTo) : undefined,
  }))

export const energyCurrentDemandQuerySchema = z
  .object({ assetId: z.string().uuid().optional(), zoneId: z.string().uuid().optional() })
  .strict()

export const energyRankedQuerySchema = z
  .object({ ...rangeFields, limit: z.coerce.number().int().min(1).max(50).default(10) })
  .strict()
  .superRefine((query, context) => {
    if (query.dateFrom && query.dateTo && new Date(query.dateFrom) >= new Date(query.dateTo)) {
      context.addIssue({ code: 'custom', message: 'dateFrom must be before dateTo.' })
    }
  })
  .transform((query) => ({
    ...query,
    dateFrom: query.dateFrom ? new Date(query.dateFrom) : undefined,
    dateTo: query.dateTo ? new Date(query.dateTo) : undefined,
  }))

export const energyBaselineQuerySchema = z
  .object({
    assetId: z.string().uuid().optional(),
    date: z.iso.datetime({ offset: true }).optional(),
    zoneId: z.string().uuid().optional(),
  })
  .strict()
  .transform((query) => ({ ...query, date: query.date ? new Date(query.date) : undefined }))

export const energyTwinQuerySchema = z
  .object({ metric: energyTwinMetricSchema.default('CURRENT_POWER') })
  .strict()

export type EnergyBaselineQuery = z.output<typeof energyBaselineQuerySchema>
export type EnergyCurrentDemandQuery = z.output<typeof energyCurrentDemandQuerySchema>
export type EnergyRangeQuery = z.output<typeof energyRangeQuerySchema>
export type EnergyRankedQuery = z.output<typeof energyRankedQuerySchema>
export type EnergyTwinQuery = z.output<typeof energyTwinQuerySchema>
