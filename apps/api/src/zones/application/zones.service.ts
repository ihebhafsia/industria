import { Inject, Injectable, NotFoundException } from '@nestjs/common'

import { SitesService } from '../../sites/application/sites.service'
import { ZonesRepository } from '../database/zones.repository'

import type { TenantContext } from '../../authorization/tenant-context'
import type { PaginationQuery } from '../../common/pagination/cursor-pagination'

@Injectable()
export class ZonesService {
  constructor(
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(ZonesRepository) private readonly zones: ZonesRepository,
  ) {}

  async getById(context: TenantContext, siteId: string, zoneId: string) {
    const zone = await this.zones.findById(context.organizationId, siteId, zoneId)

    if (zone === null) {
      throw new NotFoundException({ code: 'ZONE_NOT_FOUND', message: 'Zone was not found.' })
    }

    return zone
  }

  async list(
    organizationId: string,
    siteId: string,
    query: PaginationQuery,
    context: TenantContext,
  ) {
    if (context.organizationId !== organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }

    await this.sites.getById(context, siteId)

    return this.zones.list(organizationId, siteId, query)
  }
}
