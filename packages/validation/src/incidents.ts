import { INCIDENT_REALTIME_EVENTS, INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '@industria/types'
import { z } from 'zod'

const incidentRealtimePayloadSchema = z
  .object({
    assignedToUserId: z.string().uuid().nullable(),
    incidentId: z.string().uuid(),
    primaryAssetId: z.string().uuid(),
    reference: z.string().regex(/^INC-\d{4}-\d{5}$/),
    severity: z.enum(INCIDENT_SEVERITIES),
    status: z.enum(INCIDENT_STATUSES),
    updatedAt: z.iso.datetime({ offset: true }),
    version: z.number().int().positive(),
  })
  .strict()

export const incidentRealtimeEnvelopeSchema = z
  .object({
    assetId: z.string().uuid(),
    correlationId: z.string().uuid(),
    eventId: z.string().uuid(),
    occurredAt: z.iso.datetime({ offset: true }),
    organizationId: z.string().uuid(),
    payload: incidentRealtimePayloadSchema,
    schemaVersion: z.literal(1),
    siteId: z.string().uuid(),
    type: z.enum(INCIDENT_REALTIME_EVENTS),
  })
  .strict()
