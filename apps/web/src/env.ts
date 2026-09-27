import { parseEnvironment, webEnvironmentSchema, type WebEnvironment } from '@industria/validation'

let cachedEnvironment: WebEnvironment | undefined

export function getWebEnvironment(): WebEnvironment {
  cachedEnvironment ??= parseEnvironment(webEnvironmentSchema, {
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL,
    NODE_ENV: process.env.NODE_ENV,
  })

  return cachedEnvironment
}
