import { createParamDecorator, type ExecutionContext } from '@nestjs/common'

import type { AuthenticatedHttpRequest } from '../auth/auth.types'

export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedHttpRequest>().tenant,
)
