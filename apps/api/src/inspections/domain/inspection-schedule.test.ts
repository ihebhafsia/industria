import { describe, expect, it } from 'vitest'

import {
  calculateNextInspectionDue,
  deriveInspectionDeadline,
  inspectionDaysRemaining,
} from './inspection-schedule'

describe('inspection schedule', () => {
  it.each([
    [1, 'MONTH', '2026-02-28T10:00:00.000Z'],
    [3, 'MONTH', '2026-04-30T10:00:00.000Z'],
    [6, 'MONTH', '2026-07-31T10:00:00.000Z'],
    [1, 'YEAR', '2027-01-31T10:00:00.000Z'],
  ] as const)('adds %s %s with month-end clamping', (frequencyValue, frequencyUnit, expected) => {
    expect(
      calculateNextInspectionDue({
        basis: new Date('2026-01-31T10:00:00.000Z'),
        frequencyUnit,
        frequencyValue,
        timeZone: 'UTC',
      }).toISOString(),
    ).toBe(expected)
  })

  it('supports custom day frequencies across DST by local calendar date', () => {
    const due = calculateNextInspectionDue({
      basis: new Date('2026-03-28T09:00:00.000Z'),
      frequencyUnit: 'DAY',
      frequencyValue: 2,
      timeZone: 'Europe/Paris',
    })
    expect(inspectionDaysRemaining(due, new Date('2026-03-28T09:00:00.000Z'), 'Europe/Paris')).toBe(
      2,
    )
  })

  it.each([
    [-1, 'OVERDUE'],
    [10, 'DUE_SOON'],
    [40, 'WARNING'],
    [90, 'SAFE'],
  ] as const)('derives %s days as %s', (days, expected) => {
    const now = new Date('2026-08-14T12:00:00.000Z')
    expect(
      deriveInspectionDeadline({
        dueAt: new Date(now.getTime() + days * 86_400_000),
        dueSoonDays: 30,
        now,
        timeZone: 'UTC',
        warningDays: 60,
      }),
    ).toMatchObject({ category: expected, daysRemaining: days })
  })
})
