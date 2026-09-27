import {
  EnergyBucketType,
  SensorHealth,
  TelemetryMeasurement,
  TelemetryQuality,
  type Prisma,
} from '@prisma/client'

import { energyBucketBounds } from '../src/energy/domain/energy-buckets'
import { integratePower, type PowerPoint } from '../src/energy/domain/energy-integration'

const FIVE_MINUTES_MS = 5 * 60_000
const HISTORY_DAYS = 29
const SOURCE_EPOCH_ID = 'phase14-energy-history-v2'

interface SeedEnergyInput {
  now: Date
  organizationId: string
  siteId: string
  timezone: string
}

interface SeedAggregate {
  assetId: string
  avgPowerKw: number
  badSampleCount: number
  bucketEnd: Date
  bucketStart: Date
  bucketType: EnergyBucketType
  calculatedAt: Date
  coverageRatio: number
  coveredSeconds: number
  energyKwh: number
  expectedSeconds: number
  gapCount: number
  goodSampleCount: number
  maxPowerKw: number
  organizationId: string
  sampleCount: number
  siteId: string
  uncertainSampleCount: number
  zoneId: string
}

function deterministicPower(assetCode: string, at: Date, now: Date): number {
  const minuteOfDay = at.getUTCHours() * 60 + at.getUTCMinutes()
  const shiftLoad = minuteOfDay >= 360 && minuteOfDay < 1_320 ? 1 : 0.72
  const cycle = Math.sin((minuteOfDay / 1_440) * Math.PI * 2)
  const fingerprint = (Math.floor(at.getTime() / FIVE_MINUTES_MS) % 19) / 19 - 0.5
  const profiles: Record<string, { base: number; variation: number }> = {
    C01: { base: 15, variation: 2.4 },
    E01: { base: 4.2, variation: 0.8 },
    HVAC01: { base: 6.5, variation: 1.7 },
    M01: { base: 14, variation: 3.1 },
    M02: { base: 11.5, variation: 2.6 },
  }
  const profile = profiles[assetCode] ?? { base: 5, variation: 1 }
  const normal = profile.base * shiftLoad + profile.variation * cycle + fingerprint
  const minutesToNow = (now.getTime() - at.getTime()) / 60_000
  if (assetCode === 'C01' && minutesToNow >= 0 && minutesToNow <= 60) {
    return Math.max(0, normal + (38 - normal) * (1 - minutesToNow / 60))
  }
  return Math.max(0, normal)
}

function aggregateParents(
  quarters: readonly SeedAggregate[],
  bucketType: EnergyBucketType.HOUR | EnergyBucketType.DAY | EnergyBucketType.MONTH,
  timezone: string,
  now: Date,
): SeedAggregate[] {
  const groups = new Map<string, SeedAggregate[]>()
  for (const quarter of quarters) {
    const bounds = energyBucketBounds(quarter.bucketStart, bucketType, timezone)
    const key = `${quarter.assetId}:${bounds.start.toISOString()}`
    groups.set(key, [...(groups.get(key) ?? []), quarter])
  }
  return [...groups.values()].map((rows) => {
    const first = rows[0]
    if (!first) throw new Error('Phase 14 energy seed produced an empty aggregate group.')
    const bounds = energyBucketBounds(first.bucketStart, bucketType, timezone)
    const coveredSeconds = rows.reduce((total, row) => total + row.coveredSeconds, 0)
    const energyKwh = rows.reduce((total, row) => total + row.energyKwh, 0)
    const expectedSeconds = Math.round((bounds.end.getTime() - bounds.start.getTime()) / 1_000)
    return {
      assetId: first.assetId,
      avgPowerKw: coveredSeconds > 0 ? energyKwh / (coveredSeconds / 3_600) : 0,
      badSampleCount: rows.reduce((total, row) => total + row.badSampleCount, 0),
      bucketEnd: bounds.end,
      bucketStart: bounds.start,
      bucketType,
      calculatedAt: now,
      coverageRatio: Math.min(1, coveredSeconds / expectedSeconds),
      coveredSeconds,
      energyKwh,
      expectedSeconds,
      gapCount: rows.reduce((total, row) => total + row.gapCount, 0),
      goodSampleCount: rows.reduce((total, row) => total + row.goodSampleCount, 0),
      maxPowerKw: Math.max(0, ...rows.map((row) => row.maxPowerKw)),
      organizationId: first.organizationId,
      sampleCount: rows.reduce((total, row) => total + row.sampleCount, 0),
      siteId: first.siteId,
      uncertainSampleCount: rows.reduce((total, row) => total + row.uncertainSampleCount, 0),
      zoneId: first.zoneId,
    }
  })
}

