import { describe, expect, it, vi } from 'vitest'

import { HealthService } from './health.service'

import type { DatabaseHealthService } from '../database/database-health.service'

describe('HealthService', () => {
  it('reports database readiness without exposing connection details', async () => {
    const database = {
      check: vi.fn().mockResolvedValue({ latencyMs: 2, status: 'up' }),
    } as unknown as DatabaseHealthService
    const service = new HealthService(database)

    await expect(service.readiness()).resolves.toMatchObject({
      dependencies: { database: { status: 'up' } },
      service: 'api',
      status: 'ok',
    })
  })

  it('reports a degraded readiness state when PostgreSQL is unavailable', async () => {
    const database = {
      check: vi.fn().mockResolvedValue({ latencyMs: 2, status: 'down' }),
    } as unknown as DatabaseHealthService
    const service = new HealthService(database)

    await expect(service.readiness()).resolves.toMatchObject({ status: 'degraded' })
  })
})
