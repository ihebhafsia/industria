import { connect, type IClientOptions, type MqttClient } from 'mqtt'

import type { SimulatedTelemetryMessage } from '../domain/simulation-engine'

export interface MqttPublisherOptions {
  clientId: string
  connectTimeoutMs: number
  password: string
  reconnectPeriodMs: number
  url: string
  username: string
}

export class MqttPublisher {
  private client: MqttClient | null = null

  constructor(private readonly options: MqttPublisherOptions) {}

  get connected(): boolean {
    return this.client?.connected ?? false
  }

  async connect(): Promise<void> {
    if (this.client !== null) return

    const clientOptions: IClientOptions = {
      clean: false,
      clientId: this.options.clientId,
      connectTimeout: this.options.connectTimeoutMs,
      password: this.options.password,
      protocolVersion: 5,
      queueQoSZero: false,
      reconnectPeriod: this.options.reconnectPeriodMs,
      resubscribe: false,
      username: this.options.username,
    }
    const client = connect(this.options.url, clientOptions)
    this.client = client

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup()
        reject(new Error(`MQTT connection timed out after ${this.options.connectTimeoutMs} ms`))
      }, this.options.connectTimeoutMs)

      const cleanup = (): void => {
        clearTimeout(timeout)
        client.off('connect', onConnect)
        client.off('error', onError)
      }
      const onConnect = (): void => {
        cleanup()
        resolve()
      }
      const onError = (error: Error): void => {
        cleanup()
        reject(new Error(`MQTT connection failed: ${error.message}`))
      }

      client.once('connect', onConnect)
      client.once('error', onError)
    }).catch(async (error: unknown) => {
      await this.disconnect(true)
      throw error
    })
  }

  async publish(message: SimulatedTelemetryMessage): Promise<void> {
    const client = this.client
    if (client === null) throw new Error('MQTT publisher is not initialized')

    const payload = JSON.stringify(message.payload)
    if (Buffer.byteLength(payload, 'utf8') > 4_096) {
      throw new Error(`MQTT payload exceeds 4 KiB for ${message.topic}`)
    }

    await new Promise<void>((resolve, reject) => {
      client.publish(
        message.topic,
        payload,
        {
          properties: { messageExpiryInterval: 30 },
          qos: 1,
          retain: false,
        },
        (error) => (error ? reject(error) : resolve()),
      )
    })
  }

  async publishFrame(
    messages: readonly SimulatedTelemetryMessage[],
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) throw new Error('MQTT publish aborted')
    const publishAll = Promise.all(messages.map((message) => this.publish(message))).then(
      () => undefined,
    )
    if (!signal) return publishAll

    await new Promise<void>((resolve, reject) => {
      const onAbort = (): void => finish(new Error('MQTT publish aborted'))
      const finish = (error?: unknown): void => {
        signal.removeEventListener('abort', onAbort)
        if (error) reject(error)
        else resolve()
      }

      signal.addEventListener('abort', onAbort, { once: true })
      void publishAll.then(() => finish()).catch(finish)
    })
  }

  async disconnect(force = false): Promise<void> {
    const client = this.client
    this.client = null
    if (client === null) return

    await new Promise<void>((resolve, reject) => {
      client.end(force, {}, (error) => (error ? reject(error) : resolve()))
    })
  }
}
