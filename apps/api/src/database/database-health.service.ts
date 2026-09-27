import { Inject, Injectable } from '@nestjs/common'

import { PrismaService } from './prisma.service'

import type { DependencyHealth } from '@industria/types'

@Injectable()
export class DatabaseHealthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async check(): Promise<DependencyHealth> {
    const startedAt = performance.now()

    try {
      await this.prisma.$queryRaw`SELECT 1`

      return { latencyMs: Math.round(performance.now() - startedAt), status: 'up' }
    } catch {
      return { latencyMs: Math.round(performance.now() - startedAt), status: 'down' }
    }
  }
}
