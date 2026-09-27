import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { AuditModule } from '../audit/audit.module'
import { MaintenanceModule } from '../maintenance/maintenance.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { RealtimeModule } from '../realtime/realtime.module'
import { SitesModule } from '../sites/sites.module'
import { TelemetryModule } from '../telemetry/telemetry.module'

import { IncidentOutboxPublisher } from './application/incident-outbox.publisher'
import { IncidentsService } from './application/incidents.service'
import { IncidentsRepository } from './database/incidents.repository'
import { IncidentsController } from './incidents.controller'

@Module({
  controllers: [IncidentsController],
  exports: [IncidentsService],
  imports: [
    AssetsModule,
    AuditModule,
    MaintenanceModule,
    OrganizationsModule,
    RealtimeModule,
    SitesModule,
    TelemetryModule,
  ],
  providers: [IncidentOutboxPublisher, IncidentsRepository, IncidentsService],
})
export class IncidentsModule {}
