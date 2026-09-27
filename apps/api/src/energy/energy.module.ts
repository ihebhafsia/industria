import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { SitesModule } from '../sites/sites.module'
import { TelemetryModule } from '../telemetry/telemetry.module'
import { ZonesModule } from '../zones/zones.module'

import { EnergyAggregationService } from './application/energy-aggregation.service'
import { EnergyAggregationWorker } from './application/energy-aggregation.worker'
import { EnergyService } from './application/energy.service'
import { EnergyRepository } from './database/energy.repository'
import { EnergyController } from './energy.controller'

@Module({
  controllers: [EnergyController],
  exports: [EnergyService],
  imports: [AssetsModule, SitesModule, TelemetryModule, ZonesModule],
  providers: [EnergyRepository, EnergyAggregationService, EnergyAggregationWorker, EnergyService],
})
export class EnergyModule {}
