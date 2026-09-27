import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common'

import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { paginationQuerySchema, type PaginationQuery } from '../common/pagination/cursor-pagination'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { ZonesService } from './application/zones.service'

import type { TenantContext } from '../authorization/tenant-context'

@Controller('organizations/:organizationId/sites/:siteId/zones')
export class ZonesController {
  constructor(@Inject(ZonesService) private readonly zones: ZonesService) {}

  @RequirePermission(Permission.SITE_READ)
  @Get()
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.zones.list(organizationId, siteId, query, tenant)
  }
}
