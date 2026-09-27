import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { z } from 'zod'

import { permissionsForRoles } from '../../authorization/role-permissions'
import { canAccessSite, type TenantContext } from '../../authorization/tenant-context'
import { OrganizationsRepository } from '../database/organizations.repository'

import type { Permission } from '../../authorization/permission'

const uuidSchema = z.string().uuid()

@Injectable()
export class AuthorizationService {
  constructor(
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationsRepository,
  ) {}

  async authorize(
    userId: string,
    organizationId: string,
    permission: Permission,
  ): Promise<TenantContext> {
    if (!uuidSchema.safeParse(organizationId).success) {
      this.throwOrganizationNotFound()
    }

    const membership = await this.organizations.findActiveMembership(userId, organizationId)

    if (membership === null) {
      this.throwOrganizationNotFound()
    }

    const roles = membership.roles.map(({ role }) => role)
    const permissions = permissionsForRoles(roles)

    if (!permissions.includes(permission)) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to perform this operation.',
      })
    }

    return {
      allSites: membership.allSites,
      allowedSiteIds: membership.siteScopes.map(({ siteId }) => siteId),
      membershipId: membership.id,
      organizationId: membership.organizationId,
      permissions,
      roles,
      userId: membership.userId,
    }
  }

  assertSiteAccess(context: TenantContext, siteId: string): void {
    if (!uuidSchema.safeParse(siteId).success || !canAccessSite(context, siteId)) {
      throw new NotFoundException({ code: 'SITE_NOT_FOUND', message: 'Site was not found.' })
    }
  }

  async listCurrentMemberships(userId: string) {
    const memberships = await this.organizations.listActiveMemberships(userId)

    return memberships.map((membership) => {
      const roles = membership.roles.map(({ role }) => role)

      return {
        allSites: membership.allSites,
        id: membership.id,
        organization: membership.organization,
        organizationId: membership.organizationId,
        permissions: permissionsForRoles(roles),
        roles,
        siteScopes: membership.siteScopes.map(({ site }) => site),
        status: membership.status,
      }
    })
  }

  async getActiveMembershipForSite(organizationId: string, membershipId: string, siteId: string) {
    const membership = await this.organizations.findActiveMembershipById(
      organizationId,
      membershipId,
    )
    if (
      membership === null ||
      (!membership.allSites && !membership.siteScopes.some((scope) => scope.siteId === siteId))
    ) {
      throw new NotFoundException({
        code: 'MEMBERSHIP_NOT_FOUND',
        message: 'Assignable membership was not found.',
      })
    }
    return membership
  }

  listActiveMembershipsForSite(organizationId: string, siteId: string) {
    return this.organizations.listActiveMembershipsForSite(organizationId, siteId)
  }

  private throwOrganizationNotFound(): never {
    throw new NotFoundException({
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'Organization was not found.',
    })
  }
}
