import { describe, expect, it } from 'vitest'

import { machineProfiles } from './index'

import type { SimulatorScenario } from '@industria/types'

describe('industrial machine profiles', () => {
  it.each(Object.values(machineProfiles))(
    '$kind produces every configured sensor inside its engineering bounds',
    (profile) => {
      for (const scenario of profile.supportedScenarios) {
        for (const elapsedSeconds of [0, 30, 120, 600]) {
          const sample = profile.sample({
            elapsedSeconds,
            noise: (_measurement, amplitude) => amplitude * 0.73,
            scenario,
            scenarioElapsedSeconds: elapsedSeconds,
          })

          for (const sensor of profile.sensors) {
            const value = sample[sensor.measurement]
            expect(value, `${profile.kind}.${sensor.measurement}`).toBeDefined()
            if (typeof value === 'number') {
              expect(Number.isFinite(value)).toBe(true)
              if (sensor.minimum !== null) expect(value).toBeGreaterThanOrEqual(sensor.minimum - 1)
              if (sensor.maximum !== null) expect(value).toBeLessThanOrEqual(sensor.maximum + 1)
            }
          }
        }
      }
    },
  )

  it('uses bounded operational patterns instead of independent random noise', () => {
    const profile = machineProfiles.PRODUCTION_MACHINE
    const sample = (elapsedSeconds: number) =>
      profile.sample({
        elapsedSeconds,
        noise: () => 0,
        scenario: 'NORMAL',
        scenarioElapsedSeconds: elapsedSeconds,
      })

    expect(sample(5).machine_state).toBe('running')
    expect(sample(28).machine_state).toBe('idle')
    expect(sample(32).machine_state).toBe('stopped')
    expect(sample(35).runtime).toBeGreaterThan(sample(5).runtime as number)
  })

  it('keeps accumulated compressor runtime monotonic across an off-duty boundary', () => {
    const profile = machineProfiles.COMPRESSOR
    const runtimeAt = (elapsedSeconds: number): number => {
      const runtime = profile.sample({
        elapsedSeconds,
        noise: () => 0,
        scenario: 'NORMAL',
        scenarioElapsedSeconds: 0,
      }).runtime
      if (typeof runtime !== 'number') throw new Error('Compressor runtime is missing')
      return runtime
    }

    expect(runtimeAt(71)).toBe(runtimeAt(70))
    expect(runtimeAt(91)).toBeGreaterThan(runtimeAt(89))
  })

  it('declares only scenarios each profile can represent honestly', () => {
    const supported = machineProfiles.COMPRESSOR.supportedScenarios as readonly SimulatorScenario[]
    expect(supported).toContain('VIBRATION_DEGRADATION')
    expect(machineProfiles.ELECTRICAL_CABINET.supportedScenarios).not.toContain(
      'VIBRATION_DEGRADATION',
    )
  })
})
