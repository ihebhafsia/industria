import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { AuditModule } from '../audit/audit.module'
import { RealtimeModule } from '../realtime/realtime.module'
import { SitesModule } from '../sites/sites.module'
import { TelemetryModule } from '../telemetry/telemetry.module'
import { ZonesModule } from '../zones/zones.module'

import { AlertRulesController, AlertsController } from './alerts.controller'
import { AlertOutboxPublisher } from './application/alert-outbox.publisher'
import { AlertsService } from './application/alerts.service'
import { RuleStateStore } from './application/rule-state.store'
import { AlertsRepository } from './database/alerts.repository'

@Module({
  controllers: [AlertRulesController, AlertsController],
  exports: [AlertsService],
  imports: [AssetsModule, AuditModule, RealtimeModule, SitesModule, TelemetryModule, ZonesModule],
  providers: [AlertsRepository, AlertsService, AlertOutboxPublisher, RuleStateStore],
})
export class AlertsModule {}
