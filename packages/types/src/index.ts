export type DependencyHealthStatus = 'up' | 'down'
export type HealthStatus = 'ok' | 'degraded'
export type ServiceName = 'api' | 'simulator' | 'web'

export interface DependencyHealth {
  latencyMs: number
  status: DependencyHealthStatus
}

export interface ServiceHealth {
  dependencies?: Readonly<Record<string, DependencyHealth>>
  service: ServiceName
  status: HealthStatus
  timestamp: string
  version: string
}

export {
  AI_DATA_STATUSES,
  AI_OPEN_PAGES,
  AI_REFERENCE_TYPES,
  AI_TOOL_EXECUTION_STATUSES,
  AI_TWIN_MODES,
  AI_UI_ACTION_TYPES,
  type AiConversationMessage,
  type AiConversationSummary,
  type AiCopilotResponse,
  type AiDataStatus,
  type AiInterfaceContext,
  type AiOpenPage,
  type AiProviderStatus,
  type AiReference,
  type AiReferenceType,
  type AiResponseMetadata,
  type AiSendMessageResult,
  type AiToolExecution,
  type AiToolExecutionStatus,
  type AiTwinMode,
  type AiUiAction,
} from './ai'

export {
  ALERT_COMPARISON_OPERATORS,
  ALERT_LOGICAL_OPERATORS,
  ALERT_REALTIME_EVENTS,
  ALERT_SCOPE_TYPES,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  type AlertComparisonOperator,
  type AlertCondition,
  type AlertConditionGroup,
  type AlertLogicalOperator,
  type AlertRealtimeEnvelope,
  type AlertRealtimeEventType,
  type AlertRealtimePayload,
  type AlertScopeType,
  type AlertSeverity,
  type AlertStatus,
} from './alerts'

export {
  INCIDENT_EVENT_TYPES,
  INCIDENT_REALTIME_EVENTS,
  INCIDENT_ROOT_CAUSE_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  type IncidentEventMetadata,
  type IncidentEventType,
  type IncidentRealtimeEnvelope,
  type IncidentRealtimeEventType,
  type IncidentRealtimePayload,
  type IncidentRootCauseCategory,
  type IncidentSeverity,
  type IncidentStatus,
} from './incidents'

export {
  ENERGY_DATA_QUALITY_STATES,
  ENERGY_INTERVALS,
  ENERGY_TWIN_METRICS,
  type EnergyBaselineComparison,
  type EnergyCurrentAssetDemand,
  type EnergyCurrentDemand,
  type EnergyCurrentZoneDemand,
  type EnergyDataQuality,
  type EnergyDataQualityState,
  type EnergyDimensionSummary,
  type EnergyInterval,
  type EnergyPeakPeriod,
  type EnergySummary,
  type EnergyTimelinePoint,
  type EnergyTwinAssetSummary,
  type EnergyTwinMetric,
  type EnergyTwinSummary,
} from './energy'

export {
  ASSET_TELEMETRY_HEALTH_STATES,
  MACHINE_STATES,
  SENSOR_HEALTH_STATES,
  SENSOR_TYPES,
  SIMULATOR_SCENARIOS,
  TELEMETRY_MEASUREMENTS,
  TELEMETRY_QUALITIES,
  TELEMETRY_REALTIME_EVENTS,
  TELEMETRY_UNITS,
  type AssetTelemetryHealth,
  type AssetTelemetrySnapshot,
  type MachineState,
  type SensorHealth,
  type SensorLatestReading,
  type SensorType,
  type SimulatorScenario,
  type SimulatorTelemetrySource,
  type TelemetryMeasurement,
  type TelemetryPayload,
  type TelemetryQuality,
  type TelemetryRealtimeEnvelope,
  type TelemetryRealtimeEventType,
  type TelemetrySubscriptionAcknowledgement,
  type TelemetrySubscriptionRequest,
  type TelemetryTopicIdentity,
  type TelemetryUnit,
} from './telemetry'
