import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common'

import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { TelemetryService } from './application/telemetry.service'
import { telemetryHistoryQuerySchema, type TelemetryHistoryQuery } from './dto/telemetry-query'

import type { TenantContext } from '../authorization/tenant-context'

@Controller('organizations/:organizationId/sites/:siteId/telemetry')
@RequirePermission(Permission.TELEMETRY_READ)
export class TelemetryController {
  constructor(@Inject(TelemetryService) private readonly telemetry: TelemetryService) {}

  @Get('latest')
  getSiteLatest(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.telemetry.getSiteSnapshots(organizationId, siteId, tenant)
  }

  @Get('assets/:assetId/latest')
  getAssetLatest(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.telemetry.getAssetSnapshot(organizationId, siteId, assetId, tenant)
  }

  @Get('assets/:assetId/history')
  getAssetHistory(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('assetId', new ParseUUIDPipe({ version: '4' })) assetId: string,
    @Query(new ZodValidationPipe(telemetryHistoryQuerySchema)) query: TelemetryHistoryQuery,
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.telemetry.getHistory(organizationId, siteId, assetId, query, tenant)
  }
}
