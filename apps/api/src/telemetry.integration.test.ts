import { randomUUID } from 'node:crypto'

import { RequestMethod, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import {
  AssetCategory,
  Criticality,
  IdentityProvider,
  MembershipStatus,
  OperationalStatus,
  PrismaClient,
  Role,
  SensorType,
  TelemetryMeasurement,
  UserStatus,
} from '@prisma/client'
import { argon2id, hash } from 'argon2'
import cookieParser from 'cookie-parser'
import { io, type Socket } from 'socket.io-client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AlertsRepository } from './alerts/database/alerts.repository'
import { RealtimeIoAdapter } from './realtime/realtime-io.adapter'
import { TelemetryService } from './telemetry/application/telemetry.service'
import { TelemetryIngestionError } from './telemetry/domain/telemetry-policy'

import type {
  AlertRealtimeEnvelope,
  TelemetryPayload,
  TelemetryRealtimeEnvelope,
} from '@industria/types'
import type { AddressInfo } from 'node:net'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (testDatabaseUrl === undefined) throw new Error('TEST_DATABASE_URL is required.')

const origin = 'http://localhost:3000'
const password = 'TelemetryIntegration!2026'
const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })
const fixture = {
  assetType: '94000000-0000-4000-8000-000000000001',
  assets: {
    a1: '95000000-0000-4000-8000-000000000001',
    b: '95000000-0000-4000-8000-000000000002',
  },
  identity: '96100000-0000-4000-8000-000000000001',
  membership: '96200000-0000-4000-8000-000000000001',
  organizations: {
    a: '91000000-0000-4000-8000-000000000001',
    b: '91000000-0000-4000-8000-000000000002',
  },
  sensors: {
    a1: '97000000-0000-4000-8000-000000000001',
    b: '97000000-0000-4000-8000-000000000002',
  },
  sites: {
    a1: '92000000-0000-4000-8000-000000000001',
    a2: '92000000-0000-4000-8000-000000000002',
    b: '92000000-0000-4000-8000-000000000003',
  },
  user: '96000000-0000-4000-8000-000000000001',
  zones: {
    a1: '93000000-0000-4000-8000-000000000001',
    a2: '93000000-0000-4000-8000-000000000002',
    b: '93000000-0000-4000-8000-000000000003',
  },
} as const

let app: INestApplication
let accessToken = ''
let realtimeUrl = ''
let telemetry: TelemetryService

async function cleanFixture(): Promise<void> {
  const organizationIds = Object.values(fixture.organizations)
  await prisma.outboxEvent.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.alertEvent.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.alert.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.alertRuleMetric.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.alertRule.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.telemetryReading.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.sensorLatestValue.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.assetTelemetryState.deleteMany({
    where: { organizationId: { in: organizationIds } },
  })
  await prisma.sensor.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.auditLog.deleteMany({
    where: { OR: [{ organizationId: { in: organizationIds } }, { actorUserId: fixture.user }] },
  })
  const sessions = await prisma.authSession.findMany({
    select: { id: true },
    where: { userId: fixture.user },
  })
  await prisma.refreshToken.deleteMany({
    where: { sessionId: { in: sessions.map(({ id }) => id) } },
  })
  await prisma.authSession.deleteMany({ where: { userId: fixture.user } })
  await prisma.membershipSiteScope.deleteMany({
    where: { organizationId: { in: organizationIds } },
  })
  await prisma.membershipRole.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.membership.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.userIdentity.deleteMany({ where: { userId: fixture.user } })
  await prisma.asset.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.zone.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.site.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.assetType.deleteMany({ where: { id: fixture.assetType } })
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { id: fixture.user } })
}

function payload(
  messageId: string,
  sourceTimestamp: Date,
  value: number,
  quality: TelemetryPayload['quality'] = 'GOOD',
): TelemetryPayload {
  return {
    measurement: 'temperature',
    messageId,
    quality,
    schemaVersion: 1,
    sequence: Math.max(0, Math.floor(sourceTimestamp.getTime() / 1_000)),
    source: {
      epochId: 'telemetry-integration-epoch',
      kind: 'simulator',
      scenario: quality === 'BAD' ? 'SENSOR_FAILURE' : 'NORMAL',
      sourceId: 'integration-simulator',
    },
    sourceTimestamp: sourceTimestamp.toISOString(),
    unit: 'Cel',
    value,
  }
}

