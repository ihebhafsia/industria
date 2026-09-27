import { Inject, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { decodeCursor, toCursorPage } from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

import type { AssetListQuery, AssetTypeListQuery } from '../dto/asset-list-query'
import type {
  ArchiveAssetInput,
  CreateAssetInput,
  UpdateAssetInput,
  UpdateTwinTransformInput,
} from '../dto/asset-mutation'

const assetSelect = {
  archiveReason: true,
  archivedAt: true,
  assetType: {
    select: {
      category: true,
      code: true,
      id: true,
      name: true,
      organizationId: true,
    },
  },
  assetTypeId: true,
  code: true,
  commissionedAt: true,
  createdAt: true,
  criticality: true,
  description: true,
  id: true,
  manufacturer: true,
  model: true,
  name: true,
  operationalStatus: true,
  organizationId: true,
  serialNumber: true,
  siteId: true,
  twinBinding: {
    select: {
      id: true,
      model3dId: true,
      positionX: true,
      positionY: true,
      positionZ: true,
      rotationX: true,
      rotationY: true,
      rotationZ: true,
      scaleX: true,
      scaleY: true,
      scaleZ: true,
      scene: { select: { version: true } },
      updatedAt: true,
      version: true,
    },
  },
  updatedAt: true,
  version: true,
  zoneId: true,
} satisfies Prisma.AssetSelect

type AssetRow = Prisma.AssetGetPayload<{ select: typeof assetSelect }>

function toAssetResponse(row: AssetRow) {
  const { twinBinding, ...asset } = row

  return {
    ...asset,
    twinBinding:
      twinBinding === null
        ? null
        : {
            id: twinBinding.id,
            model3dId: twinBinding.model3dId,
            positionX: twinBinding.positionX,
            positionY: twinBinding.positionY,
            positionZ: twinBinding.positionZ,
            rotationX: twinBinding.rotationX,
            rotationY: twinBinding.rotationY,
            rotationZ: twinBinding.rotationZ,
            scaleX: twinBinding.scaleX,
            scaleY: twinBinding.scaleY,
            scaleZ: twinBinding.scaleZ,
            sceneVersion: twinBinding.scene.version,
            updatedAt: twinBinding.updatedAt,
            version: twinBinding.version,
          },
  }
}

@Injectable()
export class AssetsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(organizationId: string, id: string, allowedSiteIds?: readonly string[]) {
    const row = await this.prisma.asset.findFirst({
      select: assetSelect,
      where: {
        id,
        organizationId,
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })

    return row === null ? null : toAssetResponse(row)
  }

  findEvaluationScope(organizationId: string, siteId: string, id: string) {
    return this.prisma.asset.findFirst({
      select: { archivedAt: true, assetTypeId: true, id: true, name: true, zoneId: true },
      where: { id, organizationId, siteId },
    })
  }

  findAvailableAssetType(organizationId: string, id: string) {
    return this.prisma.assetType.findFirst({
      select: { id: true },
      where: { id, OR: [{ organizationId }, { organizationId: null }] },
    })
  }

  async list(organizationId: string, siteId: string, query: AssetListQuery) {
    const scope = [
      `organizations/${organizationId}/sites/${siteId}/assets`,
      query.archived,
      query.assetTypeId ?? 'all-types',
      query.criticality ?? 'all-criticalities',
      query.operationalStatus ?? 'all-statuses',
      query.search ?? 'no-search',
      query.zoneId ?? 'all-zones',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.asset.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: assetSelect,
      take: query.limit + 1,
      where: {
        AND: [
          ...(query.search
            ? [
                {
                  OR: [
                    { code: { contains: query.search, mode: 'insensitive' as const } },
                    { name: { contains: query.search, mode: 'insensitive' as const } },
                    { serialNumber: { contains: query.search, mode: 'insensitive' as const } },
                    {
                      assetType: {
                        name: { contains: query.search, mode: 'insensitive' as const },
                      },
                    },
                  ],
                },
              ]
            : []),
          ...(after
            ? [
                {
                  OR: [
                    { createdAt: { gt: after.createdAt } },
                    { createdAt: after.createdAt, id: { gt: after.id } },
                  ],
                },
              ]
            : []),
        ],
        organizationId,
        siteId,
        ...(query.archived === 'exclude'
          ? { archivedAt: null }
          : query.archived === 'only'
            ? { archivedAt: { not: null } }
            : {}),
        ...(query.assetTypeId ? { assetTypeId: query.assetTypeId } : {}),
        ...(query.criticality ? { criticality: query.criticality } : {}),
        ...(query.operationalStatus ? { operationalStatus: query.operationalStatus } : {}),
        ...(query.zoneId ? { zoneId: query.zoneId } : {}),
      },
    })

    const page = toCursorPage(rows, query.limit, scope)
    return { ...page, data: page.data.map(toAssetResponse) }
  }

  async listAssetTypes(organizationId: string, query: AssetTypeListQuery) {
    const scope = `organizations/${organizationId}/asset-types`
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.assetType.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        category: true,
        code: true,
        createdAt: true,
        description: true,
        id: true,
        name: true,
        organizationId: true,
        updatedAt: true,
      },
      take: query.limit + 1,
      where: {
        OR: [{ organizationId }, { organizationId: null }],
        ...(after
          ? {
              AND: {
                OR: [
                  { createdAt: { gt: after.createdAt } },
                  { createdAt: after.createdAt, id: { gt: after.id } },
                ],
              },
            }
          : {}),
      },
    })

    return toCursorPage(rows, query.limit, scope)
  }

  async create(organizationId: string, siteId: string, input: CreateAssetInput) {
    const asset = await this.prisma.$transaction(async (database) => {
      const scene = await database.twinScene.upsert({
        create: { name: 'Procedural factory layout', organizationId, siteId },
        update: {},
        where: { organizationId_siteId: { organizationId, siteId } },
      })
      const created = await database.asset.create({
        data: {
          assetTypeId: input.assetTypeId,
          code: input.code,
          criticality: input.criticality,
          name: input.name,
          operationalStatus: input.operationalStatus,
          organizationId,
          siteId,
          zoneId: input.zoneId,
          ...(input.commissionedAt !== undefined
            ? {
                commissionedAt:
                  input.commissionedAt === null ? null : new Date(input.commissionedAt),
              }
            : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.manufacturer !== undefined ? { manufacturer: input.manufacturer } : {}),
          ...(input.model !== undefined ? { model: input.model } : {}),
          ...(input.serialNumber !== undefined ? { serialNumber: input.serialNumber } : {}),
        },
      })

      if (input.twinBinding !== undefined) {
        const { position, rotation, scale } = input.twinBinding.transform
        await database.twinAssetBinding.create({
          data: {
            assetId: created.id,
            organizationId,
            positionX: position[0],
            positionY: position[1],
            positionZ: position[2],
            rotationX: rotation[0],
            rotationY: rotation[1],
            rotationZ: rotation[2],
            scaleX: scale[0],
            scaleY: scale[1],
            scaleZ: scale[2],
            sceneId: scene.id,
            siteId,
            ...(input.twinBinding.model3dId !== undefined
              ? { model3dId: input.twinBinding.model3dId }
              : {}),
          },
        })
        await database.twinScene.update({
          data: { version: { increment: 1 } },
          where: { id: scene.id },
        })
      }

      return created
    })

    return this.findById(organizationId, asset.id)
  }

  async update(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: UpdateAssetInput,
  ): Promise<boolean> {
    const { expectedVersion, ...changes } = input

    return this.prisma.$transaction(async (database) => {
      const data: Prisma.AssetUncheckedUpdateManyInput = { version: { increment: 1 } }
      if (changes.assetTypeId !== undefined) data.assetTypeId = changes.assetTypeId
      if (changes.code !== undefined) data.code = changes.code
      if (changes.commissionedAt !== undefined) {
        data.commissionedAt =
          changes.commissionedAt === null ? null : new Date(changes.commissionedAt)
      }
      if (changes.criticality !== undefined) data.criticality = changes.criticality
      if (changes.description !== undefined) data.description = changes.description
      if (changes.manufacturer !== undefined) data.manufacturer = changes.manufacturer
      if (changes.model !== undefined) data.model = changes.model
      if (changes.name !== undefined) data.name = changes.name
      if (changes.operationalStatus !== undefined) {
        data.operationalStatus = changes.operationalStatus
      }
      if (changes.serialNumber !== undefined) data.serialNumber = changes.serialNumber
      if (changes.zoneId !== undefined) data.zoneId = changes.zoneId

      const result = await database.asset.updateMany({
        data,
        where: { archivedAt: null, id: assetId, organizationId, siteId, version: expectedVersion },
      })

      if (result.count !== 1) return false
      await database.twinScene.updateMany({
        data: { version: { increment: 1 } },
        where: { organizationId, siteId },
      })
      return true
    })
  }

  async updateTwinTransform(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: UpdateTwinTransformInput,
  ): Promise<boolean> {
    const { position, rotation, scale } = input.transform

    return this.prisma.$transaction(async (database) => {
      const asset = await database.asset.updateMany({
        data: { version: { increment: 1 }, zoneId: input.zoneId },
        where: {
          archivedAt: null,
          id: assetId,
          organizationId,
          siteId,
          version: input.expectedVersion,
        },
      })
      if (asset.count !== 1) return false

      const scene = await database.twinScene.upsert({
        create: { name: 'Procedural factory layout', organizationId, siteId, version: 2 },
        update: { version: { increment: 1 } },
        where: { organizationId_siteId: { organizationId, siteId } },
      })
      await database.twinAssetBinding.upsert({
        create: {
          assetId,
          organizationId,
          positionX: position[0],
          positionY: position[1],
          positionZ: position[2],
          rotationX: rotation[0],
          rotationY: rotation[1],
          rotationZ: rotation[2],
          scaleX: scale[0],
          scaleY: scale[1],
          scaleZ: scale[2],
          sceneId: scene.id,
          siteId,
        },
        update: {
          positionX: position[0],
          positionY: position[1],
          positionZ: position[2],
          rotationX: rotation[0],
          rotationY: rotation[1],
          rotationZ: rotation[2],
          scaleX: scale[0],
          scaleY: scale[1],
          scaleZ: scale[2],
          sceneId: scene.id,
          version: { increment: 1 },
        },
        where: { organizationId_siteId_assetId: { assetId, organizationId, siteId } },
      })
      return true
    })
  }

  async archive(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: ArchiveAssetInput,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (database) => {
      const result = await database.asset.updateMany({
        data: {
          archiveReason: input.reason,
          archivedAt: new Date(),
          version: { increment: 1 },
        },
        where: {
          archivedAt: null,
          id: assetId,
          organizationId,
          siteId,
          version: input.expectedVersion,
        },
      })
      if (result.count !== 1) return false

      await database.twinScene.updateMany({
        data: { version: { increment: 1 } },
        where: { organizationId, siteId },
      })
      return true
    })
  }
}
