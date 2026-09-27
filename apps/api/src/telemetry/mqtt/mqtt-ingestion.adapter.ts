import { parseTelemetryTopic, telemetryPayloadSchema } from '@industria/validation'
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'

import { TelemetryService } from '../application/telemetry.service'
import { TelemetryIngestionError } from '../domain/telemetry-policy'

import type { ApiEnvironment } from '@industria/validation'

const subscriptionTopic = 'industria/v1/+/+/+/+'
const maximumPayloadBytes = 4_096

@Injectable()
export class MqttIngestionAdapter implements OnModuleInit, OnModuleDestroy {
  private client: MqttClient | null = null
  private readonly enabled: boolean
  private readonly logger = new Logger(MqttIngestionAdapter.name)
  private processing = Promise.resolve()
  private readonly options: IClientOptions
  private readonly url: string

  constructor(
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
  ) {
    this.enabled = config.getOrThrow('MQTT_INGEST_ENABLED', { infer: true })
    this.url = config.getOrThrow('MQTT_URL', { infer: true })
    this.options = {
      clean: false,
      clientId: config.getOrThrow('MQTT_CLIENT_ID', { infer: true }),
      connectTimeout: config.getOrThrow('MQTT_CONNECT_TIMEOUT_MS', { infer: true }),
      password: config.getOrThrow('MQTT_BACKEND_PASSWORD', { infer: true }),
      protocolVersion: 5,
      queueQoSZero: false,
      reconnectPeriod: config.getOrThrow('MQTT_RECONNECT_PERIOD_MS', { infer: true }),
      resubscribe: false,
      username: config.getOrThrow('MQTT_BACKEND_USERNAME', { infer: true }),
    }
  }

  onModuleInit(): void {
    if (!this.enabled) {
      this.logger.log('MQTT telemetry ingestion is disabled by configuration.')
      return
    }
    const client = connect(this.url, this.options)
    this.client = client
    client.on('connect', () => {
      void client
        .subscribeAsync(subscriptionTopic, { qos: 1 })
        .then(() => this.logger.log(`MQTT ingestion subscribed to ${subscriptionTopic}.`))
        .catch((error: Error) => this.logger.error(`MQTT subscription failed: ${error.message}`))
    })
    client.on('reconnect', () => this.logger.warn('MQTT ingestion reconnecting.'))
    client.on('offline', () => this.logger.warn('MQTT ingestion is offline.'))
    client.on('error', (error) => this.logger.warn(`MQTT ingestion degraded: ${error.message}`))
    client.on('message', (topic, payload, packet) => {
      this.processing = this.processing
        .then(() => this.processMessage(topic, payload, packet))
        .catch((error: unknown) => {
          this.logger.error(
            `Unexpected MQTT processing failure: ${error instanceof Error ? error.message : 'unknown error'}`,
          )
        })
    })
  }

  async onModuleDestroy(): Promise<void> {
    await this.processing.catch(() => undefined)
    const client = this.client
    this.client = null
    if (client === null) return
    await new Promise<void>((resolve) => client.end(false, {}, () => resolve()))
  }

  async processMessage(
    topic: string,
    rawPayload: Buffer,
    packet?: { retain?: boolean },
  ): Promise<void> {
    try {
      if (packet?.retain) {
        throw new TelemetryIngestionError(
          'RETAINED_MESSAGE_REJECTED',
          'Telemetry messages cannot be retained.',
        )
      }
      if (rawPayload.byteLength > maximumPayloadBytes) {
        throw new TelemetryIngestionError('PAYLOAD_TOO_LARGE', 'Telemetry payload exceeds 4 KiB.')
      }
      const identity = parseTelemetryTopic(topic)
      let decoded: unknown
      try {
        decoded = JSON.parse(rawPayload.toString('utf8'))
      } catch {
        throw new TelemetryIngestionError('MALFORMED_JSON', 'Telemetry payload is not valid JSON.')
      }
      const parsed = telemetryPayloadSchema.safeParse(decoded)
      if (!parsed.success) {
        throw new TelemetryIngestionError(
          'INVALID_PAYLOAD',
          'Telemetry payload contract is invalid.',
        )
      }
      await this.telemetry.ingest(identity, parsed.data)
    } catch (error: unknown) {
      const code = error instanceof TelemetryIngestionError ? error.code : 'INGESTION_FAILURE'
      this.logger.warn(`Rejected MQTT telemetry (${code}) for topic hash ${this.hashTopic(topic)}.`)
    }
  }

  private hashTopic(topic: string): string {
    let hash = 2_166_136_261
    for (const character of topic) hash = Math.imul(hash ^ character.charCodeAt(0), 16_777_619)
    return (hash >>> 0).toString(16).padStart(8, '0')
  }
}
