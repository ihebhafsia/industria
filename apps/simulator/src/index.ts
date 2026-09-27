#!/usr/bin/env node

import {
  parseEnvironment,
  simulatorEnvironmentSchema,
  type SimulatorEnvironment,
} from '@industria/validation'

import { helpText, parseCommand, type SimulatorCommand } from './cli'
import {
  findSimulatedAsset,
  simulatedAssets,
  uninstrumentedDemoAssets,
} from './fixtures/demo-factory'
import { SimulatorRuntime } from './runtime/simulator-runtime'
import { isProcessRunning, SimulatorStateStore } from './runtime/state-store'

function loadEnvironment(): SimulatorEnvironment {
  return parseEnvironment(simulatorEnvironmentSchema, process.env)
}

async function showStatus(environment: SimulatorEnvironment): Promise<void> {
  const store = new SimulatorStateStore(environment.SIMULATOR_STATE_DIRECTORY)
  const [runtime, scenarios] = await Promise.all([store.readRuntime(), store.readScenarios()])
  const running = runtime?.status === 'RUNNING' && isProcessRunning(runtime.pid)

  console.log(
    JSON.stringify(
      {
        assets: simulatedAssets.map((asset) => ({
          code: asset.assetCode,
          name: asset.name,
          profile: asset.profile.kind,
          scenario: scenarios[asset.assetCode] ?? 'NORMAL',
          sensors: asset.profile.sensors.map((sensor) => sensor.measurement),
        })),
        mqtt: {
          credentialsConfigured: Boolean(environment.MQTT_USERNAME && environment.MQTT_PASSWORD),
          url: environment.MQTT_URL,
        },
        runtime: runtime
          ? {
              ...runtime,
              processAlive: isProcessRunning(runtime.pid),
              status: running ? 'RUNNING' : runtime.status === 'RUNNING' ? 'STALE' : runtime.status,
            }
          : null,
        service: 'simulator',
        simulatorId: environment.SIMULATOR_ID,
        status: running ? 'running' : 'stopped',
        uninstrumentedAssets: uninstrumentedDemoAssets,
      },
      null,
      2,
    ),
  )
}

async function setScenario(
  environment: SimulatorEnvironment,
  command: Extract<SimulatorCommand, { kind: 'scenario' }>,
): Promise<void> {
  const asset = findSimulatedAsset(command.assetCode)
  if (!asset) {
    throw new Error(`Asset ${command.assetCode} is not instrumented by the simulator`)
  }
  const store = new SimulatorStateStore(environment.SIMULATOR_STATE_DIRECTORY)
  await store.setScenario(asset.assetCode, command.scenario)
  const runtime = await store.readRuntime()
  console.log(
    JSON.stringify(
      {
        assetCode: asset.assetCode,
        event: 'simulator.scenario-updated',
        profile: asset.profile.kind,
        running: runtime?.status === 'RUNNING' && isProcessRunning(runtime.pid),
        scenario: command.scenario,
      },
      null,
      2,
    ),
  )
}

async function startSimulator(
  environment: SimulatorEnvironment,
  command: Extract<SimulatorCommand, { kind: 'start' }>,
): Promise<void> {
  const store = new SimulatorStateStore(environment.SIMULATOR_STATE_DIRECTORY)
  const existing = await store.readRuntime()
  if (existing?.status === 'RUNNING' && isProcessRunning(existing.pid)) {
    throw new Error(`Simulator is already running with PID ${existing.pid}`)
  }

  const abortController = new AbortController()
  const stop = (): void => abortController.abort()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)

  try {
    const runOptions = {
      ...(command.intervalMs === undefined ? {} : { intervalMs: command.intervalMs }),
      ...(command.ticks === undefined ? {} : { maxTicks: command.ticks }),
      ...(command.seed === undefined ? {} : { seed: command.seed }),
      ...(command.speed === undefined ? {} : { speed: command.speed }),
      ...(command.startTime === undefined ? {} : { startTime: command.startTime }),
    }
    await new SimulatorRuntime(environment).run(runOptions, abortController.signal)
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}

async function main(): Promise<void> {
  const command = parseCommand(process.argv.slice(2))
  if (command.kind === 'help') {
    console.log(helpText())
    return
  }

  const environment = loadEnvironment()
  if (command.kind === 'status') return showStatus(environment)
  if (command.kind === 'scenario') return setScenario(environment, command)
  return startSimulator(environment, command)
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown simulator error'
  console.error(message)
  process.exitCode = 1
})
