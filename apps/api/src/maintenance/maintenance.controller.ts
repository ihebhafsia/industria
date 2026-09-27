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

import { MaintenanceService } from './application/maintenance.service'
import {
  addMaintenanceNoteSchema,
  assignWorkOrderSchema,
  createMaintenancePlanSchema,
  createManualWorkOrderSchema,
  transitionWorkOrderSchema,
  updateChecklistSchema,
  updateRuntimeSchema,
  type AddMaintenanceNoteInput,
  type AssignWorkOrderInput,
  type CreateMaintenancePlanInput,
  type CreateManualWorkOrderInput,
  type TransitionWorkOrderInput,
  type UpdateChecklistInput,
  type UpdateRuntimeInput,
} from './dto/maintenance-input'
import {
  maintenanceHistoryQuerySchema,
  maintenancePlanListQuerySchema,
  workOrderListQuerySchema,
  type MaintenanceHistoryQuery,
  type MaintenancePlanListQuery,
  type WorkOrderListQuery,
} from './dto/maintenance-query'

import type { AuthPrincipal } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

@Controller('organizations/:organizationId/sites/:siteId/maintenance')
export class MaintenanceController {
  constructor(@Inject(MaintenanceService) private readonly maintenance: MaintenanceService) {}

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('dashboard')
  dashboard(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.getDashboard(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('twin-summary')
  twinSummary(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.getTwinSummary(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('assignees')
  assignees(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.listAssignees(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('plans')
  listPlans(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(maintenancePlanListQuerySchema)) query: MaintenancePlanListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.listPlans(organizationId, siteId, query, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('plans/:planId')
  getPlan(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('planId', new ParseUUIDPipe({ version: '4' })) planId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.getPlan(organizationId, siteId, planId, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Post('plans')
  createPlan(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Body(new ZodValidationPipe(createMaintenancePlanSchema)) input: CreateMaintenancePlanInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.createPlan(organizationId, siteId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Post('plans/:planId/generate')
  triggerPlan(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('planId', new ParseUUIDPipe({ version: '4' })) planId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.triggerPlan(organizationId, siteId, planId, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Patch('plans/:planId/runtime')
  updateRuntime(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('planId', new ParseUUIDPipe({ version: '4' })) planId: string,
    @Body(new ZodValidationPipe(updateRuntimeSchema)) input: UpdateRuntimeInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.updateRuntime(organizationId, siteId, planId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Post('generate')
  generateDue(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.generateDueWorkOrders(organizationId, siteId, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('work-orders')
  listWorkOrders(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(workOrderListQuerySchema)) query: WorkOrderListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.listWorkOrders(organizationId, siteId, query, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('work-orders/:workOrderId')
  getWorkOrder(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('workOrderId', new ParseUUIDPipe({ version: '4' })) workOrderId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.getWorkOrder(organizationId, siteId, workOrderId, tenant)
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Post('work-orders')
  createWorkOrder(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Body(new ZodValidationPipe(createManualWorkOrderSchema)) input: CreateManualWorkOrderInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.createManualWorkOrder(organizationId, siteId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_MANAGE)
  @Patch('work-orders/:workOrderId/assignment')
  assignWorkOrder(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('workOrderId', new ParseUUIDPipe({ version: '4' })) workOrderId: string,
    @Body(new ZodValidationPipe(assignWorkOrderSchema)) input: AssignWorkOrderInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.assignWorkOrder(organizationId, siteId, workOrderId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_EXECUTE)
  @Patch('work-orders/:workOrderId/checklist')
  updateChecklist(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('workOrderId', new ParseUUIDPipe({ version: '4' })) workOrderId: string,
    @Body(new ZodValidationPipe(updateChecklistSchema)) input: UpdateChecklistInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.updateChecklist(organizationId, siteId, workOrderId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_EXECUTE)
  @Post('work-orders/:workOrderId/transitions')
  transition(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('workOrderId', new ParseUUIDPipe({ version: '4' })) workOrderId: string,
    @Body(new ZodValidationPipe(transitionWorkOrderSchema)) input: TransitionWorkOrderInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.transitionWorkOrder(
      organizationId,
      siteId,
      workOrderId,
      input,
      tenant,
      {
        metadata: getRequestMetadata(request),
        principal,
      },
    )
  }

  @RequirePermission(Permission.MAINTENANCE_EXECUTE)
  @Post('work-orders/:workOrderId/notes')
  addNote(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('workOrderId', new ParseUUIDPipe({ version: '4' })) workOrderId: string,
    @Body(new ZodValidationPipe(addMaintenanceNoteSchema)) input: AddMaintenanceNoteInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.maintenance.addNote(organizationId, siteId, workOrderId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.MAINTENANCE_READ)
  @Get('assets/:assetId/history')
  assetHistory(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Query(new ZodValidationPipe(maintenanceHistoryQuerySchema)) query: MaintenanceHistoryQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.maintenance.getAssetHistory(organizationId, siteId, assetId, query, tenant)
  }
}
