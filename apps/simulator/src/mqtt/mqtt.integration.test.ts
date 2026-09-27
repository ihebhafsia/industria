import { randomUUID } from 'node:crypto'

import { telemetryPayloadSchema } from '@industria/validation'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'
import { afterEach, describe, expect, it } from 'vitest'

import { SimulationEngine } from '../domain/simulation-engine'

import { MqttPublisher } from './mqtt-publisher'

const brokerUrl = process.env.MQTT_URL ?? 'mqtt://127.0.0.1:1883'
const clients: MqttClient[] = []

async function connectClient(options: IClientOptions): Promise<MqttClient> {
  const client = connect(brokerUrl, options)
  clients.push(client)
  await new Promise<void>((resolve, reject) => {
    client.once('connect', () => resolve())
    client.once('error', reject)
  })
  return client
}

async function closeClient(client: MqttClient): Promise<void> {
  await new Promise<void>((resolve, reject) =>
    client.end(true, {}, (error) => (error ? reject(error) : resolve())),
  )
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map(closeClient))
})

describe('local Mosquitto delivery', () => {
  it('delivers a valid QoS 1 simulator message to the read-only backend identity', async () => {
    const epochId = randomUUID()
    const frame = new SimulationEngine({
      epochId,
      intervalMs: 1_000,
      seed: 'mqtt-integration',
      simulatorId: 'integration-simulator',
      speed: 1,
      startTime: new Date('2026-08-14T08:00:00.000Z'),
    }).nextFrame()
    const message = frame.messages.find(
      (candidate) =>
        candidate.assetCode === 'C01' && candidate.payload.measurement === 'temperature',
    )
    if (!message) throw new Error('Compressor temperature fixture is missing')

    const subscriber = await connectClient({
      clean: true,
      clientId: `industria-test-sub-${epochId}`,
      password: process.env.MQTT_BACKEND_PASSWORD ?? 'industria_backend_dev',
      protocolVersion: 5,
      username: process.env.MQTT_BACKEND_USERNAME ?? 'industria_backend_dev',
    })
    await new Promise<void>((resolve, reject) =>
      subscriber.subscribe(message.topic, { qos: 1 }, (error) =>
        error ? reject(error) : resolve(),
      ),
    )
    const received = new Promise<unknown>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('MQTT message was not received')), 7_000)
      subscriber.once('message', (_topic, payload) => {
        clearTimeout(timeout)
        resolve(JSON.parse(payload.toString('utf8')) as unknown)
      })
    })

    const publisher = new MqttPublisher({
      clientId: `industria-test-pub-${epochId}`,
      connectTimeoutMs: 7_000,
      password: process.env.MQTT_PASSWORD ?? 'industria_simulator_dev',
      reconnectPeriodMs: 500,
      url: brokerUrl,
      username: process.env.MQTT_USERNAME ?? 'industria_simulator_dev',
    })
    await publisher.connect()
    await publisher.publish(message)
    await publisher.disconnect()

    expect(telemetryPayloadSchema.parse(await received)).toEqual(message.payload)
  })
})
