import { getDefaultZoneLayout } from '@industria/three/environment/zone-layout'
import { getAssetVisualKind, parseTwinTransform } from '@industria/three/utils/twin-transform'

import type {
  AssetSummary,
  AlertTwinAssetSummary,
  ComplianceTwinAssetSummary,
  MaintenanceTwinAssetSummary,
  ZoneSummary,
} from '@/lib/api/contracts'
import type {
  TwinAsset,
  TwinAlertVisualState,
  TwinComplianceVisualState,
  TwinLiveVisualState,
  TwinMaintenanceVisualState,
  TwinZone,
} from '@industria/three/types/twin'
import type { AssetTelemetrySnapshot } from '@industria/types'

export function resolveMaintenanceVisualState(
  summary: MaintenanceTwinAssetSummary | undefined,
): TwinMaintenanceVisualState {
  if (!summary) return 'SECONDARY'
  if (summary.hasOpenCriticalWorkOrder) return 'CRITICAL'
  if (summary.condition === 'OVERDUE') return 'OVERDUE'
  if (summary.condition === 'DUE_SOON') return 'DUE_SOON'
  if (summary.condition === 'IN_MAINTENANCE') return 'IN_MAINTENANCE'
  if (summary.condition === 'UP_TO_DATE') return 'UP_TO_DATE'
  return 'SECONDARY'
}

export function resolveLiveVisualState(
  snapshot: AssetTelemetrySnapshot | undefined,
): TwinLiveVisualState {
  if (!snapshot) return 'NO_DATA'
  if (snapshot.derivedOperationalStatus === 'FAULT') return 'FAULT'
  if (snapshot.derivedOperationalStatus === 'WARNING') return 'WARNING'
  if (snapshot.derivedOperationalStatus === 'OFFLINE') return 'OFFLINE'
  if (snapshot.derivedOperationalStatus === 'STOPPED') return 'STOPPED'
  return snapshot.telemetryHealth
}

export function resolveComplianceVisualState(
  summary: ComplianceTwinAssetSummary | undefined,
): TwinComplianceVisualState {
  if (!summary || summary.condition === 'NOT_APPLICABLE') return 'SECONDARY'
  if (summary.condition === 'OUT_OF_SERVICE') return 'OUT_OF_SERVICE'
  if (summary.condition === 'NON_COMPLIANT') return 'NON_COMPLIANT'
  if (summary.deadlineCategory === 'OVERDUE') return 'OVERDUE'
  if (summary.deadlineCategory === 'DUE_SOON') return 'DUE_SOON'
  if (summary.condition === 'TO_SCHEDULE') return 'TO_SCHEDULE'
  if (summary.deadlineCategory === 'WARNING') return 'WARNING'
  return 'SAFE'
}

export function resolveAlertVisualState(
  summary: AlertTwinAssetSummary | undefined,
): TwinAlertVisualState {
  return summary?.severity ?? 'NORMAL'
}

export function toTwinAsset(
  asset: AssetSummary,
  maintenance?: MaintenanceTwinAssetSummary,
  compliance?: ComplianceTwinAssetSummary,
  telemetry?: AssetTelemetrySnapshot,
  alert?: AlertTwinAssetSummary,
): TwinAsset | null {
  if (asset.twinBinding === null || asset.archivedAt !== null) return null
  const transform = parseTwinTransform(asset.twinBinding)
  if (!transform) return null

  return {
    aiHighlighted: false,
    alertVisualState: resolveAlertVisualState(alert),
    category: asset.assetType.category,
    code: asset.code,
    complianceVisualState: resolveComplianceVisualState(compliance),
    energyIntensity: 0,
    energyUnit: 'kW',
    energyValue: null,
    id: asset.id,
    incidentSeverity: null,
    incidentVisualState: 'SECONDARY',
    liveVisualState: resolveLiveVisualState(telemetry),
    maintenanceVisualState: resolveMaintenanceVisualState(maintenance),
    model3dId: asset.twinBinding.model3dId,
    name: asset.name,
    operationalStatus: asset.operationalStatus,
    replayVisualState: 'SECONDARY',
    transform,
    typeCode: asset.assetType.code,
    typeName: asset.assetType.name,
    visualKind: getAssetVisualKind(asset.assetType.code),
    zoneId: asset.zoneId,
  }
}

export function toTwinZone(zone: ZoneSummary): TwinZone | null {
  const layout = getDefaultZoneLayout(zone.code)
  if (!layout) return null
  return { code: zone.code, id: zone.id, layout, name: zone.name }
}
