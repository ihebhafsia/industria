import { Inject, Injectable } from '@nestjs/common'
import { Prisma, SensorHealth } from '@prisma/client'

import { PrismaService } from '../../database/prisma.service'

import type { RegisteredSensor } from '../../assets/database/sensors.repository'
import type {
  DerivedAssetTelemetryState,
  LatestProjectionInput,
  NormalizedReading,
} from '../domain/telemetry-policy'
import type { TelemetryPayload } from '@industria/types'

export interface PersistTelemetryInput {
  contentHash: string
  normalized: NormalizedReading
  payload: TelemetryPayload
  receivedAt: Date
  sensor: RegisteredSensor
}

export interface PersistTelemetryResult {
  assetState: {
    calculatedAt: Date
    derivedOperationalStatus: string | null
    reason: string
    telemetryHealth: string
    version: number
  } | null
  duplicate: boolean
  latestUpdated: boolean
  assetStateChanged: boolean
  qualityChanged: boolean
  sensorLatest: {
    canonicalUnit: string
    health: SensorHealth
    measurement: string
    numericValue: number | null
    quality: string
    receivedAt: Date
    sensorId: string
    sourceTimestamp: Date
    textValue: string | null
  } | null
}

type ProjectAssetState = (latest: readonly LatestProjectionInput[]) => DerivedAssetTelemetryState

