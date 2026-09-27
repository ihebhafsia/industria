import { createHash, randomBytes, randomUUID } from 'node:crypto'

import { Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { UserStatus } from '@prisma/client'
import { z } from 'zod'

import { AuditOutcome, AuditService } from '../audit/audit.service'
import { AuthorizationService } from '../organizations/application/authorization.service'
import { UsersService } from '../users/application/users.service'

import { AuthenticationRateLimiter } from './authentication-rate-limiter.service'
import { AuthRepository } from './database/auth.repository'
import { PasswordService } from './password.service'

import type { AuthPrincipal, RequestMetadata } from './auth.types'
import type { LoginInput } from './dto/login.dto'
import type { ApiEnvironment } from '@industria/validation'

const jwtPayloadSchema = z.object({
  jti: z.string().uuid(),
  sid: z.string().uuid(),
  sub: z.string().uuid(),
})
const refreshTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{64}$/)

interface TokenPairResult {
  body: {
    accessToken: string
    expiresIn: number
    tokenType: 'Bearer'
    user: { displayName: string; email: string; id: string }
  }
  refreshToken: string
}

@Injectable()
export class AuthService {
  private readonly accessAudience: string
  private readonly accessIssuer: string
  private readonly accessSecret: string
  private readonly accessTtlSeconds: number
  private readonly absoluteTtlSeconds: number
  private readonly idleTtlSeconds: number

  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(AuthRepository) private readonly authRepository: AuthRepository,
    @Inject(AuthenticationRateLimiter)
    private readonly loginRateLimiter: AuthenticationRateLimiter,
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(UsersService) private readonly users: UsersService,
  ) {
    this.accessAudience = config.getOrThrow('JWT_ACCESS_AUDIENCE', { infer: true })
    this.accessIssuer = config.getOrThrow('JWT_ACCESS_ISSUER', { infer: true })
    this.accessSecret = config.getOrThrow('JWT_ACCESS_SECRET', { infer: true })
    this.accessTtlSeconds = config.getOrThrow('JWT_ACCESS_TTL_SECONDS', { infer: true })
    this.absoluteTtlSeconds = config.getOrThrow('REFRESH_SESSION_ABSOLUTE_TTL_SECONDS', {
      infer: true,
    })
    this.idleTtlSeconds = config.getOrThrow('REFRESH_SESSION_IDLE_TTL_SECONDS', { infer: true })
  }

  async login(input: LoginInput, request: RequestMetadata): Promise<TokenPairResult> {
    this.loginRateLimiter.consume(input.email)
    const identity = await this.authRepository.findLocalIdentity(input.email)

    if (
      identity === null ||
      identity.passwordHash === null ||
      identity.user.status !== UserStatus.ACTIVE
    ) {
      await this.passwords.verifyDummy(input.password)
      await this.recordLoginFailure(input.email, request)
      this.throwInvalidCredentials()
    }

    const passwordMatches = await this.passwords.verify(identity.passwordHash, input.password)
    if (!passwordMatches) {
      await this.recordLoginFailure(input.email, request, identity.userId)
      this.throwInvalidCredentials()
    }

    const now = new Date()
    const refreshToken = this.generateRefreshToken()
    const session = await this.authRepository.createSession({
      absoluteExpiresAt: new Date(now.getTime() + this.absoluteTtlSeconds * 1_000),
      idleExpiresAt: new Date(now.getTime() + this.idleTtlSeconds * 1_000),
      refreshTokenHash: this.hashRefreshToken(refreshToken),
      userId: identity.userId,
      ...(request.ipAddress ? { ipAddressHash: this.audit.hashSensitive(request.ipAddress) } : {}),
      ...(request.userAgent ? { userAgentHash: this.audit.hashSensitive(request.userAgent) } : {}),
    })
    const accessToken = await this.issueAccessToken(session.userId, session.id)
    this.loginRateLimiter.reset(input.email)

    await this.audit.recordSafely({
      action: 'auth.login.succeeded',
      actorUserId: identity.userId,
      authSessionId: session.id,
      outcome: AuditOutcome.SUCCESS,
      ...this.auditRequestFields(request),
    })

    return {
      body: {
        accessToken,
        expiresIn: this.accessTtlSeconds,
        tokenType: 'Bearer',
        user: {
          displayName: identity.user.displayName,
          email: identity.user.email,
          id: identity.user.id,
        },
      },
      refreshToken,
    }
  }

  async refresh(
    rawRefreshToken: string | undefined,
    request: RequestMetadata,
  ): Promise<TokenPairResult['body'] & { refreshToken: string }> {
    if (!this.isRefreshToken(rawRefreshToken)) {
      await this.recordRefreshFailure(request)
      this.throwAuthenticationRequired()
    }

    const nextRefreshToken = this.generateRefreshToken()
    const rotation = await this.authRepository.rotateRefreshToken(
      this.hashRefreshToken(rawRefreshToken),
      this.hashRefreshToken(nextRefreshToken),
      this.idleTtlSeconds,
      new Date(),
    )

    if (rotation.kind === 'reuse') {
      await this.audit.recordSafely({
        action: 'auth.refresh.reuse_detected',
        actorUserId: rotation.userId,
        authSessionId: rotation.sessionId,
        outcome: AuditOutcome.DENIED,
        ...this.auditRequestFields(request),
      })
      this.throwAuthenticationRequired()
    }

    if (rotation.kind === 'invalid') {
      await this.recordRefreshFailure(request)
      this.throwAuthenticationRequired()
    }

    const user = await this.users.getCurrent(rotation.userId)
    const accessToken = await this.issueAccessToken(rotation.userId, rotation.sessionId)

    await this.audit.recordSafely({
      action: 'auth.refresh.succeeded',
      actorUserId: rotation.userId,
      authSessionId: rotation.sessionId,
      outcome: AuditOutcome.SUCCESS,
      ...this.auditRequestFields(request),
    })

    return {
      accessToken,
      expiresIn: this.accessTtlSeconds,
      refreshToken: nextRefreshToken,
      tokenType: 'Bearer',
      user: { displayName: user.displayName, email: user.email, id: user.id },
    }
  }

  async logout(rawRefreshToken: string | undefined, request: RequestMetadata): Promise<void> {
    if (!this.isRefreshToken(rawRefreshToken)) {
      return
    }

    const revoked = await this.authRepository.revokeByRefreshToken(
      this.hashRefreshToken(rawRefreshToken),
      new Date(),
    )

    if (revoked !== null) {
      await this.audit.recordSafely({
        action: 'auth.logout.succeeded',
        actorUserId: revoked.userId,
        authSessionId: revoked.sessionId,
        outcome: AuditOutcome.SUCCESS,
        ...this.auditRequestFields(request),
      })
    }
  }

  async authenticateAccessToken(token: string): Promise<AuthPrincipal> {
    try {
      const payload = jwtPayloadSchema.parse(
        await this.jwt.verifyAsync(token, {
          algorithms: ['HS256'],
          audience: this.accessAudience,
          issuer: this.accessIssuer,
          secret: this.accessSecret,
        }),
      )
      const session = await this.authRepository.findActiveSession(
        payload.sid,
        payload.sub,
        new Date(),
      )

      if (session === null) {
        this.throwAuthenticationRequired()
      }

      return { jwtId: payload.jti, sessionId: payload.sid, userId: payload.sub }
    } catch {
      this.throwAuthenticationRequired()
    }
  }

  async currentUser(principal: AuthPrincipal) {
    const [user, memberships] = await Promise.all([
      this.users.getCurrent(principal.userId),
      this.authorization.listCurrentMemberships(principal.userId),
    ])

    return { memberships, sessionId: principal.sessionId, user }
  }

  async listSessions(principal: AuthPrincipal) {
    const sessions = await this.authRepository.listSessions(principal.userId)

    return {
      data: sessions.map((session) => ({
        ...session,
        current: session.id === principal.sessionId,
      })),
    }
  }

  async revokeSession(
    principal: AuthPrincipal,
    sessionId: string,
    request: RequestMetadata,
  ): Promise<void> {
    const revoked = await this.authRepository.revokeSessionForUser(
      sessionId,
      principal.userId,
      new Date(),
    )

    if (!revoked) {
      throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session was not found.' })
    }

    await this.audit.recordSafely({
      action: 'auth.session.revoked',
      actorUserId: principal.userId,
      authSessionId: sessionId,
      outcome: AuditOutcome.SUCCESS,
      targetId: sessionId,
      targetType: 'AuthSession',
      ...this.auditRequestFields(request),
    })
  }

  private auditRequestFields(request: RequestMetadata) {
    return {
      ...(request.correlationId ? { correlationId: request.correlationId } : {}),
      ...(request.ipAddress ? { ipAddress: request.ipAddress } : {}),
      ...(request.userAgent ? { userAgent: request.userAgent } : {}),
    }
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('base64url')
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }

  private isRefreshToken(token: string | undefined): token is string {
    return token !== undefined && refreshTokenSchema.safeParse(token).success
  }

  private issueAccessToken(userId: string, sessionId: string): Promise<string> {
    return this.jwt.signAsync(
      { jti: randomUUID(), sid: sessionId, sub: userId },
      {
        algorithm: 'HS256',
        audience: this.accessAudience,
        expiresIn: this.accessTtlSeconds,
        issuer: this.accessIssuer,
        secret: this.accessSecret,
      },
    )
  }

  private async recordLoginFailure(
    email: string,
    request: RequestMetadata,
    actorUserId?: string,
  ): Promise<void> {
    await this.audit.recordSafely({
      action: 'auth.login.failed',
      metadata: { emailHash: this.audit.hashSensitive(email) },
      outcome: AuditOutcome.FAILURE,
      ...(actorUserId ? { actorUserId } : {}),
      ...this.auditRequestFields(request),
    })
  }

  private async recordRefreshFailure(request: RequestMetadata): Promise<void> {
    await this.audit.recordSafely({
      action: 'auth.refresh.failed',
      outcome: AuditOutcome.FAILURE,
      ...this.auditRequestFields(request),
    })
  }

  private throwAuthenticationRequired(): never {
    throw new UnauthorizedException({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication is required.',
    })
  }

  private throwInvalidCredentials(): never {
    throw new UnauthorizedException({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is incorrect.',
    })
  }
}
