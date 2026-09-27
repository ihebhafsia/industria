import {
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import type { ApiEnvironment } from '@industria/validation'
import type { Request } from 'express'

@Injectable()
export class AuthOriginGuard implements CanActivate {
  private readonly allowedOrigins: ReadonlySet<string>

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.allowedOrigins = new Set(config.getOrThrow('CORS_ORIGINS', { infer: true }))
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>()
    const origin = this.getOrigin(request)

    if (origin === undefined || !this.allowedOrigins.has(origin)) {
      throw new ForbiddenException({
        code: 'ORIGIN_NOT_ALLOWED',
        message: 'Request origin is not allowed.',
      })
    }

    return true
  }

  private getOrigin(request: Request): string | undefined {
    const origin = request.get('origin')
    if (origin) {
      return origin
    }

    const referer = request.get('referer')
    if (!referer) {
      return undefined
    }

    try {
      return new URL(referer).origin
    } catch {
      return undefined
    }
  }
}
