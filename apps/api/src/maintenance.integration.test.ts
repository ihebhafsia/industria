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
  WorkOrderPriority,
} from '@prisma/client'
import { argon2id, hash } from 'argon2'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (testDatabaseUrl === undefined) {
  throw new Error('TEST_DATABASE_URL is required for maintenance integration tests.')
}

const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })
const origin = 'http://localhost:3000'
const password = 'MaintenanceIntegration!2026'
const fixture = {
  assetType: '84000000-0000-4000-8000-000000000001',
  assets: {
    a1: '85000000-0000-4000-8000-000000000001',
    a2: '85000000-0000-4000-8000-000000000002',
    b: '85000000-0000-4000-8000-000000000003',
  },
  identities: {
    manager: '86100000-0000-4000-8000-000000000001',
    technician: '86100000-0000-4000-8000-000000000002',
    viewer: '86100000-0000-4000-8000-000000000003',
  },
  memberships: {
    manager: '86200000-0000-4000-8000-000000000001',
    technician: '86200000-0000-4000-8000-000000000002',
    viewer: '86200000-0000-4000-8000-000000000003',
  },
  organizations: {
    a: '81000000-0000-4000-8000-000000000001',
    b: '81000000-0000-4000-8000-000000000002',
  },
  sites: {
    a1: '82000000-0000-4000-8000-000000000001',
    a2: '82000000-0000-4000-8000-000000000002',
    b: '82000000-0000-4000-8000-000000000003',
  },
  users: {
    manager: '86000000-0000-4000-8000-000000000001',
    technician: '86000000-0000-4000-8000-000000000002',
    viewer: '86000000-0000-4000-8000-000000000003',
  },
  zones: {
    a1: '83000000-0000-4000-8000-000000000001',
    a2: '83000000-0000-4000-8000-000000000002',
    b: '83000000-0000-4000-8000-000000000003',
  },
} as const

let app: INestApplication
let managerToken = ''
let technicianToken = ''
let viewerToken = ''

function authorization(token: string) {
  return { Authorization: `Bearer ${token}` }
}

async function login(email: string): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200)
  return response.body.accessToken as string
}

