import { describe, expect, it } from 'vitest'

import { apiEnvironmentSchema, parseEnvironment, simulatorEnvironmentSchema } from './environment'

describe('parseEnvironment', () => {
  it('provides safe local API defaults', () => {
    const environment = parseEnvironment(apiEnvironmentSchema, {})

    expect(environment.API_PORT).toBe(3001)
    expect(environment.CORS_ORIGINS).toEqual(['http://localhost:3000'])
  })

  it('accepts an explicitly configured OpenRouter provider', () => {
    const environment = parseEnvironment(apiEnvironmentSchema, {
      AI_PROVIDER: 'openrouter',
      OPENROUTER_API_KEY: 'sk-or-v1-test-key',
      OPENROUTER_MODEL: 'openai/test-model',
    })

    expect(environment).toMatchObject({
      AI_PROVIDER: 'openrouter',
      OPENROUTER_BASE_URL: 'https://openrouter.ai/api/v1',
      OPENROUTER_MODEL: 'openai/test-model',
    })
  })

  it('rejects invalid ports without exposing secret values', () => {
    expect(() => parseEnvironment(apiEnvironmentSchema, { API_PORT: 70_000 })).toThrow(
      'Invalid environment configuration',
    )
  })

  it('rejects development secrets and insecure cookies in production', () => {
    expect(() =>
      parseEnvironment(apiEnvironmentSchema, {
        CORS_ORIGINS: 'https://app.industria.example',
        NODE_ENV: 'production',
      }),
    ).toThrow('Invalid environment configuration')
  })

  it('accepts an HTTPS production boundary with replaced secrets', () => {
    const environment = parseEnvironment(apiEnvironmentSchema, {
      AUDIT_HASH_SECRET: 'production_audit_hash_secret_replace_in_vault',
      CORS_ORIGINS: 'https://app.industria.example',
      JWT_ACCESS_SECRET: 'production_jwt_signing_secret_replace_in_vault',
      MQTT_BACKEND_PASSWORD: 'production_mqtt_backend_secret_from_vault',
      MQTT_BACKEND_USERNAME: 'industria-backend-production',
      MQTT_URL: 'mqtts://broker.industria.example:8883',
      NODE_ENV: 'production',
      REFRESH_COOKIE_SECURE: 'true',
      S3_SECRET_KEY: 'production_s3_secret_replace_in_vault',
    })

    expect(environment.REFRESH_COOKIE_SECURE).toBe(true)
    expect(environment.CORS_ORIGINS).toEqual(['https://app.industria.example'])
  })

  it('bounds simulator rate controls and requires TLS outside development', () => {
    expect(
      parseEnvironment(simulatorEnvironmentSchema, { SIMULATION_INTERVAL_MS: 250 }),
    ).toMatchObject({ SIMULATION_INTERVAL_MS: 250, SIMULATION_SPEED: 1 })
    expect(() =>
      parseEnvironment(simulatorEnvironmentSchema, {
        NODE_ENV: 'production',
        MQTT_PASSWORD: 'a-production-secret',
        MQTT_USERNAME: 'production-simulator',
      }),
    ).toThrow('Invalid environment configuration')
  })
})
