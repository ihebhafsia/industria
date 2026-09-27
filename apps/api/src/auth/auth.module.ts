import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'

import { AuditModule } from '../audit/audit.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'

import { AuthCookieService } from './auth-cookie.service'
import { AuthOriginGuard } from './auth-origin.guard'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { AuthenticationRateLimiter } from './authentication-rate-limiter.service'
import { AuthRepository } from './database/auth.repository'
import { MeController } from './me.controller'
import { PasswordService } from './password.service'

@Module({
  controllers: [AuthController, MeController],
  exports: [AuthService],
  imports: [AuditModule, JwtModule.register({}), OrganizationsModule, UsersModule],
  providers: [
    AuthCookieService,
    AuthOriginGuard,
    AuthRepository,
    AuthenticationRateLimiter,
    AuthService,
    PasswordService,
  ],
})
export class AuthModule {}
