import {
  AssetTelemetryHealth,
  OperationalStatus,
  SensorHealth,
  TelemetryMeasurement as DatabaseMeasurement,
  TelemetryQuality as DatabaseQuality,
} from '@prisma/client'

import type { RegisteredSensor } from '../../assets/database/sensors.repository'
import type { MachineState, TelemetryMeasurement, TelemetryPayload } from '@industria/types'

export class TelemetryIngestionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'TelemetryIngestionError'
  }
}

const databaseMeasurementByWire = {
  current: DatabaseMeasurement.CURRENT,
  cycle_time: DatabaseMeasurement.CYCLE_TIME,
  fan_speed: DatabaseMeasurement.FAN_SPEED,
  inlet_temperature: DatabaseMeasurement.INLET_TEMPERATURE,
  level: DatabaseMeasurement.LEVEL,
  machine_state: DatabaseMeasurement.MACHINE_STATE,
  outlet_temperature: DatabaseMeasurement.OUTLET_TEMPERATURE,
  power: DatabaseMeasurement.POWER,
  pressure: DatabaseMeasurement.PRESSURE,
  rpm: DatabaseMeasurement.RPM,
  runtime: DatabaseMeasurement.RUNTIME,
  temperature: DatabaseMeasurement.TEMPERATURE,
  vibration: DatabaseMeasurement.VIBRATION,
  voltage: DatabaseMeasurement.VOLTAGE,
} as const satisfies Record<TelemetryMeasurement, DatabaseMeasurement>

export interface NormalizedReading {
  canonicalUnit: string
  measurement: DatabaseMeasurement
  numericValue: number | null
  quality: DatabaseQuality
  sourceTimestamp: Date
  textValue: string | null
}

export interface LatestProjectionInput {
  canonicalUnit: string
  health: SensorHealth
  measurement: DatabaseMeasurement
  numericValue: number | null
  quality: DatabaseQuality
  sensorId: string
  sourceTimestamp: Date
  textValue: string | null
}

export interface DerivedAssetTelemetryState {
  derivedOperationalStatus: OperationalStatus | null
  reason: string
  telemetryHealth: AssetTelemetryHealth
}

export function normalizeTelemetryReading(
  sensor: RegisteredSensor,
  payload: TelemetryPayload,
  now: Date,
  policy: { futureSkewSeconds: number; maxPastAgeSeconds: number },
): NormalizedReading {
  const sourceTimestamp = new Date(payload.sourceTimestamp)
  const futureLimit = now.getTime() + policy.futureSkewSeconds * 1_000
  const pastLimit = now.getTime() - policy.maxPastAgeSeconds * 1_000
  if (sourceTimestamp.getTime() > futureLimit) {
    throw new TelemetryIngestionError(
      'SOURCE_TIMESTAMP_IN_FUTURE',
      'Source timestamp is too far ahead.',
    )
  }
  if (sourceTimestamp.getTime() < pastLimit) {
    throw new TelemetryIngestionError(
      'SOURCE_TIMESTAMP_TOO_OLD',
      'Source timestamp is outside retention policy.',
    )
  }

  const measurement = databaseMeasurementByWire[payload.measurement]
  if (sensor.measurement !== measurement) {
    throw new TelemetryIngestionError(
      'MEASUREMENT_MISMATCH',
      'Measurement does not match Sensor registration.',
    )
  }
  if (sensor.canonicalUnit !== payload.unit) {
    throw new TelemetryIngestionError(
      'UNIT_MISMATCH',
      'Unit does not match the registered canonical unit.',
    )
  }
  if (
    sensor.acceptedSourceKind !== payload.source.kind ||
    sensor.acceptedSourceId !== payload.source.sourceId
  ) {
    throw new TelemetryIngestionError(
      'SOURCE_MISMATCH',
      'Source does not match Sensor registration.',
    )
  }

  return {
    canonicalUnit: sensor.canonicalUnit,
    measurement,
    numericValue: typeof payload.value === 'number' ? payload.value : null,
    quality: DatabaseQuality[payload.quality],
    sourceTimestamp,
    textValue: typeof payload.value === 'string' ? payload.value : null,
  }
}

