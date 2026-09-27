import { z } from 'zod'

const nodeEnvironmentSchema = z.enum(['development', 'test', 'production']).default('development')
const portSchema = z.coerce.number().int().min(1).max(65_535)
const booleanEnvironmentSchema = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true')

const developmentJwtSecret = 'industria_local_jwt_secret_change_before_deploying'
const developmentAuditSecret = 'industria_local_audit_secret_change_before_deploying'
const developmentS3Secret = 'industria_minio_dev_change_me'
const developmentMqttBackendPassword = 'industria_backend_dev'
const developmentRedisUrl = 'redis://:industria_redis_dev@127.0.0.1:6379'

export const apiEnvironmentSchema = z
  .object({
    AI_PROVIDER: z.enum(['ollama', 'openrouter']).default('ollama'),
    AI_PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
    AI_TOOL_TIMEOUT_MS: z.coerce.number().int().min(250).max(30_000).default(5_000),
    API_HOST: z.string().trim().min(1).default('127.0.0.1'),
    API_PORT: portSchema.default(3001),
    AUDIT_HASH_SECRET: z.string().min(32).default(developmentAuditSecret),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100).default(5),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.string().url()).min(1)),
    DATABASE_URL: z
      .string()
      .url()
      .default('postgresql://industria:industria_postgres_dev@127.0.0.1:5432/industria'),
    JWT_ACCESS_AUDIENCE: z.string().trim().min(1).default('industria-web'),
    JWT_ACCESS_ISSUER: z.string().trim().min(1).default('industria-api'),
    JWT_ACCESS_SECRET: z.string().min(32).default(developmentJwtSecret),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(600),
    MQTT_BACKEND_PASSWORD: z.string().min(1).default(developmentMqttBackendPassword),
    MQTT_BACKEND_USERNAME: z.string().min(1).default('industria_backend_dev'),
    MQTT_CLIENT_ID: z.string().trim().min(1).max(128).default('industria-api-ingest-01'),
    MQTT_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
    MQTT_INGEST_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    MQTT_RECONNECT_PERIOD_MS: z.coerce.number().int().min(250).max(60_000).default(1_000),
    MQTT_URL: z.string().url().default('mqtt://127.0.0.1:1883'),
    NODE_ENV: nodeEnvironmentSchema,
    OLLAMA_BASE_URL: z.string().url().default('http://127.0.0.1:11434'),
    OLLAMA_MODEL: z.string().trim().min(1).max(200).optional(),
    OPENROUTER_API_KEY: z.string().trim().min(10).max(512).optional(),
    OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
    OPENROUTER_MODEL: z.string().trim().min(1).max(200).optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(300),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
    REFRESH_COOKIE_NAME: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/)
      .default('industria_refresh'),
    REFRESH_COOKIE_SECURE: booleanEnvironmentSchema,
    REFRESH_SESSION_ABSOLUTE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(86_400)
      .max(7_776_000)
      .default(2_592_000),
    REFRESH_SESSION_IDLE_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(3_600)
      .max(2_592_000)
      .default(1_209_600),
    REDIS_URL: z.string().url().default(developmentRedisUrl),
    S3_ACCESS_KEY: z.string().min(1).default('industria_minio_dev'),
    S3_BUCKET: z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/)
      .default('industria-documents'),
    S3_ENDPOINT: z.url().default('http://127.0.0.1:9000'),
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    S3_REGION: z.string().min(1).default('us-east-1'),
    S3_SECRET_KEY: z.string().min(8).default(developmentS3Secret),
    TELEMETRY_FUTURE_SKEW_SECONDS: z.coerce.number().int().min(0).max(86_400).default(300),
    TELEMETRY_LATEST_CACHE_TTL_SECONDS: z.coerce.number().int().min(10).max(86_400).default(120),
    TELEMETRY_MAX_PAST_AGE_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(31_536_000)
      .default(2_678_400),
  })
  .superRefine((environment, context) => {
    if (
      environment.REFRESH_SESSION_IDLE_TTL_SECONDS >=
      environment.REFRESH_SESSION_ABSOLUTE_TTL_SECONDS
    ) {
      context.addIssue({
        code: 'custom',
        message: 'must be shorter than REFRESH_SESSION_ABSOLUTE_TTL_SECONDS',
        path: ['REFRESH_SESSION_IDLE_TTL_SECONDS'],
      })
    }

    if (environment.NODE_ENV !== 'production') {
      return
    }

    if (environment.JWT_ACCESS_SECRET === developmentJwtSecret) {
      context.addIssue({
        code: 'custom',
        message: 'must be replaced in production',
        path: ['JWT_ACCESS_SECRET'],
      })
    }

    if (environment.AUDIT_HASH_SECRET === developmentAuditSecret) {
      context.addIssue({
        code: 'custom',
        message: 'must be replaced in production',
        path: ['AUDIT_HASH_SECRET'],
      })
    }

    if (environment.S3_SECRET_KEY === developmentS3Secret) {
      context.addIssue({
        code: 'custom',
        message: 'must be replaced in production',
        path: ['S3_SECRET_KEY'],
      })
    }

    if (environment.MQTT_BACKEND_PASSWORD === developmentMqttBackendPassword) {
      context.addIssue({
        code: 'custom',
        message: 'must be replaced in production',
        path: ['MQTT_BACKEND_PASSWORD'],
      })
    }

    if (!environment.MQTT_URL.startsWith('mqtts://')) {
      context.addIssue({
        code: 'custom',
        message: 'must use mqtts:// in production',
        path: ['MQTT_URL'],
      })
    }

    if (!environment.REFRESH_COOKIE_SECURE) {
      context.addIssue({
        code: 'custom',
        message: 'must be true in production',
        path: ['REFRESH_COOKIE_SECURE'],
      })
    }

    for (const origin of environment.CORS_ORIGINS) {
      if (!origin.startsWith('https://')) {
        context.addIssue({
          code: 'custom',
          message: 'must use HTTPS in production',
          path: ['CORS_ORIGINS'],
        })
        break
      }
    }
  })

