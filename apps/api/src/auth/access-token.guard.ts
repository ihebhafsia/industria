import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { IS_PUBLIC_KEY } from './auth.constants'
import { AuthService } from './auth.service'

import type { AuthenticatedHttpRequest } from './auth.types'

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])

    if (isPublic) {
      return true
    }

    const request = context.switchToHttp().getRequest<AuthenticatedHttpRequest>()
    const authorization = request.get('authorization')
    const [scheme, token, extra] = authorization?.split(' ') ?? []

    if (scheme !== 'Bearer' || token === undefined || extra !== undefined) {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication is required.',
      })
    }

    request.auth = await this.auth.authenticateAccessToken(token)
    return true
  }
}
