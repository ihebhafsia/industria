import { Module } from '@nestjs/common'

import { SitesService } from './application/sites.service'
import { SitesRepository } from './database/sites.repository'
import { SitesController } from './sites.controller'

@Module({
  controllers: [SitesController],
  exports: [SitesService],
  providers: [SitesRepository, SitesService],
})
export class SitesModule {}
