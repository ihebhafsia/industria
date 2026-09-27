import { AssetCategory, Criticality, OperationalStatus, PrismaClient } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AssetsRepository } from './assets/database/assets.repository'
import { PrismaService } from './database/prisma.service'
import { SitesRepository } from './sites/database/sites.repository'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

if (testDatabaseUrl === undefined) {
  throw new Error('TEST_DATABASE_URL is required for Core Domain integration tests.')
}

const prisma = new PrismaClient({ datasourceUrl: testDatabaseUrl })
const assetsRepository = new AssetsRepository(prisma as unknown as PrismaService)
const sitesRepository = new SitesRepository(prisma as unknown as PrismaService)

const fixture = {
  assetA: '65000000-0000-4000-8000-000000000001',
  assetB: '65000000-0000-4000-8000-000000000002',
  customTypeA: '64000000-0000-4000-8000-000000000002',
  customTypeB: '64000000-0000-4000-8000-000000000003',
  globalType: '64000000-0000-4000-8000-000000000001',
  organizationA: '61000000-0000-4000-8000-000000000001',
  organizationB: '61000000-0000-4000-8000-000000000002',
  siteA: '62000000-0000-4000-8000-000000000001',
  siteB: '62000000-0000-4000-8000-000000000002',
  zoneA: '63000000-0000-4000-8000-000000000001',
  zoneB: '63000000-0000-4000-8000-000000000002',
} as const

async function cleanFixture(): Promise<void> {
  await prisma.twinAssetBinding.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.asset.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.assetType.deleteMany({
    where: { id: { in: [fixture.globalType, fixture.customTypeA, fixture.customTypeB] } },
  })
  await prisma.zone.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.twinScene.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.site.deleteMany({
    where: { organizationId: { in: [fixture.organizationA, fixture.organizationB] } },
  })
  await prisma.organization.deleteMany({
    where: { id: { in: [fixture.organizationA, fixture.organizationB] } },
  })
}

