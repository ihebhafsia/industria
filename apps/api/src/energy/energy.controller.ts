import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common'

import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { EnergyService } from './application/energy.service'
import {
  energyBaselineQuerySchema,
  energyCurrentDemandQuerySchema,
  energyRangeQuerySchema,
  energyRankedQuerySchema,
  energyTwinQuerySchema,
  type EnergyBaselineQuery,
  type EnergyCurrentDemandQuery,
  type EnergyRangeQuery,
  type EnergyRankedQuery,
  type EnergyTwinQuery,
} from './dto/energy-query'

import type { TenantContext } from '../authorization/tenant-context'

@Controller('organizations/:organizationId/sites/:siteId/energy')
@RequirePermission(Permission.ENERGY_READ)
export class EnergyController {
  constructor(@Inject(EnergyService) private readonly energy: EnergyService) {}

  @Get('summary')
  summary(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyCurrentDemandQuerySchema)) query: EnergyCurrentDemandQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.summary(organizationId, siteId, query, tenant)
  }

  @Get('current-demand')
  currentDemand(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyCurrentDemandQuerySchema)) query: EnergyCurrentDemandQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.currentDemand(organizationId, siteId, query, tenant)
  }

  @Get('timeline')
  timeline(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyRangeQuerySchema)) query: EnergyRangeQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.timeline(organizationId, siteId, query, tenant)
  }

  @Get('by-zone')
  byZone(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyRangeQuerySchema)) query: EnergyRangeQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.byZone(organizationId, siteId, query, tenant)
  }

  @Get('by-asset')
  byAsset(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyRangeQuerySchema)) query: EnergyRangeQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.byAsset(organizationId, siteId, query, tenant)
  }

  @Get('top-consumers')
  topConsumers(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyRankedQuerySchema)) query: EnergyRankedQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.topConsumers(organizationId, siteId, query, tenant)
  }

  @Get('peaks')
  peaks(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyRankedQuerySchema)) query: EnergyRankedQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.peaks(organizationId, siteId, query, tenant)
  }

  @Get('baseline')
  baseline(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyBaselineQuerySchema)) query: EnergyBaselineQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.baseline(organizationId, siteId, query, tenant)
  }

  @Get('twin-summary')
  twinSummary(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(energyTwinQuerySchema)) query: EnergyTwinQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.energy.twinSummary(organizationId, siteId, query, tenant)
  }
}
