import { ramp, type MachineProfile } from './types'

function accumulatedRunningSeconds(elapsedSeconds: number): number {
  const completeCycles = Math.floor(elapsedSeconds / 90)
  const currentCycle = elapsedSeconds % 90
  return completeCycles * 70 + Math.min(currentCycle, 70)
}

export const compressorProfile: MachineProfile = {
  kind: 'COMPRESSOR',
  sensors: [
    {
      label: 'Discharge temperature',
      maximum: 160,
      measurement: 'temperature',
      minimum: -20,
      precision: 1,
      sensorKeySuffix: 'temperature',
      unit: 'Cel',
    },
    {
      label: 'Discharge pressure',
      maximum: 1_200,
      measurement: 'pressure',
      minimum: 0,
      precision: 1,
      sensorKeySuffix: 'pressure',
      unit: 'kPa',
    },
    {
      label: 'Motor vibration',
      maximum: 20,
      measurement: 'vibration',
      minimum: 0,
      precision: 2,
      sensorKeySuffix: 'vibration',
      unit: 'mm/s',
    },
    {
      label: 'Motor speed',
      maximum: 5_000,
      measurement: 'rpm',
      minimum: 0,
      precision: 0,
      sensorKeySuffix: 'rpm',
      unit: 'r/min',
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
  ],
  supportedScenarios: [
    'NORMAL',
    'OVERHEATING',
    'VIBRATION_DEGRADATION',
    'PRESSURE_DROP',
    'ENERGY_SPIKE',
    'SENSOR_FAILURE',
    'MACHINE_FAILURE',
  ],
  sample(context) {
    const dutyPhase = context.elapsedSeconds % 90
    const running = dutyPhase < 70
    const thermalCycle = Math.sin((dutyPhase / 90) * Math.PI * 2)
    const overheating =
      context.scenario === 'OVERHEATING' ? ramp(context.scenarioElapsedSeconds, 120) : 0
    const vibrationDegradation =
      context.scenario === 'VIBRATION_DEGRADATION' ? ramp(context.scenarioElapsedSeconds, 180) : 0
    const pressureDrop =
      context.scenario === 'PRESSURE_DROP' ? ramp(context.scenarioElapsedSeconds, 90) : 0
    const energySpike =
      context.scenario === 'ENERGY_SPIKE' ? ramp(context.scenarioElapsedSeconds, 30) : 0
    const failure =
      context.scenario === 'MACHINE_FAILURE' ? ramp(context.scenarioElapsedSeconds, 75) : 0
    const runningFactor = running ? 1 : 0.06
    const runtimeElapsed =
      context.scenario === 'MACHINE_FAILURE'
        ? context.elapsedSeconds -
          context.scenarioElapsedSeconds +
          Math.min(context.scenarioElapsedSeconds, 30)
        : context.elapsedSeconds

    return {
      power:
        12 + runningFactor * (3 + context.noise('power', 0.8)) + energySpike * 22 - failure * 12,
      pressure:
        120 +
        runningFactor * (680 + 22 * thermalCycle + context.noise('pressure', 8)) -
        pressureDrop * 330 -
        failure * 400,
      rpm: runningFactor * (2_960 + context.noise('rpm', 18)) * (1 - failure * 0.92),
      runtime: 342_000 + accumulatedRunningSeconds(runtimeElapsed),
      temperature:
        38 +
        runningFactor * (38 + 3 * thermalCycle) +
        context.noise('temperature', 0.7) +
        overheating * 46 +
        failure * 18,
      vibration:
        0.45 +
        runningFactor * (1.85 + context.noise('vibration', 0.13)) +
        vibrationDegradation * 7.2 +
        failure * 4.5,
    }
  },
}
