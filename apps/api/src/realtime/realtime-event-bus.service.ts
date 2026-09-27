import {
  alertRealtimeEnvelopeSchema,
  incidentRealtimeEnvelopeSchema,
  telemetryRealtimeEnvelopeSchema,
} from '@industria/validation'
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createClient } from 'redis'

import type {
  AlertRealtimeEnvelope,
  IncidentRealtimeEnvelope,
  SensorLatestReading,
  TelemetryRealtimeEnvelope,
} from '@industria/types'
import type { ApiEnvironment } from '@industria/validation'

export type RealtimeEnvelope =
  AlertRealtimeEnvelope | IncidentRealtimeEnvelope | TelemetryRealtimeEnvelope
type RealtimeListener = (event: RealtimeEnvelope) => void
type RedisClient = ReturnType<typeof createClient>

@Injectable()
export class RealtimeEventBus implements OnModuleInit, OnModuleDestroy {
  private readonly channel: string
  private readonly environment: string
  private readonly latestTtlSeconds: number
  private readonly listeners = new Set<RealtimeListener>()
  private readonly logger = new Logger(RealtimeEventBus.name)
  private readonly publisher: RedisClient
  private readonly subscriber: RedisClient
  private stopped = false

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    const redisUrl = config.getOrThrow('REDIS_URL', { infer: true })
    const environment = config.getOrThrow('NODE_ENV', { infer: true })
    this.environment = environment
    this.channel = `industria:${environment}:realtime:events`
    this.latestTtlSeconds = config.getOrThrow('TELEMETRY_LATEST_CACHE_TTL_SECONDS', {
      infer: true,
    })
    this.publisher = this.createRedisClient(redisUrl)
    this.subscriber = this.createRedisClient(redisUrl)
  }

  onModuleInit(): void {
    void this.connect()
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true
    await Promise.allSettled([
      this.publisher.isOpen ? this.publisher.quit() : Promise.resolve(),
      this.subscriber.isOpen ? this.subscriber.quit() : Promise.resolve(),
    ])
  }

  listen(listener: RealtimeListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async publish(event: RealtimeEnvelope, latestReading?: SensorLatestReading): Promise<boolean> {
    if (!this.publisher.isReady) {
      this.logger.warn(
        'Redis is unavailable; committed telemetry remains recoverable through REST.',
      )
      return false
    }

    try {
      const transaction = this.publisher.multi()
      if (latestReading !== undefined) {
        transaction.set(
          this.latestKey(event.organizationId, event.siteId, latestReading.sensorId),
          JSON.stringify(latestReading),
          { EX: this.latestTtlSeconds },
        )
      }
      transaction.publish(this.channel, JSON.stringify(event))
      await transaction.exec()
      return true
    } catch (error: unknown) {
      this.logger.warn(
        `Redis telemetry fan-out failed after durable commit: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
      return false
    }
  }

  private createRedisClient(url: string): RedisClient {
    const client = createClient({
      socket: {
        reconnectStrategy: (attempts) => Math.min(250 * 2 ** Math.min(attempts, 5), 5_000),
      },
      url,
    })
    client.on('error', (error) => {
      if (!this.stopped) this.logger.warn(`Redis connection degraded: ${error.message}`)
    })
    return client
  }

  private async connect(): Promise<void> {
    try {
      await Promise.all([this.publisher.connect(), this.subscriber.connect()])
      await this.subscriber.subscribe(this.channel, (message) => this.dispatch(message))
      this.logger.log('Redis telemetry cache and Pub/Sub fan-out are ready.')
    } catch (error: unknown) {
      if (!this.stopped) {
        this.logger.warn(
          `Redis startup unavailable; REST/PostgreSQL remain authoritative: ${error instanceof Error ? error.message : 'unknown error'}`,
        )
      }
    }
  }

  private dispatch(message: string): void {
    try {
      const candidate: unknown = JSON.parse(message)
      const telemetry = telemetryRealtimeEnvelopeSchema.safeParse(candidate)
      const alert = telemetry.success ? null : alertRealtimeEnvelopeSchema.safeParse(candidate)
      const incident =
        telemetry.success || alert?.success
          ? null
          : incidentRealtimeEnvelopeSchema.safeParse(candidate)
      const event = telemetry.success
        ? telemetry.data
        : alert?.success
          ? alert.data
          : incident?.success
            ? incident.data
            : null
      if (event === null) throw new Error('invalid realtime envelope')
      for (const listener of this.listeners) listener(event)
    } catch {
      this.logger.warn('Ignored malformed internal Redis realtime event.')
    }
  }

  private latestKey(organizationId: string, siteId: string, sensorId: string): string {
    return `industria:${this.environment}:org:${organizationId}:site:${siteId}:telemetry:latest:${sensorId}`
  }
}
