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
  UserStatus,
} from '@prisma/client'
import { argon2id, hash } from 'argon2'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (!testDatabaseUrl)
  throw new Error('TEST_DATABASE_URL is required for inspection integration tests.')

const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })
const origin = 'http://localhost:3000'
const password = 'InspectionIntegration!2026'
const fixture = {
  assetType: '94000000-0000-4000-8000-000000000001',
  assets: {
    a1: '95000000-0000-4000-8000-000000000001',
    a2: '95000000-0000-4000-8000-000000000002',
    b: '95000000-0000-4000-8000-000000000003',
  },
  identities: {
    manager: '96100000-0000-4000-8000-000000000001',
    viewer: '96100000-0000-4000-8000-000000000002',
  },
  memberships: {
    manager: '96200000-0000-4000-8000-000000000001',
    viewer: '96200000-0000-4000-8000-000000000002',
  },
  organizations: {
    a: '91000000-0000-4000-8000-000000000001',
    b: '91000000-0000-4000-8000-000000000002',
  },
  sites: {
    a1: '92000000-0000-4000-8000-000000000001',
    a2: '92000000-0000-4000-8000-000000000002',
    b: '92000000-0000-4000-8000-000000000003',
  },
  users: {
    manager: '96000000-0000-4000-8000-000000000001',
    viewer: '96000000-0000-4000-8000-000000000002',
  },
  zones: {
    a1: '93000000-0000-4000-8000-000000000001',
    a2: '93000000-0000-4000-8000-000000000002',
    b: '93000000-0000-4000-8000-000000000003',
  },
} as const

let app: INestApplication
let managerToken = ''
let viewerToken = ''

function authorization(token: string) {
  return { Authorization: `Bearer ${token}` }
}

async function login(email: string) {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200)
  return response.body.accessToken as string
}

async function cleanFixture() {
  const organizationIds = Object.values(fixture.organizations)
  const userIds = Object.values(fixture.users)
  await prisma.complianceDocument.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.documentVersion.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.document.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.inspection.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.inspectionType.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.auditLog.deleteMany({
    where: { OR: [{ organizationId: { in: organizationIds } }, { actorUserId: { in: userIds } }] },
  })
  const sessions = await prisma.authSession.findMany({
    select: { id: true },
    where: { userId: { in: userIds } },
  })
  await prisma.refreshToken.deleteMany({
    where: { sessionId: { in: sessions.map(({ id }) => id) } },
  })
  await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.membershipSiteScope.deleteMany({
    where: { organizationId: { in: organizationIds } },
  })
  await prisma.membershipRole.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.membership.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.userIdentity.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.asset.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.zone.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.site.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.assetType.deleteMany({ where: { id: fixture.assetType } })
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}

