import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { EnergyBucketType } from '@prisma/client'

import { AssetsService } from '../../assets/application/assets.service'
import { SitesService } from '../../sites/application/sites.service'
import { ZonesService } from '../../zones/application/zones.service'
import { EnergyRepository, type EnergyAggregateRecord } from '../database/energy.repository'
import {
  energyBucketBounds,
  intervalToBucket,
  previousComparableDays,
} from '../domain/energy-buckets'
import { mergeEnergyQuality } from '../domain/energy-integration'

import type { TenantContext } from '../../authorization/tenant-context'
import type {
  EnergyBaselineQuery,
  EnergyCurrentDemandQuery,
  EnergyRangeQuery,
  EnergyRankedQuery,
  EnergyTwinQuery,
} from '../dto/energy-query'
import type {
  EnergyBaselineComparison,
  EnergyCurrentAssetDemand,
  EnergyCurrentDemand,
  EnergyDataQuality,
  EnergyDimensionSummary,
  EnergyInterval,
  EnergyPeakPeriod,
  EnergySummary,
  EnergyTimelinePoint,
  EnergyTwinSummary,
} from '@industria/types'

interface ResolvedRange {
  assetId: string | undefined
  from: Date
  interval: EnergyInterval
  to: Date
  zoneId: string | undefined
}

function number(value: { toString(): string } | number): number {
  return typeof value === 'number' ? value : Number(value.toString())
}

function qualityFromRows(rows: readonly EnergyAggregateRecord[]): EnergyDataQuality {
  return mergeEnergyQuality(
    rows.map((row) => ({
      badSampleCount: row.badSampleCount,
      coveredSeconds: row.coveredSeconds,
      expectedSeconds: row.expectedSeconds,
      gapCount: row.gapCount,
      sampleCount: row.sampleCount,
      uncertainSampleCount: row.uncertainSampleCount,
    })),
  )
}

function percentage(value: number, total: number): number {
  return total > 0 ? (value / total) * 100 : 0
}

function groupBy<T, K>(values: readonly T[], keyFor: (value: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const value of values) {
    const key = keyFor(value)
    groups.set(key, [...(groups.get(key) ?? []), value])
  }
  return groups
}

function averageDemand(rows: readonly EnergyAggregateRecord[]): number {
  const buckets = groupBy(rows, (row) => row.bucketStart.toISOString())
  let weightedDemand = 0
  let elapsedSeconds = 0
  for (const bucketRows of buckets.values()) {
    const first = bucketRows[0]
    if (!first) continue
    const bucketSeconds = Math.max(
      0,
      (first.bucketEnd.getTime() - first.bucketStart.getTime()) / 1_000,
    )
    weightedDemand +=
      bucketRows.reduce((total, row) => total + number(row.avgPowerKw), 0) * bucketSeconds
    elapsedSeconds += bucketSeconds
  }
  return elapsedSeconds > 0 ? weightedDemand / elapsedSeconds : 0
}

function peakDemand(rows: readonly EnergyAggregateRecord[]): number {
  const buckets = groupBy(rows, (row) => row.bucketStart.toISOString())
  return Math.max(
    0,
    ...[...buckets.values()].map((bucketRows) =>
      bucketRows.reduce((total, row) => total + number(row.maxPowerKw), 0),
    ),
  )
}

