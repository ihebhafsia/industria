import { NotFoundException } from '@nestjs/common'
import { EnergyBucketType, Prisma, Role, SensorHealth, TelemetryQuality } from '@prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AssetsService } from '../../assets/application/assets.service'
import { Permission } from '../../authorization/permission'
import { SitesService } from '../../sites/application/sites.service'
import { ZonesService } from '../../zones/application/zones.service'
import { EnergyRepository, type EnergyAggregateRecord } from '../database/energy.repository'

import { EnergyService } from './energy.service'

import type { TenantContext } from '../../authorization/tenant-context'

const organizationId = '10000000-0000-4000-8000-000000000001'
const siteId = '20000000-0000-4000-8000-000000000001'
const context: TenantContext = {
  allSites: true,
  allowedSiteIds: [],
  membershipId: '30000000-0000-4000-8000-000000000001',
  organizationId,
  permissions: [Permission.ENERGY_READ],
  roles: [Role.VIEWER],
  userId: '40000000-0000-4000-8000-000000000001',
}

function aggregate(input: {
  assetId: string
  avgPowerKw: number
  bucketStart: string
  energyKwh: number
  maxPowerKw: number
  zoneId: string
}): EnergyAggregateRecord {
  const start = new Date(input.bucketStart)
  return {
    asset: { code: input.assetId.toUpperCase(), id: input.assetId, name: `${input.assetId} asset` },
    assetId: input.assetId,
    avgPowerKw: new Prisma.Decimal(input.avgPowerKw),
    badSampleCount: 0,
    bucketEnd: new Date(start.getTime() + 3_600_000),
    bucketStart: start,
    bucketType: EnergyBucketType.HOUR,
    calculatedAt: start,
    coverageRatio: new Prisma.Decimal(1),
    coveredSeconds: 3_600,
    energyKwh: new Prisma.Decimal(input.energyKwh),
    expectedSeconds: 3_600,
    gapCount: 0,
    goodSampleCount: 12,
    maxPowerKw: new Prisma.Decimal(input.maxPowerKw),
    sampleCount: 12,
    uncertainSampleCount: 0,
    zone: { id: input.zoneId, name: `${input.zoneId} zone` },
    zoneId: input.zoneId,
  }
}

function createSubject() {
  const assets = { getById: vi.fn() }
  const energy = {
    listAggregates: vi.fn(),
    listCurrentPower: vi.fn().mockResolvedValue([]),
  }
  const sites = { getById: vi.fn().mockResolvedValue({ id: siteId, timezone: 'UTC' }) }
  const zones = { getById: vi.fn() }
  return {
    assets,
    energy,
    service: new EnergyService(
      assets as unknown as AssetsService,
      energy as unknown as EnergyRepository,
      sites as unknown as SitesService,
      zones as unknown as ZonesService,
    ),
    sites,
    zones,
  }
}