async function cleanFixture(): Promise<void> {
  const organizationIds = Object.values(fixture.organizations)
  const userIds = Object.values(fixture.users)
  await prisma.maintenanceEvent.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.workOrder.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.workOrderCounter.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.maintenancePlan.deleteMany({ where: { organizationId: { in: organizationIds } } })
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

describe('Maintenance API authorization, isolation, recurrence, and workflow', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.NODE_ENV = 'test'
    process.env.MQTT_INGEST_ENABLED = 'false'
    process.env.CORS_ORIGINS = origin
    process.env.JWT_ACCESS_SECRET = 'maintenance_integration_access_secret_2026'
    process.env.AUDIT_HASH_SECRET = 'maintenance_integration_audit_secret_2026'
    process.env.REFRESH_COOKIE_SECURE = 'false'
    process.env.RATE_LIMIT_MAX = '1000'

    await prisma.$connect()
    await cleanFixture()
    await prisma.organization.createMany({
      data: [
        { id: fixture.organizations.a, name: 'Maintenance Tenant A', slug: 'maintenance-a' },
        { id: fixture.organizations.b, name: 'Maintenance Tenant B', slug: 'maintenance-b' },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'MA-A1',
          id: fixture.sites.a1,
          name: 'A1',
          organizationId: fixture.organizations.a,
          timezone: 'Africa/Tunis',
        },
        {
          code: 'MA-A2',
          id: fixture.sites.a2,
          name: 'A2',
          organizationId: fixture.organizations.a,
          timezone: 'UTC',
        },
        {
          code: 'MA-B',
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
        code: 'MAINTENANCE_TEST',
        id: fixture.assetType,
        name: 'Maintenance test machine',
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

    const passwordHashes = await Promise.all(
      Object.values(fixture.users).map(() =>
        hash(password, { memoryCost: 19_456, parallelism: 1, timeCost: 2, type: argon2id }),
      ),
    )
    const users = [
      {
        displayName: 'Maintenance Manager',
        email: 'maintenance.manager@industria.local',
        id: fixture.users.manager,
      },
      {
        displayName: 'Maintenance Technician',
        email: 'maintenance.technician@industria.local',
        id: fixture.users.technician,
      },
      {
        displayName: 'Maintenance Viewer',
        email: 'maintenance.viewer@industria.local',
        id: fixture.users.viewer,
      },
    ] as const
    for (const [index, user] of users.entries()) {
      const passwordHash = passwordHashes[index]
      if (!passwordHash) throw new Error('Maintenance test hash missing.')
      await prisma.user.create({ data: { ...user, status: UserStatus.ACTIVE } })
      const identityId = Object.values(fixture.identities)[index]
      if (!identityId) throw new Error('Maintenance test identity missing.')
      await prisma.userIdentity.create({
        data: {
          id: identityId,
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
          allSites: false,
          id: fixture.memberships.technician,
          organizationId: fixture.organizations.a,
          status: MembershipStatus.ACTIVE,
          userId: fixture.users.technician,
        },
        {
          allSites: false,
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
          role: Role.MAINTENANCE_MANAGER,
        },
        {
          membershipId: fixture.memberships.technician,
          organizationId: fixture.organizations.a,
          role: Role.TECHNICIAN,
        },
        {
          membershipId: fixture.memberships.viewer,
          organizationId: fixture.organizations.a,
          role: Role.VIEWER,
        },
      ],
    })
    await prisma.membershipSiteScope.createMany({
      data: [
        {
          membershipId: fixture.memberships.technician,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        {
          membershipId: fixture.memberships.viewer,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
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
    managerToken = await login('maintenance.manager@industria.local')
    technicianToken = await login('maintenance.technician@industria.local')
    viewerToken = await login('maintenance.viewer@industria.local')
  })

  afterAll(async () => {
    await app.close()
    await cleanFixture()
    await prisma.$disconnect()
  })

  it('enforces manager/viewer RBAC plus organization and Site isolation', async () => {
    const path = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/maintenance/plans`
    const payload = {
      assetId: fixture.assets.a1,
      calendarIntervalUnit: 'MONTH',
      calendarIntervalValue: 6,
      checklist: [{ label: 'Verify isolation', required: true }],
      defaultPriority: 'HIGH',
      leadTimeDays: 14,
      name: 'Six-month service',
      scheduleType: 'CALENDAR',
      startsAt: '2026-01-31T10:00:00.000Z',
    }

    await request(app.getHttpServer())
      .post(path)
      .set(authorization(viewerToken))
      .send(payload)
      .expect(403)
    await request(app.getHttpServer())
      .post(
        `/api/v1/organizations/${fixture.organizations.b}/sites/${fixture.sites.b}/maintenance/plans`,
      )
      .set(authorization(managerToken))
      .send({ ...payload, assetId: fixture.assets.b })
      .expect(404)
    await request(app.getHttpServer())
      .post(path)
      .set(authorization(managerToken))
      .send({ ...payload, assetId: fixture.assets.a2 })
      .expect(404)

    const created = await request(app.getHttpServer())
      .post(path)
      .set(authorization(managerToken))
      .send(payload)
      .expect(201)
    expect(created.body).toMatchObject({
      assetId: fixture.assets.a1,
      scheduleType: 'CALENDAR',
      timing: 'OVERDUE',
    })

    await expect(
      prisma.maintenancePlan.create({
        data: {
          assetId: fixture.assets.b,
          calendarIntervalUnit: 'MONTH',
          calendarIntervalValue: 1,
          checklistTemplate: [],
          defaultPriority: WorkOrderPriority.MEDIUM,
          leadTimeDays: 14,
          name: 'Cross-tenant plan',
          nextDueAt: new Date(),
          organizationId: fixture.organizations.a,
          scheduleTimezone: 'UTC',
          scheduleType: 'CALENDAR',
          siteId: fixture.sites.a1,
        },
      }),
    ).rejects.toBeTruthy()
  })

  it('generates and executes assigned work with checklist and lifecycle guards', async () => {
    const plan = await prisma.maintenancePlan.findFirstOrThrow({
      where: { assetId: fixture.assets.a1, organizationId: fixture.organizations.a },
    })
    const base = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/maintenance`
    const generated = await request(app.getHttpServer())
      .post(`${base}/plans/${plan.id}/generate`)
      .set(authorization(managerToken))
      .expect(201)
    expect(generated.body.number).toMatch(/^WO-\d{4}-\d{4}$/)

    const assignees = await request(app.getHttpServer())
      .get(`${base}/assignees`)
      .set(authorization(managerToken))
      .expect(200)
    expect(assignees.body.data.map(({ id }: { id: string }) => id)).toContain(
      fixture.memberships.technician,
    )
    expect(assignees.body.data.map(({ id }: { id: string }) => id)).not.toContain(
      fixture.memberships.viewer,
    )

    await request(app.getHttpServer())
      .patch(`${base}/work-orders/${generated.body.id}/assignment`)
      .set(authorization(managerToken))
      .send({
        assignedMembershipId: fixture.memberships.viewer,
        expectedVersion: generated.body.version,
      })
      .expect(400)

    const assigned = await request(app.getHttpServer())
      .patch(`${base}/work-orders/${generated.body.id}/assignment`)
      .set(authorization(managerToken))
      .send({
        assignedMembershipId: fixture.memberships.technician,
        expectedVersion: generated.body.version,
      })
      .expect(200)

    const started = await request(app.getHttpServer())
      .post(`${base}/work-orders/${generated.body.id}/transitions`)
      .set(authorization(technicianToken))
      .send({ expectedVersion: assigned.body.version, status: 'IN_PROGRESS' })
      .expect(201)
    await request(app.getHttpServer())
      .post(`${base}/work-orders/${generated.body.id}/transitions`)
      .set(authorization(technicianToken))
      .send({
        completionSummary: 'Attempt before checklist',
        expectedVersion: started.body.version,
        status: 'COMPLETED',
      })
      .expect(400)

    const checklistItem = started.body.checklist[0] as { id: string }
    const checked = await request(app.getHttpServer())
      .patch(`${base}/work-orders/${generated.body.id}/checklist`)
      .set(authorization(technicianToken))
      .send({
        expectedVersion: started.body.version,
        items: [{ completed: true, id: checklistItem.id }],
      })
      .expect(200)
    const completed = await request(app.getHttpServer())
      .post(`${base}/work-orders/${generated.body.id}/transitions`)
      .set(authorization(technicianToken))
      .send({
        completionSummary: 'Service completed and machine returned safely.',
        expectedVersion: checked.body.version,
        status: 'COMPLETED',
      })
      .expect(201)
    expect(completed.body.status).toBe('COMPLETED')
    await expect(
      prisma.maintenanceEvent.count({ where: { workOrderId: generated.body.id } }),
    ).resolves.toBeGreaterThanOrEqual(5)

    const unassigned = await request(app.getHttpServer())
      .post(`${base}/work-orders`)
      .set(authorization(managerToken))
      .send({
        assetId: fixture.assets.a1,
        checklist: [],
        priority: 'LOW',
        title: 'Unassigned work',
      })
      .expect(201)
    await request(app.getHttpServer())
      .post(`${base}/work-orders/${unassigned.body.id}/transitions`)
      .set(authorization(technicianToken))
      .send({ expectedVersion: unassigned.body.version, status: 'IN_PROGRESS' })
      .expect(403)
  })

  it('evaluates runtime triggers, generates once, and rejects decreasing runtime', async () => {
    const base = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/maintenance`
    const created = await request(app.getHttpServer())
      .post(`${base}/plans`)
      .set(authorization(managerToken))
      .send({
        assetId: fixture.assets.a1,
        checklist: [],
        currentRuntimeHours: 0,
        defaultPriority: 'CRITICAL',
        name: '2,000-hour service',
        runtimeIntervalHours: 2000,
        runtimeLeadHours: 200,
        scheduleType: 'RUNTIME',
      })
      .expect(201)
    const updated = await request(app.getHttpServer())
      .patch(`${base}/plans/${created.body.id}/runtime`)
      .set(authorization(managerToken))
      .send({ currentRuntimeHours: 1850, expectedVersion: created.body.version })
      .expect(200)
    expect(updated.body).toMatchObject({
      generatedWorkOrder: { dueRuntimeHours: 2000, source: 'PLAN' },
      plan: { currentRuntimeHours: 1850 },
    })

    await request(app.getHttpServer())
      .patch(`${base}/plans/${created.body.id}/runtime`)
      .set(authorization(managerToken))
      .send({ currentRuntimeHours: 1800, expectedVersion: updated.body.plan.version })
      .expect(400)
    await expect(
      prisma.workOrder.count({ where: { maintenancePlanId: created.body.id } }),
    ).resolves.toBe(1)
  })
})
