import { Inject, Injectable } from '@nestjs/common'

import { SensorsRepository } from '../database/sensors.repository'

import type { TelemetryTopicIdentity } from '@industria/types'

@Injectable()
export class SensorRegistryService {
  constructor(@Inject(SensorsRepository) private readonly sensors: SensorsRepository) {}

  resolveMqttIdentity(identity: TelemetryTopicIdentity) {
    return this.sensors.resolveMqttIdentity(identity)
  }

  listActiveForAsset(organizationId: string, siteId: string, assetId: string) {
    return this.sensors.listActiveForAsset(organizationId, siteId, assetId)
  }

  listActiveForSite(organizationId: string, siteId: string) {
    return this.sensors.listActiveForSite(organizationId, siteId)
  }

  listAllActive() {
    return this.sensors.listAllActive()
  }
}
