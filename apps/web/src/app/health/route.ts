import type { ServiceHealth } from '@industria/types'

export const dynamic = 'force-dynamic'

export function GET(): Response {
  const health: ServiceHealth = {
    service: 'web',
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '0.1.0',
  }

  return Response.json(health, {
    headers: { 'Cache-Control': 'no-store' },
    status: 200,
  })
}
