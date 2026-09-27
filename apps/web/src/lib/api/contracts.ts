import type {
  AlertComparisonOperator,
  AlertConditionGroup,
  AlertLogicalOperator,
  AlertScopeType,
  AlertSeverity,
  AlertStatus,
  IncidentEventType,
  IncidentRootCauseCategory,
  IncidentSeverity,
  IncidentStatus,
  TelemetryMeasurement,
  TelemetryQuality,
  TelemetryUnit,
} from '@industria/types'

export type OperationalStatus =
  'RUNNING' | 'STOPPED' | 'WARNING' | 'FAULT' | 'MAINTENANCE' | 'OFFLINE'

export type AssetCriticality = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface ApiProblem {
  code: string
  correlationId?: string
  detail: string
  errors?: readonly { message?: string; path?: string }[]
  instance?: string
  status: number
  title: string
  type: string
}

export interface AuthUser {
  displayName: string
  email: string
  id: string
}

export interface AuthPayload {
  accessToken: string
  expiresIn: number
  tokenType: 'Bearer'
  user: AuthUser
}

export interface OrganizationSummary {
  createdAt: string
  id: string
  name: string
  slug: string
  updatedAt: string
}

export interface SiteSummary {
  code: string
  createdAt: string
  id: string
  locationName: string
  name: string
  organizationId: string
  timezone: string
  updatedAt: string
}

export interface ZoneSummary {
  code: string
  createdAt: string
  description: string | null
  id: string
  name: string
  organizationId: string
  siteId: string
  updatedAt: string
}

export interface MembershipSummary {
  allSites: boolean
  id: string
  organization: OrganizationSummary
  organizationId: string
  permissions: readonly string[]
  roles: readonly string[]
  siteScopes: readonly Pick<SiteSummary, 'code' | 'id' | 'name'>[]
  status: string
}

export interface CurrentUserPayload {
  memberships: readonly MembershipSummary[]
  sessionId: string
  user: AuthUser
}

export interface AssetTypeSummary {
  category: string
  code: string
  description?: string | null
  id: string
  name: string
  organizationId: string | null
}

export interface TwinAssetBindingSummary {
  id: string
  model3dId: string | null
  positionX: number
  positionY: number
  positionZ: number
  rotationX: number
  rotationY: number
  rotationZ: number
  scaleX: number
  scaleY: number
  scaleZ: number
  sceneVersion: number
  updatedAt: string
  version: number
}

export interface AssetSummary {
  archiveReason: string | null
  archivedAt: string | null
  assetType: AssetTypeSummary
  assetTypeId: string
  code: string
  commissionedAt: string | null
  createdAt: string
  criticality: AssetCriticality
  description: string | null
  id: string
  manufacturer: string | null
  model: string | null
  name: string
  operationalStatus: OperationalStatus
  organizationId: string
  serialNumber: string | null
  siteId: string
  twinBinding: TwinAssetBindingSummary | null
  updatedAt: string
  version: number
  zoneId: string
}

