import { Inject, Injectable, NotFoundException } from '@nestjs/common'

import { SitesRepository } from '../database/sites.repository'

import type { TenantContext } from '../../authorization/tenant-context'
import type { PaginationQuery } from '../../common/pagination/cursor-pagination'

@Injectable()
export class SitesService {
  constructor(@Inject(SitesRepository) private readonly sites: SitesRepository) {}

  async getById(context: TenantContext, siteId: string) {
    const allowedSiteIds = context.allSites ? undefined : context.allowedSiteIds
    const site = await this.sites.findById(context.organizationId, siteId, allowedSiteIds)

    if (site === null) {
      throw new NotFoundException({ code: 'SITE_NOT_FOUND', message: 'Site was not found.' })
    }

    return site
  }

  list(organizationId: string, query: PaginationQuery, context: TenantContext) {
    if (context.organizationId !== organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }

    return this.sites.list(
      organizationId,
      query,
      context.allSites ? undefined : context.allowedSiteIds,
    )
  }
}
