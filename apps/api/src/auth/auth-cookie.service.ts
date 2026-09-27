import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import type { ApiEnvironment } from '@industria/validation'
import type { CookieOptions, Request, Response } from 'express'

@Injectable()
export class AuthCookieService {
  readonly cookieName: string
  private readonly clearOptions: CookieOptions
  private readonly options: CookieOptions

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.cookieName = config.getOrThrow('REFRESH_COOKIE_NAME', { infer: true })
    this.clearOptions = {
      httpOnly: true,
      path: '/api/v1/auth',
      sameSite: 'strict',
      secure: config.getOrThrow('REFRESH_COOKIE_SECURE', { infer: true }),
    }
    this.options = {
      ...this.clearOptions,
      maxAge: config.getOrThrow('REFRESH_SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) * 1_000,
    }
  }

  read(request: Request): string | undefined {
    const value: unknown = request.cookies?.[this.cookieName]
    return typeof value === 'string' ? value : undefined
  }

  set(response: Response, token: string): void {
    response.cookie(this.cookieName, token, this.options)
  }

  clear(response: Response): void {
    response.clearCookie(this.cookieName, this.clearOptions)
  }
}
