import { Inject, Injectable } from '@nestjs/common'
import { EnergyBucketType } from '@prisma/client'

import { EnergyRepository } from '../database/energy.repository'
import { energyBucketBounds } from '../domain/energy-buckets'
import { integratePower, mergeEnergyQuality } from '../domain/energy-integration'

import type { AcceptedTelemetryEvent } from '../../telemetry/application/telemetry-event-bus'

const parentBuckets = [EnergyBucketType.HOUR, EnergyBucketType.DAY, EnergyBucketType.MONTH] as const

@Injectable()
export class EnergyAggregationService {
  constructor(@Inject(EnergyRepository) private readonly energy: EnergyRepository) {}

  async refreshAcceptedReading(event: AcceptedTelemetryEvent): Promise<void> {
    if (event.measurement !== 'power') return
    await this.refreshAssetQuarter(
      event.organizationId,
      event.siteId,
      event.assetId,
      new Date(event.sourceTimestamp),
    )
  }

  async reconcileRecent(now = new Date()): Promise<void> {
    const scopes = await this.energy.findPowerAssetsAcrossSites()
    await Promise.all(
      scopes.flatMap((scope) => [
        this.refreshAssetQuarter(scope.organizationId, scope.siteId, scope.id, now),
        this.refreshAssetQuarter(
          scope.organizationId,
          scope.siteId,
          scope.id,
          new Date(now.getTime() - 15 * 60_000),
        ),
      ]),
    )
  }

  async refreshAssetQuarter(
    organizationId: string,
    siteId: string,
    assetId: string,
    at: Date,
  ): Promise<void> {
    const [asset, site] = await Promise.all([
      this.energy.findPowerAsset(organizationId, siteId, assetId),
      this.energy.findSiteTimezone(organizationId, siteId),
    ])
    if (!asset || !site || asset.sensors.length === 0) return
    const bounds = energyBucketBounds(at, 'QUARTER_HOUR', site.timezone)
    const sensorIntegrals = await Promise.all(
      asset.sensors.map(async (sensor) =>
        integratePower(
          await this.energy.listPowerSeries(organizationId, sensor.id, bounds.start, bounds.end),
          bounds.start,
          bounds.end,
        ),
      ),
    )
    const totals = sensorIntegrals.reduce(
      (current, value) => ({
        badSampleCount: current.badSampleCount + value.badSampleCount,
        coveredSeconds: current.coveredSeconds + value.coveredSeconds,
        energyKwh: current.energyKwh + value.energyKwh,
        expectedSeconds: current.expectedSeconds + value.expectedSeconds,
        gapCount: current.gapCount + value.gapCount,
        goodSampleCount: current.goodSampleCount + value.goodSampleCount,
        maxPowerKw: current.maxPowerKw + value.maxPowerKw,
        sampleCount: current.sampleCount + value.sampleCount,
        uncertainSampleCount: current.uncertainSampleCount + value.uncertainSampleCount,
      }),
      {
        badSampleCount: 0,
        coveredSeconds: 0,
        energyKwh: 0,
        expectedSeconds: 0,
        gapCount: 0,
        goodSampleCount: 0,
        maxPowerKw: 0,
        sampleCount: 0,
        uncertainSampleCount: 0,
      },
    )
    const quality = mergeEnergyQuality(sensorIntegrals)
    const averageCoverageSeconds = totals.coveredSeconds / asset.sensors.length
    await this.energy.upsertAggregate({
      ...quality,
      ...totals,
      assetId,
      avgPowerKw:
        averageCoverageSeconds > 0 ? totals.energyKwh / (averageCoverageSeconds / 3_600) : 0,
      bucketEnd: bounds.end,
      bucketStart: bounds.start,
      bucketType: EnergyBucketType.QUARTER_HOUR,
      organizationId,
      siteId,
      status: quality.status,
      zoneId: asset.zoneId,
    })
    await Promise.all(
      parentBuckets.map((bucketType) =>
        this.rollUpParent({
          assetId,
          bucketType,
          organizationId,
          sensorCount: asset.sensors.length,
          siteId,
          timezone: site.timezone,
          triggerAt: at,
          zoneId: asset.zoneId,
        }),
      ),
    )
  }

  private async rollUpParent(input: {
    assetId: string
    bucketType: (typeof parentBuckets)[number]
    organizationId: string
    sensorCount: number
    siteId: string
    timezone: string
    triggerAt: Date
    zoneId: string
  }): Promise<void> {
    const bounds = energyBucketBounds(input.triggerAt, input.bucketType, input.timezone)
    const quarters = await this.energy.listAssetQuarterAggregates(
      input.organizationId,
      input.siteId,
      input.assetId,
      bounds.start,
      bounds.end,
    )
    const expectedSeconds =
      Math.round((bounds.end.getTime() - bounds.start.getTime()) / 1_000) * input.sensorCount
    const totals = quarters.reduce(
      (current, row) => ({
        badSampleCount: current.badSampleCount + row.badSampleCount,
        coveredSeconds: current.coveredSeconds + row.coveredSeconds,
        energyKwh: current.energyKwh + Number(row.energyKwh),
        gapCount: current.gapCount + row.gapCount,
        goodSampleCount: current.goodSampleCount + row.goodSampleCount,
        maxPowerKw: Math.max(current.maxPowerKw, Number(row.maxPowerKw)),
        sampleCount: current.sampleCount + row.sampleCount,
        uncertainSampleCount: current.uncertainSampleCount + row.uncertainSampleCount,
      }),
      {
        badSampleCount: 0,
        coveredSeconds: 0,
        energyKwh: 0,
        gapCount: 0,
        goodSampleCount: 0,
        maxPowerKw: 0,
        sampleCount: 0,
        uncertainSampleCount: 0,
      },
    )
    const quality = mergeEnergyQuality([
      {
        badSampleCount: totals.badSampleCount,
        coveredSeconds: totals.coveredSeconds,
        expectedSeconds,
        gapCount: totals.gapCount,
        sampleCount: totals.sampleCount,
        uncertainSampleCount: totals.uncertainSampleCount,
      },
    ])
    const averageCoverageSeconds = totals.coveredSeconds / input.sensorCount
    await this.energy.upsertAggregate({
      ...quality,
      ...totals,
      assetId: input.assetId,
      avgPowerKw:
        averageCoverageSeconds > 0 ? totals.energyKwh / (averageCoverageSeconds / 3_600) : 0,
      bucketEnd: bounds.end,
      bucketStart: bounds.start,
      bucketType: input.bucketType,
      expectedSeconds,
      organizationId: input.organizationId,
      siteId: input.siteId,
      status: quality.status,
      zoneId: input.zoneId,
    })
  }
}
