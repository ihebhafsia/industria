import { Controller, Get, Inject, Param, ParseUUIDPipe } from '@nestjs/common'

import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'

import { OrganizationsService } from './application/organizations.service'

import type { TenantContext } from '../authorization/tenant-context'

@Controller('organizations')
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly organizations: OrganizationsService) {}

  @RequirePermission(Permission.ORGANIZATION_READ)
  @Get(':organizationId')
  getById(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.organizations.getById(organizationId, tenant)
  }
}
