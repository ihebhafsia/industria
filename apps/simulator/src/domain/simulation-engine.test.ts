import { telemetryPayloadSchema } from '@industria/validation'
import { describe, expect, it } from 'vitest'

import { SimulationEngine, type SimulationEngineOptions } from './simulation-engine'

const options: SimulationEngineOptions = {
  epochId: 'test-epoch',
  intervalMs: 1_000,
  seed: 'fixed-test-seed',
  simulatorId: 'test-simulator',
  speed: 60,
  startTime: new Date('2026-08-14T08:00:00.000Z'),
}

function valueFor(
  frame: ReturnType<SimulationEngine['nextFrame']>,
  assetCode: string,
  measurement: string,
): number {
  const value = frame.messages.find(
    (message) => message.assetCode === assetCode && message.payload.measurement === measurement,
  )?.payload.value
  if (typeof value !== 'number') throw new Error(`Missing numeric ${assetCode}.${measurement}`)
  return value
}

describe('SimulationEngine', () => {
  it('is deterministic for a fixed seed, clock, epoch, and scenario sequence', () => {
    const first = new SimulationEngine(options)
    const second = new SimulationEngine(options)

    expect(first.nextFrame()).toEqual(second.nextFrame())
    expect(first.nextFrame({ C01: 'OVERHEATING' })).toEqual(
      second.nextFrame({ C01: 'OVERHEATING' }),
    )
  })

  it('generates one valid, timestamped, sequenced payload per configured sensor', () => {
    const frame = new SimulationEngine(options).nextFrame()

    expect(frame.messages).toHaveLength(28)
    expect(frame.sourceTimestamp).toBe('2026-08-14T08:00:00.000Z')
    for (const message of frame.messages) {
      expect(telemetryPayloadSchema.safeParse(message.payload).success).toBe(true)
      expect(message.payload.sequence).toBe(0)
      expect(message.payload.quality).toBe('GOOD')
      expect(message.topic).toMatch(/^industria\/v1\/org_industria_demo\/site_sousse_factory\//)
    }
  })

  it('progresses overheating and vibration degradation gradually', () => {
    const overheatingEngine = new SimulationEngine(options)
    const start = overheatingEngine.nextFrame({ C01: 'OVERHEATING' })
    const middle = overheatingEngine.nextFrame({ C01: 'OVERHEATING' })
    const end = overheatingEngine.nextFrame({ C01: 'OVERHEATING' })

    expect(valueFor(middle, 'C01', 'temperature')).toBeGreaterThan(
      valueFor(start, 'C01', 'temperature') + 15,
    )
    expect(valueFor(end, 'C01', 'temperature')).toBeGreaterThan(
      valueFor(middle, 'C01', 'temperature'),
    )

    const vibrationEngine = new SimulationEngine(options)
    const vibrationStart = vibrationEngine.nextFrame({ C01: 'VIBRATION_DEGRADATION' })
    vibrationEngine.nextFrame({ C01: 'VIBRATION_DEGRADATION' })
    const vibrationLater = vibrationEngine.nextFrame({ C01: 'VIBRATION_DEGRADATION' })
    expect(valueFor(vibrationLater, 'C01', 'vibration')).toBeGreaterThan(
      valueFor(vibrationStart, 'C01', 'vibration') + 3,
    )
  })

  it('progresses pressure, energy, and machine-failure scenarios by operating dimension', () => {
    const pressureEngine = new SimulationEngine(options)
    const pressureStart = pressureEngine.nextFrame({ C01: 'PRESSURE_DROP' })
    pressureEngine.nextFrame({ C01: 'PRESSURE_DROP' })
    const pressureLater = pressureEngine.nextFrame({ C01: 'PRESSURE_DROP' })
    expect(valueFor(pressureLater, 'C01', 'pressure')).toBeLessThan(
      valueFor(pressureStart, 'C01', 'pressure') - 150,
    )

    const energyEngine = new SimulationEngine(options)
    const energyStart = energyEngine.nextFrame({ C01: 'ENERGY_SPIKE' })
    const energyLater = energyEngine.nextFrame({ C01: 'ENERGY_SPIKE' })
    expect(valueFor(energyStart, 'C01', 'power')).toBeGreaterThanOrEqual(12)
    expect(valueFor(energyStart, 'C01', 'power')).toBeLessThanOrEqual(18)
    expect(valueFor(energyLater, 'C01', 'power')).toBeGreaterThanOrEqual(30)
    expect(valueFor(energyLater, 'C01', 'power')).toBeLessThanOrEqual(40)

    const failureEngine = new SimulationEngine(options)
    failureEngine.nextFrame({ M01: 'MACHINE_FAILURE' })
    const failureLater = failureEngine.nextFrame({ M01: 'MACHINE_FAILURE' })
    const state = failureLater.messages.find(
      (message) => message.assetCode === 'M01' && message.payload.measurement === 'machine_state',
    )?.payload.value
    expect(state).toBe('fault')
  })

  it('marks a failing sensor uncertain before it becomes bad and freezes values', () => {
    const engine = new SimulationEngine({ ...options, speed: 10 })
    const first = engine.nextFrame({ E01: 'SENSOR_FAILURE' })
    const second = engine.nextFrame({ E01: 'SENSOR_FAILURE' })
    const third = engine.nextFrame({ E01: 'SENSOR_FAILURE' })
    const firstE01 = first.messages.filter((message) => message.assetCode === 'E01')
    const secondE01 = second.messages.filter((message) => message.assetCode === 'E01')
    const thirdE01 = third.messages.filter((message) => message.assetCode === 'E01')

    expect(firstE01.every((message) => message.payload.quality === 'UNCERTAIN')).toBe(true)
    expect(secondE01.every((message) => message.payload.quality === 'BAD')).toBe(true)
    expect(thirdE01.every((message) => message.payload.quality === 'BAD')).toBe(true)
    expect(secondE01.map((message) => message.payload.value)).toEqual(
      thirdE01.map((message) => message.payload.value),
    )
  })

  it('uses a new message ID each sequence while keeping deterministic retries reproducible', () => {
    const engine = new SimulationEngine(options)
    const first = engine.nextFrame()
    const second = engine.nextFrame()

    expect(first.messages[0]?.payload.messageId).not.toBe(second.messages[0]?.payload.messageId)
    expect(first.messages[0]?.payload.sequence).toBe(0)
    expect(second.messages[0]?.payload.sequence).toBe(1)
  })
})
