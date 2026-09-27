import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createClient } from 'redis'

import type { ApiEnvironment } from '@industria/validation'

export interface RuleEvaluationState {
  lastMatchingAt?: string
  recoveryStartedAt?: string
  startedAt?: string
}

type RedisClient = ReturnType<typeof createClient>

@Injectable()
export class RuleStateStore implements OnModuleInit, OnModuleDestroy {
  private readonly client: RedisClient
  private readonly environment: string
  private readonly fallback = new Map<string, { expiresAt: number; state: RuleEvaluationState }>()
  private readonly logger = new Logger(RuleStateStore.name)
  private stopped = false

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.environment = config.getOrThrow('NODE_ENV', { infer: true })
    this.client = createClient({
      socket: {
        reconnectStrategy: (attempts) => Math.min(250 * 2 ** Math.min(attempts, 5), 5_000),
      },
      url: config.getOrThrow('REDIS_URL', { infer: true }),
    })
    this.client.on('error', (error) => {
      if (!this.stopped) this.logger.warn(`Alert evaluation state Redis degraded: ${error.message}`)
    })
  }

  onModuleInit(): void {
    void this.client.connect().catch((error: unknown) => {
      this.logger.warn(
        `Alert evaluation state is using a process-local fallback: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    })
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true
    if (this.client.isOpen) await this.client.quit()
  }

  async get(ruleId: string, assetId: string): Promise<RuleEvaluationState | null> {
    const key = this.key(ruleId, assetId)
    if (this.client.isReady) {
      try {
        const stored = await this.client.get(key)
        return stored === null ? null : (JSON.parse(stored) as RuleEvaluationState)
      } catch (error: unknown) {
        this.logger.warn(
          `Alert evaluation state read failed; using fallback: ${error instanceof Error ? error.message : 'unknown error'}`,
        )
      }
    }
    const local = this.fallback.get(key)
    if (!local || local.expiresAt <= Date.now()) {
      this.fallback.delete(key)
      return null
    }
    return local.state
  }

  async set(
    ruleId: string,
    assetId: string,
    state: RuleEvaluationState,
    ttlSeconds: number,
  ): Promise<void> {
    const key = this.key(ruleId, assetId)
    const boundedTtl = Math.max(60, Math.min(ttlSeconds, 2_678_400))
    this.fallback.set(key, { expiresAt: Date.now() + boundedTtl * 1_000, state })
    if (!this.client.isReady) return
    try {
      await this.client.set(key, JSON.stringify(state), { EX: boundedTtl })
    } catch (error: unknown) {
      this.logger.warn(
        `Alert evaluation state write failed after telemetry commit: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }

  async clear(ruleId: string, assetId: string): Promise<void> {
    const key = this.key(ruleId, assetId)
    this.fallback.delete(key)
    if (!this.client.isReady) return
    try {
      await this.client.del(key)
    } catch (error: unknown) {
      this.logger.warn(
        `Alert evaluation state clear failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }

  async clearRule(ruleId: string): Promise<void> {
    const prefix = this.ruleKeyPrefix(ruleId)
    for (const key of this.fallback.keys()) {
      if (key.startsWith(prefix)) this.fallback.delete(key)
    }
    if (!this.client.isReady) return
    try {
      for await (const keys of this.client.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) {
        if (keys.length > 0) await this.client.del(keys)
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Alert rule evaluation state clear failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }

  private key(ruleId: string, assetId: string): string {
    return `${this.ruleKeyPrefix(ruleId)}${assetId}`
  }

  private ruleKeyPrefix(ruleId: string): string {
    return `industria:${this.environment}:alerts:evaluation:rule:${ruleId}:asset:`
  }
}
