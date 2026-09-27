import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { SIMULATOR_SCENARIOS, type SimulatorScenario } from '@industria/types'

import {
  assertScenarioSupported,
  findSimulatedAsset,
  simulatedAssets,
} from '../fixtures/demo-factory'

interface ControlState {
  scenarios: Record<string, SimulatorScenario>
  updatedAt: string
  version: 1
}

export type SimulatorLifecycleStatus = 'CONNECTING' | 'RUNNING' | 'STOPPED' | 'FAILED'

export interface SimulatorRuntimeState {
  brokerUrl: string
  epochId: string
  intervalMs: number
  lastError?: string
  lastPublishedAt?: string
  pid: number
  publishedMessages: number
  seed: string
  simulatorId: string
  speed: number
  startedAt: string
  status: SimulatorLifecycleStatus
  stoppedAt?: string
  ticks: number
  version: 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isScenario(value: unknown): value is SimulatorScenario {
  return typeof value === 'string' && SIMULATOR_SCENARIOS.includes(value as SimulatorScenario)
}

export class SimulatorStateStore {
  private readonly controlPath: string
  private readonly runtimePath: string

  constructor(directory: string, workingDirectory = process.cwd()) {
    const resolvedDirectory = resolve(workingDirectory, directory)
    this.controlPath = resolve(resolvedDirectory, 'control.json')
    this.runtimePath = resolve(resolvedDirectory, 'runtime.json')
  }

  async readScenarios(): Promise<Record<string, SimulatorScenario>> {
    const raw = await this.readJson(this.controlPath)
    if (raw === null) return {}
    if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.scenarios)) {
      throw new Error('Invalid simulator control state')
    }

    const scenarios: Record<string, SimulatorScenario> = {}
    for (const [assetCode, scenario] of Object.entries(raw.scenarios)) {
      const asset = findSimulatedAsset(assetCode)
      if (!asset || !isScenario(scenario)) {
        throw new Error(`Invalid simulator scenario state for ${assetCode}`)
      }
      assertScenarioSupported(asset, scenario)
      scenarios[asset.assetCode] = scenario
    }
    return scenarios
  }

  async setScenario(assetCode: string, scenario: SimulatorScenario): Promise<ControlState> {
    const asset = findSimulatedAsset(assetCode)
    if (!asset) {
      const known = simulatedAssets.map((candidate) => candidate.assetCode).join(', ')
      throw new Error(
        `Asset ${assetCode.toUpperCase()} is not instrumented; choose one of ${known}`,
      )
    }
    assertScenarioSupported(asset, scenario)

    const scenarios = await this.readScenarios()
    if (scenario === 'NORMAL') delete scenarios[asset.assetCode]
    else scenarios[asset.assetCode] = scenario

    const state: ControlState = {
      scenarios,
      updatedAt: new Date().toISOString(),
      version: 1,
    }
    await this.writeJson(this.controlPath, state)
    return state
  }

  async readRuntime(): Promise<SimulatorRuntimeState | null> {
    const raw = await this.readJson(this.runtimePath)
    if (raw === null) return null
    if (
      !isRecord(raw) ||
      raw.version !== 1 ||
      typeof raw.pid !== 'number' ||
      typeof raw.status !== 'string'
    ) {
      throw new Error('Invalid simulator runtime state')
    }
    return raw as unknown as SimulatorRuntimeState
  }

  async writeRuntime(state: SimulatorRuntimeState): Promise<void> {
    await this.writeJson(this.runtimePath, state)
  }

  private async readJson(path: string): Promise<unknown | null> {
    try {
      return JSON.parse(await readFile(path, 'utf8')) as unknown
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return null
      if (error instanceof SyntaxError) throw new Error(`Invalid JSON in ${path}`)
      throw error
    }
  }

  private async writeJson(path: string, value: unknown): Promise<void> {
    await mkdir(resolve(path, '..'), { recursive: true })
    await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    })
  }
}

export function isProcessRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
