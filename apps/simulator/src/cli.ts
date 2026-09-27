import { SIMULATOR_SCENARIOS, type SimulatorScenario } from '@industria/types'

export type SimulatorCommand =
  | { kind: 'help' }
  | { kind: 'status' }
  | {
      assetCode: string
      kind: 'scenario'
      scenario: SimulatorScenario
    }
  | {
      intervalMs?: number
      kind: 'start'
      seed?: string
      speed?: number
      startTime?: Date
      ticks?: number
    }

const scenarioAliases = {
  'energy-spike': 'ENERGY_SPIKE',
  'machine-failure': 'MACHINE_FAILURE',
  normal: 'NORMAL',
  overheating: 'OVERHEATING',
  'pressure-drop': 'PRESSURE_DROP',
  'sensor-failure': 'SENSOR_FAILURE',
  'vibration-degradation': 'VIBRATION_DEGRADATION',
} as const satisfies Record<string, SimulatorScenario>

function parsePositiveNumber(value: string | undefined, option: string): number {
  if (value === undefined) throw new Error(`${option} requires a value`)
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${option} must be a positive number`)
  }
  return parsed
}

function parseScenario(value: string | undefined): SimulatorScenario {
  if (!value) throw new Error('scenario requires a scenario name')
  const alias = scenarioAliases[value.toLowerCase() as keyof typeof scenarioAliases]
  const normalized = value.toUpperCase().replaceAll('-', '_')
  const scenario = alias ?? SIMULATOR_SCENARIOS.find((candidate) => candidate === normalized)
  if (!scenario) {
    throw new Error(`Unknown scenario: ${value}`)
  }
  return scenario
}

function parseStartOptions(
  arguments_: readonly string[],
): Extract<SimulatorCommand, { kind: 'start' }> {
  const command: Extract<SimulatorCommand, { kind: 'start' }> = { kind: 'start' }

  for (let index = 0; index < arguments_.length; index += 1) {
    const option = arguments_[index]
    const value = arguments_[index + 1]

    switch (option) {
      case '--interval-ms':
        command.intervalMs = parsePositiveNumber(value, option)
        index += 1
        break
      case '--seed':
        if (!value) throw new Error('--seed requires a value')
        command.seed = value
        index += 1
        break
      case '--speed':
        command.speed = parsePositiveNumber(value, option)
        index += 1
        break
      case '--start-time': {
        if (!value) throw new Error('--start-time requires an ISO timestamp')
        const startTime = new Date(value)
        if (Number.isNaN(startTime.getTime())) {
          throw new Error('--start-time must be a valid ISO timestamp')
        }
        command.startTime = startTime
        index += 1
        break
      }
      case '--ticks': {
        const ticks = parsePositiveNumber(value, option)
        if (!Number.isInteger(ticks)) throw new Error('--ticks must be a positive integer')
        command.ticks = ticks
        index += 1
        break
      }
      default:
        throw new Error(`Unknown start option: ${option}`)
    }
  }

  if (command.intervalMs !== undefined && command.intervalMs < 250) {
    throw new Error('--interval-ms must be at least 250 to bound publish rate')
  }
  if (command.intervalMs !== undefined && command.intervalMs > 60_000) {
    throw new Error('--interval-ms must not exceed 60000')
  }
  if (command.speed !== undefined && command.speed > 1_000) {
    throw new Error('--speed must not exceed 1000')
  }

  return command
}

export function parseCommand(arguments_: readonly string[]): SimulatorCommand {
  const [name = 'status', ...rest] = arguments_

  if (name === 'help' || name === '--help' || name === '-h') return { kind: 'help' }
  if (name === 'status') {
    if (rest.length > 0) throw new Error('status does not accept arguments')
    return { kind: 'status' }
  }
  if (name === 'start') return parseStartOptions(rest)
  if (name === 'scenario') {
    if (rest.length !== 2) {
      throw new Error('Usage: pnpm simulator scenario <asset-code> <scenario>')
    }
    return {
      assetCode: rest[0]?.toUpperCase() ?? '',
      kind: 'scenario',
      scenario: parseScenario(rest[1]),
    }
  }

  throw new Error(`Unknown simulator command: ${name}`)
}

export function helpText(): string {
  return [
    'INDUSTRIA industrial IoT simulator',
    '',
    'Commands:',
    '  pnpm simulator start [--speed N] [--interval-ms N] [--seed VALUE]',
    '                       [--start-time ISO] [--ticks N]',
    '  pnpm simulator status',
    '  pnpm simulator scenario <asset-code> <scenario>',
    '  pnpm simulator help',
    '',
    'Scenarios:',
    '  normal, overheating, vibration-degradation, pressure-drop,',
    '  energy-spike, sensor-failure, machine-failure',
    '',
    'The start command runs in the foreground. Use Ctrl+C for a graceful stop.',
  ].join('\n')
}
