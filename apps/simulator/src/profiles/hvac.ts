import { ramp, type MachineProfile } from './types'

export const hvacProfile: MachineProfile = {
  kind: 'HVAC',
  sensors: [
    {
      label: 'Inlet temperature',
      maximum: 80,
      measurement: 'inlet_temperature',
      minimum: -30,
      precision: 1,
      sensorKeySuffix: 'inlet_temperature',
      unit: 'Cel',
    },
    {
      label: 'Outlet temperature',
      maximum: 80,
      measurement: 'outlet_temperature',
      minimum: -30,
      precision: 1,
      sensorKeySuffix: 'outlet_temperature',
      unit: 'Cel',
    },
    {
      label: 'Fan speed',
      maximum: 100,
      measurement: 'fan_speed',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'fan_speed',
      unit: '%',
    },
    {
      label: 'Duct pressure',
      maximum: 1_500,
      measurement: 'pressure',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'pressure',
      unit: 'kPa',
    },
    {
      label: 'Active power',
      maximum: 80,
      measurement: 'power',
      minimum: 0,
      precision: 2,
      sensorKeySuffix: 'power',
      unit: 'kW',
    },
  ],
  supportedScenarios: [
    'NORMAL',
    'OVERHEATING',
    'PRESSURE_DROP',
    'ENERGY_SPIKE',
    'SENSOR_FAILURE',
    'MACHINE_FAILURE',
  ],
  sample(context) {
    const dailyWave = Math.sin(context.elapsedSeconds / 300)
    const overheating =
      context.scenario === 'OVERHEATING' ? ramp(context.scenarioElapsedSeconds, 150) : 0
    const pressureDrop =
      context.scenario === 'PRESSURE_DROP' ? ramp(context.scenarioElapsedSeconds, 90) : 0
    const energySpike =
      context.scenario === 'ENERGY_SPIKE' ? ramp(context.scenarioElapsedSeconds, 30) : 0
    const failure =
      context.scenario === 'MACHINE_FAILURE' ? ramp(context.scenarioElapsedSeconds, 60) : 0
    const fanSpeed = 68 + dailyWave * 8 + context.noise('fan_speed', 1.4)

    return {
      fan_speed: fanSpeed * (1 - failure * 0.95),
      inlet_temperature:
        27 + dailyWave * 2.8 + context.noise('inlet_temperature', 0.25) + overheating * 10,
      outlet_temperature:
        18 + dailyWave * 1.2 + context.noise('outlet_temperature', 0.3) + overheating * 20,
      power: 8 + fanSpeed * 0.065 + energySpike * 26 - failure * 8,
      pressure:
        0.42 +
        fanSpeed * 0.008 +
        context.noise('pressure', 0.025) -
        pressureDrop * 0.65 -
        failure * 0.7,
    }
  },
}
