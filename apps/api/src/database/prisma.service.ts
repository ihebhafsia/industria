import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaClient } from '@prisma/client'

import type { ApiEnvironment } from '@industria/validation'

@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    const datasourceUrl = config.getOrThrow('DATABASE_URL', { infer: true })

    super({ datasourceUrl })
  }

  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect()
  }
}