export function deriveSensorHealth(
  quality: DatabaseQuality,
  sourceTimestamp: Date,
  staleAfterSeconds: number,
  now: Date,
): SensorHealth {
  if (now.getTime() - sourceTimestamp.getTime() > staleAfterSeconds * 1_000) {
    return SensorHealth.STALE
  }
  if (quality === DatabaseQuality.BAD) return SensorHealth.BAD
  if (quality === DatabaseQuality.UNCERTAIN) return SensorHealth.UNCERTAIN
  return SensorHealth.HEALTHY
}

export function deriveAssetTelemetryState(
  sensors: readonly RegisteredSensor[],
  latestValues: readonly LatestProjectionInput[],
  now: Date,
): DerivedAssetTelemetryState {
  const latestBySensorId = new Map(latestValues.map((latest) => [latest.sensorId, latest]))
  const observed = sensors.flatMap((sensor) => {
    const latest = latestBySensorId.get(sensor.id)
    if (!latest) return []
    return [{ latest, sensor }]
  })
  const healthStates = observed.map(({ latest, sensor }) =>
    deriveSensorHealth(latest.quality, latest.sourceTimestamp, sensor.staleAfterSeconds, now),
  )

  let telemetryHealth: AssetTelemetryHealth
  if (observed.length === 0) telemetryHealth = AssetTelemetryHealth.NO_DATA
  else if (healthStates.includes(SensorHealth.BAD)) telemetryHealth = AssetTelemetryHealth.BAD
  else if (healthStates.includes(SensorHealth.STALE)) telemetryHealth = AssetTelemetryHealth.STALE
  else if (healthStates.includes(SensorHealth.UNCERTAIN) || observed.length < sensors.length) {
    telemetryHealth = AssetTelemetryHealth.DEGRADED
  } else telemetryHealth = AssetTelemetryHealth.HEALTHY

  let derivedOperationalStatus: OperationalStatus | null = observed.length
    ? OperationalStatus.RUNNING
    : null
  let reason =
    observed.length < sensors.length
      ? `${observed.length} of ${sensors.length} registered Sensors currently have a value.`
      : `${observed.length} registered Sensors are current.`

  const machineState = observed.find(
    ({ latest }) => latest.measurement === DatabaseMeasurement.MACHINE_STATE,
  )?.latest.textValue as MachineState | null | undefined
  if (machineState) {
    derivedOperationalStatus = operationalStatusForMachineState(machineState)
    reason = `Machine-state Sensor reports ${machineState}.`
  }

  for (const { latest, sensor } of observed) {
    if (latest.quality !== DatabaseQuality.GOOD || latest.numericValue === null) continue
    const value = latest.numericValue
    if (
      (sensor.faultMinimum !== null && value <= sensor.faultMinimum) ||
      (sensor.faultMaximum !== null && value >= sensor.faultMaximum)
    ) {
      derivedOperationalStatus = OperationalStatus.FAULT
      reason = `${sensor.name} crossed its configured fault threshold.`
      break
    }
    if (
      derivedOperationalStatus !== OperationalStatus.FAULT &&
      ((sensor.warningMinimum !== null && value <= sensor.warningMinimum) ||
        (sensor.warningMaximum !== null && value >= sensor.warningMaximum))
    ) {
      derivedOperationalStatus = OperationalStatus.WARNING
      reason = `${sensor.name} crossed its configured warning threshold.`
    }
  }

  if (telemetryHealth === AssetTelemetryHealth.BAD) {
    reason = 'One or more registered Sensors report BAD quality.'
  } else if (telemetryHealth === AssetTelemetryHealth.STALE) {
    reason = 'One or more registered Sensors have exceeded their freshness policy.'
  }

  return { derivedOperationalStatus, reason, telemetryHealth }
}

function operationalStatusForMachineState(state: MachineState): OperationalStatus {
  if (state === 'fault') return OperationalStatus.FAULT
  if (state === 'degraded') return OperationalStatus.WARNING
  if (state === 'offline' || state === 'unknown') return OperationalStatus.OFFLINE
  if (state === 'stopped' || state === 'idle') return OperationalStatus.STOPPED
  return OperationalStatus.RUNNING
}
