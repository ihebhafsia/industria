import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common'

import { CurrentPrincipal } from '../auth/current-principal.decorator'
import { getRequestMetadata } from '../auth/request-metadata'
import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { InspectionsService } from './application/inspections.service'
import {
  createComplianceReferenceSchema,
  createInspectionTypeSchema,
  finalizeComplianceUploadSchema,
  initiateComplianceUploadSchema,
  recordInspectionSchema,
  scheduleInspectionSchema,
  verifyComplianceDocumentSchema,
  type CreateComplianceReferenceInput,
  type CreateInspectionTypeInput,
  type FinalizeComplianceUploadInput,
  type InitiateComplianceUploadInput,
  type RecordInspectionInput,
  type ScheduleInspectionInput,
  type VerifyComplianceDocumentInput,
} from './dto/inspection-input'
import {
  inspectionHistoryQuerySchema,
  inspectionListQuerySchema,
  inspectionTypeListQuerySchema,
  type InspectionHistoryQuery,
  type InspectionListQuery,
  type InspectionTypeListQuery,
} from './dto/inspection-query'

import type { AuthPrincipal } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

@Controller()
export class InspectionsController {
  constructor(@Inject(InspectionsService) private readonly inspections: InspectionsService) {}

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/inspection-types')
  listTypes(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(inspectionTypeListQuerySchema)) query: InspectionTypeListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.listTypes(organizationId, query, tenant)
  }

  @RequirePermission(Permission.INSPECTION_MANAGE)
  @Post('organizations/:organizationId/inspection-types')
  createType(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Body(new ZodValidationPipe(createInspectionTypeSchema)) input: CreateInspectionTypeInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.createType(organizationId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections/dashboard')
  dashboard(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.dashboard(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections/calendar')
  calendar(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.calendar(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections/twin-summary')
  twinSummary(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.twinSummary(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections')
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(inspectionListQuerySchema)) query: InspectionListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.list(organizationId, siteId, query, tenant)
  }

  @RequirePermission(Permission.INSPECTION_MANAGE)
  @Post('organizations/:organizationId/sites/:siteId/inspections')
  schedule(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Body(new ZodValidationPipe(scheduleInspectionSchema)) input: ScheduleInspectionInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.schedule(organizationId, siteId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections/:inspectionId')
  get(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('inspectionId', new ParseUUIDPipe({ version: '4' })) inspectionId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.get(organizationId, siteId, inspectionId, tenant)
  }

  @RequirePermission(Permission.INSPECTION_EXECUTE)
  @Post('organizations/:organizationId/sites/:siteId/inspections/:inspectionId/record')
  record(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('inspectionId', new ParseUUIDPipe({ version: '4' })) inspectionId: string,
    @Body(new ZodValidationPipe(recordInspectionSchema)) input: RecordInspectionInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.record(organizationId, siteId, inspectionId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/inspections/assets/:assetId/history')
  assetHistory(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Query(new ZodValidationPipe(inspectionHistoryQuerySchema)) query: InspectionHistoryQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.assetHistory(organizationId, siteId, assetId, query, tenant)
  }

  @RequirePermission(Permission.INSPECTION_EXECUTE)
  @Post(
    'organizations/:organizationId/sites/:siteId/assets/:assetId/compliance-documents/references',
  )
  createReference(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Body(new ZodValidationPipe(createComplianceReferenceSchema))
    input: CreateComplianceReferenceInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.createExternalReference(
      organizationId,
      siteId,
      assetId,
      input,
      tenant,
      {
        metadata: getRequestMetadata(request),
        principal,
      },
    )
  }

  @RequirePermission(Permission.INSPECTION_EXECUTE)
  @Post('organizations/:organizationId/sites/:siteId/assets/:assetId/compliance-documents/uploads')
  initiateUpload(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Body(new ZodValidationPipe(initiateComplianceUploadSchema))
    input: InitiateComplianceUploadInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.initiateUpload(organizationId, siteId, assetId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_EXECUTE)
  @Post('organizations/:organizationId/sites/:siteId/compliance-documents/:documentId/finalize')
  finalizeUpload(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('documentId', new ParseUUIDPipe({ version: '4' })) documentId: string,
    @Body(new ZodValidationPipe(finalizeComplianceUploadSchema))
    input: FinalizeComplianceUploadInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.finalizeUpload(organizationId, siteId, documentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_MANAGE)
  @Patch(
    'organizations/:organizationId/sites/:siteId/compliance-documents/:documentId/verification',
  )
  verifyDocument(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('documentId', new ParseUUIDPipe({ version: '4' })) documentId: string,
    @Body(new ZodValidationPipe(verifyComplianceDocumentSchema))
    input: VerifyComplianceDocumentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.inspections.verifyDocument(organizationId, siteId, documentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INSPECTION_READ)
  @Get('organizations/:organizationId/sites/:siteId/compliance-documents/:documentId/download')
  downloadDocument(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('documentId', new ParseUUIDPipe({ version: '4' })) documentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.inspections.downloadDocument(organizationId, siteId, documentId, tenant)
  }
}
