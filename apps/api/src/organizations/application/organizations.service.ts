import { Inject, Injectable, NotFoundException } from '@nestjs/common'

import { OrganizationsRepository } from '../database/organizations.repository'

import type { TenantContext } from '../../authorization/tenant-context'

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationsRepository,
  ) {}

  async getById(id: string, context: TenantContext) {
    if (context.organizationId !== id) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }

    const organization = await this.organizations.findById(id)

    if (organization === null) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }

    return organization
  }
}
