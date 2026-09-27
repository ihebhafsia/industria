import type { ApiProblem } from './contracts'

import { getWebEnvironment } from '@/env'

export class ApiError extends Error {
  readonly code: string
  readonly correlationId: string | undefined
  readonly status: number

  constructor(problem: ApiProblem) {
    super(problem.detail)
    this.name = 'ApiError'
    this.code = problem.code
    this.correlationId = problem.correlationId
    this.status = problem.status
  }
}

export function getApiUrl(path: string): string {
  const baseUrl = getWebEnvironment().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '')
  return `${baseUrl}/${path.replace(/^\//, '')}`
}

export async function requestApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')

  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(getApiUrl(path), {
    ...init,
    credentials: 'include',
    headers,
  })

  if (!response.ok) {
    throw await toApiError(response)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: Partial<ApiProblem> = {}

  try {
    body = (await response.json()) as Partial<ApiProblem>
  } catch {
    // The fallback below keeps transport failures safe and useful.
  }

  return new ApiError({
    code: body.code ?? `HTTP_${response.status}`,
    detail: body.detail ?? 'The service could not complete this request.',
    status: response.status,
    title: body.title ?? response.statusText ?? 'Request failed',
    type: body.type ?? 'about:blank',
    ...(body.correlationId ? { correlationId: body.correlationId } : {}),
  })
}
