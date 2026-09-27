import { Inject, Injectable } from '@nestjs/common'

import { PrismaService } from '../../database/prisma.service'

@Injectable()
export class UsersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.user.findUnique({
      select: {
        createdAt: true,
        displayName: true,
        email: true,
        id: true,
        status: true,
        updatedAt: true,
      },
      where: { id },
    })
  }
}
