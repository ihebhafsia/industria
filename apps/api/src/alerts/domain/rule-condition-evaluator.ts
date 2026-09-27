import { expectedUnitForMeasurement } from '@industria/validation'

import type {
  AlertComparisonOperator,
  AlertCondition,
  AlertConditionGroup,
  TelemetryMeasurement,
} from '@industria/types'

export interface RuleMetricValue {
  quality: string
  unit: string
  value: number | string | null
}

export function compareNumeric(
  actual: number,
  operator: AlertComparisonOperator,
  expected: number,
): boolean {
  switch (operator) {
    case 'GT':
      return actual > expected
    case 'GTE':
      return actual >= expected
    case 'LT':
      return actual < expected
    case 'LTE':
      return actual <= expected
    case 'EQ':
      return actual === expected
    case 'NEQ':
      return actual !== expected
  }
}

export function evaluateConditionGroup(
  group: AlertConditionGroup,
  readings: ReadonlyMap<TelemetryMeasurement, RuleMetricValue>,
): boolean {
  const results = group.conditions.map((condition) =>
    'metric' in condition
      ? evaluateCondition(condition, readings.get(condition.metric))
      : evaluateConditionGroup(condition, readings),
  )
  return group.logic === 'AND' ? results.every(Boolean) : results.some(Boolean)
}

export function collectConditionMetrics(group: AlertConditionGroup): TelemetryMeasurement[] {
  return [
    ...new Set(
      group.conditions.flatMap((condition) =>
        'metric' in condition ? [condition.metric] : collectConditionMetrics(condition),
      ),
    ),
  ]
}

export function firstCondition(group: AlertConditionGroup): AlertCondition {
  const first = group.conditions[0]
  if (!first) throw new Error('Alert rule has no conditions.')
  return 'metric' in first ? first : firstCondition(first)
}

function evaluateCondition(
  condition: AlertCondition,
  reading: RuleMetricValue | undefined,
): boolean {
  if (
    reading === undefined ||
    reading.quality !== 'GOOD' ||
    typeof reading.value !== 'number' ||
    reading.unit !== condition.unit ||
    condition.unit !== expectedUnitForMeasurement(condition.metric)
  ) {
    return false
  }
  return compareNumeric(reading.value, condition.operator, condition.value)
}
