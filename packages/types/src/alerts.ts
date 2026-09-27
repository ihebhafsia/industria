import type { TelemetryMeasurement, TelemetryUnit } from './telemetry'

export const ALERT_SEVERITIES = ['INFO', 'WARNING', 'HIGH', 'CRITICAL'] as const
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number]

export const ALERT_STATUSES = ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'] as const
export type AlertStatus = (typeof ALERT_STATUSES)[number]

export const ALERT_SCOPE_TYPES = ['SITE', 'ZONE', 'ASSET_TYPE', 'ASSET'] as const
export type AlertScopeType = (typeof ALERT_SCOPE_TYPES)[number]

export const ALERT_COMPARISON_OPERATORS = ['GT', 'GTE', 'LT', 'LTE', 'EQ', 'NEQ'] as const
export type AlertComparisonOperator = (typeof ALERT_COMPARISON_OPERATORS)[number]

export const ALERT_LOGICAL_OPERATORS = ['AND', 'OR'] as const
export type AlertLogicalOperator = (typeof ALERT_LOGICAL_OPERATORS)[number]

export interface AlertCondition {
  metric: TelemetryMeasurement
  operator: AlertComparisonOperator
  unit: TelemetryUnit
  value: number
}

export interface AlertConditionGroup {
  conditions: readonly (AlertCondition | AlertConditionGroup)[]
  logic: AlertLogicalOperator
}

export const ALERT_REALTIME_EVENTS = [
  'alert.created',
  'alert.updated',
  'alert.acknowledged',
  'alert.resolved',
] as const

export type AlertRealtimeEventType = (typeof ALERT_REALTIME_EVENTS)[number]

export interface AlertRealtimePayload {
  alertId: string
  assetId: string
  ruleId: string
  severity: AlertSeverity
  status: AlertStatus
  title: string
  triggeredAt: string
  updatedAt: string
  version: number
}

export interface AlertRealtimeEnvelope {
  assetId: string
  correlationId: string
  eventId: string
  occurredAt: string
  organizationId: string
  payload: AlertRealtimePayload
  schemaVersion: 1
  siteId: string
  type: AlertRealtimeEventType
}
