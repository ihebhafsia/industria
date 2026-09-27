import { Inject, Injectable } from '@nestjs/common'
import { EnergyBucketType, TelemetryMeasurement } from '@prisma/client'

import { PrismaService } from '../../database/prisma.service'

import type { IntegratedEnergy, PowerPoint } from '../domain/energy-integration'

const aggregateSelect = {
  asset: { select: { code: true, id: true, name: true } },
  assetId: true,
  avgPowerKw: true,
  badSampleCount: true,
  bucketEnd: true,
  bucketStart: true,
  bucketType: true,
  calculatedAt: true,
  coverageRatio: true,
  coveredSeconds: true,
  energyKwh: true,
  expectedSeconds: true,
  gapCount: true,
  goodSampleCount: true,
  maxPowerKw: true,
  sampleCount: true,
  uncertainSampleCount: true,
  zone: { select: { id: true, name: true } },
  zoneId: true,
} as const

export interface EnergyAggregateWrite extends IntegratedEnergy {
  assetId: string
  bucketEnd: Date
  bucketStart: Date
  bucketType: EnergyBucketType
  organizationId: string
  siteId: string
  zoneId: string
}

@Injectable()
export class EnergyRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findSiteTimezone(organizationId: string, siteId: string) {
    return this.prisma.site.findFirst({
      select: { timezone: true },
      where: { id: siteId, organizationId },
    })
  }

  findPowerAssets(organizationId: string, siteId: string) {
    return this.prisma.asset.findMany({
      orderBy: [{ code: 'asc' }],
      select: {
        code: true,
        id: true,
        name: true,
        sensors: {
          orderBy: { id: 'asc' },
          select: { id: true },
          where: { active: true, measurement: TelemetryMeasurement.POWER },
        },
        zone: { select: { id: true, name: true } },
        zoneId: true,
      },
      where: {
        archivedAt: null,
        organizationId,
        sensors: { some: { active: true, measurement: TelemetryMeasurement.POWER } },
        siteId,
      },
    })
  }

  findPowerAssetsAcrossSites() {
    return this.prisma.asset.findMany({
      orderBy: [{ organizationId: 'asc' }, { siteId: 'asc' }, { id: 'asc' }],
      select: { id: true, organizationId: true, siteId: true },
      where: {
        archivedAt: null,
        sensors: { some: { active: true, measurement: TelemetryMeasurement.POWER } },
      },
    })
  }

  findPowerAsset(organizationId: string, siteId: string, assetId: string) {
    return this.prisma.asset.findFirst({
      select: {
        code: true,
        id: true,
        name: true,
        sensors: {
          orderBy: { id: 'asc' },
          select: { id: true },
          where: { active: true, measurement: TelemetryMeasurement.POWER },
        },
        zoneId: true,
      },
      where: {
        archivedAt: null,
        id: assetId,
        organizationId,
        sensors: { some: { active: true, measurement: TelemetryMeasurement.POWER } },
        siteId,
      },
    })
  }

  async listPowerSeries(
    organizationId: string,
    sensorId: string,
    from: Date,
    to: Date,
  ): Promise<PowerPoint[]> {
    const select = { numericValue: true, quality: true, sourceTimestamp: true } as const
    const [before, within, after] = await Promise.all([
      this.prisma.telemetryReading.findFirst({
        orderBy: [{ sourceTimestamp: 'desc' }, { receivedAt: 'desc' }],
        select,
        where: {
          measurement: TelemetryMeasurement.POWER,
          organizationId,
          sensorId,
          sourceTimestamp: { lt: from },
        },
      }),
      this.prisma.telemetryReading.findMany({
        orderBy: [{ sourceTimestamp: 'asc' }, { receivedAt: 'asc' }],
        select,
        where: {
          measurement: TelemetryMeasurement.POWER,
          organizationId,
          sensorId,
          sourceTimestamp: { gte: from, lt: to },
        },
      }),
      this.prisma.telemetryReading.findFirst({
        orderBy: [{ sourceTimestamp: 'asc' }, { receivedAt: 'asc' }],
        select,
        where: {
          measurement: TelemetryMeasurement.POWER,
          organizationId,
          sensorId,
          sourceTimestamp: { gte: to },
        },
      }),
    ])
    return [before, ...within, after]
      .filter((point): point is NonNullable<typeof point> => point !== null)
      .map((point) => ({
        at: point.sourceTimestamp,
        powerKw: point.numericValue,
        quality: point.quality,
      }))
  }

  async upsertAggregate(input: EnergyAggregateWrite) {
    const data = {
      assetId: input.assetId,
      avgPowerKw: input.avgPowerKw,
      badSampleCount: input.badSampleCount,
      bucketEnd: input.bucketEnd,
      calculatedAt: new Date(),
      coverageRatio: input.coverageRatio,
      coveredSeconds: input.coveredSeconds,
      energyKwh: input.energyKwh,
      expectedSeconds: input.expectedSeconds,
      gapCount: input.gapCount,
      goodSampleCount: input.goodSampleCount,
      maxPowerKw: input.maxPowerKw,
      organizationId: input.organizationId,
      sampleCount: input.sampleCount,
      siteId: input.siteId,
      uncertainSampleCount: input.uncertainSampleCount,
      zoneId: input.zoneId,
    }
    return this.prisma.$transaction(async (database) => {
      await database.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.organizationId}:${input.siteId}:${input.assetId}:${input.bucketType}:${input.bucketStart.toISOString()}`}, 0))`
      return database.energyAggregate.upsert({
        create: { ...data, bucketStart: input.bucketStart, bucketType: input.bucketType },
        update: data,
        where: {
          organizationId_siteId_assetId_bucketType_bucketStart: {
            assetId: input.assetId,
            bucketStart: input.bucketStart,
            bucketType: input.bucketType,
            organizationId: input.organizationId,
            siteId: input.siteId,
          },
        },
      })
    })
  }

  listAssetQuarterAggregates(
    organizationId: string,
    siteId: string,
    assetId: string,
    from: Date,
    to: Date,
  ) {
    return this.prisma.energyAggregate.findMany({
      orderBy: { bucketStart: 'asc' },
      where: {
        assetId,
        bucketStart: { gte: from, lt: to },
        bucketType: EnergyBucketType.QUARTER_HOUR,
        organizationId,
        siteId,
      },
    })
  }

  listAggregates(input: {
    assetId?: string | undefined
    bucketType: EnergyBucketType
    from: Date
    organizationId: string
    siteId: string
    to: Date
    zoneId?: string | undefined
  }) {
    return this.prisma.energyAggregate.findMany({
      orderBy: [{ bucketStart: 'asc' }, { assetId: 'asc' }],
      select: aggregateSelect,
      where: {
        ...(input.assetId ? { assetId: input.assetId } : {}),
        bucketStart: { gte: input.from, lt: input.to },
        bucketType: input.bucketType,
        organizationId: input.organizationId,
        siteId: input.siteId,
        ...(input.zoneId ? { zoneId: input.zoneId } : {}),
      },
    })
  }

  listCurrentPower(organizationId: string, siteId: string) {
    return this.prisma.sensor.findMany({
      orderBy: [{ asset: { code: 'asc' } }, { code: 'asc' }],
      select: {
        asset: {
          select: {
            code: true,
            id: true,
            name: true,
            zone: { select: { id: true, name: true } },
          },
        },
        assetId: true,
        latestValue: {
          select: {
            health: true,
            numericValue: true,
            quality: true,
            sourceTimestamp: true,
          },
        },
        staleAfterSeconds: true,
      },
      where: {
        active: true,
        asset: { archivedAt: null },
        measurement: TelemetryMeasurement.POWER,
        organizationId,
        siteId,
      },
    })
  }
}

export type EnergyAggregateRecord = Awaited<ReturnType<EnergyRepository['listAggregates']>>[number]
