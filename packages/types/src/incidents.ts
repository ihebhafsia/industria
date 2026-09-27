export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number]

export const INCIDENT_STATUSES = ['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED'] as const
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number]

export const INCIDENT_ROOT_CAUSE_CATEGORIES = [
  'MECHANICAL',
  'ELECTRICAL',
  'PROCESS',
  'SOFTWARE_CONTROL',
  'SENSOR',
  'ENVIRONMENTAL',
  'HUMAN',
  'UNKNOWN',
  'OTHER',
] as const
export type IncidentRootCauseCategory = (typeof INCIDENT_ROOT_CAUSE_CATEGORIES)[number]

export const INCIDENT_EVENT_TYPES = [
  'INCIDENT_CREATED',
  'INCIDENT_ACKNOWLEDGED',
  'STATUS_CHANGED',
  'ASSET_ATTACHED',
  'ALERT_ATTACHED',
  'ALERT_TRIGGERED',
  'TECHNICIAN_ASSIGNED',
  'COMMENT_ADDED',
  'WORK_ORDER_CREATED',
  'MITIGATION_STARTED',
  'MITIGATION_COMPLETED',
  'ROOT_CAUSE_IDENTIFIED',
  'INCIDENT_RESOLVED',
  'ASSET_STATUS_CHANGED',
  'TELEMETRY_ANOMALY',
] as const
export type IncidentEventType = (typeof INCIDENT_EVENT_TYPES)[number]

export const INCIDENT_REALTIME_EVENTS = [
  'incident.created',
  'incident.updated',
  'incident.assigned',
  'incident.mitigated',
  'incident.resolved',
  'incident.event.created',
] as const
export type IncidentRealtimeEventType = (typeof INCIDENT_REALTIME_EVENTS)[number]

export interface IncidentRealtimePayload {
  incidentId: string
  reference: string
  severity: IncidentSeverity
  status: IncidentStatus
  primaryAssetId: string
  assignedToUserId: string | null
  updatedAt: string
  version: number
}

export interface IncidentRealtimeEnvelope {
  assetId: string
  correlationId: string
  eventId: string
  occurredAt: string
  organizationId: string
  payload: IncidentRealtimePayload
  schemaVersion: 1
  siteId: string
  type: IncidentRealtimeEventType
}

export type IncidentEventMetadata =
  | { kind: 'creation'; sourceAlertId?: string }
  | { fromStatus: IncidentStatus; kind: 'status-change'; toStatus: IncidentStatus }
  | { assetId: string; kind: 'asset' }
  | { alertId: string; kind: 'alert' }
  | { kind: 'assignment'; userId: string }
  | { kind: 'comment' }
  | { kind: 'work-order'; workOrderId: string }
  | { kind: 'mitigation' }
  | { category: IncidentRootCauseCategory; kind: 'root-cause' }
  | { kind: 'resolution' }
  | { assetId: string; fromStatus?: string; kind: 'asset-status'; toStatus: string }
  | {
      assetId: string
      kind: 'telemetry-anomaly'
      measurement: string
      unit: string
      value: number | string
    }