const developmentMqttUsername = 'industria_simulator_dev'
const developmentMqttPassword = 'industria_simulator_dev'

export const simulatorEnvironmentSchema = z
  .object({
    MQTT_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
    MQTT_PASSWORD: z.string().min(1).default(developmentMqttPassword),
    MQTT_RECONNECT_PERIOD_MS: z.coerce.number().int().min(250).max(60_000).default(1_000),
    MQTT_URL: z.string().url().default('mqtt://127.0.0.1:1883'),
    MQTT_USERNAME: z.string().min(1).default(developmentMqttUsername),
    NODE_ENV: nodeEnvironmentSchema,
    SIMULATION_INTERVAL_MS: z.coerce.number().int().min(250).max(60_000).default(1_000),
    SIMULATION_SEED: z.string().trim().min(1).max(128).default('industria-demo-2026'),
    SIMULATION_SPEED: z.coerce.number().positive().max(1_000).default(1),
    SIMULATION_START_TIME: z.iso.datetime({ offset: true }).optional(),
    SIMULATOR_ID: z.string().trim().min(1).max(128).default('demo-simulator-01'),
    SIMULATOR_STATE_DIRECTORY: z.string().trim().min(1).default('.industria/simulator'),
  })
  .superRefine((environment, context) => {
    if (environment.NODE_ENV !== 'production') {
      return
    }

    if (!environment.MQTT_URL.startsWith('mqtts://')) {
      context.addIssue({
        code: 'custom',
        message: 'must use mqtts:// in production',
        path: ['MQTT_URL'],
      })
    }

    if (
      environment.MQTT_USERNAME === developmentMqttUsername ||
      environment.MQTT_PASSWORD === developmentMqttPassword
    ) {
      context.addIssue({
        code: 'custom',
        message: 'development MQTT credentials must be replaced in production',
        path: ['MQTT_USERNAME'],
      })
    }
  })

export const webEnvironmentSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: z.string().url().default('http://localhost:3001/api/v1'),
  NEXT_PUBLIC_REALTIME_URL: z.string().url().default('http://localhost:3001'),
  NODE_ENV: nodeEnvironmentSchema,
})

export type ApiEnvironment = z.output<typeof apiEnvironmentSchema>
export type SimulatorEnvironment = z.output<typeof simulatorEnvironmentSchema>
export type WebEnvironment = z.output<typeof webEnvironmentSchema>

export function parseEnvironment<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input)

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .join('; ')

    throw new Error(`Invalid environment configuration: ${details}`)
  }

  return result.data
}
