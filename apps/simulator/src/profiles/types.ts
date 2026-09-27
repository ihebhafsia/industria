import type {
  MachineState,
  SimulatorScenario,
  TelemetryMeasurement,
  TelemetryUnit,
} from '@industria/types'

export type MachineProfileKind =
  'PRODUCTION_MACHINE' | 'COMPRESSOR' | 'HVAC' | 'TANK' | 'ELECTRICAL_CABINET'

export interface SensorDefinition {
  label: string
  maximum: number | null
  measurement: TelemetryMeasurement
  minimum: number | null
  precision: number
  sensorKeySuffix: string
  unit: TelemetryUnit
}

export interface ProfileSampleContext {
  elapsedSeconds: number
  noise: (measurement: TelemetryMeasurement, amplitude: number) => number
  scenario: SimulatorScenario
  scenarioElapsedSeconds: number
}

export type ProfileSample = Partial<Record<TelemetryMeasurement, MachineState | number>>

export interface MachineProfile {
  kind: MachineProfileKind
  sample: (context: ProfileSampleContext) => ProfileSample
  sensors: readonly SensorDefinition[]
  supportedScenarios: readonly SimulatorScenario[]
}

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

export function ramp(elapsedSeconds: number, durationSeconds: number): number {
  return clamp(elapsedSeconds / durationSeconds, 0, 1)
}

export function triangleWave(elapsedSeconds: number, periodSeconds: number): number {
  const phase = ((elapsedSeconds % periodSeconds) + periodSeconds) % periodSeconds
  return 1 - Math.abs((phase / periodSeconds) * 4 - 2)
}
