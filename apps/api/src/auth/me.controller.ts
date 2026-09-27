import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
} from '@nestjs/common'

import { AuthCookieService } from './auth-cookie.service'
import { AuthService } from './auth.service'
import { CurrentPrincipal } from './current-principal.decorator'
import { getRequestMetadata } from './request-metadata'

import type { AuthPrincipal } from './auth.types'
import type { Request, Response } from 'express'

@Controller('me')
export class MeController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AuthCookieService) private readonly cookies: AuthCookieService,
  ) {}

  @Get()
  getCurrent(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.currentUser(principal)
  }

  @Get('sessions')
  listSessions(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.listSessions(principal)
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('sessions/:sessionId')
  async revokeSession(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Req() request: Request & { correlationId?: string },
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.revokeSession(principal, sessionId, getRequestMetadata(request))

    if (sessionId === principal.sessionId) {
      this.cookies.clear(response)
    }
  }
}
