import { randomUUID } from 'node:crypto'

import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common'
import { map, type Observable } from 'rxjs'

interface CorrelatedRequest {
  correlationId?: string
}

interface HeaderResponse {
  setHeader(name: string, value: string): void
}

@Injectable()
export class CorrelationIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp()
    const request = http.getRequest<CorrelatedRequest>()
    const response = http.getResponse<HeaderResponse>()
    const correlationId = request.correlationId ?? randomUUID()

    request.correlationId = correlationId
    response.setHeader('X-Correlation-Id', correlationId)

    return next
      .handle()
      .pipe(
        map((body: unknown) =>
          isCollectionEnvelope(body) ? { ...body, meta: { correlationId } } : body,
        ),
      )
  }
}

function isCollectionEnvelope(
  body: unknown,
): body is Record<string, unknown> & { data: unknown[]; page: unknown } {
  return (
    typeof body === 'object' &&
    body !== null &&
    'data' in body &&
    Array.isArray(body.data) &&
    'page' in body
  )
}
