import { Global, Module } from '@nestjs/common'

import { DatabaseHealthService } from './database-health.service'
import { PrismaService } from './prisma.service'

@Global()
@Module({
  exports: [DatabaseHealthService, PrismaService],
  providers: [DatabaseHealthService, PrismaService],
})
export class DatabaseModule {}