describe('EnergyService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('computes Site/zone totals, time-weighted demand, coincident peaks, and percentages', async () => {
    const { energy, service } = createSubject()
    energy.listAggregates.mockResolvedValue([
      aggregate({
        assetId: 'a',
        avgPowerKw: 10,
        bucketStart: '2026-08-20T00:00:00Z',
        energyKwh: 10,
        maxPowerKw: 12,
        zoneId: 'z1',
      }),
      aggregate({
        assetId: 'b',
        avgPowerKw: 20,
        bucketStart: '2026-08-20T00:00:00Z',
        energyKwh: 20,
        maxPowerKw: 25,
        zoneId: 'z1',
      }),
      aggregate({
        assetId: 'c',
        avgPowerKw: 0,
        bucketStart: '2026-08-20T00:00:00Z',
        energyKwh: 0,
        maxPowerKw: 0,
        zoneId: 'z2',
      }),
      aggregate({
        assetId: 'a',
        avgPowerKw: 15,
        bucketStart: '2026-08-20T01:00:00Z',
        energyKwh: 15,
        maxPowerKw: 17,
        zoneId: 'z1',
      }),
      aggregate({
        assetId: 'c',
        avgPowerKw: 5,
        bucketStart: '2026-08-20T01:00:00Z',
        energyKwh: 5,
        maxPowerKw: 6,
        zoneId: 'z2',
      }),
    ])
    const result = await service.byZone(
      organizationId,
      siteId,
      {
        dateFrom: new Date('2026-08-20T00:00:00Z'),
        dateTo: new Date('2026-08-20T02:00:00Z'),
        interval: 'hour',
      },
      context,
    )
    expect(result.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          avgPowerKw: 22.5,
          energyKwh: 45,
          maxPowerKw: 37,
          percentage: 90,
          zoneId: 'z1',
        }),
        expect.objectContaining({
          avgPowerKw: 2.5,
          energyKwh: 5,
          maxPowerKw: 6,
          percentage: 10,
          zoneId: 'z2',
        }),
      ]),
    )
  })

  it('ranks top consumers and peak periods deterministically', async () => {
    const { energy, service } = createSubject()
    const rows = [
      aggregate({
        assetId: 'a',
        avgPowerKw: 12,
        bucketStart: '2026-08-20T00:00:00Z',
        energyKwh: 25,
        maxPowerKw: 14,
        zoneId: 'z1',
      }),
      aggregate({
        assetId: 'b',
        avgPowerKw: 22,
        bucketStart: '2026-08-20T00:00:00Z',
        energyKwh: 20,
        maxPowerKw: 25,
        zoneId: 'z1',
      }),
      aggregate({
        assetId: 'c',
        avgPowerKw: 30,
        bucketStart: '2026-08-20T01:00:00Z',
        energyKwh: 5,
        maxPowerKw: 32,
        zoneId: 'z2',
      }),
    ]
    energy.listAggregates.mockResolvedValue(rows)
    const query = {
      dateFrom: new Date('2026-08-20T00:00:00Z'),
      dateTo: new Date('2026-08-20T02:00:00Z'),
      interval: 'hour' as const,
      limit: 2,
    }
    const top = await service.topConsumers(organizationId, siteId, query, context)
    const peaks = await service.peaks(organizationId, siteId, query, context)
    expect(top.data.map(({ assetId }) => assetId)).toEqual(['a', 'b'])
    expect(peaks.data.map(({ demandKw }) => demandKw)).toEqual([34, 30])
  })

  it('uses covered same-weekday periods for the statistical baseline', async () => {
    const { energy, service } = createSubject()
    energy.listAggregates
      .mockResolvedValueOnce([
        aggregate({
          assetId: 'a',
          avgPowerKw: 12,
          bucketStart: '2026-08-22T00:00:00Z',
          energyKwh: 120,
          maxPowerKw: 15,
          zoneId: 'z1',
        }),
      ])
      .mockResolvedValueOnce([
        aggregate({
          assetId: 'a',
          avgPowerKw: 10,
          bucketStart: '2026-08-15T00:00:00Z',
          energyKwh: 100,
          maxPowerKw: 12,
          zoneId: 'z1',
        }),
        aggregate({
          assetId: 'a',
          avgPowerKw: 10,
          bucketStart: '2026-08-08T00:00:00Z',
          energyKwh: 100,
          maxPowerKw: 12,
          zoneId: 'z1',
        }),
      ])
    const result = await service.baseline(
      organizationId,
      siteId,
      { date: new Date('2026-08-22T12:00:00Z') },
      context,
    )
    expect(result).toMatchObject({
      actualKwh: 120,
      baselineKwh: 100,
      comparableDayCount: 2,
      differenceKwh: 20,
      differencePercent: 20,
    })
  })

  it('excludes stale and bad readings from current demand while flagging partial quality', async () => {
    const { energy, service } = createSubject()
    const now = new Date('2026-08-22T12:00:00Z')
    const base = {
      assetId: 'a',
      staleAfterSeconds: 30,
      asset: { code: 'A', id: 'a', name: 'Asset A', zone: { id: 'z1', name: 'Zone 1' } },
    }
    energy.listCurrentPower.mockResolvedValue([
      {
        ...base,
        latestValue: {
          health: SensorHealth.HEALTHY,
          numericValue: 18,
          quality: TelemetryQuality.GOOD,
          sourceTimestamp: new Date('2026-08-22T11:59:50Z'),
        },
      },
      {
        ...base,
        asset: { ...base.asset, id: 'b' },
        latestValue: {
          health: SensorHealth.HEALTHY,
          numericValue: 30,
          quality: TelemetryQuality.GOOD,
          sourceTimestamp: new Date('2026-08-22T11:58:00Z'),
        },
      },
      {
        ...base,
        asset: { ...base.asset, id: 'c' },
        latestValue: {
          health: SensorHealth.BAD,
          numericValue: 40,
          quality: TelemetryQuality.BAD,
          sourceTimestamp: new Date('2026-08-22T11:59:55Z'),
        },
      },
    ])
    const result = await service.currentDemand(organizationId, siteId, {}, context, now)
    expect(result.currentDemandKw).toBe(18)
    expect(result.excludedStaleSensorCount).toBe(1)
    expect(result.excludedBadSensorCount).toBe(1)
    expect(result.quality).toBe('PARTIAL')
  })

  it('rejects cross-tenant organization scope before repository access', async () => {
    const { energy, service, sites } = createSubject()
    await expect(
      service.byZone(
        '90000000-0000-4000-8000-000000000009',
        siteId,
        { dateFrom: undefined, dateTo: undefined, interval: 'hour' },
        context,
      ),
    ).rejects.toBeInstanceOf(NotFoundException)
    expect(sites.getById).not.toHaveBeenCalled()
    expect(energy.listAggregates).not.toHaveBeenCalled()
  })
})
