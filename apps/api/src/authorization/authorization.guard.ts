import {
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { AuditOutcome, AuditService } from '../audit/audit.service'
import { AuthorizationService } from '../organizations/application/authorization.service'

import { REQUIRED_PERMISSION_KEY } from './authorization.constants'

import type { Permission } from './permission'
import type { AuthenticatedHttpRequest } from '../auth/auth.types'

@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<Permission>(REQUIRED_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ])

    if (permission === undefined) {
      return true
    }

    const request = context.switchToHttp().getRequest<AuthenticatedHttpRequest>()
    const organizationId = request.params.organizationId

    if (request.auth === undefined || typeof organizationId !== 'string') {
      throw new ForbiddenException({
        code: 'AUTHORIZATION_CONTEXT_MISSING',
        message: 'Authorization context is unavailable.',
      })
    }

    try {
      const tenant = await this.authorization.authorize(
        request.auth.userId,
        organizationId,
        permission,
      )

      const siteId = request.params.siteId
      if (typeof siteId === 'string') {
        this.authorization.assertSiteAccess(tenant, siteId)
      }

      request.tenant = tenant
      return true
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        const userAgent = request.get('user-agent')
        const siteId = request.params.siteId
        await this.audit.recordSafely({
          action: 'authorization.denied',
          actorUserId: request.auth.userId,
          authSessionId: request.auth.sessionId,
          metadata: {
            permission,
            requestedOrganizationHash: this.audit.hashSensitive(organizationId),
            ...(typeof siteId === 'string'
              ? { requestedSiteHash: this.audit.hashSensitive(siteId) }
              : {}),
          },
          outcome: AuditOutcome.DENIED,
          ...(request.correlationId ? { correlationId: request.correlationId } : {}),
          ...(request.ip ? { ipAddress: request.ip } : {}),
          ...(userAgent ? { userAgent } : {}),
        })
      }

      throw error
    }
  }
}
