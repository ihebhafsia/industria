export const TWIN_MODES = [
  'NORMAL',
  'MAINTENANCE',
  'COMPLIANCE',
  'ALERTS',
  'ENERGY',
  'INCIDENT',
  'LIVE',
  'REPLAY',
] as const

export const IMPLEMENTED_TWIN_MODES = [
  'NORMAL',
  'MAINTENANCE',
  'COMPLIANCE',
  'ALERTS',
  'ENERGY',
  'INCIDENT',
  'LIVE',
  'REPLAY',
] as const

export type TwinMode = (typeof TWIN_MODES)[number]
export type TwinTransformMode = 'translate' | 'rotate' | 'scale'

export type TwinOperationalStatus =
  'RUNNING' | 'STOPPED' | 'WARNING' | 'FAULT' | 'MAINTENANCE' | 'OFFLINE'

export type TwinMaintenanceVisualState =
  'SECONDARY' | 'UP_TO_DATE' | 'DUE_SOON' | 'OVERDUE' | 'IN_MAINTENANCE' | 'CRITICAL'

export type TwinComplianceVisualState =
  | 'SECONDARY'
  | 'SAFE'
  | 'WARNING'
  | 'DUE_SOON'
  | 'OVERDUE'
  | 'NON_COMPLIANT'
  | 'OUT_OF_SERVICE'
  | 'TO_SCHEDULE'

export type TwinLiveVisualState =
  | 'SECONDARY'
  | 'HEALTHY'
  | 'DEGRADED'
  | 'BAD'
  | 'STALE'
  | 'NO_DATA'
  | 'STOPPED'
  | 'WARNING'
  | 'FAULT'
  | 'OFFLINE'

export type TwinAlertVisualState = 'NORMAL' | 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'
export type TwinIncidentVisualState = 'SECONDARY' | 'AFFECTED' | 'PRIMARY'
export type TwinIncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type TwinReplayVisualState =
  'SECONDARY' | 'RUNNING' | 'STOPPED' | 'WARNING' | 'FAULT' | 'OFFLINE'

export type AssetVisualKind =
  | 'AIR_COMPRESSOR'
  | 'AUTOMATIC_DOOR'
  | 'ELECTRICAL_CABINET'
  | 'GENERIC'
  | 'HVAC'
  | 'INDUSTRIAL_ROBOT'
  | 'INJECTION_MACHINE'
  | 'STORAGE_TANK'

export type Vector3Tuple = [number, number, number]

export interface TwinTransform {
  position: Vector3Tuple
  rotation: Vector3Tuple
  scale: Vector3Tuple
}

export interface TwinAsset {
  aiHighlighted: boolean
  category: string
  alertVisualState: TwinAlertVisualState
  code: string
  complianceVisualState: TwinComplianceVisualState
  energyIntensity: number
  energyUnit: 'kW' | 'kWh'
  energyValue: number | null
  id: string
  incidentSeverity: TwinIncidentSeverity | null
  incidentVisualState: TwinIncidentVisualState
  liveVisualState: TwinLiveVisualState
  maintenanceVisualState: TwinMaintenanceVisualState
  model3dId: string | null
  name: string
  operationalStatus: TwinOperationalStatus
  replayVisualState: TwinReplayVisualState
  transform: TwinTransform
  typeCode: string
  typeName: string
  visualKind: AssetVisualKind
  zoneId: string
}

export interface TwinZoneLayout {
  center: Vector3Tuple
  color: string
  labelPosition: Vector3Tuple
  size: [number, number]
}

export interface TwinZone {
  code: string
  id: string
  layout: TwinZoneLayout
  name: string
}

export interface CameraView {
  key: string
  position: Vector3Tuple
  target: Vector3Tuple
}

export interface TwinRendererSnapshot {
  assetCount: number
  drawCalls: number
  fps: number
  geometries: number
  renderer: 'WebGL 1' | 'WebGL 2'
  textures: number
  triangles: number
}
