import { z } from 'zod'

export const telemetryHistoryQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(240),
    sensorId: z.string().uuid(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .strict()
  .transform((query, context) => {
    const to = query.to ? new Date(query.to) : new Date()
    const from = query.from ? new Date(query.from) : new Date(to.getTime() - 60 * 60 * 1_000)
    if (from >= to) {
      context.addIssue({ code: 'custom', message: 'from must be before to', path: ['from'] })
      return z.NEVER
    }
    if (to.getTime() - from.getTime() > 7 * 24 * 60 * 60 * 1_000) {
      context.addIssue({
        code: 'custom',
        message: 'history window cannot exceed 7 days',
        path: ['from'],
      })
      return z.NEVER
    }
    return { from, limit: query.limit, sensorId: query.sensorId, to }
  })

export type TelemetryHistoryQuery = z.output<typeof telemetryHistoryQuerySchema>