export interface TwinTransformInput {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface CreateAssetInput {
  assetTypeId: string
  code: string
  commissionedAt?: string | null
  criticality: AssetCriticality
  description?: string | null
  manufacturer?: string | null
  model?: string | null
  name: string
  operationalStatus: OperationalStatus
  serialNumber?: string | null
  twinBinding?: { model3dId?: string | null; transform: TwinTransformInput }
  zoneId: string
}

export interface UpdateAssetInput extends Partial<Omit<CreateAssetInput, 'twinBinding'>> {
  expectedVersion: number
}

export interface UpdateTwinTransformInput {
  expectedVersion: number
  transform: TwinTransformInput
  zoneId: string
}

export interface CursorPage<T> {
  data: T[]
  page: {
    hasMore: boolean
    limit: number
    nextCursor: string | null
  }
}

export type {
  AlertComparisonOperator,
  AlertConditionGroup,
  AlertLogicalOperator,
  AlertScopeType,
  AlertSeverity,
  AlertStatus,
  IncidentEventType,
  IncidentRootCauseCategory,
  IncidentSeverity,
  IncidentStatus,
}

export interface IncidentPerson {
  displayName: string
  email: string
  id: string
}

export interface IncidentAssetReference {
  code: string
  id: string
  name: string
  operationalStatus: OperationalStatus
  twinBinding: TwinAssetBindingSummary | null
  zone: Pick<ZoneSummary, 'code' | 'id' | 'name'>
  zoneId: string
}

export interface IncidentSummary {
  acknowledgedAt: string | null
  assignedTo: IncidentPerson | null
  assignedToUserId: string | null
  createdAt: string
  createdBy: IncidentPerson
  createdByUserId: string
  description: string | null
  detectedAt: string
  id: string
  mitigatedAt: string | null
  mitigationStartedAt: string | null
  organizationId: string
  primaryAsset: IncidentAssetReference
  primaryAssetId: string
  reference: string
  resolutionSummary: string | null
  resolvedAt: string | null
  rootCauseCategory: IncidentRootCauseCategory | null
  rootCauseSummary: string | null
  severity: IncidentSeverity
  site: Pick<SiteSummary, 'code' | 'id' | 'name' | 'timezone'>
  siteId: string
  startedAt: string
  status: IncidentStatus
  title: string
  updatedAt: string
  version: number
}

export interface IncidentEventSummary {
  actor: IncidentPerson | null
  actorUserId: string | null
  effectiveAt: string
  id: string
  message: string
  metadata: unknown
  recordedAt: string
  source: 'SYSTEM' | 'USER'
  type: IncidentEventType
}

export interface IncidentLinkedAlert {
  alert: Pick<
    AlertSummary,
    | 'assetId'
    | 'id'
    | 'message'
    | 'resolvedAt'
    | 'severity'
    | 'status'
    | 'title'
    | 'triggeredAt'
    | 'triggerMetric'
    | 'triggerUnit'
    | 'triggerValue'
  > & {
    events: readonly Pick<AlertEventSummary, 'id' | 'message' | 'occurredAt' | 'type' | 'value'>[]
    rule: { id: string; name: string }
  }
  attachedAt: string
  attachedBy: IncidentPerson
}

export interface IncidentDetail extends IncidentSummary {
  alerts: readonly IncidentLinkedAlert[]
  assets: readonly {
    asset: IncidentAssetReference
    attachedAt: string
    attachedBy: IncidentPerson
  }[]
  events: readonly IncidentEventSummary[]
  workOrders: readonly {
    linkedAt: string
    linkedBy: IncidentPerson
    workOrder: Pick<
      WorkOrderSummary,
      | 'assetId'
      | 'assignedMembershipId'
      | 'completedAt'
      | 'id'
      | 'number'
      | 'priority'
      | 'status'
      | 'title'
      | 'updatedAt'
      | 'version'
    >
  }[]
}

export interface IncidentHealth {
  criticalIncidents: number
  incidentsByAsset: readonly {
    code: string
    id: string
    incidentCount: number
    name: string
  }[]
  incidentsByRootCause: readonly {
    category: IncidentRootCauseCategory
    incidentCount: number
  }[]
  meanTimeToAcknowledgeSeconds: number | null
  meanTimeToResolveSeconds: number | null
  openIncidents: number
  sample: { acknowledged: number; resolved: number }
}

export interface IncidentAssignee {
  allSites: boolean
  id: string
  roles: readonly { role: string }[]
  user: IncidentPerson
}

export interface IncidentCorrelation {
  alertId: string
  possibleExistingIncident: {
    incident: IncidentSummary
    reasons: readonly string[]
    score: number
  } | null
  suggestion: {
    description: string
    detectedAt: string
    primaryAssetId: string
    severity: IncidentSeverity
    siteId: string
    title: string
  }
}

export interface CreateIncidentInput {
  alertIds: string[]
  assetIds: string[]
  assignedToUserId?: string | null
  description?: string | null
  detectedAt: string
  primaryAssetId: string
  severity: IncidentSeverity
  siteId: string
  startedAt?: string
  title: string
}

export interface IncidentReplayTelemetryPoint {
  at: string
  quality: string
  value: number | string
}

export interface IncidentReplaySeries {
  assetId: string
  downsampled: boolean
  measurement: string
  points: readonly IncidentReplayTelemetryPoint[]
  sensorId: string
  unit: string
}

export interface IncidentReplayState {
  activeAlerts: readonly {
    assetId: string
    id: string
    resolvedAt: string | null
    severity: AlertSeverity
    status?: AlertStatus
    title?: string
    triggeredAt: string
  }[]
  assetStates: Readonly<
    Record<
      string,
      {
        operationalStatus: string
        telemetry: Readonly<Record<string, IncidentReplayTelemetryPoint>>
      }
    >
  >
  incidentStatus: IncidentStatus
  timestamp: string
}

export interface IncidentReplayPayload {
  contractVersion: 1
  generatedAt: string
  incident: Pick<
    IncidentSummary,
    | 'id'
    | 'primaryAssetId'
    | 'reference'
    | 'resolvedAt'
    | 'severity'
    | 'startedAt'
    | 'status'
    | 'title'
  >
  initialState: IncidentReplayState
  markers: readonly {
    assetId: string
    at: string
    id: string
    label: string
    type: string
  }[]
  source: {
    alerts: IncidentReplayState['activeAlerts']
    assets: readonly Pick<IncidentAssetReference, 'id' | 'operationalStatus'>[]
    events: readonly {
      effectiveAt: string
      metadata: unknown
      type: IncidentEventType
    }[]
    series: readonly IncidentReplaySeries[]
  }
  window: {
    downsampled: boolean
    from: string
    maxPointsPerSeries: number
    postIncidentMinutes: number
    preIncidentMinutes: number
    to: string
  }
}

export interface AlertRuleSummary {
  archivedAt: string | null
  asset: Pick<AssetSummary, 'code' | 'id' | 'name'> | null
  assetId: string | null
  assetType: Pick<AssetTypeSummary, 'code' | 'id' | 'name'> | null
  assetTypeId: string | null
  autoResolve: boolean
  conditions: AlertConditionGroup
  cooldownSeconds: number
  createdAt: string
  createdBy: { displayName: string; id: string }
  createdByUserId: string
  description: string | null
  durationSeconds: number
  enabled: boolean
  id: string
  metric: TelemetryMeasurement
  metrics: readonly { metric: TelemetryMeasurement }[]
  name: string
  organizationId: string
  recoveryDurationSeconds: number
  scopeType: AlertScopeType
  severity: AlertSeverity
  siteId: string
  updatedAt: string
  version: number
  zone: Pick<ZoneSummary, 'code' | 'id' | 'name'> | null
  zoneId: string | null
}

export type AlertEventType =
  'TRIGGERED' | 'ACKNOWLEDGED' | 'RESOLVED' | 'RULE_CONDITION_CHANGED' | 'RECOVERY_STARTED'

export interface AlertEventSummary {
  actor: { displayName: string; id: string } | null
  actorUserId: string | null
  id: string
  message: string
  metadata: unknown
  occurredAt: string
  type: AlertEventType
  value: number | null
}

export interface AlertSummary {
  acknowledgedAt: string | null
  acknowledgedBy: { displayName: string; id: string } | null
  acknowledgedByUserId: string | null
  asset: Pick<AssetSummary, 'code' | 'id' | 'name' | 'zoneId'>
  assetId: string
  createdAt: string
  id: string
  message: string
  organizationId: string
  resolutionNote: string | null
  resolutionType: 'AUTO_RECOVERY' | 'MANUAL' | null
  resolvedAt: string | null
  resolvedBy: { displayName: string; id: string } | null
  resolvedByUserId: string | null
  rule: { conditions: AlertConditionGroup; durationSeconds: number; id: string; name: string }
  ruleId: string
  severity: AlertSeverity
  siteId: string
  status: AlertStatus
  thresholdSnapshot: AlertConditionGroup
  title: string
  triggerMetric: TelemetryMeasurement
  triggeredAt: string
  triggerUnit: TelemetryUnit
  triggerValue: number
  updatedAt: string
  version: number
}

export interface AlertDetail extends AlertSummary {
  events: readonly AlertEventSummary[]
  recentTelemetry: readonly {
    measurement: TelemetryMeasurement
    quality: TelemetryQuality
    sourceTimestamp: string
    unit: TelemetryUnit
    value: number | string
  }[]
}

export interface AlertHealth {
  activeCritical: number
  activeHigh: number
  alertsToday: number
  averageAcknowledgeSeconds: number | null
  topAlertingAssets: readonly {
    alertCount: number
    code: string
    id: string
    name: string
  }[]
  unacknowledged: number
}

export interface AlertTwinAssetSummary {
  assetId: string
  count: number
  severity: AlertSeverity
}

export interface AlertTwinSummary {
  data: readonly AlertTwinAssetSummary[]
  generatedAt: string
}

export interface CreateAlertRuleInput {
  assetId?: string | null
  assetTypeId?: string | null
  autoResolve: boolean
  conditions: AlertConditionGroup
  cooldownSeconds: number
  description?: string | null
  durationSeconds: number
  enabled: boolean
  name: string
  recoveryDurationSeconds: number
  scopeType: AlertScopeType
  severity: AlertSeverity
  siteId: string
  zoneId?: string | null
}

export type MaintenanceScheduleType = 'CALENDAR' | 'RUNTIME' | 'MANUAL'
export type MaintenancePlanStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
export type MaintenanceTiming = 'NOT_DUE' | 'DUE_SOON' | 'OVERDUE' | 'MANUAL'
export type MaintenanceCondition =
  'NOT_PLANNED' | 'UP_TO_DATE' | 'DUE_SOON' | 'OVERDUE' | 'IN_MAINTENANCE'
export type WorkOrderStatus =
  'OPEN' | 'PLANNED' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED'
export type WorkOrderPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface MaintenanceAssetReference {
  code: string
  id: string
  name: string
  zoneId: string
}

export interface ChecklistItem {
  completed: boolean
  completedAt: string | null
  id: string
  label: string
  required: boolean
}

export interface MaintenancePlanSummary {
  asset: MaintenanceAssetReference | null
  assetId: string
  calendarIntervalUnit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null
  calendarIntervalValue: number | null
  checklist: ChecklistItem[]
  createdAt: string
  currentRuntimeHours: number | null
  defaultAssigneeMembershipId: string | null
  defaultPriority: WorkOrderPriority
  description: string | null
  id: string
  leadTimeDays: number
  name: string
  nextDueAt: string | null
  nextDueRuntimeHours: number | null
  organizationId: string
  runtimeAtLastCompletion: number | null
  runtimeIntervalHours: number | null
  runtimeLeadHours: number | null
  scheduleTimezone: string
  scheduleType: MaintenanceScheduleType
  siteId: string
  status: MaintenancePlanStatus
  timing: MaintenanceTiming
  updatedAt: string
  version: number
}

export interface WorkOrderSummary {
  asset: MaintenanceAssetReference | null
  assetId: string
  assignedMembershipId: string | null
  checklist: ChecklistItem[]
  completedAt: string | null
  completedByMembershipId: string | null
  completionSummary: string | null
  createdAt: string
  createdByMembershipId: string | null
  description: string | null
  dueAt: string | null
  dueRuntimeHours: number | null
  id: string
  maintenancePlan: {
    currentRuntimeHours: number | null
    id: string
    name: string
    runtimeLeadHours: number | null
    scheduleType: MaintenanceScheduleType
  } | null
  maintenancePlanId: string | null
  number: string
  organizationId: string
  priority: WorkOrderPriority
  scheduledAt: string | null
  siteId: string
  source: 'PLAN' | 'MANUAL'
  status: WorkOrderStatus
  timing: MaintenanceTiming
  title: string
  updatedAt: string
  version: number
}

export interface MaintenanceDashboard {
  generatedAt: string
  metrics: {
    completedThisMonth: number
    dueSoon: number
    openCriticalWorkOrders: number
    overdueWorkOrders: number
  }
  overdue: WorkOrderSummary[]
  plansDueSoon: MaintenancePlanSummary[]
  upcoming: WorkOrderSummary[]
}

export interface MaintenanceTwinAssetSummary {
  activeWorkOrderCount: number
  assetId: string
  condition: MaintenanceCondition
  hasOpenCriticalWorkOrder: boolean
  nextDueAt: string | null
  nextDueRuntimeHours: number | null
  reason: string
}

export interface MaintenanceTwinSummary {
  data: MaintenanceTwinAssetSummary[]
  generatedAt: string
}

export interface MaintenanceEventSummary {
  actorMembershipId: string | null
  assetId: string
  fromStatus: WorkOrderStatus | null
  id: string
  metadata: unknown
  note: string | null
  occurredAt: string
  organizationId: string
  siteId: string
  toStatus: WorkOrderStatus | null
  type:
    | 'CREATED'
    | 'GENERATED'
    | 'ASSIGNED'
    | 'STATUS_CHANGED'
    | 'CHECKLIST_UPDATED'
    | 'NOTE_ADDED'
    | 'COMPLETED'
    | 'CANCELLED'
  workOrder: { number: string; title: string }
  workOrderId: string
}

export interface MaintenanceAssignee {
  allSites: boolean
  id: string
  roles: readonly { role: string }[]
  user: { displayName: string; email: string; id: string }
}

export interface CreateMaintenancePlanInput {
  assetId: string
  calendarIntervalUnit?: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'
  calendarIntervalValue?: number
  checklist: readonly { label: string; required: boolean }[]
  currentRuntimeHours?: number
  defaultAssigneeMembershipId?: string | null
  defaultPriority: WorkOrderPriority
  description?: string | null
  leadTimeDays?: number
  name: string
  runtimeIntervalHours?: number
  runtimeLeadHours?: number
  scheduleType: MaintenanceScheduleType
  startsAt?: string
}

export interface CreateManualWorkOrderInput {
  assetId: string
  assignedMembershipId?: string | null
  checklist: readonly { label: string; required: boolean }[]
  description?: string | null
  dueAt?: string | null
  priority: WorkOrderPriority
  scheduledAt?: string | null
  title: string
}

export type InspectionTypeCategory =
  'PERIODIC_CONTROL' | 'VERIFICATION' | 'REQUALIFICATION' | 'INTERNAL_INSPECTION'
export type InspectionFrequencyUnit = 'DAY' | 'MONTH' | 'YEAR'
export type InspectionRecurrenceBasis = 'COMPLETION_DATE' | 'PREVIOUS_DUE_DATE'
export type InspectionStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'
export type InspectionResult =
  'COMPLIANT' | 'COMPLIANT_WITH_OBSERVATION' | 'NON_COMPLIANT' | 'TO_SCHEDULE' | 'OUT_OF_SERVICE'
export type InspectionDeadlineCategory = 'SAFE' | 'WARNING' | 'DUE_SOON' | 'OVERDUE'
export type ComplianceCondition =
  | 'NOT_APPLICABLE'
  | 'COMPLIANT'
  | 'COMPLIANT_WITH_OBSERVATION'
  | 'NON_COMPLIANT'
  | 'TO_SCHEDULE'
  | 'OUT_OF_SERVICE'
export type ComplianceDocumentType =
  'CERTIFICATE' | 'INSPECTION_REPORT' | 'PERMIT' | 'CALIBRATION_RECORD' | 'DECLARATION' | 'OTHER'

export interface InspectionChecklistItem {
  completed: boolean
  id: string
  label: string
  note: string | null
  required: boolean
}

export interface InspectionTypeSummary {
  category: InspectionTypeCategory
  checklist: InspectionChecklistItem[]
  code: string
  createdAt: string
  description: string | null
  dueSoonDays: number
  evidenceRequired: boolean
  frequencyUnit: InspectionFrequencyUnit
  frequencyValue: number
  id: string
  name: string
  organizationId: string
  recurrenceBasis: InspectionRecurrenceBasis
  regulatoryBasis: string | null
  status: 'ACTIVE' | 'ARCHIVED'
  updatedAt: string
  version: number
  warningDays: number
}

export interface ComplianceDocumentSummary {
  createdAt: string
  documentType: ComplianceDocumentType
  documentVersion: {
    externalUrl: string | null
    id: string
    mediaType: string | null
    originalFilename: string | null
    source: 'UPLOAD' | 'EXTERNAL_REFERENCE'
    status: 'PENDING' | 'AVAILABLE' | 'FAILED'
  }
  effectiveAt: string | null
  expiresAt: string | null
  id: string
  inspectionId: string
  issuedAt: string | null
  issuer: string | null
  referenceNumber: string | null
  updatedAt: string
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUPERSEDED'
  version: number
}

export interface InspectionSummary {
  asset: MaintenanceAssetReference | null
  assetId: string
  cancellationReason: string | null
  checklist: InspectionChecklistItem[]
  completedAt: string | null
  complianceDocuments: ComplianceDocumentSummary[]
  createdAt: string
  daysRemaining: number | null
  deadlineCategory: InspectionDeadlineCategory | null
  dueAt: string
  id: string
  inspectionType: InspectionTypeSummary
  inspectionTypeId: string
  inspectionTypeVersion: number
  inspectorMembershipId: string | null
  observations: string | null
  organizationId: string
  result: InspectionResult | null
  scheduledAt: string | null
  siteId: string
  status: InspectionStatus
  updatedAt: string
  version: number
}

export interface InspectionDashboard {
  generatedAt: string
  metrics: {
    dueSoon: number
    nonCompliantResults: number
    overdue: number
    scheduled: number
  }
  overdue: InspectionSummary[]
  upcoming: InspectionSummary[]
}

export interface ComplianceTwinAssetSummary {
  assetId: string
  condition: ComplianceCondition
  daysRemaining: number | null
  deadlineCategory: InspectionDeadlineCategory | null
  documentCount: number
  expiredDocumentCount: number
  lastInspectionAt: string | null
  latestResult: InspectionResult | null
  nextInspectionAt: string | null
  reason: string
}

export interface ComplianceTwinSummary {
  data: ComplianceTwinAssetSummary[]
  generatedAt: string
}

export interface CreateInspectionTypeInput {
  category: InspectionTypeCategory
  checklist: readonly { label: string; required: boolean }[]
  code: string
  description?: string | null
  dueSoonDays: number
  evidenceRequired: boolean
  frequencyUnit: InspectionFrequencyUnit
  frequencyValue: number
  name: string
  recurrenceBasis: InspectionRecurrenceBasis
  regulatoryBasis?: string | null
  warningDays: number
}

export interface ScheduleInspectionInput {
  assetId: string
  dueAt: string
  inspectionTypeId: string
  scheduledAt?: string | null
}
