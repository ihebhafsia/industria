import { Inject, Injectable } from '@nestjs/common'

import { DatabaseHealthService } from '../database/database-health.service'

import type { ServiceHealth } from '@industria/types'

@Injectable()
export class HealthService {
  constructor(@Inject(DatabaseHealthService) private readonly database: DatabaseHealthService) {}

  liveness(): ServiceHealth {
    return this.createHealth('ok')
  }

  async readiness(): Promise<ServiceHealth> {
    const database = await this.database.check()

    return {
      ...this.createHealth(database.status === 'up' ? 'ok' : 'degraded'),
      dependencies: { database },
    }
  }

  private createHealth(status: ServiceHealth['status']): ServiceHealth {
    return {
      service: 'api',
      status,
      timestamp: new Date().toISOString(),
      version: '0.1.0',
    }
  }
}
