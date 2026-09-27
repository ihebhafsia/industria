import { Inject, Injectable } from '@nestjs/common'

import { PrismaService } from '../../database/prisma.service'

const organizationSelect = {
  createdAt: true,
  id: true,
  name: true,
  slug: true,
  updatedAt: true,
} as const

@Injectable()
export class OrganizationsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.organization.findUnique({ select: organizationSelect, where: { id } })
  }

  findActiveMembership(userId: string, organizationId: string) {
    return this.prisma.membership.findFirst({
      select: {
        allSites: true,
        id: true,
        organizationId: true,
        roles: { orderBy: { role: 'asc' }, select: { role: true } },
        siteScopes: { orderBy: { siteId: 'asc' }, select: { siteId: true } },
        userId: true,
      },
      where: { organizationId, status: 'ACTIVE', userId },
    })
  }

  findActiveMembershipById(organizationId: string, membershipId: string) {
    return this.prisma.membership.findFirst({
      select: {
        allSites: true,
        id: true,
        organizationId: true,
        roles: { orderBy: { role: 'asc' }, select: { role: true } },
        siteScopes: { select: { siteId: true } },
        user: { select: { displayName: true, email: true, id: true } },
      },
      where: { id: membershipId, organizationId, status: 'ACTIVE' },
    })
  }

  listActiveMembershipsForSite(organizationId: string, siteId: string) {
    return this.prisma.membership.findMany({
      orderBy: [{ user: { displayName: 'asc' } }, { id: 'asc' }],
      select: {
        allSites: true,
        id: true,
        roles: { orderBy: { role: 'asc' }, select: { role: true } },
        user: { select: { displayName: true, email: true, id: true } },
      },
      where: {
        organizationId,
        status: 'ACTIVE',
        OR: [{ allSites: true }, { siteScopes: { some: { siteId } } }],
      },
    })
  }

  listActiveMemberships(userId: string) {
    return this.prisma.membership.findMany({
      orderBy: [{ organization: { name: 'asc' } }, { id: 'asc' }],
      select: {
        allSites: true,
        id: true,
        organization: { select: organizationSelect },
        organizationId: true,
        roles: { orderBy: { role: 'asc' }, select: { role: true } },
        siteScopes: {
          orderBy: { site: { name: 'asc' } },
          select: {
            site: { select: { code: true, id: true, name: true } },
            siteId: true,
          },
        },
        status: true,
      },
      where: { status: 'ACTIVE', userId },
    })
  }
}