describe('Core Domain PostgreSQL relationships and scoped repositories', () => {
  beforeAll(async () => {
    await prisma.$connect()
    await cleanFixture()

    await prisma.organization.createMany({
      data: [
        { id: fixture.organizationA, name: 'Tenant A', slug: 'integration-tenant-a' },
        { id: fixture.organizationB, name: 'Tenant B', slug: 'integration-tenant-b' },
      ],
    })
    await prisma.site.createMany({
      data: [
        {
          code: 'SITE-A',
          id: fixture.siteA,
          name: 'Site A',
          organizationId: fixture.organizationA,
          timezone: 'Africa/Tunis',
        },
        {
          code: 'SITE-B',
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
          code: 'ZONE-A',
          id: fixture.zoneA,
          name: 'Zone A',
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
        },
        {
          code: 'ZONE-B',
          id: fixture.zoneB,
          name: 'Zone B',
          organizationId: fixture.organizationB,
          siteId: fixture.siteB,
        },
      ],
    })
    await prisma.assetType.createMany({
      data: [
        {
          category: AssetCategory.PRODUCTION,
          code: 'INTEGRATION_GLOBAL',
          id: fixture.globalType,
          name: 'Integration Global Type',
          organizationId: null,
        },
        {
          category: AssetCategory.PRODUCTION,
          code: 'INTEGRATION_CUSTOM_A',
          id: fixture.customTypeA,
          name: 'Tenant A Type',
          organizationId: fixture.organizationA,
        },
        {
          category: AssetCategory.PRODUCTION,
          code: 'INTEGRATION_CUSTOM_B',
          id: fixture.customTypeB,
          name: 'Tenant B Type',
          organizationId: fixture.organizationB,
        },
      ],
    })
    await prisma.asset.createMany({
      data: [
        {
          assetTypeId: fixture.globalType,
          code: 'ASSET-A',
          criticality: Criticality.HIGH,
          id: fixture.assetA,
          name: 'Asset A',
          operationalStatus: OperationalStatus.RUNNING,
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
          zoneId: fixture.zoneA,
        },
        {
          assetTypeId: fixture.customTypeB,
          code: 'ASSET-B',
          criticality: Criticality.MEDIUM,
          id: fixture.assetB,
          name: 'Asset B',
          operationalStatus: OperationalStatus.STOPPED,
          organizationId: fixture.organizationB,
          siteId: fixture.siteB,
          zoneId: fixture.zoneB,
        },
      ],
    })
  })

  afterAll(async () => {
    await cleanFixture()
    await prisma.$disconnect()
  })

  it('enforces same-organization and same-site hierarchy relationships in PostgreSQL', async () => {
    await expect(
      prisma.zone.create({
        data: {
          code: 'INVALID-ZONE',
          name: 'Invalid cross-tenant zone',
          organizationId: fixture.organizationA,
          siteId: fixture.siteB,
        },
      }),
    ).rejects.toBeTruthy()

    await expect(
      prisma.asset.create({
        data: {
          assetTypeId: fixture.globalType,
          code: 'INVALID-ASSET-ZONE',
          criticality: Criticality.LOW,
          name: 'Invalid cross-site asset',
          operationalStatus: OperationalStatus.OFFLINE,
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
          zoneId: fixture.zoneB,
        },
      }),
    ).rejects.toBeTruthy()
  })

  it('allows global AssetTypes and rejects custom AssetTypes from another tenant', async () => {
    const globalAsset = await assetsRepository.findById(fixture.organizationA, fixture.assetA)
    expect(globalAsset?.assetType.organizationId).toBeNull()

    await expect(
      prisma.asset.create({
        data: {
          assetTypeId: fixture.customTypeB,
          code: 'INVALID-ASSET-TYPE',
          criticality: Criticality.LOW,
          name: 'Invalid custom type tenant',
          operationalStatus: OperationalStatus.OFFLINE,
          organizationId: fixture.organizationA,
          siteId: fixture.siteA,
          zoneId: fixture.zoneA,
        },
      }),
    ).rejects.toBeTruthy()

    await expect(
      prisma.assetType.update({
        data: { organizationId: fixture.organizationA },
        where: { id: fixture.globalType },
      }),
    ).rejects.toBeTruthy()
  })

  it('never returns an asset through another organization scope', async () => {
    await expect(
      assetsRepository.findById(fixture.organizationB, fixture.assetA),
    ).resolves.toBeNull()
    await expect(
      assetsRepository.findById(fixture.organizationA, fixture.assetA),
    ).resolves.toMatchObject({ code: 'ASSET-A', organizationId: fixture.organizationA })
  })

  it('keeps site collection queries scoped to both organization and site', async () => {
    const siteAAssets = await assetsRepository.list(fixture.organizationA, fixture.siteA, {
      archived: 'exclude',
      limit: 50,
    })
    const crossScopedAssets = await assetsRepository.list(fixture.organizationA, fixture.siteB, {
      archived: 'exclude',
      limit: 50,
    })
    const tenantASites = await sitesRepository.list(fixture.organizationA, { limit: 50 })

    expect(siteAAssets.data.map((asset) => asset.id)).toEqual([fixture.assetA])
    expect(crossScopedAssets.data).toEqual([])
    expect(tenantASites.data.map((site) => site.id)).toEqual([fixture.siteA])
  })

  it('applies zone filters inside the validated organization and site scope', async () => {
    const matching = await assetsRepository.list(fixture.organizationA, fixture.siteA, {
      archived: 'exclude',
      limit: 50,
      zoneId: fixture.zoneA,
    })
    const otherTenantZone = await assetsRepository.list(fixture.organizationA, fixture.siteA, {
      archived: 'exclude',
      limit: 50,
      zoneId: fixture.zoneB,
    })

    expect(matching.data).toHaveLength(1)
    expect(otherTenantZone.data).toEqual([])
  })
})
