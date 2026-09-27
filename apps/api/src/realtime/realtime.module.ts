import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { AuthModule } from '../auth/auth.module'
import { OrganizationsModule } from '../organizations/organizations.module'

import { RealtimeEventBus } from './realtime-event-bus.service'
import { TelemetryGateway } from './telemetry.gateway'

@Module({
  exports: [RealtimeEventBus],
  imports: [AssetsModule, AuthModule, OrganizationsModule],
  providers: [RealtimeEventBus, TelemetryGateway],
})
export class RealtimeModule {}
