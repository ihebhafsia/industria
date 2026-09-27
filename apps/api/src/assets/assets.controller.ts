import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common'

import { CurrentPrincipal } from '../auth/current-principal.decorator'
import { getRequestMetadata } from '../auth/request-metadata'
import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { AssetsService } from './application/assets.service'
import {
  assetListQuerySchema,
  assetTypeListQuerySchema,
  type AssetListQuery,
  type AssetTypeListQuery,
} from './dto/asset-list-query'
import {
  archiveAssetSchema,
  createAssetSchema,
  type ArchiveAssetInput,
  type CreateAssetInput,
  type UpdateAssetInput,
  type UpdateTwinTransformInput,
  updateAssetSchema,
  updateTwinTransformSchema,
} from './dto/asset-mutation'

import type { AuthPrincipal } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

@Controller()
export class AssetsController {
  constructor(@Inject(AssetsService) private readonly assets: AssetsService) {}

  @RequirePermission(Permission.ASSET_READ)
  @Get('organizations/:organizationId/assets/:assetId')
  getById(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.assets.getById(organizationId, assetId, tenant)
  }

  @RequirePermission(Permission.ASSET_READ)
  @Get('organizations/:organizationId/asset-types')
  listAssetTypes(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(assetTypeListQuerySchema)) query: AssetTypeListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.assets.listAssetTypes(organizationId, query, tenant)
  }

  @RequirePermission(Permission.ASSET_READ)
  @Get('organizations/:organizationId/sites/:siteId/assets')
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(assetListQuerySchema)) query: AssetListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.assets.list(organizationId, siteId, query, tenant)
  }

  @RequirePermission(Permission.ASSET_CREATE)
  @Post('organizations/:organizationId/sites/:siteId/assets')
  create(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Body(new ZodValidationPipe(createAssetSchema)) input: CreateAssetInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.assets.create(organizationId, siteId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ASSET_UPDATE)
  @Patch('organizations/:organizationId/sites/:siteId/assets/:assetId')
  update(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Body(new ZodValidationPipe(updateAssetSchema)) input: UpdateAssetInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.assets.update(organizationId, siteId, assetId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ASSET_UPDATE)
  @Patch('organizations/:organizationId/sites/:siteId/assets/:assetId/twin-transform')
  updateTwinTransform(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Body(new ZodValidationPipe(updateTwinTransformSchema)) input: UpdateTwinTransformInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.assets.updateTwinTransform(organizationId, siteId, assetId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ASSET_DELETE)
  @Post('organizations/:organizationId/sites/:siteId/assets/:assetId/archive')
  archive(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Body(new ZodValidationPipe(archiveAssetSchema)) input: ArchiveAssetInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.assets.archive(organizationId, siteId, assetId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }
}
