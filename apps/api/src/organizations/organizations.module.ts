import { Module } from '@nestjs/common'

import { AuthorizationService } from './application/authorization.service'
import { OrganizationsService } from './application/organizations.service'
import { OrganizationsRepository } from './database/organizations.repository'
import { OrganizationsController } from './organizations.controller'

@Module({
  controllers: [OrganizationsController],
  exports: [AuthorizationService, OrganizationsService],
  providers: [AuthorizationService, OrganizationsRepository, OrganizationsService],
})
export class OrganizationsModule {}
