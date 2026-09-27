import { Module } from '@nestjs/common'

import { AuditModule } from '../audit/audit.module'
import { SitesModule } from '../sites/sites.module'
import { ZonesModule } from '../zones/zones.module'

import { AssetsService } from './application/assets.service'
import { SensorRegistryService } from './application/sensor-registry.service'
import { AssetsController } from './assets.controller'
import { AssetsRepository } from './database/assets.repository'
import { SensorsRepository } from './database/sensors.repository'

@Module({
  controllers: [AssetsController],
  exports: [AssetsService, SensorRegistryService],
  imports: [AuditModule, SitesModule, ZonesModule],
  providers: [AssetsRepository, AssetsService, SensorsRepository, SensorRegistryService],
})
export class AssetsModule {}
