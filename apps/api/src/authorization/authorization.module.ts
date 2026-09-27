import { Module } from '@nestjs/common'

import { AuditModule } from '../audit/audit.module'
import { OrganizationsModule } from '../organizations/organizations.module'

import { AuthorizationGuard } from './authorization.guard'

@Module({
  exports: [AuthorizationGuard],
  imports: [AuditModule, OrganizationsModule],
  providers: [AuthorizationGuard],
})
export class AuthorizationModule {}
