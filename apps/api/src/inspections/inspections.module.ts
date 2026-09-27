import { Module } from '@nestjs/common'

import { AssetsModule } from '../assets/assets.module'
import { AuditModule } from '../audit/audit.module'
import { DocumentsModule } from '../documents/documents.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { SitesModule } from '../sites/sites.module'

import { InspectionsService } from './application/inspections.service'
import { InspectionsRepository } from './database/inspections.repository'
import { InspectionsController } from './inspections.controller'

@Module({
  controllers: [InspectionsController],
  exports: [InspectionsService],
  imports: [AssetsModule, AuditModule, DocumentsModule, OrganizationsModule, SitesModule],
  providers: [InspectionsRepository, InspectionsService],
})
export class InspectionsModule {}
