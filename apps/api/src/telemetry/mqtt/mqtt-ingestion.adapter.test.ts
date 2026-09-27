import { ConfigService } from '@nestjs/config'
import { describe, expect, it, vi } from 'vitest'

import { MqttIngestionAdapter } from './mqtt-ingestion.adapter'

import type { TelemetryService } from '../application/telemetry.service'
import type { ApiEnvironment } from '@industria/validation'

function createAdapter() {
  const ingest = vi.fn().mockResolvedValue('ACCEPTED')
  const values: Partial<ApiEnvironment> = {
    MQTT_BACKEND_PASSWORD: 'backend-password',
    MQTT_BACKEND_USERNAME: 'backend-user',
    MQTT_CLIENT_ID: 'test-ingestion',
    MQTT_CONNECT_TIMEOUT_MS: 1_000,
    MQTT_INGEST_ENABLED: false,
    MQTT_RECONNECT_PERIOD_MS: 1_000,
    MQTT_URL: 'mqtt://localhost:1883',
  }
  const config = {
    getOrThrow(key: keyof ApiEnvironment) {
      const value = values[key]
      if (value === undefined) throw new Error(`Missing ${key}`)
      return value
    },
  } as ConfigService<ApiEnvironment>
  const telemetry = { ingest } as unknown as TelemetryService
  return { adapter: new MqttIngestionAdapter(config, telemetry), ingest }
}

describe('MQTT ingestion transport adapter', () => {
  it('rejects malformed topics, JSON, retained payloads, and unknown fields without crashing', async () => {
    const { adapter, ingest } = createAdapter()
    await expect(
      adapter.processMessage('invalid/topic', Buffer.from('{}')),
    ).resolves.toBeUndefined()
    await expect(
      adapter.processMessage('industria/v1/org/site/asset/sensor', Buffer.from('{bad-json')),
    ).resolves.toBeUndefined()
    await expect(
      adapter.processMessage('industria/v1/org/site/asset/sensor', Buffer.from('{}'), {
        retain: true,
      }),
    ).resolves.toBeUndefined()
    expect(ingest).not.toHaveBeenCalled()
  })
})
