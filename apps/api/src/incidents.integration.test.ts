import {
  AssetCategory,
  Criticality,
  IncidentSeverity,
  OperationalStatus,
  PrismaClient,
  UserStatus,
} from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { AuditService } from './audit/audit.service'
import { Permission } from './authorization/permission'
import { PrismaService } from './database/prisma.service'
import { IncidentsRepository } from './incidents/database/incidents.repository'

import type { AuthPrincipal } from './auth/auth.types'
import type { TenantContext } from './authorization/tenant-context'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (!testDatabaseUrl)
  throw new Error('TEST_DATABASE_URL is required for incident integration tests.')

const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })
const audit = { recordInTransaction: vi.fn(async () => undefined) }
const repository = new IncidentsRepository(
  audit as unknown as AuditService,
  prisma as unknown as PrismaService,
)
const fixture = {
  assetA: '96000000-0000-4000-8000-000000000001',
  assetB: '96000000-0000-4000-8000-000000000002',
  assetType: '96100000-0000-4000-8000-000000000001',
  organizationA: '96200000-0000-4000-8000-000000000001',
  organizationB: '96200000-0000-4000-8000-000000000002',
  siteA: '96300000-0000-4000-8000-000000000001',
  siteB: '96300000-0000-4000-8000-000000000002',
  user: '96400000-0000-4000-8000-000000000001',
  zoneA: '96500000-0000-4000-8000-000000000001',
  zoneB: '96500000-0000-4000-8000-000000000002',
} as const

const principal: AuthPrincipal = {
  jwtId: '96600000-0000-4000-8000-000000000001',
  sessionId: '96600000-0000-4000-8000-000000000002',
  userId: fixture.user,
}
const tenant: TenantContext = {
  allSites: true,
  allowedSiteIds: [],
  membershipId: '96700000-0000-4000-8000-000000000001',
  organizationId: fixture.organizationA,
  permissions: [Permission.INCIDENT_READ, Permission.INCIDENT_MANAGE],
  roles: [],
  userId: fixture.user,
}

async function clean(): Promise<void> {
  await prisma.outboxEvent.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.incident.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.incidentCounter.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.asset.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.assetType.deleteMany({ where: { id: fixture.assetType } })
  await prisma.zone.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.site.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.organization.deleteMany({
    where: { id: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.user.deleteMany({ where: { id: fixture.user } })
}

describe('incident persistence and tenant boundaries', () => {
  beforeAll(async () => {
    await prisma.$connect()
    await clean()
    await prisma.user.create({
      data: {
        displayName: 'Incident Operator',
        email: 'incident-integration@industria.test',
        id: fixture.user,
        status: UserStatus.ACTIVE,
      },
    })
    await prisma.organization.createMany({
      data: [
        { id: fixture.organizationA, name: 'Incident Tenant A', slug: 'incident-integration-a' },
        { id: fixture.organizationB, name: 'Incident Tenant B', slug: 'incident-integration-b' },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'A',
          id: fixture.siteA,
          name: 'Site A',
          organizationId: fixture.organizationA,
          timezone: 'UTC',
        },
        {
          code: 'B',
          id: fixture.siteB,
          name: 'Site B',
          organizationId: fixture.organizationB,
          timezone: 'UTC',
        },
      ],
    })
    await prisma.zone.createMany({
      data: [
        {
          code: 'ZA',
          id: fixture.zoneA,
          name: 'Zone A',
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
        },
        {
          code: 'ZB',
          id: fixture.zoneB,
          name: 'Zone B',
          organizationId: fixture.organizationB,
          siteId: fixture.siteB,
        },
      ],
    })
    await prisma.assetType.create({
      data: {
        category: AssetCategory.UTILITIES,
        code: 'INCIDENT_TEST',
        id: fixture.assetType,
        name: 'Incident test asset',
      },
    })
    await prisma.asset.createMany({
      data: [
        {
          assetTypeId: fixture.assetType,
          code: 'A-1',
          criticality: Criticality.CRITICAL,
          id: fixture.assetA,
          name: 'Asset A',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
          zoneId: fixture.zoneA,
        },
        {
          assetTypeId: fixture.assetType,
          code: 'B-1',
          criticality: Criticality.HIGH,
          id: fixture.assetB,
          name: 'Asset B',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizationB,
          siteId: fixture.siteB,
          zoneId: fixture.zoneB,
        },
      ],
    })
  })

  afterAll(async () => {
    await clean()
    await prisma.$disconnect()
  })

  it('allocates unique monotonic references under concurrent creation and writes timeline events', async () => {
    const detectedAt = new Date().toISOString()
    const created = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        repository.create(
          fixture.organizationA,
          {
            alertIds: [],
            assetIds: [],
            description: null,
            detectedAt,
            primaryAssetId: fixture.assetA,
            severity: IncidentSeverity.HIGH,
            siteId: fixture.siteA,
            title: `Concurrent incident ${index}`,
          },
          [fixture.assetA],
          [],
          {
            metadata: {
              correlationId: `96800000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
            },
            principal,
          },
        ),
      ),
    )
    const references = created.map(({ reference }) => reference).sort()
    expect(new Set(references).size).toBe(8)
    expect(references[0]).toMatch(/^INC-\d{4}-00001$/)
    expect(
      created.every(({ events }) => events.some(({ type }) => type === 'INCIDENT_CREATED')),
    ).toBe(true)
  })

  it('keeps records invisible across tenants and rejects cross-tenant asset links', async () => {
    const incident = await prisma.incident.findFirstOrThrow({
      where: { organizationId: fixture.organizationA },
    })
    expect(await repository.find(fixture.organizationB, incident.id)).toBeNull()
    const restricted = await repository.list(
      fixture.organizationA,
      { limit: 20 },
      { ...tenant, allSites: false, allowedSiteIds: [] },
    )
    expect(restricted.data).toHaveLength(0)
    await expect(
      prisma.incidentAsset.create({
        data: {
          assetId: fixture.assetB,
          attachedByUserId: fixture.user,
          incidentId: incident.id,
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
        },
      }),
    ).rejects.toBeTruthy()
  })
})
