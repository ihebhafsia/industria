import { describe, expect, it } from 'vitest'

import {
  buildTelemetryTopic,
  parseTelemetryTopic,
  telemetryPayloadSchema,
  telemetryRealtimeEnvelopeSchema,
} from './telemetry'

const validPayload = {
  measurement: 'temperature',
  messageId: '71d7a54a-9cc6-5aa9-a9c6-e8df5e9f2927',
  quality: 'GOOD',
  schemaVersion: 1,
  sequence: 42,
  source: {
    epochId: 'epoch-01',
    kind: 'simulator',
    scenario: 'NORMAL',
    sourceId: 'demo-simulator-01',
  },
  sourceTimestamp: '2026-08-14T12:00:00.000Z',
  unit: 'Cel',
  value: 72.4,
} as const

describe('INDUSTRIA MQTT telemetry contract', () => {
  it('generates and parses the canonical topic', () => {
    const identity = {
      assetKey: 'asset_c01',
      organizationKey: 'org_demo',
      sensorKey: 'sensor_c01_temperature',
      siteKey: 'site_sousse',
    }

    const topic = buildTelemetryTopic(identity)

    expect(topic).toBe('industria/v1/org_demo/site_sousse/asset_c01/sensor_c01_temperature')
    expect(parseTelemetryTopic(topic)).toEqual(identity)
  })

  it('rejects mutable display labels and wildcard segments', () => {
    expect(() =>
      buildTelemetryTopic({
        assetKey: 'Air Compressor',
        organizationKey: 'org_demo',
        sensorKey: '+',
        siteKey: 'site_sousse',
      }),
    ).toThrow()
  })

  it('validates a scalar payload and rejects incompatible units', () => {
    expect(telemetryPayloadSchema.parse(validPayload)).toEqual(validPayload)

    expect(() => telemetryPayloadSchema.parse({ ...validPayload, unit: 'kPa' })).toThrow()
  })

  it('enforces machine-state value shape independently from numeric readings', () => {
    expect(
      telemetryPayloadSchema.parse({
        ...validPayload,
        measurement: 'machine_state',
        unit: 'state',
        value: 'running',
      }).value,
    ).toBe('running')

    expect(() => telemetryPayloadSchema.parse({ ...validPayload, value: 'running' })).toThrow()
  })
})

describe('telemetry realtime event contract', () => {
  it('accepts a bounded latest-reading event and rejects unknown event fields', () => {
    const event = {
      assetId: '50000000-0000-4000-8000-000000000004',
      correlationId: 'a0000000-0000-4000-8000-000000000001',
      eventId: 'a0000000-0000-4000-8000-000000000002',
      occurredAt: '2026-08-20T10:00:00.000Z',
      organizationId: '10000000-0000-4000-8000-000000000001',
      payload: {
        assetId: '50000000-0000-4000-8000-000000000004',
        canonicalUnit: 'Cel',
        health: 'HEALTHY',
        measurement: 'temperature',
        quality: 'GOOD',
        receivedAt: '2026-08-20T10:00:00.100Z',
        sensorCode: 'C01_TEMPERATURE',
        sensorId: '90000000-0000-4000-8000-000000000011',
        sensorName: 'Discharge temperature',
        sourceTimestamp: '2026-08-20T10:00:00.000Z',
        value: 81.4,
      },
      schemaVersion: 1,
      siteId: '20000000-0000-4000-8000-000000000001',
      type: 'asset.telemetry.updated',
    }

    expect(telemetryRealtimeEnvelopeSchema.safeParse(event).success).toBe(true)
    expect(telemetryRealtimeEnvelopeSchema.safeParse({ ...event, unexpected: true }).success).toBe(
      false,
    )
  })
})
