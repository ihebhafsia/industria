import { createHash, randomUUID } from 'node:crypto'

import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { AssetsService } from '../../assets/application/assets.service'
import { SensorRegistryService } from '../../assets/application/sensor-registry.service'
import { RealtimeEventBus } from '../../realtime/realtime-event-bus.service'
import { TelemetryRepository } from '../database/telemetry.repository'
import {
  deriveAssetTelemetryState,
  deriveSensorHealth,
  normalizeTelemetryReading,
  TelemetryIngestionError,
} from '../domain/telemetry-policy'

import { TelemetryEventBus } from './telemetry-event-bus'

import type { RegisteredSensor } from '../../assets/database/sensors.repository'
import type { TenantContext } from '../../authorization/tenant-context'
import type { TelemetryHistoryQuery } from '../dto/telemetry-query'
import type {
  AssetTelemetrySnapshot,
  SensorLatestReading,
  TelemetryPayload,
  TelemetryRealtimeEnvelope,
} from '@industria/types'
import type { ApiEnvironment } from '@industria/validation'

export type IngestionDisposition = 'ACCEPTED' | 'DUPLICATE' | 'LATE'

@Injectable()
export class TelemetryService {
  private readonly futureSkewSeconds: number
  private readonly maxPastAgeSeconds: number

  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(RealtimeEventBus) private readonly events: RealtimeEventBus,
    @Inject(SensorRegistryService) private readonly sensorRegistry: SensorRegistryService,
    @Inject(TelemetryRepository) private readonly telemetry: TelemetryRepository,
    @Inject(TelemetryEventBus) private readonly telemetryEvents: TelemetryEventBus,
  ) {
    this.futureSkewSeconds = config.getOrThrow('TELEMETRY_FUTURE_SKEW_SECONDS', { infer: true })
    this.maxPastAgeSeconds = config.getOrThrow('TELEMETRY_MAX_PAST_AGE_SECONDS', { infer: true })
  }

  async ingest(
    topicIdentity: Parameters<SensorRegistryService['resolveMqttIdentity']>[0],
    payload: TelemetryPayload,
    receivedAt = new Date(),
  ): Promise<IngestionDisposition> {
    const sensor = await this.sensorRegistry.resolveMqttIdentity(topicIdentity)
    if (sensor === null) {
      throw new TelemetryIngestionError(
        'SENSOR_NOT_REGISTERED',
        'MQTT topic does not resolve to an active Sensor.',
      )
    }
    const normalized = normalizeTelemetryReading(sensor, payload, receivedAt, {
      futureSkewSeconds: this.futureSkewSeconds,
      maxPastAgeSeconds: this.maxPastAgeSeconds,
    })
    const sensors = await this.sensorRegistry.listActiveForAsset(
      sensor.organizationId,
      sensor.siteId,
      sensor.assetId,
    )
    const contentHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex')

    let persisted
    try {
      persisted = await this.telemetry.persistAcceptedReading(
        { contentHash, normalized, payload, receivedAt, sensor },
        (latest) => deriveAssetTelemetryState(sensors, latest, receivedAt),
      )
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'TELEMETRY_CONFLICTING_MESSAGE_ID') {
        throw new TelemetryIngestionError(
          'CONFLICTING_MESSAGE_ID',
          'A different reading already uses this Sensor message ID.',
        )
      }
      throw error
    }

    if (persisted.duplicate) return 'DUPLICATE'
    await this.telemetryEvents.emitAccepted({
      assetId: sensor.assetId,
      correlationId: payload.messageId,
      measurement: payload.measurement,
      organizationId: sensor.organizationId,
      quality: payload.quality,
      sensorId: sensor.id,
      siteId: sensor.siteId,
      sourceTimestamp: normalized.sourceTimestamp.toISOString(),
    })
    if (
      !persisted.latestUpdated ||
      persisted.sensorLatest === null ||
      persisted.assetState === null
    ) {
      return 'LATE'
    }

    const latest = this.toLatestReading(sensor, persisted.sensorLatest)
    await this.telemetryEvents.emit({
      correlationId: payload.messageId,
      latest,
      organizationId: sensor.organizationId,
      siteId: sensor.siteId,
    })
    await this.events.publish(
      this.envelope(sensor, payload.messageId, 'asset.telemetry.updated', latest),
      latest,
    )
    if (persisted.qualityChanged) {
      await this.events.publish(
        this.envelope(sensor, payload.messageId, 'sensor.quality.updated', {
          health: latest.health,
          quality: latest.quality,
          sensorId: latest.sensorId,
          sourceTimestamp: latest.sourceTimestamp,
        }),
      )
    }
    if (persisted.assetStateChanged) {
      await this.events.publish(
        this.envelope(sensor, payload.messageId, 'asset.operational-status.updated', {
          calculatedAt: persisted.assetState.calculatedAt.toISOString(),
          derivedOperationalStatus: persisted.assetState.derivedOperationalStatus,
          reason: persisted.assetState.reason,
          telemetryHealth: persisted.assetState.telemetryHealth,
          version: persisted.assetState.version,
        }),
      )
    }
    return 'ACCEPTED'
  }

  async getAssetSnapshot(
    organizationId: string,
    siteId: string,
    assetId: string,
    context: TenantContext,
  ): Promise<AssetTelemetrySnapshot> {
    this.assertScope(organizationId, siteId, context)
    const asset = await this.assets.getById(organizationId, assetId, context)
    if (asset.siteId !== siteId) this.throwAssetNotFound()
    const [sensors, latest, state] = await Promise.all([
      this.sensorRegistry.listActiveForAsset(organizationId, siteId, assetId),
      this.telemetry.listLatestForAsset(organizationId, siteId, assetId),
      this.telemetry.getAssetState(organizationId, siteId, assetId),
    ])
    return this.toSnapshot(organizationId, siteId, assetId, sensors, latest, state)
  }

  async getRuleEvaluationSnapshot(organizationId: string, siteId: string, assetId: string) {
    const latest = await this.telemetry.listLatestForAsset(organizationId, siteId, assetId)
    return latest.map((reading) => ({
      health: reading.health,
      measurement: reading.measurement.toLowerCase(),
      quality: reading.quality,
      sourceTimestamp: reading.sourceTimestamp,
      unit: reading.canonicalUnit,
      value: reading.numericValue ?? reading.textValue,
    }))
  }

  async refreshFreshness(now = new Date()): Promise<void> {
    const [sensors, latest, states] = await Promise.all([
      this.sensorRegistry.listAllActive(),
      this.telemetry.listAllLatest(),
      this.telemetry.listAllAssetStates(),
    ])
    const latestBySensorId = new Map(latest.map((reading) => [reading.sensorId, reading]))
    const stateByAssetId = new Map(states.map((state) => [state.assetId, state]))
    const assetIds = [...new Set(sensors.map((sensor) => sensor.assetId))]

    for (const assetId of assetIds) {
      const assetSensors = sensors.filter((sensor) => sensor.assetId === assetId)
      const assetLatest = assetSensors.flatMap((sensor) => {
        const reading = latestBySensorId.get(sensor.id)
        return reading ? [reading] : []
      })
      const projected = deriveAssetTelemetryState(assetSensors, assetLatest, now)
      const previousState = stateByAssetId.get(assetId)
      const healthChanges = assetSensors.flatMap((sensor) => {
        const reading = latestBySensorId.get(sensor.id)
        if (!reading) return []
        const health = deriveSensorHealth(
          reading.quality,
          reading.sourceTimestamp,
          sensor.staleAfterSeconds,
          now,
        )
        return health === reading.health ? [] : [{ health, reading, sensor }]
      })
      const stateChanged =
        previousState === undefined ||
        previousState.derivedOperationalStatus !== projected.derivedOperationalStatus ||
        previousState.reason !== projected.reason ||
        previousState.telemetryHealth !== projected.telemetryHealth
      if (!stateChanged && healthChanges.length === 0) continue

      const scopeSensor = assetSensors[0]
      if (!scopeSensor) continue
      const refreshed = await this.telemetry.refreshAssetProjection({
        assetId,
        calculatedAt: now,
        derivedOperationalStatus: projected.derivedOperationalStatus,
        organizationId: scopeSensor.organizationId,
        reason: projected.reason,
        sensorHealth: healthChanges.map(({ health, sensor }) => ({ health, sensorId: sensor.id })),
        siteId: scopeSensor.siteId,
        telemetryHealth: projected.telemetryHealth,
      })

      for (const { health, reading, sensor } of healthChanges) {
        await this.events.publish(
          this.envelope(sensor, randomUUID(), 'sensor.quality.updated', {
            health,
            quality: reading.quality,
            sensorId: sensor.id,
            sourceTimestamp: reading.sourceTimestamp.toISOString(),
          }),
        )
      }
      if (refreshed.changed) {
        await this.events.publish(
          this.envelope(scopeSensor, randomUUID(), 'asset.operational-status.updated', {
            calculatedAt: refreshed.state.calculatedAt.toISOString(),
            derivedOperationalStatus: refreshed.state.derivedOperationalStatus,
            reason: refreshed.state.reason,
            telemetryHealth: refreshed.state.telemetryHealth,
            version: refreshed.state.version,
          }),
        )
      }
    }
  }

  async getSiteSnapshots(
    organizationId: string,
    siteId: string,
    context: TenantContext,
  ): Promise<{ data: AssetTelemetrySnapshot[]; generatedAt: string }> {
    this.assertScope(organizationId, siteId, context)
    const [sensors, latest, states] = await Promise.all([
      this.sensorRegistry.listActiveForSite(organizationId, siteId),
      this.telemetry.listLatestForSite(organizationId, siteId),
      this.telemetry.listAssetStates(organizationId, siteId),
    ])
    const assetIds = [...new Set(sensors.map((sensor) => sensor.assetId))]
    const stateByAssetId = new Map(states.map((state) => [state.assetId, state]))
    return {
      data: assetIds.map((assetId) =>
        this.toSnapshot(
          organizationId,
          siteId,
          assetId,
          sensors.filter((sensor) => sensor.assetId === assetId),
          latest.filter((reading) => reading.assetId === assetId),
          stateByAssetId.get(assetId) ?? null,
        ),
      ),
      generatedAt: new Date().toISOString(),
    }
  }

  async getHistory(
    organizationId: string,
    siteId: string,
    assetId: string,
    query: TelemetryHistoryQuery,
    context: TenantContext,
  ) {
    this.assertScope(organizationId, siteId, context)
    const asset = await this.assets.getById(organizationId, assetId, context)
    if (asset.siteId !== siteId) this.throwAssetNotFound()
    const sensors = await this.sensorRegistry.listActiveForAsset(organizationId, siteId, assetId)
    if (!sensors.some((sensor) => sensor.id === query.sensorId)) {
      throw new NotFoundException({ code: 'SENSOR_NOT_FOUND', message: 'Sensor was not found.' })
    }
    const readings = await this.telemetry.listHistory({
      assetId,
      from: query.from,
      limit: query.limit,
      organizationId,
      sensorId: query.sensorId,
      siteId,
      to: query.to,
    })
    return {
      data: readings.map((reading) => ({
        ...reading,
        sequence: reading.sequence.toString(),
        value: reading.numericValue ?? reading.textValue,
      })),
      window: { from: query.from.toISOString(), to: query.to.toISOString() },
    }
  }

  async getIncidentReplayWindow(input: {
    assetIds: readonly string[]
    from: Date
    maxPointsPerSeries: number
    organizationId: string
    siteId: string
    to: Date
  }) {
    const rows = await this.telemetry.listReplayWindow(input)
    const groups = new Map<string, typeof rows>()
    for (const row of rows) {
      const group = groups.get(row.sensorId) ?? []
      group.push(row)
      groups.set(row.sensorId, group)
    }
    return [...groups.values()].flatMap((series) => {
      const first = series[0]
      if (!first) return []
      const points = downsampleReplayPoints(
        series.map((reading) => ({
          at: reading.sourceTimestamp.toISOString(),
          quality: reading.quality,
          value: reading.numericValue ?? reading.textValue ?? 'unknown',
        })),
        input.maxPointsPerSeries,
      )
      return [
        {
          assetId: first.assetId,
          downsampled: first.pointCount > BigInt(input.maxPointsPerSeries),
          measurement: first.measurement.toLowerCase(),
          points,
          sensorId: first.sensorId,
          unit: first.canonicalUnit,
        },
      ]
    })
  }

  private toSnapshot(
    organizationId: string,
    siteId: string,
    assetId: string,
    sensors: readonly RegisteredSensor[],
    latest: readonly {
      canonicalUnit: string
      health: string
      measurement: string
      numericValue: number | null
      quality: string
      receivedAt: Date
      sensorId: string
      sourceTimestamp: Date
      textValue: string | null
    }[],
    state: {
      calculatedAt: Date
      derivedOperationalStatus: string | null
      reason: string
      telemetryHealth: string
      version: number
    } | null,
  ): AssetTelemetrySnapshot {
    const sensorById = new Map(sensors.map((sensor) => [sensor.id, sensor]))
    const now = new Date()
    const readings = latest.flatMap((reading) => {
      const sensor = sensorById.get(reading.sensorId)
      if (!sensor) return []
      return [
        this.toLatestReading(sensor, {
          ...reading,
          health: deriveSensorHealth(
            reading.quality as Parameters<typeof deriveSensorHealth>[0],
            reading.sourceTimestamp,
            sensor.staleAfterSeconds,
            now,
          ),
        }),
      ]
    })
    const projection = deriveAssetTelemetryState(
      sensors,
      latest.map((reading) => ({
        ...reading,
        health: reading.health as Parameters<typeof deriveAssetTelemetryState>[1][number]['health'],
        measurement: reading.measurement as Parameters<
          typeof deriveAssetTelemetryState
        >[1][number]['measurement'],
        quality: reading.quality as Parameters<
          typeof deriveAssetTelemetryState
        >[1][number]['quality'],
      })),
      now,
    )
    return {
      assetId,
      calculatedAt: state?.calculatedAt.toISOString() ?? null,
      derivedOperationalStatus: projection.derivedOperationalStatus,
      organizationId,
      readings,
      reason: projection.reason,
      siteId,
      telemetryHealth: projection.telemetryHealth,
      version: state?.version ?? 0,
    }
  }

  private toLatestReading(
    sensor: RegisteredSensor,
    reading: {
      canonicalUnit: string
      health: string
      measurement: string
      numericValue: number | null
      quality: string
      receivedAt: Date
      sensorId: string
      sourceTimestamp: Date
      textValue: string | null
    },
  ): SensorLatestReading {
    return {
      assetId: sensor.assetId,
      canonicalUnit: reading.canonicalUnit as SensorLatestReading['canonicalUnit'],
      health: reading.health as SensorLatestReading['health'],
      measurement: reading.measurement.toLowerCase() as SensorLatestReading['measurement'],
      quality: reading.quality as SensorLatestReading['quality'],
      receivedAt: reading.receivedAt.toISOString(),
      sensorCode: sensor.code,
      sensorId: sensor.id,
      sensorName: sensor.name,
      sourceTimestamp: reading.sourceTimestamp.toISOString(),
      value: (reading.numericValue ??
        reading.textValue ??
        'unknown') as SensorLatestReading['value'],
    }
  }

  private envelope<TPayload>(
    sensor: RegisteredSensor,
    correlationId: string,
    type: TelemetryRealtimeEnvelope<TPayload>['type'],
    payload: TPayload,
  ): TelemetryRealtimeEnvelope<TPayload> {
    return {
      assetId: sensor.assetId,
      correlationId,
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      organizationId: sensor.organizationId,
      payload,
      schemaVersion: 1,
      siteId: sensor.siteId,
      type,
    }
  }

  private assertScope(organizationId: string, siteId: string, context: TenantContext): void {
    if (context.organizationId !== organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
    if (!context.allSites && !context.allowedSiteIds.includes(siteId)) {
      throw new NotFoundException({ code: 'SITE_NOT_FOUND', message: 'Site was not found.' })
    }
  }

  private throwAssetNotFound(): never {
    throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
  }
}

function downsampleReplayPoints<T extends { at: string }>(
  points: readonly T[],
  maximum: number,
): readonly T[] {
  if (points.length <= maximum) return points
  const result: T[] = [points[0]!]
  const interior = maximum - 2
  const step = (points.length - 2) / interior
  for (let index = 0; index < interior; index += 1) {
    result.push(points[Math.min(points.length - 2, 1 + Math.floor(index * step))]!)
  }
  result.push(points.at(-1)!)
  return result
}
