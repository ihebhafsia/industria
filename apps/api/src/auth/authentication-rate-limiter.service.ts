import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { AuditService } from '../audit/audit.service'

import type { ApiEnvironment } from '@industria/validation'

interface AttemptWindow {
  count: number
  expiresAt: number
}

@Injectable()
export class AuthenticationRateLimiter {
  private readonly attempts = new Map<string, AttemptWindow>()
  private readonly limit: number
  private readonly windowMs: number

  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
  ) {
    this.limit = config.getOrThrow('AUTH_RATE_LIMIT_MAX', { infer: true })
    this.windowMs = config.getOrThrow('AUTH_RATE_LIMIT_WINDOW_MS', { infer: true })
  }

  consume(normalizedEmail: string): void {
    const now = Date.now()
    const key = this.audit.hashSensitive(normalizedEmail)
    const existing = this.attempts.get(key)

    if (existing === undefined || existing.expiresAt <= now) {
      this.ensureCapacity()
      this.attempts.set(key, { count: 1, expiresAt: now + this.windowMs })
      return
    }

    if (existing.count >= this.limit) {
      throw new HttpException(
        {
          code: 'AUTH_RATE_LIMIT_EXCEEDED',
          message: 'Too many authentication attempts. Try again later.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    existing.count += 1
  }

  reset(normalizedEmail: string): void {
    this.attempts.delete(this.audit.hashSensitive(normalizedEmail))
  }

  private ensureCapacity(): void {
    if (this.attempts.size < 10_000) {
      return
    }

    const now = Date.now()
    for (const [key, attempt] of this.attempts) {
      if (attempt.expiresAt <= now) {
        this.attempts.delete(key)
      }
    }

    if (this.attempts.size >= 10_000) {
      const oldestKey = this.attempts.keys().next().value as string | undefined
      if (oldestKey !== undefined) {
        this.attempts.delete(oldestKey)
      }
    }
  }
}
