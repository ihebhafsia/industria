import { Inject, Injectable } from '@nestjs/common'

import {
  decodeCursor,
  toCursorPage,
  type PaginationQuery,
} from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

const siteSelect = {
  code: true,
  createdAt: true,
  id: true,
  locationName: true,
  name: true,
  organizationId: true,
  timezone: true,
  updatedAt: true,
} as const

@Injectable()
export class SitesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findById(organizationId: string, id: string, allowedSiteIds?: readonly string[]) {
    return this.prisma.site.findFirst({
      select: siteSelect,
      where: {
        id: allowedSiteIds ? { equals: id, in: [...allowedSiteIds] } : id,
        organizationId,
      },
    })
  }

  async list(organizationId: string, query: PaginationQuery, allowedSiteIds?: readonly string[]) {
    const scope = `organizations/${organizationId}/sites`
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.site.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: siteSelect,
      take: query.limit + 1,
      where: {
        organizationId,
        ...(allowedSiteIds ? { id: { in: [...allowedSiteIds] } } : {}),
        ...(after
          ? {
              OR: [
                { createdAt: { gt: after.createdAt } },
                { createdAt: after.createdAt, id: { gt: after.id } },
              ],
            }
          : {}),
      },
    })

    return toCursorPage(rows, query.limit, scope)
  }
}
