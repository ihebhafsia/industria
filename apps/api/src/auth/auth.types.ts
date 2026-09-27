import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

export interface AuthPrincipal {
  jwtId: string
  sessionId: string
  userId: string
}

export interface AuthenticatedHttpRequest extends Request {
  auth: AuthPrincipal
  correlationId?: string
  tenant?: TenantContext
}

export interface RequestMetadata {
  correlationId?: string
  ipAddress?: string
  userAgent?: string
}
