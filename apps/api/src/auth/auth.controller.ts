import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'

import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { AuthCookieService } from './auth-cookie.service'
import { AuthOriginGuard } from './auth-origin.guard'
import { AuthService } from './auth.service'
import { loginSchema, type LoginInput } from './dto/login.dto'
import { Public } from './public.decorator'
import { getRequestMetadata } from './request-metadata'

import type { Request, Response } from 'express'

@Public()
@UseGuards(AuthOriginGuard)
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AuthCookieService) private readonly cookies: AuthCookieService,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Req() request: Request & { correlationId?: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(input, getRequestMetadata(request))
    this.cookies.set(response, result.refreshToken)
    return result.body
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() request: Request & { correlationId?: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    try {
      const result = await this.auth.refresh(
        this.cookies.read(request),
        getRequestMetadata(request),
      )
      const { refreshToken, ...body } = result
      this.cookies.set(response, refreshToken)
      return body
    } catch (error: unknown) {
      this.cookies.clear(response)
      throw error
    }
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(
    @Req() request: Request & { correlationId?: string },
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(this.cookies.read(request), getRequestMetadata(request))
    this.cookies.clear(response)
  }
}
