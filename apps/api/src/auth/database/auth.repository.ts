import { Inject, Injectable } from '@nestjs/common'
import { IdentityProvider, Prisma, UserStatus } from '@prisma/client'

import { PrismaService } from '../../database/prisma.service'

interface CreateSessionInput {
  absoluteExpiresAt: Date
  idleExpiresAt: Date
  ipAddressHash?: string
  refreshTokenHash: string
  userAgentHash?: string
  userId: string
}

export type RefreshRotationResult =
  | { kind: 'invalid' }
  | { kind: 'reuse'; sessionId: string; userId: string }
  | { kind: 'success'; sessionId: string; userId: string }

@Injectable()
export class AuthRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findLocalIdentity(providerSubject: string) {
    return this.prisma.userIdentity.findUnique({
      include: { user: true },
      where: {
        provider_providerSubject: {
          provider: IdentityProvider.LOCAL,
          providerSubject,
        },
      },
    })
  }

  createSession(input: CreateSessionInput) {
    const now = new Date()

    return this.prisma.authSession.create({
      data: {
        absoluteExpiresAt: input.absoluteExpiresAt,
        idleExpiresAt: input.idleExpiresAt,
        lastUsedAt: now,
        refreshTokens: {
          create: { expiresAt: input.idleExpiresAt, tokenHash: input.refreshTokenHash },
        },
        userId: input.userId,
        ...(input.ipAddressHash ? { ipAddressHash: input.ipAddressHash } : {}),
        ...(input.userAgentHash ? { userAgentHash: input.userAgentHash } : {}),
      },
      select: { id: true, userId: true },
    })
  }

  findActiveSession(sessionId: string, userId: string, now: Date) {
    return this.prisma.authSession.findFirst({
      select: { id: true, userId: true },
      where: {
        absoluteExpiresAt: { gt: now },
        id: sessionId,
        idleExpiresAt: { gt: now },
        revokedAt: null,
        user: { status: UserStatus.ACTIVE },
        userId,
      },
    })
  }

  async rotateRefreshToken(
    currentTokenHash: string,
    nextTokenHash: string,
    idleTtlSeconds: number,
    now: Date,
  ): Promise<RefreshRotationResult> {
    return this.prisma.$transaction(async (database) => {
      const current = await database.refreshToken.findUnique({
        include: { session: { include: { user: true } } },
        where: { tokenHash: currentTokenHash },
      })

      if (current === null) {
        return { kind: 'invalid' }
      }

      if (current.usedAt !== null) {
        await this.revokeFamily(database, current.sessionId, 'REFRESH_TOKEN_REUSE', now)
        return { kind: 'reuse', sessionId: current.sessionId, userId: current.session.userId }
      }

      const session = current.session
      if (
        current.revokedAt !== null ||
        current.expiresAt <= now ||
        session.revokedAt !== null ||
        session.idleExpiresAt <= now ||
        session.absoluteExpiresAt <= now ||
        session.user.status !== UserStatus.ACTIVE
      ) {
        await this.revokeFamily(database, current.sessionId, 'SESSION_EXPIRED', now)
        return { kind: 'invalid' }
      }

      const claim = await database.refreshToken.updateMany({
        data: { usedAt: now },
        where: { id: current.id, revokedAt: null, usedAt: null },
      })

      if (claim.count !== 1) {
        await this.revokeFamily(database, current.sessionId, 'REFRESH_TOKEN_REUSE', now)
        return { kind: 'reuse', sessionId: current.sessionId, userId: current.session.userId }
      }

      const proposedIdleExpiry = new Date(now.getTime() + idleTtlSeconds * 1_000)
      const idleExpiresAt =
        proposedIdleExpiry < session.absoluteExpiresAt
          ? proposedIdleExpiry
          : session.absoluteExpiresAt
      const replacement = await database.refreshToken.create({
        data: {
          expiresAt: idleExpiresAt,
          sessionId: current.sessionId,
          tokenHash: nextTokenHash,
        },
        select: { id: true },
      })

      await database.refreshToken.update({
        data: { replacedByTokenId: replacement.id },
        where: { id: current.id },
      })
      await database.authSession.update({
        data: { idleExpiresAt, lastUsedAt: now },
        where: { id: current.sessionId },
      })

      return { kind: 'success', sessionId: current.sessionId, userId: session.userId }
    })
  }

  async revokeByRefreshToken(
    tokenHash: string,
    now: Date,
  ): Promise<{ sessionId: string; userId: string } | null> {
    return this.prisma.$transaction(async (database) => {
      const token = await database.refreshToken.findUnique({
        select: { session: { select: { id: true, userId: true } } },
        where: { tokenHash },
      })

      if (token === null) {
        return null
      }

      await this.revokeFamily(database, token.session.id, 'LOGOUT', now)
      return { sessionId: token.session.id, userId: token.session.userId }
    })
  }

  async revokeSessionForUser(sessionId: string, userId: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (database) => {
      const session = await database.authSession.findFirst({
        select: { id: true },
        where: { id: sessionId, userId },
      })

      if (session === null) {
        return false
      }

      await this.revokeFamily(database, session.id, 'USER_REVOKED', now)
      return true
    })
  }

  listSessions(userId: string) {
    return this.prisma.authSession.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: {
        absoluteExpiresAt: true,
        createdAt: true,
        id: true,
        idleExpiresAt: true,
        lastUsedAt: true,
        revokedAt: true,
      },
      where: { userId },
    })
  }

  private async revokeFamily(
    database: Prisma.TransactionClient,
    sessionId: string,
    reason: string,
    now: Date,
  ): Promise<void> {
    await database.authSession.updateMany({
      data: { revokeReason: reason, revokedAt: now },
      where: { id: sessionId, revokedAt: null },
    })
    await database.refreshToken.updateMany({
      data: { revokedAt: now },
      where: { revokedAt: null, sessionId },
    })
  }
}
