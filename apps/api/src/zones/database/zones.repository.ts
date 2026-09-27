import { Inject, Injectable } from '@nestjs/common'

import {
  decodeCursor,
  toCursorPage,
  type PaginationQuery,
} from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

const zoneSelect = {
  code: true,
  createdAt: true,
  description: true,
  id: true,
  name: true,
  organizationId: true,
  siteId: true,
  updatedAt: true,
} as const

@Injectable()
export class ZonesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findById(organizationId: string, siteId: string, id: string) {
    return this.prisma.zone.findFirst({
      select: zoneSelect,
      where: { id, organizationId, siteId },
    })
  }

  async list(organizationId: string, siteId: string, query: PaginationQuery) {
    const scope = `organizations/${organizationId}/sites/${siteId}/zones`
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.zone.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: zoneSelect,
      take: query.limit + 1,
      where: {
        organizationId,
        siteId,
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
