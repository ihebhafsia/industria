import { ramp, type MachineProfile } from './types'

export const electricalCabinetProfile: MachineProfile = {
  kind: 'ELECTRICAL_CABINET',
  sensors: [
    {
      label: 'Line voltage',
      maximum: 500,
      measurement: 'voltage',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'voltage',
      unit: 'V',
    },
    {
      label: 'Line current',
      maximum: 400,
      measurement: 'current',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'current',
      unit: 'A',
    },
    {
      label: 'Active power',
      maximum: 250,
      measurement: 'power',
      minimum: 0,
      precision: 2,
      sensorKeySuffix: 'power',
      unit: 'kW',
    },
    {
      label: 'Cabinet temperature',
      maximum: 140,
      measurement: 'temperature',
      minimum: -20,
      precision: 1,
      sensorKeySuffix: 'temperature',
      unit: 'Cel',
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
    const loadWave = 0.5 + 0.5 * Math.sin(context.elapsedSeconds / 75)
    const energySpike =
      context.scenario === 'ENERGY_SPIKE' ? ramp(context.scenarioElapsedSeconds, 25) : 0
    const overheating =
      context.scenario === 'OVERHEATING' ? ramp(context.scenarioElapsedSeconds, 150) : 0
    const failure =
      context.scenario === 'MACHINE_FAILURE' ? ramp(context.scenarioElapsedSeconds, 45) : 0
    const voltage = 400 + context.noise('voltage', 2.2) - failure * 395
    const current =
      58 + loadWave * 26 + context.noise('current', 1.4) + energySpike * 105 - failure * 70

    return {
      current,
      power: Math.max(0, (Math.sqrt(3) * voltage * current * 0.92) / 1_000),
      temperature:
        37 +
        loadWave * 5 +
        context.noise('temperature', 0.35) +
        energySpike * 12 +
        overheating * 58,
      voltage,
    }
  },
}
