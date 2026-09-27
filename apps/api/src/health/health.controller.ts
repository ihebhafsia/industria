import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common'

import { Public } from '../auth/public.decorator'

import { HealthService } from './health.service'

import type { ServiceHealth } from '@industria/types'

@Public()
@Controller('health')
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get()
  async readiness(): Promise<ServiceHealth> {
    const health = await this.health.readiness()

    if (health.status !== 'ok') {
      throw new ServiceUnavailableException(health)
    }

    return health
  }

  @Get('live')
  liveness(): ServiceHealth {
    return this.health.liveness()
  }
}
