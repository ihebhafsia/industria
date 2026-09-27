import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common'

import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { paginationQuerySchema, type PaginationQuery } from '../common/pagination/cursor-pagination'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { SitesService } from './application/sites.service'

import type { TenantContext } from '../authorization/tenant-context'

@Controller('organizations/:organizationId/sites')
export class SitesController {
  constructor(@Inject(SitesService) private readonly sites: SitesService) {}

  @RequirePermission(Permission.SITE_READ)
  @Get()
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.sites.list(organizationId, query, tenant)
  }
}
