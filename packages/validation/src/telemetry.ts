import {
  ASSET_TELEMETRY_HEALTH_STATES,
  MACHINE_STATES,
  SENSOR_HEALTH_STATES,
  SIMULATOR_SCENARIOS,
  TELEMETRY_MEASUREMENTS,
  TELEMETRY_QUALITIES,
  TELEMETRY_UNITS,
  type TelemetryMeasurement,
  type TelemetryTopicIdentity,
  type TelemetryUnit,
} from '@industria/types'
import { z } from 'zod'

const topicSegmentPattern = /^[a-z0-9](?:[a-z0-9_-]{0,62}[a-z0-9])?$/

export const telemetryTopicSegmentSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(topicSegmentPattern, 'must be an MQTT-safe immutable key')

export const telemetryTopicIdentitySchema = z.object({
  assetKey: telemetryTopicSegmentSchema,
  organizationKey: telemetryTopicSegmentSchema,
  sensorKey: telemetryTopicSegmentSchema,
  siteKey: telemetryTopicSegmentSchema,
})

const unitByMeasurement = {
  current: 'A',
  cycle_time: 's',
  fan_speed: '%',
  inlet_temperature: 'Cel',
  level: '%',
  machine_state: 'state',
  outlet_temperature: 'Cel',
  power: 'kW',
  pressure: 'kPa',
  rpm: 'r/min',
  runtime: 's',
  temperature: 'Cel',
  vibration: 'mm/s',
  voltage: 'V',
} as const satisfies Record<TelemetryMeasurement, TelemetryUnit>

export const telemetryPayloadSchema = z
  .object({
    measurement: z.enum(TELEMETRY_MEASUREMENTS),
    messageId: z.uuid(),
    quality: z.enum(TELEMETRY_QUALITIES),
    schemaVersion: z.literal(1),
    sequence: z.number().int().nonnegative(),
    source: z.object({
      epochId: z.string().min(1).max(128),
      kind: z.literal('simulator'),
      scenario: z.enum(SIMULATOR_SCENARIOS),
      sourceId: z.string().min(1).max(128),
    }),
    sourceTimestamp: z.iso.datetime({ offset: true }),
    unit: z.enum(TELEMETRY_UNITS),
    value: z.union([z.number().finite(), z.enum(MACHINE_STATES)]),
  })
  .strict()
  .superRefine((payload, context) => {
    const expectedUnit = unitByMeasurement[payload.measurement]
    if (payload.unit !== expectedUnit) {
      context.addIssue({
        code: 'custom',
        message: `must be ${expectedUnit} for ${payload.measurement}`,
        path: ['unit'],
      })
    }

    const isState = payload.measurement === 'machine_state'
    if (isState !== (typeof payload.value === 'string')) {
      context.addIssue({
        code: 'custom',
        message: isState
          ? 'must be a machine-state string'
          : 'must be a finite numeric measurement',
        path: ['value'],
      })
    }
  })

export function buildTelemetryTopic(identity: TelemetryTopicIdentity): string {
  const parsed = telemetryTopicIdentitySchema.parse(identity)
  return [
    'industria',
    'v1',
    parsed.organizationKey,
    parsed.siteKey,
    parsed.assetKey,
    parsed.sensorKey,
  ].join('/')
}

export function parseTelemetryTopic(topic: string): TelemetryTopicIdentity {
  const segments = topic.split('/')
  if (segments.length !== 6 || segments[0] !== 'industria' || segments[1] !== 'v1') {
    throw new Error('Invalid INDUSTRIA telemetry topic')
  }

  return telemetryTopicIdentitySchema.parse({
    organizationKey: segments[2],
    siteKey: segments[3],
    assetKey: segments[4],
    sensorKey: segments[5],
  })
}

export function expectedUnitForMeasurement(measurement: TelemetryMeasurement): TelemetryUnit {
  return unitByMeasurement[measurement]
}

const realtimeEnvelopeBase = z.object({
  assetId: z.string().uuid(),
  correlationId: z.string().uuid(),
  eventId: z.string().uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  organizationId: z.string().uuid(),
  schemaVersion: z.literal(1),
  siteId: z.string().uuid(),
})

export const sensorLatestReadingSchema = z
  .object({
    assetId: z.string().uuid(),
    canonicalUnit: z.enum(TELEMETRY_UNITS),
    health: z.enum(SENSOR_HEALTH_STATES),
    measurement: z.enum(TELEMETRY_MEASUREMENTS),
    quality: z.enum(TELEMETRY_QUALITIES),
    receivedAt: z.iso.datetime({ offset: true }),
    sensorCode: z.string().min(1).max(80),
    sensorId: z.string().uuid(),
    sensorName: z.string().min(1).max(160),
    sourceTimestamp: z.iso.datetime({ offset: true }),
    value: z.union([z.number().finite(), z.enum(MACHINE_STATES)]),
  })
  .strict()

export const telemetryRealtimeEnvelopeSchema = z.discriminatedUnion('type', [
  realtimeEnvelopeBase
    .extend({ payload: sensorLatestReadingSchema, type: z.literal('asset.telemetry.updated') })
    .strict(),
  realtimeEnvelopeBase
    .extend({
      payload: z
        .object({
          calculatedAt: z.iso.datetime({ offset: true }),
          derivedOperationalStatus: z
            .enum(['RUNNING', 'STOPPED', 'WARNING', 'FAULT', 'MAINTENANCE', 'OFFLINE'])
            .nullable(),
          reason: z.string().min(1).max(500),
          telemetryHealth: z.enum(ASSET_TELEMETRY_HEALTH_STATES),
          version: z.number().int().positive(),
        })
        .strict(),
      type: z.literal('asset.operational-status.updated'),
    })
    .strict(),
  realtimeEnvelopeBase
    .extend({
      payload: z
        .object({
          health: z.enum(SENSOR_HEALTH_STATES),
          quality: z.enum(TELEMETRY_QUALITIES),
          sensorId: z.string().uuid(),
          sourceTimestamp: z.iso.datetime({ offset: true }),
        })
        .strict(),
      type: z.literal('sensor.quality.updated'),
    })
    .strict(),
])
