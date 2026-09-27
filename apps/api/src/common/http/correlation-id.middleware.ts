import { randomUUID } from 'node:crypto'

import { Injectable, type NestMiddleware } from '@nestjs/common'

import type { NextFunction, Request, Response } from 'express'

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(request: Request & { correlationId?: string }, response: Response, next: NextFunction): void {
    const correlationId = randomUUID()
    request.correlationId = correlationId
    response.setHeader('X-Correlation-Id', correlationId)
    next()
  }
}