function connectSocket(token?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(`${realtimeUrl}/realtime/v1`, {
      auth: token ? { token } : {},
      extraHeaders: { Origin: origin },
      reconnection: false,
      timeout: 3_000,
      transports: ['websocket'],
    })
    socket.once('connect', () => resolve(socket))
    socket.once('connect_error', reject)
  })
}

describe('Realtime telemetry persistence, authorization, and fan-out', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.NODE_ENV = 'test'
    process.env.CORS_ORIGINS = origin
    process.env.JWT_ACCESS_SECRET = 'telemetry_integration_access_secret_2026'
    process.env.AUDIT_HASH_SECRET = 'telemetry_integration_audit_secret_2026'
    process.env.MQTT_INGEST_ENABLED = 'false'
    process.env.RATE_LIMIT_MAX = '1000'

    await prisma.$connect()
    await cleanFixture()
    await prisma.organization.createMany({
      data: [
        {
          id: fixture.organizations.a,
          mqttKey: 'telemetry_org_a',
          name: 'Telemetry A',
          slug: 'telemetry-a',
        },
        {
          id: fixture.organizations.b,
          mqttKey: 'telemetry_org_b',
          name: 'Telemetry B',
          slug: 'telemetry-b',
        },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'A1',
          id: fixture.sites.a1,
          mqttKey: 'telemetry_site_a1',
          name: 'Site A1',
          organizationId: fixture.organizations.a,
          timezone: 'UTC',
        },
        {
          code: 'A2',
          id: fixture.sites.a2,
          mqttKey: 'telemetry_site_a2',
          name: 'Site A2',
          organizationId: fixture.organizations.a,
          timezone: 'UTC',
        },
        {
          code: 'B',
          id: fixture.sites.b,
          mqttKey: 'telemetry_site_b',
          name: 'Site B',
          organizationId: fixture.organizations.b,
          timezone: 'UTC',
        },
      ],
    })
    await prisma.zone.createMany({
      data: [
        {
          code: 'A1',
          id: fixture.zones.a1,
          name: 'Zone A1',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        {
          code: 'A2',
          id: fixture.zones.a2,
          name: 'Zone A2',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a2,
        },
        {
          code: 'B',
          id: fixture.zones.b,
          name: 'Zone B',
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
        },
      ],
    })
    await prisma.assetType.create({
      data: {
        category: AssetCategory.UTILITIES,
        code: 'TELEMETRY_TEST',
        id: fixture.assetType,
        name: 'Telemetry test',
        organizationId: null,
      },
    })
    await prisma.asset.createMany({
      data: [
        {
          assetTypeId: fixture.assetType,
          code: 'TA1',
          criticality: Criticality.HIGH,
          id: fixture.assets.a1,
          mqttKey: 'telemetry_asset_a1',
          name: 'Telemetry Asset A1',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
          zoneId: fixture.zones.a1,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'TB',
          criticality: Criticality.HIGH,
          id: fixture.assets.b,
          mqttKey: 'telemetry_asset_b',
          name: 'Telemetry Asset B',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
          zoneId: fixture.zones.b,
        },
      ],
    })
    await prisma.sensor.createMany({
      data: [
        {
          acceptedSourceId: 'integration-simulator',
          assetId: fixture.assets.a1,
          canonicalUnit: 'Cel',
          code: 'TA1_TEMP',
          faultMaximum: 105,
          id: fixture.sensors.a1,
          measurement: TelemetryMeasurement.TEMPERATURE,
          mqttKey: 'telemetry_sensor_a1',
          name: 'Temperature',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
          staleAfterSeconds: 10,
          type: SensorType.TEMPERATURE,
          warningMaximum: 90,
        },
        {
          acceptedSourceId: 'integration-simulator',
          assetId: fixture.assets.b,
          canonicalUnit: 'Cel',
          code: 'TB_TEMP',
          id: fixture.sensors.b,
          measurement: TelemetryMeasurement.TEMPERATURE,
          mqttKey: 'telemetry_sensor_b',
          name: 'Temperature',
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
          staleAfterSeconds: 10,
          type: SensorType.TEMPERATURE,
        },
      ],
    })
    await prisma.user.create({
      data: {
        displayName: 'Telemetry Viewer',
        email: 'telemetry.viewer@industria.local',
        id: fixture.user,
        status: UserStatus.ACTIVE,
      },
    })
    await prisma.userIdentity.create({
      data: {
        id: fixture.identity,
        passwordHash: await hash(password, {
          memoryCost: 19_456,
          parallelism: 1,
          timeCost: 2,
          type: argon2id,
        }),
        provider: IdentityProvider.LOCAL,
        providerSubject: 'telemetry.viewer@industria.local',
        userId: fixture.user,
        verifiedAt: new Date(),
      },
    })
    await prisma.membership.create({
      data: {
        allSites: false,
        id: fixture.membership,
        organizationId: fixture.organizations.a,
        status: MembershipStatus.ACTIVE,
        userId: fixture.user,
      },
    })
    await prisma.membershipRole.create({
      data: {
        membershipId: fixture.membership,
        organizationId: fixture.organizations.a,
        role: Role.VIEWER,
      },
    })
    await prisma.membershipSiteScope.create({
      data: {
        membershipId: fixture.membership,
        organizationId: fixture.organizations.a,
        siteId: fixture.sites.a1,
      },
    })

    const { AppModule } = await import('./app.module')
    const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = testingModule.createNestApplication()
    app.use(cookieParser())
    app.useWebSocketAdapter(new RealtimeIoAdapter(app, [origin]))
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { method: RequestMethod.GET, path: 'health' },
        { method: RequestMethod.GET, path: 'health/live' },
      ],
    })
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    realtimeUrl = `http://127.0.0.1:${address.port}`
    telemetry = app.get(TelemetryService)
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'telemetry.viewer@industria.local', password })
      .expect(200)
    accessToken = login.body.accessToken as string
  })

  afterAll(async () => {
    await app.close()
    await cleanFixture()
    await prisma.$disconnect()
  })

  it('persists accepted data, deduplicates retries, rejects conflicts, and retains late history', async () => {
    const identity = {
      assetKey: 'telemetry_asset_a1',
      organizationKey: 'telemetry_org_a',
      sensorKey: 'telemetry_sensor_a1',
      siteKey: 'telemetry_site_a1',
    }
    const timestamp = new Date()
    const messageId = randomUUID()
    expect(await telemetry.ingest(identity, payload(messageId, timestamp, 76))).toBe('ACCEPTED')
    expect(await telemetry.ingest(identity, payload(messageId, timestamp, 76))).toBe('DUPLICATE')
    await expect(
      telemetry.ingest(identity, payload(messageId, timestamp, 77)),
    ).rejects.toMatchObject({
      code: 'CONFLICTING_MESSAGE_ID',
    } satisfies Partial<TelemetryIngestionError>)
    expect(
      await telemetry.ingest(
        identity,
        payload(randomUUID(), new Date(timestamp.getTime() - 1_000), 70),
      ),
    ).toBe('LATE')

    expect(
      await prisma.telemetryReading.count({
        where: { organizationId: fixture.organizations.a, sensorId: fixture.sensors.a1 },
      }),
    ).toBe(2)
    expect(
      (await prisma.sensorLatestValue.findUnique({ where: { sensorId: fixture.sensors.a1 } }))
        ?.numericValue,
    ).toBe(76)
  })

  it('stores BAD quality visibly and rejects an unresolved cross-tenant topic chain', async () => {
    const socket = await connectSocket(accessToken)
    await new Promise<void>((resolve, reject) => {
      socket.timeout(3_000).emit(
        'telemetry.subscribe',
        {
          assetIds: [],
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        (error: Error | null) => (error ? reject(error) : resolve()),
      )
    })
    const projectionEvent = new Promise<TelemetryRealtimeEnvelope>((resolve) =>
      socket.once('asset.operational-status.updated', resolve),
    )
    const timestamp = new Date(Date.now() + 1_000)
    await telemetry.ingest(
      {
        assetKey: 'telemetry_asset_a1',
        organizationKey: 'telemetry_org_a',
        sensorKey: 'telemetry_sensor_a1',
        siteKey: 'telemetry_site_a1',
      },
      payload(randomUUID(), timestamp, 76, 'BAD'),
    )
    expect(
      (await prisma.sensorLatestValue.findUnique({ where: { sensorId: fixture.sensors.a1 } }))
        ?.quality,
    ).toBe('BAD')
    expect(
      (await prisma.assetTelemetryState.findUnique({ where: { assetId: fixture.assets.a1 } }))
        ?.telemetryHealth,
    ).toBe('BAD')
    await expect(Promise.race([projectionEvent, timeout(5_000)])).resolves.toMatchObject({
      payload: { telemetryHealth: 'BAD' },
      type: 'asset.operational-status.updated',
    })
    socket.disconnect()

    await expect(
      telemetry.ingest(
        {
          assetKey: 'telemetry_asset_b',
          organizationKey: 'telemetry_org_a',
          sensorKey: 'telemetry_sensor_b',
          siteKey: 'telemetry_site_b',
        },
        payload(randomUUID(), timestamp, 75),
      ),
    ).rejects.toMatchObject({ code: 'SENSOR_NOT_REGISTERED' })
  })

  it('keeps an assigned MQTT routing identity immutable', async () => {
    await expect(
      prisma.sensor.update({
        data: { mqttKey: 'changed_sensor_key' },
        where: { id: fixture.sensors.a1 },
      }),
    ).rejects.toThrow()

    expect((await prisma.sensor.findUnique({ where: { id: fixture.sensors.a1 } }))?.mqttKey).toBe(
      'telemetry_sensor_a1',
    )
  })

  it('enforces tenant and Site scope on latest telemetry REST snapshots', async () => {
    const authorization = { Authorization: `Bearer ${accessToken}` }
    await request(app.getHttpServer())
      .get(
        `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/telemetry/latest`,
      )
      .set(authorization)
      .expect(200)
    await request(app.getHttpServer())
      .get(
        `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a2}/telemetry/latest`,
      )
      .set(authorization)
      .expect(404)
    await request(app.getHttpServer())
      .get(
        `/api/v1/organizations/${fixture.organizations.b}/sites/${fixture.sites.b}/telemetry/latest`,
      )
      .set(authorization)
      .expect(404)
  })

  it('authenticates sockets, denies cross-Site subscriptions, and fans out committed readings', async () => {
    await expect(connectSocket()).rejects.toBeTruthy()
    const socket = await connectSocket(accessToken)
    const acknowledgement = await new Promise<{ siteId: string }>((resolve, reject) => {
      socket.timeout(3_000).emit(
        'telemetry.subscribe',
        {
          assetIds: [fixture.assets.a1],
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        (error: Error | null, response: { siteId: string }) =>
          error ? reject(error) : resolve(response),
      )
    })
    expect(acknowledgement.siteId).toBe(fixture.sites.a1)

    const denied = new Promise<unknown>((resolve) => socket.once('exception', resolve))
    socket.emit('telemetry.subscribe', {
      assetIds: [],
      organizationId: fixture.organizations.a,
      siteId: fixture.sites.a2,
    })
    await expect(Promise.race([denied, timeout(3_000)])).resolves.not.toBe('timeout')

    const eventPromise = new Promise<TelemetryRealtimeEnvelope>((resolve) =>
      socket.once('asset.telemetry.updated', resolve),
    )
    await telemetry.ingest(
      {
        assetKey: 'telemetry_asset_a1',
        organizationKey: 'telemetry_org_a',
        sensorKey: 'telemetry_sensor_a1',
        siteKey: 'telemetry_site_a1',
      },
      payload(randomUUID(), new Date(Date.now() + 2_000), 82),
    )
    const event = await Promise.race([eventPromise, timeout(5_000)])
    expect(event).not.toBe('timeout')
    if (event !== 'timeout') expect(event.assetId).toBe(fixture.assets.a1)
    socket.disconnect()
  })

  it('evaluates committed telemetry into one durable alert, recovers, and enforces cooldown', async () => {
    const ruleId = randomUUID()
    await prisma.alertRule.create({
      data: {
        assetId: fixture.assets.a1,
        autoResolve: true,
        conditions: {
          conditions: [{ metric: 'temperature', operator: 'GT', unit: 'Cel', value: 85 }],
          logic: 'AND',
        },
        cooldownSeconds: 300,
        createdByUserId: fixture.user,
        durationSeconds: 0,
        enabled: true,
        id: ruleId,
        metric: 'temperature',
        metrics: {
          create: [{ metric: 'temperature' }],
        },
        name: 'Integration temperature threshold',
        organizationId: fixture.organizations.a,
        recoveryDurationSeconds: 0,
        scopeType: 'ASSET',
        severity: 'CRITICAL',
        siteId: fixture.sites.a1,
      },
    })
    const candidates = await app.get(AlertsRepository).findCandidates({
      assetId: fixture.assets.a1,
      assetTypeId: fixture.assetType,
      metric: 'temperature',
      organizationId: fixture.organizations.a,
      siteId: fixture.sites.a1,
      zoneId: fixture.zones.a1,
    })
    expect(candidates.map((candidate) => candidate.id)).toContain(ruleId)
    const alertSocket = await connectSocket(accessToken)
    await new Promise<void>((resolve, reject) => {
      alertSocket.timeout(3_000).emit(
        'telemetry.subscribe',
        {
          assetIds: [],
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        (error: Error | null) => (error ? reject(error) : resolve()),
      )
    })
    const realtimeAlert = new Promise<AlertRealtimeEnvelope>((resolve) =>
      alertSocket.once('alert.created', resolve),
    )
    const identity = {
      assetKey: 'telemetry_asset_a1',
      organizationKey: 'telemetry_org_a',
      sensorKey: 'telemetry_sensor_a1',
      siteKey: 'telemetry_site_a1',
    }
    const baseline = Date.now() + 10_000

    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline - 1_000), 70))
    expect(await prisma.alert.count({ where: { ruleId } })).toBe(0)
    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline), 100, 'BAD'))
    expect(await prisma.alert.count({ where: { ruleId } })).toBe(0)

    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline + 1_000), 91))
    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline + 2_000), 94))
    const triggered = await prisma.alert.findFirstOrThrow({ where: { ruleId } })
    expect(triggered.status).toBe('ACTIVE')
    expect(triggered.triggerValue).toBe(91)
    expect(await prisma.alert.count({ where: { ruleId } })).toBe(1)
    expect(
      await prisma.alertEvent.count({ where: { alertId: triggered.id, type: 'TRIGGERED' } }),
    ).toBe(1)
    expect(
      await prisma.outboxEvent.count({ where: { aggregateId: triggered.id } }),
    ).toBeGreaterThan(0)
    await expect(Promise.race([realtimeAlert, timeout(5_000)])).resolves.toMatchObject({
      assetId: fixture.assets.a1,
      payload: { alertId: triggered.id, severity: 'CRITICAL', status: 'ACTIVE' },
      type: 'alert.created',
    })
    alertSocket.disconnect()

    const authorization = { Authorization: `Bearer ${accessToken}` }
    const list = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.a}/alerts?siteId=${fixture.sites.a1}`)
      .set(authorization)
      .expect(200)
    expect(list.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: triggered.id })]),
    )
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.b}/alerts?siteId=${fixture.sites.b}`)
      .set(authorization)
      .expect(404)
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${fixture.organizations.a}/alerts/${triggered.id}/acknowledge`)
      .set(authorization)
      .send({ expectedVersion: triggered.version })
      .expect(403)

    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline + 3_000), 70))
    expect((await prisma.alert.findUniqueOrThrow({ where: { id: triggered.id } })).status).toBe(
      'RESOLVED',
    )
    await telemetry.ingest(identity, payload(randomUUID(), new Date(baseline + 4_000), 96))
    expect(await prisma.alert.count({ where: { ruleId } })).toBe(1)
  })
})

function timeout(milliseconds: number): Promise<'timeout'> {
  return new Promise((resolve) => setTimeout(() => resolve('timeout'), milliseconds))
}
