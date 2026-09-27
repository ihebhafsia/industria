import type { RequestMetadata } from './auth.types'
import type { Request } from 'express'

export function getRequestMetadata(request: Request & { correlationId?: string }): RequestMetadata {
  const userAgent = request.get('user-agent')

  return {
    ...(request.correlationId ? { correlationId: request.correlationId } : {}),
    ...(request.ip ? { ipAddress: request.ip } : {}),
    ...(userAgent ? { userAgent } : {}),
  }
}
