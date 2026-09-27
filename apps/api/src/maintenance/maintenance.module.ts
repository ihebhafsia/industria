import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { AuditModule } from '../audit/audit.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { SitesModule } from '../sites/sites.module'

import { MaintenanceService } from './application/maintenance.service'
import { MaintenanceRepository } from './database/maintenance.repository'
import { MaintenanceController } from './maintenance.controller'

@Module({
  controllers: [MaintenanceController],
  exports: [MaintenanceService],
  imports: [AssetsModule, AuditModule, OrganizationsModule, SitesModule],
  providers: [MaintenanceRepository, MaintenanceService],
})
export class MaintenanceModule {}
