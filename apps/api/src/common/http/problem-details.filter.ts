import { STATUS_CODES } from 'node:http'

import {
  Catch,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common'

interface HttpRequest {
  correlationId?: string
  originalUrl?: string
  url: string
}

interface HttpResponse {
  json(body: unknown): void
  status(status: number): HttpResponse
  type(contentType: string): HttpResponse
}

interface ExceptionBody {
  code?: unknown
  errors?: unknown
  message?: unknown
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp()
    const request = context.getRequest<HttpRequest>()
    const response = context.getResponse<HttpResponse>()
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR
    const exceptionBody = this.getExceptionBody(exception)
    const title = STATUS_CODES[status] ?? 'Request failed'
    const detail = this.getDetail(exceptionBody, status)

    response
      .status(status)
      .type('application/problem+json')
      .json({
        code: typeof exceptionBody.code === 'string' ? exceptionBody.code : `HTTP_${status}`,
        correlationId: request.correlationId,
        detail,
        ...(Array.isArray(exceptionBody.errors) ? { errors: exceptionBody.errors } : {}),
        instance: request.originalUrl ?? request.url,
        status,
        title,
        type: 'about:blank',
      })
  }

  private getDetail(body: ExceptionBody, status: number): string {
    if (typeof body.message === 'string') {
      return body.message
    }

    if (Array.isArray(body.message) && body.message.every((item) => typeof item === 'string')) {
      return body.message.join(' ')
    }

    return status === HttpStatus.INTERNAL_SERVER_ERROR
      ? 'An unexpected error occurred.'
      : (STATUS_CODES[status] ?? 'Request failed')
  }

  private getExceptionBody(exception: unknown): ExceptionBody {
    if (!(exception instanceof HttpException)) {
      return {}
    }

    const response = exception.getResponse()

    return typeof response === 'string' ? { message: response } : (response as ExceptionBody)
  }
}
