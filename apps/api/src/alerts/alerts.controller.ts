import {
  Body,
  Controller,
  Delete,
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

import { AlertsService } from './application/alerts.service'
import {
  acknowledgeAlertSchema,
  createAlertRuleSchema,
  resolveAlertSchema,
  updateAlertRuleSchema,
  type AcknowledgeAlertInput,
  type CreateAlertRuleInput,
  type ResolveAlertInput,
  type UpdateAlertRuleInput,
} from './dto/alert-input'
import {
  alertListQuerySchema,
  alertRuleListQuerySchema,
  type AlertListQuery,
  type AlertRuleListQuery,
} from './dto/alert-query'

import type { AuthPrincipal } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { Request } from 'express'

@Controller('organizations/:organizationId/alert-rules')
export class AlertRulesController {
  constructor(@Inject(AlertsService) private readonly alerts: AlertsService) {}

  @RequirePermission(Permission.ALERT_RULE_READ)
  @Get()
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(alertRuleListQuerySchema)) query: AlertRuleListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.listRules(organizationId, query, tenant)
  }

  @RequirePermission(Permission.ALERT_RULE_READ)
  @Get(':ruleId')
  get(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('ruleId', new ParseUUIDPipe({ version: '4' })) ruleId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.getRule(organizationId, ruleId, tenant)
  }

  @RequirePermission(Permission.ALERT_RULE_MANAGE)
  @Post()
  create(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Body(new ZodValidationPipe(createAlertRuleSchema)) input: CreateAlertRuleInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.createRule(organizationId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ALERT_RULE_MANAGE)
  @Patch(':ruleId')
  update(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('ruleId', new ParseUUIDPipe({ version: '4' })) ruleId: string,
    @Body(new ZodValidationPipe(updateAlertRuleSchema)) input: UpdateAlertRuleInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.updateRule(organizationId, ruleId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ALERT_RULE_MANAGE)
  @Post(':ruleId/enable')
  enable(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('ruleId', new ParseUUIDPipe({ version: '4' })) ruleId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.setRuleEnabled(organizationId, ruleId, true, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ALERT_RULE_MANAGE)
  @Post(':ruleId/disable')
  disable(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('ruleId', new ParseUUIDPipe({ version: '4' })) ruleId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.setRuleEnabled(organizationId, ruleId, false, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ALERT_RULE_MANAGE)
  @Delete(':ruleId')
  archive(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('ruleId', new ParseUUIDPipe({ version: '4' })) ruleId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.archiveRule(organizationId, ruleId, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }
}

@Controller('organizations/:organizationId/alerts')
export class AlertsController {
  constructor(@Inject(AlertsService) private readonly alerts: AlertsService) {}

  @RequirePermission(Permission.ALERT_READ)
  @Get()
  list(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query(new ZodValidationPipe(alertListQuerySchema)) query: AlertListQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.listAlerts(organizationId, query, tenant)
  }

  @RequirePermission(Permission.ALERT_READ)
  @Get('health')
  health(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.health(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.ALERT_READ)
  @Get('twin-summary')
  twinSummary(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Query('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.twinSummary(organizationId, siteId, tenant)
  }

  @RequirePermission(Permission.ALERT_READ)
  @Get(':alertId')
  get(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('alertId', new ParseUUIDPipe({ version: '4' })) alertId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.alerts.getAlert(organizationId, alertId, tenant)
  }

  @RequirePermission(Permission.ALERT_ACKNOWLEDGE)
  @Post(':alertId/acknowledge')
  acknowledge(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('alertId', new ParseUUIDPipe({ version: '4' })) alertId: string,
    @Body(new ZodValidationPipe(acknowledgeAlertSchema)) input: AcknowledgeAlertInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.acknowledge(organizationId, alertId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }

  @RequirePermission(Permission.ALERT_RESOLVE)
  @Post(':alertId/resolve')
  resolve(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('alertId', new ParseUUIDPipe({ version: '4' })) alertId: string,
    @Body(new ZodValidationPipe(resolveAlertSchema)) input: ResolveAlertInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: Request & { correlationId?: string },
  ) {
    return this.alerts.resolve(organizationId, alertId, input, tenant, {
      metadata: getRequestMetadata(request),
      principal,
    })
  }
}
