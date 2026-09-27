import { randomUUID } from 'node:crypto'

import { SimulationEngine } from '../domain/simulation-engine'
import { simulatedAssets } from '../fixtures/demo-factory'
import { MqttPublisher } from '../mqtt/mqtt-publisher'

import { SimulatorStateStore, type SimulatorRuntimeState } from './state-store'

import type { SimulatorEnvironment } from '@industria/validation'

export interface SimulatorRunOptions {
  intervalMs?: number
  maxTicks?: number
  seed?: string
  speed?: number
  startTime?: Date
}

function abortableDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()

  return new Promise((resolve) => {
    const timeout = setTimeout(finish, milliseconds)
    const onAbort = (): void => finish()
    function finish(): void {
      clearTimeout(timeout)
      signal.removeEventListener('abort', onAbort)
      resolve()
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function safeClientId(simulatorId: string): string {
  const normalized = simulatorId
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 80)
  return `industria-${normalized}`
}

export class SimulatorRuntime {
  private readonly stateStore: SimulatorStateStore

  constructor(private readonly environment: SimulatorEnvironment) {
    this.stateStore = new SimulatorStateStore(environment.SIMULATOR_STATE_DIRECTORY)
  }

  async run(options: SimulatorRunOptions, signal: AbortSignal): Promise<void> {
    const epochId = randomUUID()
    const intervalMs = options.intervalMs ?? this.environment.SIMULATION_INTERVAL_MS
    const seed = options.seed ?? this.environment.SIMULATION_SEED
    const speed = options.speed ?? this.environment.SIMULATION_SPEED
    const startTime =
      options.startTime ??
      (this.environment.SIMULATION_START_TIME
        ? new Date(this.environment.SIMULATION_START_TIME)
        : new Date())
    const publisher = new MqttPublisher({
      clientId: safeClientId(this.environment.SIMULATOR_ID),
      connectTimeoutMs: this.environment.MQTT_CONNECT_TIMEOUT_MS,
      password: this.environment.MQTT_PASSWORD,
      reconnectPeriodMs: this.environment.MQTT_RECONNECT_PERIOD_MS,
      url: this.environment.MQTT_URL,
      username: this.environment.MQTT_USERNAME,
    })
    const engine = new SimulationEngine({
      epochId,
      intervalMs,
      seed,
      simulatorId: this.environment.SIMULATOR_ID,
      speed,
      startTime,
    })
    const runtimeState: SimulatorRuntimeState = {
      brokerUrl: this.environment.MQTT_URL,
      epochId,
      intervalMs,
      pid: process.pid,
      publishedMessages: 0,
      seed,
      simulatorId: this.environment.SIMULATOR_ID,
      speed,
      startedAt: new Date().toISOString(),
      status: 'CONNECTING',
      ticks: 0,
      version: 1,
    }
    await this.stateStore.writeRuntime(runtimeState)

    try {
      await publisher.connect()
      runtimeState.status = 'RUNNING'
      await this.stateStore.writeRuntime(runtimeState)
      console.log(
        JSON.stringify({
          assetCount: simulatedAssets.length,
          broker: this.environment.MQTT_URL,
          event: 'simulator.started',
          intervalMs,
          simulatorId: this.environment.SIMULATOR_ID,
          speed,
        }),
      )

      while (!signal.aborted && runtimeState.ticks < (options.maxTicks ?? Infinity)) {
        const scenarios = await this.stateStore.readScenarios()
        const frame = engine.nextFrame(scenarios)
        await publisher.publishFrame(frame.messages, signal)

        runtimeState.lastPublishedAt = new Date().toISOString()
        runtimeState.publishedMessages += frame.messages.length
        runtimeState.ticks += 1
        await this.stateStore.writeRuntime(runtimeState)
        console.log(
          JSON.stringify({
            event: 'simulator.frame-published',
            messages: frame.messages.length,
            scenarios,
            simulatedAt: frame.sourceTimestamp,
            tick: frame.tick,
          }),
        )

        if (!signal.aborted && runtimeState.ticks < (options.maxTicks ?? Infinity)) {
          await abortableDelay(intervalMs, signal)
        }
      }
    } catch (error) {
      if (!signal.aborted) {
        runtimeState.status = 'FAILED'
        runtimeState.lastError = error instanceof Error ? error.message : 'Unknown simulator error'
        await this.stateStore.writeRuntime(runtimeState)
        throw error
      }
    } finally {
      await publisher.disconnect(signal.aborted)
      if (runtimeState.status !== 'FAILED') runtimeState.status = 'STOPPED'
      runtimeState.stoppedAt = new Date().toISOString()
      await this.stateStore.writeRuntime(runtimeState)
      console.log(
        JSON.stringify({
          event: 'simulator.stopped',
          publishedMessages: runtimeState.publishedMessages,
          ticks: runtimeState.ticks,
        }),
      )
    }
  }
}
