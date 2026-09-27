import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { AuditOutcome, AuditService } from '../../audit/audit.service'
import { SitesService } from '../../sites/application/sites.service'
import { ZonesService } from '../../zones/application/zones.service'
import { AssetsRepository } from '../database/assets.repository'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type { AssetListQuery, AssetTypeListQuery } from '../dto/asset-list-query'
import type {
  ArchiveAssetInput,
  CreateAssetInput,
  UpdateAssetInput,
  UpdateTwinTransformInput,
} from '../dto/asset-mutation'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

@Injectable()
export class AssetsService {
  constructor(
    @Inject(AssetsRepository) private readonly assets: AssetsRepository,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(ZonesService) private readonly zones: ZonesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async getById(organizationId: string, assetId: string, context: TenantContext) {
    const asset = await this.assets.findById(
      organizationId,
      assetId,
      context.allSites ? undefined : context.allowedSiteIds,
    )

    if (asset === null) this.throwAssetNotFound()
    return asset
  }

  async getEvaluationScope(organizationId: string, siteId: string, assetId: string) {
    const asset = await this.assets.findEvaluationScope(organizationId, siteId, assetId)
    if (asset === null || asset.archivedAt !== null) this.throwAssetNotFound()
    return asset
  }

  async getAvailableAssetType(organizationId: string, assetTypeId: string) {
    const assetType = await this.assets.findAvailableAssetType(organizationId, assetTypeId)
    if (assetType === null) {
      throw new NotFoundException({
        code: 'ASSET_TYPE_NOT_FOUND',
        message: 'Asset type was not found.',
      })
    }
    return assetType
  }

  async list(
    organizationId: string,
    siteId: string,
    query: AssetListQuery,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)

    if (query.zoneId !== undefined) {
      await this.zones.getById(context, siteId, query.zoneId)
    }
    if (query.assetTypeId !== undefined) {
      await this.assertAssetType(organizationId, query.assetTypeId)
    }

    return this.assets.list(organizationId, siteId, query)
  }

  async listAssetTypes(organizationId: string, query: AssetTypeListQuery, context: TenantContext) {
    this.assertOrganizationScope(organizationId, context)
    return this.assets.listAssetTypes(organizationId, query)
  }

  async create(
    organizationId: string,
    siteId: string,
    input: CreateAssetInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    await this.zones.getById(context, siteId, input.zoneId)
    await this.assertAssetType(organizationId, input.assetTypeId)

    try {
      const created = await this.assets.create(organizationId, siteId, input)
      if (created === null) throw new Error('Asset creation did not return its persisted record.')
      await this.recordMutation('asset.created', created.id, organizationId, actor, {
        siteId,
        zoneId: input.zoneId,
      })
      return created
    } catch (error: unknown) {
      this.mapWriteError(error)
    }
  }

  async update(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: UpdateAssetInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertMutableAsset(organizationId, siteId, assetId, context)
    if (input.zoneId !== undefined) await this.zones.getById(context, siteId, input.zoneId)
    if (input.assetTypeId !== undefined) {
      await this.assertAssetType(organizationId, input.assetTypeId)
    }

    try {
      const updated = await this.assets.update(organizationId, siteId, assetId, input)
      if (!updated) this.throwVersionConflict()
      const asset = await this.assets.findById(organizationId, assetId)
      if (asset === null) this.throwAssetNotFound()
      await this.recordMutation('asset.updated', assetId, organizationId, actor, {
        changedFields: Object.keys(input).filter((field) => field !== 'expectedVersion'),
        siteId,
      })
      return asset
    } catch (error: unknown) {
      this.mapWriteError(error)
    }
  }

  async updateTwinTransform(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: UpdateTwinTransformInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertMutableAsset(organizationId, siteId, assetId, context)
    await this.zones.getById(context, siteId, input.zoneId)

    const updated = await this.assets.updateTwinTransform(organizationId, siteId, assetId, input)
    if (!updated) this.throwVersionConflict()
    const asset = await this.assets.findById(organizationId, assetId)
    if (asset === null) this.throwAssetNotFound()
    await this.recordMutation(
      'digital_twin.asset_transform_updated',
      assetId,
      organizationId,
      actor,
      {
        siteId,
        zoneId: input.zoneId,
      },
    )
    return asset
  }

  async archive(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: ArchiveAssetInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertMutableAsset(organizationId, siteId, assetId, context)
    const archived = await this.assets.archive(organizationId, siteId, assetId, input)
    if (!archived) this.throwVersionConflict()
    const asset = await this.assets.findById(organizationId, assetId)
    if (asset === null) this.throwAssetNotFound()
    await this.recordMutation('asset.archived', assetId, organizationId, actor, {
      reason: input.reason,
      siteId,
    })
    return asset
  }

  private async assertMutableAsset(
    organizationId: string,
    siteId: string,
    assetId: string,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const asset = await this.assets.findById(
      organizationId,
      assetId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (asset === null || asset.siteId !== siteId || asset.archivedAt !== null) {
      this.throwAssetNotFound()
    }
    return asset
  }

  private async assertSiteScope(
    organizationId: string,
    siteId: string,
    context: TenantContext,
  ): Promise<void> {
    this.assertOrganizationScope(organizationId, context)
    await this.sites.getById(context, siteId)
  }

  private assertOrganizationScope(organizationId: string, context: TenantContext): void {
    if (context.organizationId !== organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
  }

  private async assertAssetType(organizationId: string, assetTypeId: string): Promise<void> {
    const assetType = await this.assets.findAvailableAssetType(organizationId, assetTypeId)
    if (assetType === null) {
      throw new NotFoundException({
        code: 'ASSET_TYPE_NOT_FOUND',
        message: 'Asset type was not found.',
      })
    }
  }

  private async recordMutation(
    action: string,
    targetId: string,
    organizationId: string,
    actor: MutationActor,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
    await this.audit.recordSafely({
      action,
      actorUserId: actor.principal.userId,
      authSessionId: actor.principal.sessionId,
      organizationId,
      outcome: AuditOutcome.SUCCESS,
      targetId,
      targetType: 'Asset',
      ...actor.metadata,
      metadata,
    })
  }

  private mapWriteError(error: unknown): never {
    if (error instanceof ConflictException || error instanceof NotFoundException) throw error
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({
        code: 'ASSET_UNIQUE_CONFLICT',
        message: 'An Asset with the same scoped code or Twin binding identifier already exists.',
      })
    }
    throw error
  }

  private throwVersionConflict(): never {
    throw new ConflictException({
      code: 'ASSET_VERSION_CONFLICT',
      message: 'The Asset changed after it was loaded. Reload it before saving again.',
    })
  }

  private throwAssetNotFound(): never {
    throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
  }
}
