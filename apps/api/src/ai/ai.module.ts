import { Module } from '@nestjs/common'

import { AlertsModule } from '../alerts/alerts.module'
import { AssetsModule } from '../assets/assets.module'
import { AuditModule } from '../audit/audit.module'
import { EnergyModule } from '../energy/energy.module'
import { IncidentsModule } from '../incidents/incidents.module'
import { InspectionsModule } from '../inspections/inspections.module'
import { MaintenanceModule } from '../maintenance/maintenance.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { SitesModule } from '../sites/sites.module'
import { TelemetryModule } from '../telemetry/telemetry.module'
import { ZonesModule } from '../zones/zones.module'

import { AiController } from './ai.controller'
import { AiRepository } from './database/ai.repository'
import { AiMetricsService } from './metrics/ai-metrics.service'
import { AiProviderRegistry } from './providers/ai-provider.registry'
import { OllamaAiProvider } from './providers/ollama-ai.provider'
import { OpenRouterAiProvider } from './providers/openrouter-ai.provider'
import { AiConversationService } from './services/ai-conversation.service'
import { AiOrchestratorService } from './services/ai-orchestrator.service'
import { AiResponseValidatorService } from './services/ai-response-validator.service'
import { AiToolRegistry } from './tools/ai-tool.registry'

@Module({
  controllers: [AiController],
  imports: [
    AlertsModule,
    AssetsModule,
    AuditModule,
    EnergyModule,
    IncidentsModule,
    InspectionsModule,
    MaintenanceModule,
    OrganizationsModule,
    SitesModule,
    TelemetryModule,
    ZonesModule,
  ],
  providers: [
    AiConversationService,
    AiMetricsService,
    AiOrchestratorService,
    AiProviderRegistry,
    AiRepository,
    AiResponseValidatorService,
    AiToolRegistry,
    OllamaAiProvider,
    OpenRouterAiProvider,
  ],
})
export class AiModule {}
