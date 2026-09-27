import { buildTelemetryTopic, telemetryPayloadSchema } from '@industria/validation'

import {
  DEMO_ORGANIZATION_KEY,
  DEMO_SITE_KEY,
  simulatedAssets,
  type SimulatedAsset,
} from '../fixtures/demo-factory'
import { clamp } from '../profiles/types'

import { deterministicNoise, deterministicUuid } from './deterministic'

import type { SensorDefinition } from '../profiles'
import type {
  SimulatorScenario,
  TelemetryMeasurement,
  TelemetryPayload,
  TelemetryQuality,
} from '@industria/types'

export interface SimulationEngineOptions {
  epochId: string
  intervalMs: number
  seed: string
  simulatorId: string
  speed: number
  startTime: Date
}

export interface SimulatedTelemetryMessage {
  assetCode: string
  payload: TelemetryPayload
  sensorLabel: string
  topic: string
}

export interface SimulationFrame {
  elapsedSeconds: number
  messages: readonly SimulatedTelemetryMessage[]
  sourceTimestamp: string
  tick: number
}

interface ActiveScenario {
  scenario: SimulatorScenario
  startedAtElapsedSeconds: number
  startedAtTick: number
}

function round(value: number, precision: number): number {
  const multiplier = 10 ** precision
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier
}

function qualityForScenario(
  scenario: SimulatorScenario,
  scenarioElapsedSeconds: number,
): TelemetryQuality {
  if (scenario !== 'SENSOR_FAILURE') return 'GOOD'
  return scenarioElapsedSeconds < 10 ? 'UNCERTAIN' : 'BAD'
}

function normalizeValue(value: string | number, sensor: SensorDefinition): string | number {
  if (typeof value === 'string') return value
  const bounded =
    sensor.minimum === null || sensor.maximum === null
      ? value
      : clamp(value, sensor.minimum, sensor.maximum)
  return round(bounded, sensor.precision)
}

export class SimulationEngine {
  private readonly activeScenarios = new Map<string, ActiveScenario>()
  private tick = 0

  constructor(private readonly options: SimulationEngineOptions) {}

  nextFrame(requestedScenarios: Readonly<Record<string, SimulatorScenario>> = {}): SimulationFrame {
    const elapsedSeconds = (this.tick * this.options.intervalMs * this.options.speed) / 1_000
    const sourceTimestamp = new Date(
      this.options.startTime.getTime() + elapsedSeconds * 1_000,
    ).toISOString()
    const messages = simulatedAssets.flatMap((asset) =>
      this.messagesForAsset(asset, requestedScenarios[asset.assetCode] ?? 'NORMAL', {
        elapsedSeconds,
        sourceTimestamp,
      }),
    )
    const frame = {
      elapsedSeconds,
      messages,
      sourceTimestamp,
      tick: this.tick,
    }
    this.tick += 1
    return frame
  }

  private messagesForAsset(
    asset: SimulatedAsset,
    requestedScenario: SimulatorScenario,
    time: { elapsedSeconds: number; sourceTimestamp: string },
  ): readonly SimulatedTelemetryMessage[] {
    const current = this.activeScenarios.get(asset.assetCode)
    if (current?.scenario !== requestedScenario) {
      this.activeScenarios.set(asset.assetCode, {
        scenario: requestedScenario,
        startedAtElapsedSeconds: time.elapsedSeconds,
        startedAtTick: this.tick,
      })
    }

    const active = this.activeScenarios.get(asset.assetCode) ?? {
      scenario: requestedScenario,
      startedAtElapsedSeconds: time.elapsedSeconds,
      startedAtTick: this.tick,
    }
    const scenarioElapsedSeconds = Math.max(0, time.elapsedSeconds - active.startedAtElapsedSeconds)
    const sampleElapsedSeconds =
      active.scenario === 'SENSOR_FAILURE' ? active.startedAtElapsedSeconds : time.elapsedSeconds
    const noiseTick = active.scenario === 'SENSOR_FAILURE' ? active.startedAtTick : this.tick
    const sample = asset.profile.sample({
      elapsedSeconds: sampleElapsedSeconds,
      noise: (measurement: TelemetryMeasurement, amplitude: number) =>
        deterministicNoise(this.options.seed, `${asset.assetKey}:${measurement}:${noiseTick}`) *
        amplitude,
      scenario: active.scenario,
      scenarioElapsedSeconds,
    })

    return asset.profile.sensors.map((sensor) => {
      const rawValue = sample[sensor.measurement]
      if (rawValue === undefined) {
        throw new Error(`Profile ${asset.profile.kind} did not produce ${sensor.measurement}`)
      }

      const sensorKey = `sensor_${asset.assetCode.toLowerCase()}_${sensor.sensorKeySuffix}`
      const sequence = this.tick
      const payload = telemetryPayloadSchema.parse({
        measurement: sensor.measurement,
        messageId: deterministicUuid(
          `${this.options.seed}:${this.options.epochId}:${asset.assetKey}:${sensorKey}:${sequence}`,
        ),
        quality: qualityForScenario(active.scenario, scenarioElapsedSeconds),
        schemaVersion: 1,
        sequence,
        source: {
          epochId: this.options.epochId,
          kind: 'simulator',
          scenario: active.scenario,
          sourceId: this.options.simulatorId,
        },
        sourceTimestamp: time.sourceTimestamp,
        unit: sensor.unit,
        value: normalizeValue(rawValue, sensor),
      })

      return {
        assetCode: asset.assetCode,
        payload,
        sensorLabel: sensor.label,
        topic: buildTelemetryTopic({
          assetKey: asset.assetKey,
          organizationKey: DEMO_ORGANIZATION_KEY,
          sensorKey,
          siteKey: DEMO_SITE_KEY,
        }),
      }
    })
  }
}
