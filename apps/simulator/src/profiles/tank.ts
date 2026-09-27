import { ramp, triangleWave, type MachineProfile } from './types'

export const tankProfile: MachineProfile = {
  kind: 'TANK',
  sensors: [
    {
      label: 'Tank level',
      maximum: 100,
      measurement: 'level',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'level',
      unit: '%',
    },
    {
      label: 'Product temperature',
      maximum: 120,
      measurement: 'temperature',
      minimum: -30,
      precision: 1,
      sensorKeySuffix: 'temperature',
      unit: 'Cel',
    },
    {
      label: 'Head pressure',
      maximum: 600,
      measurement: 'pressure',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'pressure',
      unit: 'kPa',
    },
  ],
  supportedScenarios: [
    'NORMAL',
    'OVERHEATING',
    'PRESSURE_DROP',
    'SENSOR_FAILURE',
    'MACHINE_FAILURE',
  ],
  sample(context) {
    const levelCycle = triangleWave(context.elapsedSeconds, 900)
    const overheating =
      context.scenario === 'OVERHEATING' ? ramp(context.scenarioElapsedSeconds, 180) : 0
    const pressureDrop =
      context.scenario === 'PRESSURE_DROP' ? ramp(context.scenarioElapsedSeconds, 100) : 0
    const failure =
      context.scenario === 'MACHINE_FAILURE' ? ramp(context.scenarioElapsedSeconds, 120) : 0

    return {
      level: 62 + levelCycle * 18 + context.noise('level', 0.2) - failure * 24,
      pressure:
        175 + levelCycle * 28 + context.noise('pressure', 1.8) - pressureDrop * 125 - failure * 90,
      temperature:
        24 +
        Math.sin(context.elapsedSeconds / 240) * 1.1 +
        context.noise('temperature', 0.15) +
        overheating * 42,
    }
  },
}
