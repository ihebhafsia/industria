import {
  AssetTelemetryHealth,
  SensorHealth,
  SensorType,
  TelemetryMeasurement,
  TelemetryQuality,
} from '@prisma/client'
import { describe, expect, it } from 'vitest'

import {
  deriveAssetTelemetryState,
  deriveSensorHealth,
  normalizeTelemetryReading,
  TelemetryIngestionError,
} from './telemetry-policy'

import type { RegisteredSensor } from '../../assets/database/sensors.repository'
import type { TelemetryPayload } from '@industria/types'

const now = new Date('2026-08-20T10:00:00.000Z')
const sensor: RegisteredSensor = {
  acceptedSourceId: 'demo-simulator-01',
  acceptedSourceKind: 'simulator',
  active: true,
  assetId: '50000000-0000-4000-8000-000000000004',
  canonicalUnit: 'Cel',
  code: 'C01_TEMPERATURE',
  expectedIntervalSeconds: 1,
  faultMaximum: 105,
  faultMinimum: null,
  id: '90000000-0000-4000-8000-000000000011',
  measurement: TelemetryMeasurement.TEMPERATURE,
  mqttKey: 'sensor_c01_temperature',
  name: 'Discharge temperature',
  organizationId: '10000000-0000-4000-8000-000000000001',
  siteId: '20000000-0000-4000-8000-000000000001',
  staleAfterSeconds: 10,
  type: SensorType.TEMPERATURE,
  warningMaximum: 90,
  warningMinimum: null,
}
const payload: TelemetryPayload = {
  measurement: 'temperature',
  messageId: 'a0000000-0000-4000-8000-000000000001',
  quality: 'GOOD',
  schemaVersion: 1,
  sequence: 1,
  source: {
    epochId: 'epoch-1',
    kind: 'simulator',
    scenario: 'NORMAL',
    sourceId: 'demo-simulator-01',
  },
  sourceTimestamp: now.toISOString(),
  unit: 'Cel',
  value: 76,
}

describe('telemetry normalization and independent state policy', () => {
  it('normalizes only the registered v1 measurement, unit, source, and timestamp', () => {
    expect(
      normalizeTelemetryReading(sensor, payload, now, {
        futureSkewSeconds: 300,
        maxPastAgeSeconds: 2_678_400,
      }),
    ).toMatchObject({
      canonicalUnit: 'Cel',
      measurement: TelemetryMeasurement.TEMPERATURE,
      numericValue: 76,
      quality: TelemetryQuality.GOOD,
    })

    expect(() =>
      normalizeTelemetryReading(
        sensor,
        { ...payload, source: { ...payload.source, sourceId: 'unregistered-source' } },
        now,
        { futureSkewSeconds: 300, maxPastAgeSeconds: 2_678_400 },
      ),
    ).toThrowError(TelemetryIngestionError)
  })

  it('derives warning and fault without mutating the Asset registry status', () => {
    const project = (value: number) =>
      deriveAssetTelemetryState(
        [sensor],
        [
          {
            canonicalUnit: 'Cel',
            health: SensorHealth.HEALTHY,
            measurement: TelemetryMeasurement.TEMPERATURE,
            numericValue: value,
            quality: TelemetryQuality.GOOD,
            sensorId: sensor.id,
            sourceTimestamp: now,
            textValue: null,
          },
        ],
        now,
      )

    expect(project(76)).toMatchObject({
      derivedOperationalStatus: 'RUNNING',
      telemetryHealth: AssetTelemetryHealth.HEALTHY,
    })
    expect(project(95).derivedOperationalStatus).toBe('WARNING')
    expect(project(110).derivedOperationalStatus).toBe('FAULT')
  })

  it('keeps BAD quality and stale freshness explicit', () => {
    expect(deriveSensorHealth(TelemetryQuality.BAD, now, 10, now)).toBe(SensorHealth.BAD)
    expect(
      deriveSensorHealth(TelemetryQuality.GOOD, new Date(now.getTime() - 11_000), 10, now),
    ).toBe(SensorHealth.STALE)
  })
})