@Injectable()
export class EnergyService {
  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(EnergyRepository) private readonly energy: EnergyRepository,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(ZonesService) private readonly zones: ZonesService,
  ) {}

  async currentDemand(
    organizationId: string,
    siteId: string,
    query: EnergyCurrentDemandQuery,
    context: TenantContext,
    now = new Date(),
  ): Promise<EnergyCurrentDemand> {
    await this.validateScope(organizationId, siteId, query, context)
    const sensors = await this.energy.listCurrentPower(organizationId, siteId)
    const selected = sensors.filter(
      ({ asset }) =>
        (!query.assetId || asset.id === query.assetId) &&
        (!query.zoneId || asset.zone.id === query.zoneId),
    )
    const byAsset = new Map<string, EnergyCurrentAssetDemand>()
    let excludedBadSensorCount = 0
    let excludedStaleSensorCount = 0
    for (const sensor of selected) {
      const latest = sensor.latestValue
      const stale =
        !latest ||
        now.getTime() - latest.sourceTimestamp.getTime() > sensor.staleAfterSeconds * 1_000
      const bad = latest?.quality === 'BAD' || latest?.health === 'BAD'
      if (stale) excludedStaleSensorCount += 1
      else if (bad) excludedBadSensorCount += 1
      const existing = byAsset.get(sensor.asset.id)
      const usableValue =
        !stale && !bad && latest?.numericValue !== null && latest?.numericValue !== undefined
          ? latest.numericValue
          : null
      const currentPowerKw =
        usableValue !== null
          ? (existing?.currentPowerKw ?? 0) + usableValue
          : (existing?.currentPowerKw ?? null)
      const quality: EnergyCurrentAssetDemand['quality'] = stale
        ? latest
          ? 'STALE'
          : 'NO_DATA'
        : bad
          ? 'BAD'
          : latest?.quality === 'UNCERTAIN'
            ? 'UNCERTAIN'
            : 'GOOD'
      byAsset.set(sensor.asset.id, {
        assetCode: sensor.asset.code,
        assetId: sensor.asset.id,
        assetName: sensor.asset.name,
        currentPowerKw,
        latestAt:
          latest && (!existing?.latestAt || latest.sourceTimestamp > new Date(existing.latestAt))
            ? latest.sourceTimestamp.toISOString()
            : (existing?.latestAt ?? null),
        quality:
          existing?.quality === 'BAD' || existing?.quality === 'STALE' ? existing.quality : quality,
        zoneId: sensor.asset.zone.id,
        zoneName: sensor.asset.zone.name,
      })
    }
    const assets = [...byAsset.values()]
    const currentDemandKw = assets.reduce((total, asset) => total + (asset.currentPowerKw ?? 0), 0)
    const zones = [...new Set(assets.map(({ zoneId }) => zoneId))].map((zoneId) => {
      const members = assets.filter((asset) => asset.zoneId === zoneId)
      return {
        currentPowerKw: members.reduce((total, asset) => total + (asset.currentPowerKw ?? 0), 0),
        measuredAssetCount: members.filter(({ currentPowerKw }) => currentPowerKw !== null).length,
        staleAssetCount: members.filter(({ currentPowerKw }) => currentPowerKw === null).length,
        zoneId,
        zoneName: members[0]?.zoneName ?? 'Unknown zone',
      }
    })
    return {
      assets,
      calculatedAt: now.toISOString(),
      currentDemandKw,
      excludedBadSensorCount,
      excludedStaleSensorCount,
      quality:
        assets.length === 0 || assets.every(({ currentPowerKw }) => currentPowerKw === null)
          ? 'INSUFFICIENT'
          : excludedBadSensorCount + excludedStaleSensorCount > 0 ||
              assets.some(({ quality }) => quality === 'UNCERTAIN')
            ? 'PARTIAL'
            : 'GOOD',
      siteId,
      zones,
    }
  }

  async timeline(
    organizationId: string,
    siteId: string,
    query: EnergyRangeQuery,
    context: TenantContext,
  ): Promise<{ data: EnergyTimelinePoint[]; interval: EnergyInterval; timezone: string }> {
    const { range, timezone } = await this.resolveRange(organizationId, siteId, query, context)
    const rows = await this.energy.listAggregates({
      assetId: range.assetId,
      bucketType: intervalToBucket(range.interval) as EnergyBucketType,
      from: range.from,
      organizationId,
      siteId,
      to: range.to,
      zoneId: range.zoneId,
    })
    const buckets = groupBy(rows, (row) => row.bucketStart.toISOString())
    return {
      data: [...buckets.values()].map((bucketRows) => ({
        avgPowerKw: bucketRows.reduce((total, row) => total + number(row.avgPowerKw), 0),
        bucketEnd: bucketRows[0]?.bucketEnd.toISOString() ?? range.to.toISOString(),
        bucketStart: bucketRows[0]?.bucketStart.toISOString() ?? range.from.toISOString(),
        energyKwh: bucketRows.reduce((total, row) => total + number(row.energyKwh), 0),
        maxPowerKw: bucketRows.reduce((total, row) => total + number(row.maxPowerKw), 0),
        quality: qualityFromRows(bucketRows),
      })),
      interval: range.interval,
      timezone,
    }
  }

  async byZone(
    organizationId: string,
    siteId: string,
    query: EnergyRangeQuery,
    context: TenantContext,
  ): Promise<{ data: EnergyDimensionSummary[]; timezone: string }> {
    const { range, timezone } = await this.resolveRange(organizationId, siteId, query, context)
    const rows = await this.rowsForRange(organizationId, siteId, range)
    const totalEnergy = rows.reduce((total, row) => total + number(row.energyKwh), 0)
    const groups = groupBy(rows, (row) => row.zoneId)
    return {
      data: [...groups.entries()].map(([zoneId, values]) => {
        const energyKwh = values.reduce((total, row) => total + number(row.energyKwh), 0)
        return {
          avgPowerKw: averageDemand(values),
          energyKwh,
          maxPowerKw: peakDemand(values),
          percentage: percentage(energyKwh, totalEnergy),
          quality: qualityFromRows(values),
          zoneId,
          zoneName: values[0]?.zone.name ?? 'Unknown zone',
        }
      }),
      timezone,
    }
  }

  async byAsset(
    organizationId: string,
    siteId: string,
    query: EnergyRangeQuery,
    context: TenantContext,
  ): Promise<{ data: EnergyDimensionSummary[]; timezone: string }> {
    const { range, timezone } = await this.resolveRange(organizationId, siteId, query, context)
    const [rows, demand] = await Promise.all([
      this.rowsForRange(organizationId, siteId, range),
      this.currentDemand(
        organizationId,
        siteId,
        { assetId: range.assetId, zoneId: range.zoneId },
        context,
      ),
    ])
    return {
      data: this.assetDimensions(rows, demand.assets),
      timezone,
    }
  }

  async topConsumers(
    organizationId: string,
    siteId: string,
    query: EnergyRankedQuery,
    context: TenantContext,
  ) {
    const result = await this.byAsset(organizationId, siteId, query, context)
    return {
      ...result,
      data: result.data.sort((a, b) => b.energyKwh - a.energyKwh).slice(0, query.limit),
    }
  }

  async peaks(
    organizationId: string,
    siteId: string,
    query: EnergyRankedQuery,
    context: TenantContext,
  ): Promise<{ data: EnergyPeakPeriod[]; timezone: string }> {
    const { range, timezone } = await this.resolveRange(organizationId, siteId, query, context)
    const rows = await this.energy.listAggregates({
      assetId: range.assetId,
      bucketType: EnergyBucketType.QUARTER_HOUR,
      from: range.from,
      organizationId,
      siteId,
      to: range.to,
      zoneId: range.zoneId,
    })
    const buckets = groupBy(rows, (row) => row.bucketStart.toISOString())
    const data = [...buckets.values()]
      .map((values) => ({
        demandKw: values.reduce((total, row) => total + number(row.avgPowerKw), 0),
        endedAt: values[0]?.bucketEnd.toISOString() ?? range.to.toISOString(),
        startedAt: values[0]?.bucketStart.toISOString() ?? range.from.toISOString(),
      }))
      .sort((left, right) => right.demandKw - left.demandKw)
      .slice(0, query.limit)
    return { data, timezone }
  }

  async baseline(
    organizationId: string,
    siteId: string,
    query: EnergyBaselineQuery,
    context: TenantContext,
  ): Promise<EnergyBaselineComparison> {
    const site = await this.validateScope(organizationId, siteId, query, context)
    return this.baselineForScope(
      organizationId,
      siteId,
      site.timezone,
      query.date ?? new Date(),
      query,
    )
  }

  async summary(
    organizationId: string,
    siteId: string,
    query: EnergyCurrentDemandQuery,
    context: TenantContext,
  ): Promise<EnergySummary> {
    const site = await this.validateScope(organizationId, siteId, query, context)
    const now = new Date()
    const today = energyBucketBounds(now, 'DAY', site.timezone)
    const month = energyBucketBounds(now, 'MONTH', site.timezone)
    const [currentDemand, todayRows, monthRows, quarterRows, baseline] = await Promise.all([
      this.currentDemand(organizationId, siteId, query, context, now),
      this.energy.listAggregates({
        ...query,
        bucketType: EnergyBucketType.DAY,
        from: today.start,
        organizationId,
        siteId,
        to: today.end,
      }),
      this.energy.listAggregates({
        ...query,
        bucketType: EnergyBucketType.MONTH,
        from: month.start,
        organizationId,
        siteId,
        to: month.end,
      }),
      this.energy.listAggregates({
        ...query,
        bucketType: EnergyBucketType.QUARTER_HOUR,
        from: today.start,
        organizationId,
        siteId,
        to: today.end,
      }),
      this.baselineForScope(organizationId, siteId, site.timezone, now, query),
    ])
    const consumers = this.assetDimensions(todayRows, currentDemand.assets).sort(
      (left, right) => right.energyKwh - left.energyKwh,
    )
    const quarterBuckets = groupBy(quarterRows, (row) => row.bucketStart.toISOString())
    return {
      baseline,
      currentDemand,
      energyThisMonthKwh: monthRows.reduce((total, row) => total + number(row.energyKwh), 0),
      energyTodayKwh: todayRows.reduce((total, row) => total + number(row.energyKwh), 0),
      generatedAt: now.toISOString(),
      peakDemandTodayKw: Math.max(
        0,
        ...[...quarterBuckets.values()].map((rows) =>
          rows.reduce((total, row) => total + number(row.avgPowerKw), 0),
        ),
      ),
      quality: qualityFromRows(todayRows),
      siteId,
      timezone: site.timezone,
      topConsumerToday: consumers[0] ?? null,
    }
  }

  async twinSummary(
    organizationId: string,
    siteId: string,
    query: EnergyTwinQuery,
    context: TenantContext,
  ): Promise<EnergyTwinSummary> {
    const site = await this.validateScope(organizationId, siteId, {}, context)
    const now = new Date()
    const today = energyBucketBounds(now, 'DAY', site.timezone)
    const month = energyBucketBounds(now, 'MONTH', site.timezone)
    const [demand, dayRows, monthRows, quarterRows, comparisonRows] = await Promise.all([
      this.currentDemand(organizationId, siteId, {}, context, now),
      this.energy.listAggregates({
        bucketType: EnergyBucketType.DAY,
        from: today.start,
        organizationId,
        siteId,
        to: today.end,
      }),
      this.energy.listAggregates({
        bucketType: EnergyBucketType.MONTH,
        from: month.start,
        organizationId,
        siteId,
        to: month.end,
      }),
      this.energy.listAggregates({
        bucketType: EnergyBucketType.QUARTER_HOUR,
        from: today.start,
        organizationId,
        siteId,
        to: today.end,
      }),
      this.comparableDayRows(organizationId, siteId, site.timezone, now, {}),
    ])
    const dayByAsset = groupBy(dayRows, (row) => row.assetId)
    const monthByAsset = groupBy(monthRows, (row) => row.assetId)
    const quarterByAsset = groupBy(quarterRows, (row) => row.assetId)
    const comparisonByAsset = groupBy(comparisonRows, (row) => row.assetId)
    const values = demand.assets.map((asset) => {
      const assetDay = dayByAsset.get(asset.assetId) ?? []
      const assetMonth = monthByAsset.get(asset.assetId) ?? []
      const actual = assetDay.reduce((total, row) => total + number(row.energyKwh), 0)
      const comparisons = comparisonByAsset.get(asset.assetId) ?? []
      const comparisonDays = groupBy(comparisons, (row) => row.bucketStart.toISOString())
      const baselineValues = [...comparisonDays.values()].map((rows) =>
        rows.reduce((total, row) => total + number(row.energyKwh), 0),
      )
      const baseline =
        baselineValues.length > 0
          ? baselineValues.reduce((total, value) => total + value, 0) / baselineValues.length
          : null
      const energyMonthKwh = assetMonth.reduce((total, row) => total + number(row.energyKwh), 0)
      const value =
        query.metric === 'CURRENT_POWER'
          ? asset.currentPowerKw
          : query.metric === 'ENERGY_TODAY'
            ? actual
            : energyMonthKwh
      return {
        ...asset,
        baselineDifferencePercent:
          baseline && baseline > 0 ? ((actual - baseline) / baseline) * 100 : null,
        energyMonthKwh,
        energyTodayKwh: actual,
        intensity: 0,
        metric: query.metric,
        peakDemandTodayKw: Math.max(
          0,
          ...(quarterByAsset.get(asset.assetId) ?? []).map((row) => number(row.maxPowerKw)),
        ),
        qualityCoverageRatio: qualityFromRows(assetDay).coverageRatio,
        value,
        valueUnit: query.metric === 'CURRENT_POWER' ? ('kW' as const) : ('kWh' as const),
      }
    })
    const maximumValue = Math.max(0, ...values.map(({ value }) => value ?? 0))
    return {
      assets: values.map((asset) => ({
        ...asset,
        intensity: maximumValue > 0 && asset.value !== null ? asset.value / maximumValue : 0,
      })),
      generatedAt: now.toISOString(),
      maximumValue,
      metric: query.metric,
      siteId,
    }
  }

  private async resolveRange(
    organizationId: string,
    siteId: string,
    query: EnergyRangeQuery | EnergyRankedQuery,
    context: TenantContext,
  ): Promise<{ range: ResolvedRange; timezone: string }> {
    const site = await this.validateScope(organizationId, siteId, query, context)
    const now = new Date()
    const today = energyBucketBounds(now, 'DAY', site.timezone)
    const to = query.dateTo ?? now
    const from =
      query.dateFrom ?? (query.dateTo ? new Date(to.getTime() - 86_400_000) : today.start)
    if (from >= to || to.getTime() - from.getTime() > 366 * 86_400_000) {
      throw new BadRequestException({
        code: 'ENERGY_RANGE_INVALID',
        message: 'Energy ranges must be ordered and no longer than 366 days.',
      })
    }
    const intervalMs =
      query.interval === '15m'
        ? 15 * 60_000
        : query.interval === 'hour'
          ? 3_600_000
          : query.interval === 'day'
            ? 86_400_000
            : 28 * 86_400_000
    if ((to.getTime() - from.getTime()) / intervalMs > 2_000) {
      throw new BadRequestException({
        code: 'ENERGY_BUCKET_LIMIT_EXCEEDED',
        message: 'The requested interval would return too many energy buckets.',
      })
    }
    return {
      range: {
        assetId: query.assetId,
        from,
        interval: query.interval,
        to,
        zoneId: query.zoneId,
      },
      timezone: site.timezone,
    }
  }

  private rowsForRange(organizationId: string, siteId: string, range: ResolvedRange) {
    return this.energy.listAggregates({
      assetId: range.assetId,
      bucketType: intervalToBucket(range.interval) as EnergyBucketType,
      from: range.from,
      organizationId,
      siteId,
      to: range.to,
      zoneId: range.zoneId,
    })
  }

  private assetDimensions(
    rows: readonly EnergyAggregateRecord[],
    current: readonly EnergyCurrentAssetDemand[],
  ): EnergyDimensionSummary[] {
    const totalEnergy = rows.reduce((total, row) => total + number(row.energyKwh), 0)
    const groups = groupBy(rows, (row) => row.assetId)
    return [...groups.entries()].map(([assetId, values]) => {
      const first = values[0]
      if (!first) throw new Error('Energy asset grouping produced an empty group.')
      const energyKwh = values.reduce((total, row) => total + number(row.energyKwh), 0)
      const demand = current.find((asset) => asset.assetId === assetId)
      return {
        assetCode: first.asset.code,
        assetId,
        assetName: first.asset.name,
        avgPowerKw: averageDemand(values),
        currentPowerKw: demand?.currentPowerKw ?? null,
        energyKwh,
        maxPowerKw: peakDemand(values),
        percentage: percentage(energyKwh, totalEnergy),
        quality: qualityFromRows(values),
        zoneId: first.zone.id,
        zoneName: first.zone.name,
      }
    })
  }

  private async comparableDayRows(
    organizationId: string,
    siteId: string,
    timezone: string,
    at: Date,
    scope: { assetId?: string | undefined; zoneId?: string | undefined },
  ) {
    const days = previousComparableDays(at, timezone, 4)
    return this.energy.listAggregates({
      ...scope,
      bucketType: EnergyBucketType.DAY,
      from: days.at(-1)?.start ?? at,
      organizationId,
      siteId,
      to: days[0]?.end ?? at,
    })
  }

  private async baselineForScope(
    organizationId: string,
    siteId: string,
    timezone: string,
    at: Date,
    scope: { assetId?: string | undefined; zoneId?: string | undefined },
  ): Promise<EnergyBaselineComparison> {
    const actualBounds = energyBucketBounds(at, 'DAY', timezone)
    const [actualRows, comparisonRows] = await Promise.all([
      this.energy.listAggregates({
        ...scope,
        bucketType: EnergyBucketType.DAY,
        from: actualBounds.start,
        organizationId,
        siteId,
        to: actualBounds.end,
      }),
      this.comparableDayRows(organizationId, siteId, timezone, at, scope),
    ])
    const actualKwh = actualRows.reduce((total, row) => total + number(row.energyKwh), 0)
    const comparisonDays = groupBy(comparisonRows, (row) => row.bucketStart.toISOString())
    const values = [...comparisonDays.values()]
      .filter((rows) => qualityFromRows(rows).coverageRatio >= 0.5)
      .map((rows) => rows.reduce((total, row) => total + number(row.energyKwh), 0))
    const baselineKwh =
      values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null
    const differenceKwh = baselineKwh === null ? null : actualKwh - baselineKwh
    return {
      actualKwh,
      baselineKwh,
      comparableDayCount: values.length,
      differenceKwh,
      differencePercent:
        baselineKwh && baselineKwh > 0 && differenceKwh !== null
          ? (differenceKwh / baselineKwh) * 100
          : null,
    }
  }

  private async validateScope(
    organizationId: string,
    siteId: string,
    query: { assetId?: string | undefined; zoneId?: string | undefined },
    context: TenantContext,
  ) {
    if (organizationId !== context.organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
    const site = await this.sites.getById(context, siteId)
    if (query.zoneId) await this.zones.getById(context, siteId, query.zoneId)
    if (query.assetId) {
      const asset = await this.assets.getById(organizationId, query.assetId, context)
      if (asset.siteId !== siteId) {
        throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
      }
    }
    return site
  }
}
