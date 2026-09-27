import { Module } from '@nestjs/common'

import { SitesModule } from '../sites/sites.module'

import { ZonesService } from './application/zones.service'
import { ZonesRepository } from './database/zones.repository'
import { ZonesController } from './zones.controller'

@Module({
  controllers: [ZonesController],
  exports: [ZonesService],
  imports: [SitesModule],
  providers: [ZonesRepository, ZonesService],
})
export class ZonesModule {}
