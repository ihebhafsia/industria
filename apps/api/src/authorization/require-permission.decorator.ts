import { SetMetadata } from '@nestjs/common'

import { REQUIRED_PERMISSION_KEY } from './authorization.constants'

import type { Permission } from './permission'

export const RequirePermission = (permission: Permission) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, permission)
