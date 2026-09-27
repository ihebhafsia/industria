import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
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

import { IncidentsService } from './application/incidents.service'
import {
  acknowledgeIncidentSchema,
  addIncidentNoteSchema,
  assignIncidentSchema,
  attachIncidentAlertSchema,
  attachIncidentAssetSchema,
  createIncidentSchema,
  createIncidentWorkOrderSchema,
  identifyRootCauseSchema,
  mitigateIncidentSchema,
  resolveIncidentSchema,
  startMitigationSchema,
  transitionIncidentSchema,
  type AcknowledgeIncidentInput,
  type AddIncidentNoteInput,
  type AssignIncidentInput,
  type AttachIncidentAlertInput,
  type AttachIncidentAssetInput,
  type CreateIncidentInput,
  type CreateIncidentWorkOrderInput,
  type IdentifyRootCauseInput,
  type MitigateIncidentInput,
  type ResolveIncidentInput,
  type StartMitigationInput,
  type TransitionIncidentInput,
} from './dto/incident-input'
import {
  incidentCorrelationQuerySchema,
  incidentListQuerySchema,
  incidentReplayQuerySchema,
  type IncidentCorrelationQuery,
  type IncidentListQuery,
  type IncidentReplayQuery,
} from './dto/incident-query'

import type { AuthPrincipal } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

@Controller('organizations/:organizationId/incidents')
export class IncidentsController {
  constructor(@Inject(IncidentsService) private readonly incidents: IncidentsService) {}

  @RequirePermission(Permission.INCIDENT_READ)
  @Get()
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(incidentListQuerySchema)) query: IncidentListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.list(organizationId, query, tenant)
  }

  @RequirePermission(Permission.INCIDENT_READ)
  @Get('health')
  health(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.health(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.INCIDENT_READ)
  @Get('assignees')
  assignees(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.assignees(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.INCIDENT_READ)
  @Get('correlation')
  correlation(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(incidentCorrelationQuerySchema)) query: IncidentCorrelationQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.correlation(organizationId, query, tenant)
  }

  @RequirePermission(Permission.INCIDENT_MANAGE)
  @Post()
  create(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Body(new ZodValidationPipe(createIncidentSchema)) input: CreateIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.create(organizationId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_READ)
  @Get(':incidentId')
  get(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.get(organizationId, incidentId, tenant)
  }

  @RequirePermission(Permission.INCIDENT_READ)
  @Get(':incidentId/replay')
  replay(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Query(new ZodValidationPipe(incidentReplayQuerySchema)) query: IncidentReplayQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.incidents.replay(organizationId, incidentId, query, tenant)
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/acknowledge')
  acknowledge(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(acknowledgeIncidentSchema)) input: AcknowledgeIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.acknowledge(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_MANAGE)
  @Post(':incidentId/assign')
  assign(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(assignIncidentSchema)) input: AssignIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.assign(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/investigate')
  investigate(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(transitionIncidentSchema)) input: TransitionIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.investigate(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_MANAGE)
  @Post(':incidentId/assets')
  attachAsset(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(attachIncidentAssetSchema)) input: AttachIncidentAssetInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.attachAsset(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_MANAGE)
  @Post(':incidentId/alerts')
  attachAlert(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(attachIncidentAlertSchema)) input: AttachIncidentAlertInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.attachAlert(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/notes')
  addNote(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(addIncidentNoteSchema)) input: AddIncidentNoteInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.addNote(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/mitigation/start')
  startMitigation(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(startMitigationSchema)) input: StartMitigationInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.startMitigation(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/mitigate')
  mitigate(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(mitigateIncidentSchema)) input: MitigateIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.mitigate(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/root-cause')
  identifyRootCause(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(identifyRootCauseSchema)) input: IdentifyRootCauseInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.identifyRootCause(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_RESPOND)
  @Post(':incidentId/resolve')
  resolve(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(resolveIncidentSchema)) input: ResolveIncidentInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.resolve(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.INCIDENT_MANAGE)
  @Post(':incidentId/work-orders')
  createWorkOrder(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('incidentId', new ParseUUIDPipe({ version: '4' })) incidentId: string,
    @Body(new ZodValidationPipe(createIncidentWorkOrderSchema)) input: CreateIncidentWorkOrderInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.incidents.createWorkOrder(organizationId, incidentId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }
}
