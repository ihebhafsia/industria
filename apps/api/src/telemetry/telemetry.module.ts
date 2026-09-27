import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { RealtimeModule } from '../realtime/realtime.module'

import { TelemetryEventBus } from './application/telemetry-event-bus'
import { TelemetryFreshnessMonitor } from './application/telemetry-freshness.monitor'
import { TelemetryService } from './application/telemetry.service'
import { TelemetryRepository } from './database/telemetry.repository'
import { MqttIngestionAdapter } from './mqtt/mqtt-ingestion.adapter'
import { TelemetryController } from './telemetry.controller'

@Module({
  controllers: [TelemetryController],
  exports: [TelemetryEventBus, TelemetryService],
  imports: [AssetsModule, RealtimeModule],
  providers: [
    TelemetryRepository,
    TelemetryEventBus,
    TelemetryService,
    TelemetryFreshnessMonitor,
    MqttIngestionAdapter,
  ],
})
export class TelemetryModule {}