@Injectable()
export class TelemetryRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async persistAcceptedReading(
    input: PersistTelemetryInput,
    projectAssetState: ProjectAssetState,
  ): Promise<PersistTelemetryResult> {
    return this.prisma.$transaction(async (database) => {
      await database.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.sensor.id}:${input.payload.messageId}`}, 0))`
      const duplicate = await database.telemetryReading.findFirst({
        select: { contentHash: true },
        where: {
          messageId: input.payload.messageId,
          organizationId: input.sensor.organizationId,
          sensorId: input.sensor.id,
        },
      })
      if (duplicate !== null) {
        if (duplicate.contentHash !== input.contentHash) {
          throw new Error('TELEMETRY_CONFLICTING_MESSAGE_ID')
        }
        return {
          assetState: null,
          duplicate: true,
          latestUpdated: false,
          assetStateChanged: false,
          qualityChanged: false,
          sensorLatest: null,
        }
      }

      const previousLatest = await database.sensorLatestValue.findUnique({
        where: { sensorId: input.sensor.id },
      })
      const latestUpdated = isLaterThan(input, previousLatest)
      const reading = await database.telemetryReading.create({
        data: {
          assetId: input.sensor.assetId,
          canonicalUnit: input.normalized.canonicalUnit,
          contentHash: input.contentHash,
          isLate: !latestUpdated,
          measurement: input.normalized.measurement,
          messageId: input.payload.messageId,
          numericValue: input.normalized.numericValue,
          organizationId: input.sensor.organizationId,
          quality: input.normalized.quality,
          receivedAt: input.receivedAt,
          schemaVersion: input.payload.schemaVersion,
          sensorId: input.sensor.id,
          sequence: BigInt(input.payload.sequence),
          siteId: input.sensor.siteId,
          sourceEpochId: input.payload.source.epochId,
          sourceId: input.payload.source.sourceId,
          sourceKind: input.payload.source.kind,
          sourceScenario: input.payload.source.scenario,
          sourceTimestamp: input.normalized.sourceTimestamp,
          sourceUnit: input.payload.unit,
          textValue: input.normalized.textValue,
        },
      })

      if (!latestUpdated) {
        return {
          assetState: null,
          duplicate: false,
          latestUpdated: false,
          assetStateChanged: false,
          qualityChanged: false,
          sensorLatest: null,
        }
      }

      const sensorHealth =
        input.normalized.quality === 'BAD'
          ? SensorHealth.BAD
          : input.normalized.quality === 'UNCERTAIN'
            ? SensorHealth.UNCERTAIN
            : SensorHealth.HEALTHY
      const sensorLatest = await database.sensorLatestValue.upsert({
        create: {
          assetId: input.sensor.assetId,
          canonicalUnit: input.normalized.canonicalUnit,
          health: sensorHealth,
          measurement: input.normalized.measurement,
          numericValue: input.normalized.numericValue,
          organizationId: input.sensor.organizationId,
          quality: input.normalized.quality,
          readingId: reading.id,
          receivedAt: input.receivedAt,
          sensorId: input.sensor.id,
          sequence: BigInt(input.payload.sequence),
          siteId: input.sensor.siteId,
          sourceEpochId: input.payload.source.epochId,
          sourceTimestamp: input.normalized.sourceTimestamp,
          textValue: input.normalized.textValue,
        },
        update: {
          canonicalUnit: input.normalized.canonicalUnit,
          health: sensorHealth,
          measurement: input.normalized.measurement,
          numericValue: input.normalized.numericValue,
          quality: input.normalized.quality,
          readingId: reading.id,
          receivedAt: input.receivedAt,
          sequence: BigInt(input.payload.sequence),
          sourceEpochId: input.payload.source.epochId,
          sourceTimestamp: input.normalized.sourceTimestamp,
          textValue: input.normalized.textValue,
        },
        where: { sensorId: input.sensor.id },
      })
      const allLatest = await database.sensorLatestValue.findMany({
        where: {
          assetId: input.sensor.assetId,
          organizationId: input.sensor.organizationId,
          siteId: input.sensor.siteId,
        },
      })
      const projected = projectAssetState(allLatest)
      const previousAssetState = await database.assetTelemetryState.findUnique({
        where: { assetId: input.sensor.assetId },
      })
      const stateChanged =
        previousAssetState === null ||
        previousAssetState.derivedOperationalStatus !== projected.derivedOperationalStatus ||
        previousAssetState.telemetryHealth !== projected.telemetryHealth ||
        previousAssetState.reason !== projected.reason
      const assetState = await database.assetTelemetryState.upsert({
        create: {
          assetId: input.sensor.assetId,
          calculatedAt: input.receivedAt,
          derivedOperationalStatus: projected.derivedOperationalStatus,
          organizationId: input.sensor.organizationId,
          reason: projected.reason,
          siteId: input.sensor.siteId,
          telemetryHealth: projected.telemetryHealth,
        },
        update: {
          calculatedAt: input.receivedAt,
          derivedOperationalStatus: projected.derivedOperationalStatus,
          reason: projected.reason,
          telemetryHealth: projected.telemetryHealth,
          ...(stateChanged ? { version: { increment: 1 } } : {}),
        },
        where: { assetId: input.sensor.assetId },
      })

      return {
        assetState,
        duplicate: false,
        latestUpdated: true,
        assetStateChanged: stateChanged,
        qualityChanged:
          previousLatest?.quality !== sensorLatest.quality ||
          previousLatest.health !== sensorLatest.health,
        sensorLatest,
      }
    })
  }

  listLatestForAsset(organizationId: string, siteId: string, assetId: string) {
    return this.prisma.sensorLatestValue.findMany({
      orderBy: [{ measurement: 'asc' }, { sensorId: 'asc' }],
      where: { assetId, organizationId, siteId },
    })
  }

  listLatestForSite(organizationId: string, siteId: string) {
    return this.prisma.sensorLatestValue.findMany({
      orderBy: [{ assetId: 'asc' }, { measurement: 'asc' }, { sensorId: 'asc' }],
      where: { organizationId, siteId },
    })
  }

  getAssetState(organizationId: string, siteId: string, assetId: string) {
    return this.prisma.assetTelemetryState.findFirst({
      where: { assetId, organizationId, siteId },
    })
  }

  listAssetStates(organizationId: string, siteId: string) {
    return this.prisma.assetTelemetryState.findMany({
      orderBy: [{ assetId: 'asc' }],
      where: { organizationId, siteId },
    })
  }

  listAllLatest() {
    return this.prisma.sensorLatestValue.findMany({
      orderBy: [{ assetId: 'asc' }, { sensorId: 'asc' }],
    })
  }

  listAllAssetStates() {
    return this.prisma.assetTelemetryState.findMany({ orderBy: [{ assetId: 'asc' }] })
  }

  async refreshAssetProjection(input: {
    assetId: string
    calculatedAt: Date
    derivedOperationalStatus: DerivedAssetTelemetryState['derivedOperationalStatus']
    organizationId: string
    reason: string
    sensorHealth: readonly { health: SensorHealth; sensorId: string }[]
    siteId: string
    telemetryHealth: DerivedAssetTelemetryState['telemetryHealth']
  }) {
    return this.prisma.$transaction(async (database) => {
      for (const sensor of input.sensorHealth) {
        await database.sensorLatestValue.updateMany({
          data: { health: sensor.health },
          where: { health: { not: sensor.health }, sensorId: sensor.sensorId },
        })
      }
      const previous = await database.assetTelemetryState.findUnique({
        where: { assetId: input.assetId },
      })
      const changed =
        previous === null ||
        previous.derivedOperationalStatus !== input.derivedOperationalStatus ||
        previous.reason !== input.reason ||
        previous.telemetryHealth !== input.telemetryHealth
      const state = await database.assetTelemetryState.upsert({
        create: {
          assetId: input.assetId,
          calculatedAt: input.calculatedAt,
          derivedOperationalStatus: input.derivedOperationalStatus,
          organizationId: input.organizationId,
          reason: input.reason,
          siteId: input.siteId,
          telemetryHealth: input.telemetryHealth,
        },
        update: {
          calculatedAt: input.calculatedAt,
          derivedOperationalStatus: input.derivedOperationalStatus,
          reason: input.reason,
          telemetryHealth: input.telemetryHealth,
          ...(changed ? { version: { increment: 1 } } : {}),
        },
        where: { assetId: input.assetId },
      })
      return { changed, state }
    })
  }

  listHistory(input: {
    assetId: string
    from: Date
    limit: number
    organizationId: string
    sensorId: string
    siteId: string
    to: Date
  }) {
    return this.prisma.telemetryReading.findMany({
      orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }],
      select: {
        canonicalUnit: true,
        id: true,
        isLate: true,
        numericValue: true,
        quality: true,
        receivedAt: true,
        sequence: true,
        sourceTimestamp: true,
        textValue: true,
      },
      take: input.limit,
      where: {
        assetId: input.assetId,
        organizationId: input.organizationId,
        sensorId: input.sensorId,
        siteId: input.siteId,
        sourceTimestamp: { gte: input.from, lte: input.to },
      },
    })
  }

  listReplayWindow(input: {
    assetIds: readonly string[]
    from: Date
    maxPointsPerSeries: number
    organizationId: string
    siteId: string
    to: Date
  }): Promise<
    {
      assetId: string
      canonicalUnit: string
      measurement: string
      numericValue: number | null
      pointCount: bigint
      quality: string
      sensorId: string
      sourceTimestamp: Date
      textValue: string | null
    }[]
  > {
    if (input.assetIds.length === 0) return Promise.resolve([])
    return this.prisma.$queryRaw(Prisma.sql`
      WITH baseline AS (
        SELECT DISTINCT ON ("sensor_id")
          "asset_id" AS "assetId",
          "sensor_id" AS "sensorId",
          "measurement"::text AS "measurement",
          "canonical_unit" AS "canonicalUnit",
          "numeric_value" AS "numericValue",
          "text_value" AS "textValue",
          "quality"::text AS "quality",
          "source_timestamp" AS "sourceTimestamp"
        FROM "telemetry_readings"
        WHERE "organization_id" = ${input.organizationId}::uuid
          AND "site_id" = ${input.siteId}::uuid
          AND "asset_id" IN (${Prisma.join(input.assetIds.map((assetId) => Prisma.sql`${assetId}::uuid`))})
          AND "source_timestamp" < ${input.from}
        ORDER BY "sensor_id", "source_timestamp" DESC, "id" DESC
      ), window_points AS (
        SELECT
          "asset_id" AS "assetId",
          "sensor_id" AS "sensorId",
          "measurement"::text AS "measurement",
          "canonical_unit" AS "canonicalUnit",
          "numeric_value" AS "numericValue",
          "text_value" AS "textValue",
          "quality"::text AS "quality",
          "source_timestamp" AS "sourceTimestamp"
        FROM "telemetry_readings"
        WHERE "organization_id" = ${input.organizationId}::uuid
          AND "site_id" = ${input.siteId}::uuid
          AND "asset_id" IN (${Prisma.join(input.assetIds.map((assetId) => Prisma.sql`${assetId}::uuid`))})
          AND "source_timestamp" BETWEEN ${input.from} AND ${input.to}
      ), combined AS (
        SELECT * FROM baseline
        UNION ALL
        SELECT * FROM window_points
      ), scoped AS (
        SELECT
          *,
          row_number() OVER (
            PARTITION BY "sensorId" ORDER BY "sourceTimestamp" ASC
          ) AS point_number,
          count(*) OVER (PARTITION BY "sensorId") AS point_count
        FROM combined
      )
      SELECT
        "assetId",
        "sensorId",
        "measurement",
        "canonicalUnit",
        "numericValue",
        "textValue",
        "quality",
        "sourceTimestamp",
        point_count AS "pointCount"
      FROM scoped
      WHERE point_count <= ${input.maxPointsPerSeries}
        OR point_number = 1
        OR point_number = point_count
        OR mod(
          point_number - 1,
          GREATEST(1, ceil(point_count::numeric / ${input.maxPointsPerSeries})::bigint)
        ) = 0
      ORDER BY "sensorId" ASC, "sourceTimestamp" ASC
    `)
  }
}

function isLaterThan(
  input: PersistTelemetryInput,
  latest: {
    receivedAt: Date
    sequence: bigint
    sourceEpochId: string
    sourceTimestamp: Date
  } | null,
): boolean {
  if (latest === null) return true
  const timestampDifference =
    input.normalized.sourceTimestamp.getTime() - latest.sourceTimestamp.getTime()
  if (timestampDifference !== 0) return timestampDifference > 0
  if (input.payload.source.epochId === latest.sourceEpochId) {
    return BigInt(input.payload.sequence) > latest.sequence
  }
  return input.receivedAt.getTime() > latest.receivedAt.getTime()
}
