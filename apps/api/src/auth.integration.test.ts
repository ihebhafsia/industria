import { RequestMethod, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import {
  AssetCategory,
  AuditOutcome,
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

import { Permission } from './authorization/permission'
import { AuthorizationService } from './organizations/application/authorization.service'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (testDatabaseUrl === undefined) {
  throw new Error('TEST_DATABASE_URL is required for authentication integration tests.')
}

const origin = 'http://localhost:3000'
const password = 'AuthenticationTest!2026'
const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })

const fixture = {
  assets: {
    siteA1: '75000000-0000-4000-8000-000000000001',
    siteA2: '75000000-0000-4000-8000-000000000002',
    siteB: '75000000-0000-4000-8000-000000000003',
  },
  assetType: '74000000-0000-4000-8000-000000000001',
  identities: {
    manager: '76100000-0000-4000-8000-000000000001',
    viewer: '76100000-0000-4000-8000-000000000002',
  },
  memberships: {
    manager: '76200000-0000-4000-8000-000000000001',
    viewer: '76200000-0000-4000-8000-000000000002',
  },
  organizations: {
    a: '71000000-0000-4000-8000-000000000001',
    b: '71000000-0000-4000-8000-000000000002',
  },
  sites: {
    a1: '72000000-0000-4000-8000-000000000001',
    a2: '72000000-0000-4000-8000-000000000002',
    b: '72000000-0000-4000-8000-000000000003',
  },
  users: {
    manager: '76000000-0000-4000-8000-000000000001',
    viewer: '76000000-0000-4000-8000-000000000002',
  },
  zones: {
    a1: '73000000-0000-4000-8000-000000000001',
    a2: '73000000-0000-4000-8000-000000000002',
    b: '73000000-0000-4000-8000-000000000003',
  },
} as const

let app: INestApplication
let authorization: AuthorizationService
let managerAccessToken = ''

function authorizationHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` }
}

function extractCookie(response: request.Response): string {
  const header: unknown = response.headers['set-cookie']
  const first = Array.isArray(header) ? header[0] : header

  if (typeof first !== 'string') {
    throw new Error('Authentication response did not set a refresh cookie.')
  }

  const cookie = first.split(';')[0]
  if (cookie === undefined) {
    throw new Error('Authentication response returned a malformed refresh cookie.')
  }

  return cookie
}

async function login(email: string): Promise<{ accessToken: string; cookie: string }> {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .send({ email, password })
    .expect(200)

  return { accessToken: response.body.accessToken as string, cookie: extractCookie(response) }
}

async function cleanFixture(): Promise<void> {
  const organizationIds = Object.values(fixture.organizations)
  const userIds = Object.values(fixture.users)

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
  await prisma.twinAssetBinding.deleteMany({
    where: { organizationId: { in: organizationIds } },
  })
  await prisma.asset.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.zone.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.twinScene.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.site.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.assetType.deleteMany({ where: { id: fixture.assetType } })
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}

describe('Authentication, session rotation, RBAC, and tenant isolation', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.NODE_ENV = 'test'
    process.env.MQTT_INGEST_ENABLED = 'false'
    process.env.CORS_ORIGINS = origin
    process.env.JWT_ACCESS_SECRET = 'authentication_integration_test_secret_2026'
    process.env.AUDIT_HASH_SECRET = 'authentication_integration_audit_secret_2026'
    process.env.REFRESH_COOKIE_SECURE = 'false'
    process.env.RATE_LIMIT_MAX = '1000'

    await prisma.$connect()
    await cleanFixture()

    await prisma.organization.createMany({
      data: [
        { id: fixture.organizations.a, name: 'Authentication Tenant A', slug: 'auth-tenant-a' },
        { id: fixture.organizations.b, name: 'Authentication Tenant B', slug: 'auth-tenant-b' },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'AUTH-A1',
          id: fixture.sites.a1,
          name: 'Tenant A Site 1',
          organizationId: fixture.organizations.a,
          timezone: 'Africa/Tunis',
        },
        {
          code: 'AUTH-A2',
          id: fixture.sites.a2,
          name: 'Tenant A Site 2',
          organizationId: fixture.organizations.a,
          timezone: 'Africa/Tunis',
        },
        {
          code: 'AUTH-B',
          id: fixture.sites.b,
          name: 'Tenant B Site',
          organizationId: fixture.organizations.b,
          timezone: 'UTC',
        },
      ],
    })
    await prisma.zone.createMany({
      data: [
        {
          code: 'AUTH-A1',
          id: fixture.zones.a1,
          name: 'Tenant A Zone 1',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
        },
        {
          code: 'AUTH-A2',
          id: fixture.zones.a2,
          name: 'Tenant A Zone 2',
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a2,
        },
        {
          code: 'AUTH-B',
          id: fixture.zones.b,
          name: 'Tenant B Zone',
          organizationId: fixture.organizations.b,
          siteId: fixture.sites.b,
        },
      ],
    })
    await prisma.assetType.create({
      data: {
        category: AssetCategory.PRODUCTION,
        code: 'AUTH_INTEGRATION_TYPE',
        id: fixture.assetType,
        name: 'Authentication Integration Type',
      },
    })
    await prisma.asset.createMany({
      data: [
        {
          assetTypeId: fixture.assetType,
          code: 'AUTH-A1',
          criticality: Criticality.MEDIUM,
          id: fixture.assets.siteA1,
          name: 'Tenant A Site 1 Asset',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a1,
          zoneId: fixture.zones.a1,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'AUTH-A2',
          criticality: Criticality.MEDIUM,
          id: fixture.assets.siteA2,
          name: 'Tenant A Site 2 Asset',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizations.a,
          siteId: fixture.sites.a2,
          zoneId: fixture.zones.a2,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'AUTH-B',
          criticality: Criticality.MEDIUM,
          id: fixture.assets.siteB,
          name: 'Tenant B Asset',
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
    const [managerPasswordHash, viewerPasswordHash] = passwordHashes
    if (managerPasswordHash === undefined || viewerPasswordHash === undefined) {
      throw new Error('Authentication test password hashes were not generated.')
    }
    await prisma.user.createMany({
      data: [
        {
          displayName: 'Authentication Manager',
          email: 'auth.manager@industria.local',
          id: fixture.users.manager,
          status: UserStatus.ACTIVE,
        },
        {
          displayName: 'Authentication Viewer',
          email: 'auth.viewer@industria.local',
          id: fixture.users.viewer,
          status: UserStatus.ACTIVE,
        },
      ],
    })
    await prisma.userIdentity.createMany({
      data: [
        {
          id: fixture.identities.manager,
          passwordHash: managerPasswordHash,
          provider: IdentityProvider.LOCAL,
          providerSubject: 'auth.manager@industria.local',
          userId: fixture.users.manager,
          verifiedAt: new Date(),
        },
        {
          id: fixture.identities.viewer,
          passwordHash: viewerPasswordHash,
          provider: IdentityProvider.LOCAL,
          providerSubject: 'auth.viewer@industria.local',
          userId: fixture.users.viewer,
          verifiedAt: new Date(),
        },
      ],
    })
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
    await prisma.membershipSiteScope.create({
      data: {
        membershipId: fixture.memberships.viewer,
        organizationId: fixture.organizations.a,
        siteId: fixture.sites.a1,
      },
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
    authorization = app.get(AuthorizationService)
  })

  afterAll(async () => {
    await app.close()
    await cleanFixture()
    await prisma.$disconnect()
  })

  it('logs in with a local identity and exposes the current user without credential data', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'AUTH.MANAGER@industria.local', password })
      .expect(200)

    managerAccessToken = response.body.accessToken as string
    expect(response.body).toMatchObject({
      expiresIn: 600,
      tokenType: 'Bearer',
      user: { email: 'auth.manager@industria.local', id: fixture.users.manager },
    })
    expect(JSON.stringify(response.body)).not.toContain('password')
    expect(extractCookie(response)).toMatch(/^industria_refresh=/)

    const current = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set(authorizationHeader(managerAccessToken))
      .expect(200)

    expect(current.body.memberships[0]).toMatchObject({
      allSites: true,
      organizationId: fixture.organizations.a,
      roles: [Role.PLANT_MANAGER],
    })
    expect(current.body.memberships[0].permissions).toContain(Permission.ASSET_UPDATE)
  })

  it('returns the same safe error for an invalid password', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'auth.manager@industria.local', password: 'incorrect' })
      .expect(401)

    expect(response.body).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      detail: 'Email or password is incorrect.',
      status: 401,
    })
    expect(response.body.correlationId).toEqual(expect.any(String))
  })

  it('rotates refresh tokens and revokes the whole family when an old token is reused', async () => {
    const loggedIn = await login('auth.manager@industria.local')
    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', loggedIn.cookie)
      .set('Origin', origin)
      .expect(200)
    const replacementCookie = extractCookie(refreshed)

    expect(replacementCookie).not.toBe(loggedIn.cookie)
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', loggedIn.cookie)
      .set('Origin', origin)
      .expect(401)
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', replacementCookie)
      .set('Origin', origin)
      .expect(401)

    const rawToken = loggedIn.cookie.split('=')[1]
    const storedTokens = await prisma.refreshToken.findMany({
      select: { tokenHash: true },
      where: { session: { userId: fixture.users.manager } },
    })
    expect(storedTokens.every(({ tokenHash }) => tokenHash.length === 64)).toBe(true)
    expect(storedTokens.some(({ tokenHash }) => tokenHash === rawToken)).toBe(false)
    await expect(
      prisma.auditLog.findFirst({
        where: { action: 'auth.refresh.reuse_detected', actorUserId: fixture.users.manager },
      }),
    ).resolves.not.toBeNull()
  })

  it('revokes logout sessions immediately, including already-issued access tokens', async () => {
    const loggedIn = await login('auth.viewer@industria.local')

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', loggedIn.cookie)
      .set('Origin', origin)
      .expect(204)
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set(authorizationHeader(loggedIn.accessToken))
      .expect(401)
  })

  it('allows a user to list and revoke only their own sessions', async () => {
    const loggedIn = await login('auth.manager@industria.local')
    const sessions = await request(app.getHttpServer())
      .get('/api/v1/me/sessions')
      .set(authorizationHeader(loggedIn.accessToken))
      .expect(200)
    const current = (sessions.body.data as Array<{ current: boolean; id: string }>).find(
      ({ current: isCurrent }) => isCurrent,
    )

    expect(current).toBeDefined()
    await request(app.getHttpServer())
      .delete(`/api/v1/me/sessions/${current?.id}`)
      .set(authorizationHeader(loggedIn.accessToken))
      .expect(204)
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set(authorizationHeader(loggedIn.accessToken))
      .expect(401)
  })

  it('requires authentication and blocks cross-organization, cross-site, and IDOR access', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.a}/sites`)
      .expect(401)

    const viewer = await login('auth.viewer@industria.local')
    const viewerHeader = authorizationHeader(viewer.accessToken)

    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.b}/assets/${fixture.assets.siteB}`)
      .set(viewerHeader)
      .expect(404)
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a2}/assets`)
      .set(viewerHeader)
      .expect(404)
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.a}/assets/${fixture.assets.siteA2}`)
      .set(viewerHeader)
      .expect(404)

    const authorized = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a2}/assets`)
      .set(authorizationHeader(managerAccessToken))
      .expect(200)
    expect(authorized.body.data).toHaveLength(1)
  })

  it('denies asset mutation permission to viewers and grants it to an authorized manager', async () => {
    await expect(
      authorization.authorize(
        fixture.users.viewer,
        fixture.organizations.a,
        Permission.ASSET_UPDATE,
      ),
    ).rejects.toMatchObject({ status: 403 })

    await expect(
      authorization.authorize(
        fixture.users.manager,
        fixture.organizations.a,
        Permission.ASSET_UPDATE,
      ),
    ).resolves.toMatchObject({
      organizationId: fixture.organizations.a,
      roles: [Role.PLANT_MANAGER],
    })
  })

  it('enforces Asset and Twin mutation RBAC, tenant scope, versioning, and transform validation', async () => {
    const manager = await login('auth.manager@industria.local')
    const viewer = await login('auth.viewer@industria.local')
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id: fixture.assets.siteA1 } })
    const path = `/api/v1/organizations/${fixture.organizations.a}/sites/${fixture.sites.a1}/assets/${fixture.assets.siteA1}`

    await request(app.getHttpServer())
      .patch(path)
      .set(authorizationHeader(viewer.accessToken))
      .send({ expectedVersion: asset.version, name: 'Viewer escalation attempt' })
      .expect(403)

    await request(app.getHttpServer())
      .patch(
        `/api/v1/organizations/${fixture.organizations.b}/sites/${fixture.sites.b}/assets/${fixture.assets.siteB}`,
      )
      .set(authorizationHeader(manager.accessToken))
      .send({ expectedVersion: 1, name: 'Cross-tenant edit attempt' })
      .expect(404)

    const updated = await request(app.getHttpServer())
      .patch(path)
      .set(authorizationHeader(manager.accessToken))
      .send({ expectedVersion: asset.version, name: 'Manager-updated Asset' })
      .expect(200)
    expect(updated.body).toMatchObject({
      name: 'Manager-updated Asset',
      version: asset.version + 1,
    })

    await request(app.getHttpServer())
      .patch(`${path}/twin-transform`)
      .set(authorizationHeader(manager.accessToken))
      .send({
        expectedVersion: updated.body.version,
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [0, 1, 1] },
        zoneId: fixture.zones.a1,
      })
      .expect(400)

    const placed = await request(app.getHttpServer())
      .patch(`${path}/twin-transform`)
      .set(authorizationHeader(manager.accessToken))
      .send({
        expectedVersion: updated.body.version,
        transform: { position: [2.25, 0, -1], rotation: [0, 1.57, 0], scale: [1, 1, 1] },
        zoneId: fixture.zones.a1,
      })
      .expect(200)
    expect(placed.body).toMatchObject({
      twinBinding: { positionX: 2.25, rotationY: 1.57, scaleX: 1 },
      version: asset.version + 2,
    })

    await request(app.getHttpServer())
      .patch(path)
      .set(authorizationHeader(manager.accessToken))
      .send({ expectedVersion: asset.version, name: 'Stale update' })
      .expect(409)

    await expect(
      prisma.auditLog.findFirst({
        where: {
          action: 'digital_twin.asset_transform_updated',
          actorUserId: fixture.users.manager,
          targetId: fixture.assets.siteA1,
        },
      }),
    ).resolves.not.toBeNull()
  })

  it('persists audit outcomes without raw passwords or refresh tokens', async () => {
    const logs = await prisma.auditLog.findMany({
      where: { actorUserId: { in: Object.values(fixture.users) } },
    })
    const serialized = JSON.stringify(logs)

    expect(logs.some(({ outcome }) => outcome === AuditOutcome.SUCCESS)).toBe(true)
    expect(serialized).not.toContain(password)
    expect(serialized).not.toContain('industria_refresh=')
  })
})
