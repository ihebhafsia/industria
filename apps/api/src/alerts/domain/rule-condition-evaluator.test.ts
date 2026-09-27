import { describe, expect, it } from 'vitest'

import { collectConditionMetrics, evaluateConditionGroup } from './rule-condition-evaluator'

import type { AlertConditionGroup, TelemetryMeasurement } from '@industria/types'

const readings = new Map<
  TelemetryMeasurement,
  { quality: string; unit: string; value: number | string | null }
>([
  ['temperature', { quality: 'GOOD', unit: 'Cel', value: 91 }],
  ['vibration', { quality: 'GOOD', unit: 'mm/s', value: 8.2 }],
])

describe('industrial alert condition evaluation', () => {
  it('evaluates flat AND and OR groups deterministically', () => {
    const base = [
      { metric: 'temperature', operator: 'GT', unit: 'Cel', value: 85 },
      { metric: 'vibration', operator: 'GTE', unit: 'mm/s', value: 8 },
    ] as const

    expect(evaluateConditionGroup({ conditions: base, logic: 'AND' }, readings)).toBe(true)
    expect(
      evaluateConditionGroup(
        {
          conditions: [base[0], { ...base[1], operator: 'LT', value: 2 }],
          logic: 'AND',
        },
        readings,
      ),
    ).toBe(false)
    expect(
      evaluateConditionGroup(
        {
          conditions: [base[0], { ...base[1], operator: 'LT', value: 2 }],
          logic: 'OR',
        },
        readings,
      ),
    ).toBe(true)
  })

  it('supports nested groups and returns a unique metric lookup set', () => {
    const conditions: AlertConditionGroup = {
      conditions: [
        { metric: 'temperature', operator: 'GT', unit: 'Cel', value: 85 },
        {
          conditions: [
            { metric: 'vibration', operator: 'GT', unit: 'mm/s', value: 7 },
            { metric: 'temperature', operator: 'LT', unit: 'Cel', value: 100 },
          ],
          logic: 'AND',
        },
      ],
      logic: 'AND',
    }

    expect(evaluateConditionGroup(conditions, readings)).toBe(true)
    expect(collectConditionMetrics(conditions).sort()).toEqual(['temperature', 'vibration'])
  })

  it('fails closed for missing, BAD-quality, non-numeric, or unit-mismatched readings', () => {
    const condition: AlertConditionGroup = {
      conditions: [{ metric: 'temperature', operator: 'GT', unit: 'Cel', value: 85 }],
      logic: 'AND',
    }

    expect(evaluateConditionGroup(condition, new Map())).toBe(false)
    expect(
      evaluateConditionGroup(
        condition,
        new Map([['temperature', { quality: 'BAD', unit: 'Cel', value: 99 }]]),
      ),
    ).toBe(false)
    expect(
      evaluateConditionGroup(
        condition,
        new Map([['temperature', { quality: 'GOOD', unit: 'Cel', value: 'HOT' }]]),
      ),
    ).toBe(false)
    expect(
      evaluateConditionGroup(
        condition,
        new Map([['temperature', { quality: 'GOOD', unit: 'K', value: 364 }]]),
      ),
    ).toBe(false)
  })
})
