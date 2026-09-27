export const TELEMETRY_QUALITIES = ['GOOD', 'UNCERTAIN', 'BAD'] as const

export type TelemetryQuality = (typeof TELEMETRY_QUALITIES)[number]

export const TELEMETRY_MEASUREMENTS = [
  'cycle_time',
  'temperature',
  'power',
  'runtime',
  'machine_state',
  'pressure',
  'vibration',
  'rpm',
  'inlet_temperature',
  'outlet_temperature',
  'fan_speed',
  'level',
  'voltage',
  'current',
] as const

export type TelemetryMeasurement = (typeof TELEMETRY_MEASUREMENTS)[number]

export const MACHINE_STATES = [
  'unknown',
  'offline',
  'stopped',
  'idle',
  'running',
  'degraded',
  'fault',
] as const

export type MachineState = (typeof MACHINE_STATES)[number]

export const TELEMETRY_UNITS = [
  's',
  'Cel',
  'kW',
  'state',
  'kPa',
  'mm/s',
  'r/min',
  '%',
  'V',
  'A',
] as const

export type TelemetryUnit = (typeof TELEMETRY_UNITS)[number]

export const SIMULATOR_SCENARIOS = [
  'NORMAL',
  'OVERHEATING',
  'VIBRATION_DEGRADATION',
  'PRESSURE_DROP',
  'ENERGY_SPIKE',
  'SENSOR_FAILURE',
  'MACHINE_FAILURE',
] as const

export type SimulatorScenario = (typeof SIMULATOR_SCENARIOS)[number]

export interface TelemetryTopicIdentity {
  assetKey: string
  organizationKey: string
  sensorKey: string
  siteKey: string
}

export interface SimulatorTelemetrySource {
  epochId: string
  kind: 'simulator'
  scenario: SimulatorScenario
  sourceId: string
}

export interface TelemetryPayload {
  measurement: TelemetryMeasurement
  messageId: string
  quality: TelemetryQuality
  schemaVersion: 1
  sequence: number
  source: SimulatorTelemetrySource
  sourceTimestamp: string
  unit: TelemetryUnit
  value: MachineState | number
}

export const SENSOR_TYPES = [
  'TEMPERATURE',
  'VIBRATION',
  'PRESSURE',
  'POWER',
  'RUNTIME',
  'RPM',
  'LEVEL',
  'CURRENT',
  'VOLTAGE',
  'CYCLE_TIME',
  'MACHINE_STATE',
  'FAN_SPEED',
] as const

export type SensorType = (typeof SENSOR_TYPES)[number]

export const SENSOR_HEALTH_STATES = ['HEALTHY', 'UNCERTAIN', 'BAD', 'STALE', 'NO_DATA'] as const

export type SensorHealth = (typeof SENSOR_HEALTH_STATES)[number]

export const ASSET_TELEMETRY_HEALTH_STATES = [
  'HEALTHY',
  'DEGRADED',
  'BAD',
  'STALE',
  'NO_DATA',
] as const

export type AssetTelemetryHealth = (typeof ASSET_TELEMETRY_HEALTH_STATES)[number]

export const TELEMETRY_REALTIME_EVENTS = [
  'asset.telemetry.updated',
  'asset.operational-status.updated',
  'sensor.quality.updated',
] as const

export type TelemetryRealtimeEventType = (typeof TELEMETRY_REALTIME_EVENTS)[number]

export interface SensorLatestReading {
  assetId: string
  canonicalUnit: TelemetryUnit
  health: SensorHealth
  measurement: TelemetryMeasurement
  quality: TelemetryQuality
  receivedAt: string
  sensorCode: string
  sensorId: string
  sensorName: string
  sourceTimestamp: string
  value: MachineState | number
}

export interface AssetTelemetrySnapshot {
  assetId: string
  calculatedAt: string | null
  derivedOperationalStatus:
    'RUNNING' | 'STOPPED' | 'WARNING' | 'FAULT' | 'MAINTENANCE' | 'OFFLINE' | null
  organizationId: string
  readings: readonly SensorLatestReading[]
  reason: string
  siteId: string
  telemetryHealth: AssetTelemetryHealth
  version: number
}

export interface TelemetryRealtimeEnvelope<TPayload = unknown> {
  assetId: string
  correlationId: string
  eventId: string
  occurredAt: string
  organizationId: string
  payload: TPayload
  schemaVersion: 1
  siteId: string
  type: TelemetryRealtimeEventType
}

export interface TelemetrySubscriptionRequest {
  assetIds?: readonly string[]
  organizationId: string
  siteId: string
}

export interface TelemetrySubscriptionAcknowledgement {
  assetIds: readonly string[]
  serverTime: string
  siteId: string
  subscriptionId: string
}