async function upsertMutableAggregates(
  database: Prisma.TransactionClient,
  rows: readonly SeedAggregate[],
  now: Date,
): Promise<void> {
  const mutableAfter = now.getTime() - 25 * 60 * 60_000
  const mutable = rows.filter(
    (row) => row.bucketEnd.getTime() >= mutableAfter || row.bucketType === EnergyBucketType.MONTH,
  )
  for (const row of mutable) {
    const { bucketStart, bucketType, ...data } = row
    await database.energyAggregate.upsert({
      create: row,
      update: data,
      where: {
        organizationId_siteId_assetId_bucketType_bucketStart: {
          assetId: row.assetId,
          bucketStart,
          bucketType,
          organizationId: row.organizationId,
          siteId: row.siteId,
        },
      },
    })
  }
}

export async function seedEnergyDemo(
  database: Prisma.TransactionClient,
  input: SeedEnergyInput,
): Promise<void> {
  const powerSensors = await database.sensor.findMany({
    orderBy: [{ asset: { code: 'asc' } }],
    select: {
      asset: { select: { code: true, zoneId: true } },
      assetId: true,
      canonicalUnit: true,
      id: true,
    },
    where: {
      active: true,
      measurement: TelemetryMeasurement.POWER,
      organizationId: input.organizationId,
      siteId: input.siteId,
    },
  })
  if (powerSensors.length === 0) return

  const historyStart = new Date(input.now.getTime() - HISTORY_DAYS * 24 * 60 * 60_000)
  historyStart.setUTCSeconds(0, 0)
  historyStart.setUTCMinutes(Math.floor(historyStart.getUTCMinutes() / 5) * 5)
  const readings: Prisma.TelemetryReadingCreateManyInput[] = []
  const pointsBySensor = new Map<string, PowerPoint[]>()
  let sequence = 1
  for (const [sensorIndex, sensor] of powerSensors.entries()) {
    const points: PowerPoint[] = []
    let pointIndex = 0
    for (
      let timestamp = historyStart.getTime();
      timestamp <= input.now.getTime();
      timestamp += FIVE_MINUTES_MS
    ) {
      pointIndex += 1
      if (pointIndex > 1 && (pointIndex + sensorIndex * 17) % 997 === 0) continue
      const at = new Date(timestamp)
      const quality =
        (pointIndex + sensorIndex * 29) % 641 === 0
          ? TelemetryQuality.UNCERTAIN
          : TelemetryQuality.GOOD
      const powerKw = deterministicPower(sensor.asset.code, at, input.now)
      const id = `96000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`
      readings.push({
        assetId: sensor.assetId,
        canonicalUnit: sensor.canonicalUnit,
        contentHash: String(sequence).padStart(64, '0'),
        id,
        isLate: false,
        measurement: TelemetryMeasurement.POWER,
        messageId: `97000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
        numericValue: powerKw,
        organizationId: input.organizationId,
        quality,
        receivedAt: new Date(at.getTime() + 150),
        schemaVersion: 1,
        sensorId: sensor.id,
        sequence: BigInt(sequence),
        siteId: input.siteId,
        sourceEpochId: SOURCE_EPOCH_ID,
        sourceId: 'phase14-demo-seed',
        sourceKind: 'seed',
        sourceScenario:
          sensor.asset.code === 'C01' && input.now.getTime() - at.getTime() <= 60 * 60_000
            ? 'ENERGY_SPIKE'
            : 'NORMAL',
        sourceTimestamp: at,
        sourceUnit: sensor.canonicalUnit,
        textValue: null,
      })
      points.push({ at, powerKw, quality })
      sequence += 1
    }
    if (points.at(-1)?.at.getTime() !== input.now.getTime()) {
      const at = input.now
      const powerKw = deterministicPower(sensor.asset.code, at, input.now)
      const id = `96000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`
      readings.push({
        assetId: sensor.assetId,
        canonicalUnit: sensor.canonicalUnit,
        contentHash: String(sequence).padStart(64, '0'),
        id,
        isLate: false,
        measurement: TelemetryMeasurement.POWER,
        messageId: `97000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
        numericValue: powerKw,
        organizationId: input.organizationId,
        quality: TelemetryQuality.GOOD,
        receivedAt: new Date(at.getTime() + 150),
        schemaVersion: 1,
        sensorId: sensor.id,
        sequence: BigInt(sequence),
        siteId: input.siteId,
        sourceEpochId: SOURCE_EPOCH_ID,
        sourceId: 'phase14-demo-seed',
        sourceKind: 'seed',
        sourceScenario: sensor.asset.code === 'C01' ? 'ENERGY_SPIKE' : 'NORMAL',
        sourceTimestamp: at,
        sourceUnit: sensor.canonicalUnit,
        textValue: null,
      })
      points.push({ at, powerKw, quality: TelemetryQuality.GOOD })
      sequence += 1
    }
    pointsBySensor.set(sensor.id, points)
  }

  await database.telemetryReading.deleteMany({
    where: {
      organizationId: input.organizationId,
      siteId: input.siteId,
      sourceEpochId: SOURCE_EPOCH_ID,
    },
  })
  for (let start = 0; start < readings.length; start += 1_000) {
    await database.telemetryReading.createMany({ data: readings.slice(start, start + 1_000) })
  }

  const quarters: SeedAggregate[] = []
  for (const sensor of powerSensors) {
    const points = pointsBySensor.get(sensor.id) ?? []
    const buckets = new Map<number, PowerPoint[]>()
    for (const point of points) {
      const start = energyBucketBounds(point.at, 'QUARTER_HOUR', input.timezone).start.getTime()
      buckets.set(start, [...(buckets.get(start) ?? []), point])
    }
    for (const [startMs, within] of buckets) {
      const previous = buckets.get(startMs - 15 * 60_000)?.at(-1)
      const next = buckets.get(startMs + 15 * 60_000)?.[0]
      const bounds = {
        end: new Date(startMs + 15 * 60_000),
        start: new Date(startMs),
      }
      const integrated = integratePower(
        [previous, ...within, next].filter((point): point is PowerPoint => point !== undefined),
        bounds.start,
        bounds.end,
      )
      quarters.push({
        assetId: sensor.assetId,
        avgPowerKw: integrated.avgPowerKw,
        badSampleCount: integrated.badSampleCount,
        bucketEnd: bounds.end,
        bucketStart: bounds.start,
        bucketType: EnergyBucketType.QUARTER_HOUR,
        calculatedAt: input.now,
        coverageRatio: integrated.coverageRatio,
        coveredSeconds: integrated.coveredSeconds,
        energyKwh: integrated.energyKwh,
        expectedSeconds: integrated.expectedSeconds,
        gapCount: integrated.gapCount,
        goodSampleCount: integrated.goodSampleCount,
        maxPowerKw: integrated.maxPowerKw,
        organizationId: input.organizationId,
        sampleCount: integrated.sampleCount,
        siteId: input.siteId,
        uncertainSampleCount: integrated.uncertainSampleCount,
        zoneId: sensor.asset.zoneId,
      })
    }
  }
  const aggregates = [
    ...quarters,
    ...aggregateParents(quarters, EnergyBucketType.HOUR, input.timezone, input.now),
    ...aggregateParents(quarters, EnergyBucketType.DAY, input.timezone, input.now),
    ...aggregateParents(quarters, EnergyBucketType.MONTH, input.timezone, input.now),
  ]
  for (let start = 0; start < aggregates.length; start += 1_000) {
    await database.energyAggregate.createMany({
      data: aggregates.slice(start, start + 1_000),
      skipDuplicates: true,
    })
  }
  await upsertMutableAggregates(database, aggregates, input.now)

  for (const sensor of powerSensors) {
    const points = pointsBySensor.get(sensor.id) ?? []
    const latest = points.at(-1)
    if (!latest) continue
    const reading = readings.find(
      (candidate) =>
        candidate.sensorId === sensor.id &&
        candidate.sourceTimestamp.getTime() === latest.at.getTime(),
    )
    const existing = await database.sensorLatestValue.findUnique({
      select: { sourceTimestamp: true },
      where: { sensorId: sensor.id },
    })
    if (!reading || (existing && existing.sourceTimestamp > latest.at)) continue
    await database.sensorLatestValue.upsert({
      create: {
        assetId: sensor.assetId,
        canonicalUnit: sensor.canonicalUnit,
        health: SensorHealth.HEALTHY,
        measurement: TelemetryMeasurement.POWER,
        numericValue: latest.powerKw,
        organizationId: input.organizationId,
        quality: TelemetryQuality.GOOD,
        readingId: reading.id ?? '',
        receivedAt: reading.receivedAt,
        sensorId: sensor.id,
        sequence: reading.sequence,
        siteId: input.siteId,
        sourceEpochId: SOURCE_EPOCH_ID,
        sourceTimestamp: latest.at,
        textValue: null,
      },
      update: {
        health: SensorHealth.HEALTHY,
        numericValue: latest.powerKw,
        quality: TelemetryQuality.GOOD,
        readingId: reading.id ?? '',
        receivedAt: reading.receivedAt,
        sequence: reading.sequence,
        sourceEpochId: SOURCE_EPOCH_ID,
        sourceTimestamp: latest.at,
      },
      where: { sensorId: sensor.id },
    })
  }
}
