import { createParamDecorator, type ExecutionContext } from '@nestjs/common'

import type { AuthenticatedHttpRequest } from './auth.types'

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedHttpRequest>().auth,
)
