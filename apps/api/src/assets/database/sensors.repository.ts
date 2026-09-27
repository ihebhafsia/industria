import { Inject, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { PrismaService } from '../../database/prisma.service'

import type { TelemetryTopicIdentity } from '@industria/types'

export const registeredSensorSelect = {
  acceptedSourceId: true,
  acceptedSourceKind: true,
  active: true,
  assetId: true,
  canonicalUnit: true,
  code: true,
  expectedIntervalSeconds: true,
  faultMaximum: true,
  faultMinimum: true,
  id: true,
  measurement: true,
  mqttKey: true,
  name: true,
  organizationId: true,
  siteId: true,
  staleAfterSeconds: true,
  type: true,
  warningMaximum: true,
  warningMinimum: true,
} satisfies Prisma.SensorSelect

export type RegisteredSensor = Prisma.SensorGetPayload<{ select: typeof registeredSensorSelect }>

@Injectable()
export class SensorsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  resolveMqttIdentity(identity: TelemetryTopicIdentity): Promise<RegisteredSensor | null> {
    return this.prisma.sensor.findFirst({
      select: registeredSensorSelect,
      where: {
        active: true,
        asset: { mqttKey: identity.assetKey },
        mqttKey: identity.sensorKey,
        organization: { mqttKey: identity.organizationKey },
        site: { mqttKey: identity.siteKey },
      },
    })
  }

  listActiveForAsset(
    organizationId: string,
    siteId: string,
    assetId: string,
  ): Promise<RegisteredSensor[]> {
    return this.prisma.sensor.findMany({
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
      select: registeredSensorSelect,
      where: { active: true, assetId, organizationId, siteId },
    })
  }

  listActiveForSite(organizationId: string, siteId: string): Promise<RegisteredSensor[]> {
    return this.prisma.sensor.findMany({
      orderBy: [{ assetId: 'asc' }, { code: 'asc' }, { id: 'asc' }],
      select: registeredSensorSelect,
      where: { active: true, organizationId, siteId },
    })
  }

  listAllActive(): Promise<RegisteredSensor[]> {
    return this.prisma.sensor.findMany({
      orderBy: [{ organizationId: 'asc' }, { siteId: 'asc' }, { assetId: 'asc' }, { id: 'asc' }],
      select: registeredSensorSelect,
      where: { active: true },
    })
  }
}
