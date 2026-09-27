import { ramp, type MachineProfile } from './types'

import type { MachineState } from '@industria/types'

function normalState(elapsedSeconds: number): MachineState {
  const phase = elapsedSeconds % 34
  if (phase < 26) return 'running'
  if (phase < 31) return 'idle'
  return 'stopped'
}

export const productionMachineProfile: MachineProfile = {
  kind: 'PRODUCTION_MACHINE',
  sensors: [
    {
      label: 'Cycle time',
      maximum: 120,
      measurement: 'cycle_time',
      minimum: 1,
      precision: 2,
      sensorKeySuffix: 'cycle_time',
      unit: 's',
    },
    {
      label: 'Barrel temperature',
      maximum: 180,
      measurement: 'temperature',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'temperature',
      unit: 'Cel',
    },
    {
      label: 'Active power',
      maximum: 150,
      measurement: 'power',
      minimum: 0,
      precision: 2,
      sensorKeySuffix: 'power',
      unit: 'kW',
    },
    {
      label: 'Accumulated runtime',
      maximum: 1_000_000_000,
      measurement: 'runtime',
      minimum: 0,
      precision: 0,
      sensorKeySuffix: 'runtime',
      unit: 's',
    },
    {
      label: 'Machine state',
      maximum: null,
      measurement: 'machine_state',
      minimum: null,
      precision: 0,
      sensorKeySuffix: 'machine_state',
      unit: 'state',
    },
  ],
  supportedScenarios: [
    'NORMAL',
    'OVERHEATING',
    'ENERGY_SPIKE',
    'SENSOR_FAILURE',
    'MACHINE_FAILURE',
  ],
  sample(context) {
    const failure =
      context.scenario === 'MACHINE_FAILURE' ? ramp(context.scenarioElapsedSeconds, 60) : 0
    const overheating =
      context.scenario === 'OVERHEATING' ? ramp(context.scenarioElapsedSeconds, 120) : 0
    const energySpike =
      context.scenario === 'ENERGY_SPIKE' ? ramp(context.scenarioElapsedSeconds, 25) : 0
    const normal = normalState(context.elapsedSeconds)
    const state: MachineState = failure > 0.7 ? 'fault' : failure > 0.2 ? 'degraded' : normal
    const isRunning = state === 'running' || state === 'degraded'
    const basePower = isRunning
      ? 48 + 5 * Math.sin(context.elapsedSeconds / 5)
      : state === 'idle'
        ? 8
        : 1
    const runtimeElapsed =
      context.scenario === 'MACHINE_FAILURE'
        ? context.elapsedSeconds -
          context.scenarioElapsedSeconds +
          Math.min(context.scenarioElapsedSeconds, 30)
        : context.elapsedSeconds

    return {
      cycle_time:
        31.5 + context.noise('cycle_time', 0.45) + failure * 35 + (state === 'idle' ? 2 : 0),
      machine_state: state,
      power: Math.max(0.4, basePower * (1 - failure * 0.85) + energySpike * 42),
      runtime: 126_000 + runtimeElapsed * 0.77,
      temperature:
        61 +
        (isRunning ? 6 : 1) +
        2.2 * Math.sin(context.elapsedSeconds / 45) +
        context.noise('temperature', 0.6) +
        overheating * 48 +
        failure * 12,
    }
  },
}