describe('Inspection RBAC, recurrence, and tenant isolation', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.NODE_ENV = 'test'
    process.env.MQTT_INGEST_ENABLED = 'false'
    process.env.CORS_ORIGINS = origin
    process.env.JWT_ACCESS_SECRET = 'inspection_integration_access_secret_2026'
    process.env.AUDIT_HASH_SECRET = 'inspection_integration_audit_secret_2026'
    process.env.REFRESH_COOKIE_SECURE = 'false'
    process.env.RATE_LIMIT_MAX = '1000'

    await prisma.$connect()
    await cleanFixture()
    await prisma.organization.createMany({
      data: [
        { id: fixture.organizations.a, name: 'Inspection A', slug: 'inspection-a' },
        { id: fixture.organizations.b, name: 'Inspection B', slug: 'inspection-b' },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'A1',
          id: fixture.sites.a1,
          name: 'A1',
          organizationId: fixture.organizations.a,
          timezone: 'Africa/Tunis',
        },
        {
          code: 'A2',
          id: fixture.sites.a2,
          name: 'A2',
          organizationId: fixture.organizations.a,
          timezone: 'UTC',
        },
        {
          code: 'B',
          id: fixture.sites.b,
          name: 'B',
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
          name: 'A1',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        {
          code: 'A2',
          id: fixture.zones.a2,
          name: 'A2',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a2,
        },
        {
          code: 'B',
          id: fixture.zones.b,
          name: 'B',
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
        },
      ],
    })
    await prisma.assetType.create({
      data: {
        category: AssetCategory.PRODUCTION,
        code: 'INSPECTION_TEST',
        id: fixture.assetType,
        name: 'Inspection test equipment',
      },
    })
    await prisma.asset.createMany({
      data: [
        {
          assetTypeId: fixture.assetType,
          code: 'A1',
          criticality: Criticality.HIGH,
          id: fixture.assets.a1,
          name: 'A1 asset',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
          zoneId: fixture.zones.a1,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'A2',
          criticality: Criticality.HIGH,
          id: fixture.assets.a2,
          name: 'A2 asset',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a2,
          zoneId: fixture.zones.a2,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'B',
          criticality: Criticality.HIGH,
          id: fixture.assets.b,
          name: 'B asset',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
          zoneId: fixture.zones.b,
        },
      ],
    })

    const passwordHash = await hash(password, {
      memoryCost: 19_456,
      parallelism: 1,
      timeCost: 2,
      type: argon2id,
    })
    const users = [
      {
        displayName: 'Inspection Manager',
        email: 'inspection.manager@industria.local',
        id: fixture.users.manager,
      },
      {
        displayName: 'Inspection Viewer',
        email: 'inspection.viewer@industria.local',
        id: fixture.users.viewer,
      },
    ] as const
    for (const [index, user] of users.entries()) {
      await prisma.user.create({ data: { ...user, status: UserStatus.ACTIVE } })
      await prisma.userIdentity.create({
        data: {
          id: Object.values(fixture.identities)[index]!,
          passwordHash,
          provider: IdentityProvider.LOCAL,
          providerSubject: user.email,
          userId: user.id,
          verifiedAt: new Date(),
        },
      })
    }
    await prisma.membership.createMany({
      data: [
        {
          allSites: true,
          id: fixture.memberships.manager,
          organizationId: fixture.organizations.a,
          status: MembershipStatus.ACTIVE,
          userId: fixture.users.manager,
        },
        {
          allSites: true,
          id: fixture.memberships.viewer,
          organizationId: fixture.organizations.a,
          status: MembershipStatus.ACTIVE,
          userId: fixture.users.viewer,
        },
      ],
    })
    await prisma.membershipRole.createMany({
      data: [
        {
          membershipId: fixture.memberships.manager,
          organizationId: fixture.organizations.a,
          role: Role.PLANT_MANAGER,
        },
        {
          membershipId: fixture.memberships.viewer,
          organizationId: fixture.organizations.a,
          role: Role.VIEWER,
        },
      ],
    })

    const { AppModule } = await import('./app.module')
    const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = testingModule.createNestApplication()
    app.use(cookieParser())
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { method: RequestMethod.GET, path: 'health' },
        { method: RequestMethod.GET, path: 'health/live' },
      ],
    })
    await app.init()
    managerToken = await login('inspection.manager@industria.local')
    viewerToken = await login('inspection.viewer@industria.local')
  })

  afterAll(async () => {
    await app.close()
    await cleanFixture()
    await prisma.$disconnect()
  })

  it('enforces role, organization, and Site boundaries', async () => {
    const typePath = `/api/v1/organizations/${fixture.organizations.a}/inspection-types`
    const typePayload = {
      category: 'PERIODIC_CONTROL',
      checklist: [{ label: 'Verify guard condition', required: true }],
      code: 'GENERIC-ANNUAL',
      dueSoonDays: 30,
      evidenceRequired: false,
      frequencyUnit: 'YEAR',
      frequencyValue: 1,
      name: 'Generic annual control',
      recurrenceBasis: 'COMPLETION_DATE',
      warningDays: 60,
    }
    await request(app.getHttpServer())
      .post(typePath)
      .set(authorization(viewerToken))
      .send(typePayload)
      .expect(403)
    const type = await request(app.getHttpServer())
      .post(typePath)
      .set(authorization(managerToken))
      .send(typePayload)
      .expect(201)

    const path = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/inspections`
    const payload = {
      assetId: fixture.assets.a1,
      dueAt: '2026-09-30T09:00:00.000Z',
      inspectionTypeId: type.body.id as string,
    }
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${fixture.organizations.b}/sites/${fixture.sites.b}/inspections`)
      .set(authorization(managerToken))
      .send({ ...payload, assetId: fixture.assets.b })
      .expect(404)
    await request(app.getHttpServer())
      .post(path)
      .set(authorization(managerToken))
      .send({ ...payload, assetId: fixture.assets.a2 })
      .expect(404)

    const scheduled = await request(app.getHttpServer())
      .post(path)
      .set(authorization(managerToken))
      .send(payload)
      .expect(201)
    await request(app.getHttpServer())
      .post(`${path}/${scheduled.body.id}/record`)
      .set(authorization(viewerToken))
      .send({ checklist: [], expectedVersion: 1, result: 'NON_COMPLIANT' })
      .expect(403)
  })

  it('records an outcome, schedules recurrence, and leaves operational status untouched', async () => {
    const scheduled = await prisma.inspection.findFirstOrThrow({
      where: { assetId: fixture.assets.a1, status: 'SCHEDULED' },
    })
    const checklist = scheduled.checklist as Array<{ id: string }>
    const path = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/inspections/${scheduled.id}/record`
    const completed = await request(app.getHttpServer())
      .post(path)
      .set(authorization(managerToken))
      .send({
        checklist: checklist.map(({ id }) => ({ completed: true, id })),
        completedAt: '2026-08-13T09:00:00.000Z',
        expectedVersion: scheduled.version,
        result: 'COMPLIANT_WITH_OBSERVATION',
        observations: 'Guard label should be refreshed.',
      })
      .expect(201)
    expect(completed.body).toMatchObject({
      result: 'COMPLIANT_WITH_OBSERVATION',
      status: 'COMPLETED',
    })
    await expect(
      prisma.inspection.count({
        where: {
          assetId: fixture.assets.a1,
          inspectionTypeId: scheduled.inspectionTypeId,
          status: 'SCHEDULED',
        },
      }),
    ).resolves.toBe(1)
    await expect(
      prisma.asset.findUniqueOrThrow({ where: { id: fixture.assets.a1 } }),
    ).resolves.toMatchObject({
      operationalStatus: OperationalStatus.RUNNING,
    })
  })
})
