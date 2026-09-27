import { describe, expect, it } from 'vitest'

import {
  calculateNextCalendarDue,
  calculateNextRuntimeDue,
  classifyCalendarTiming,
  classifyRuntimeTiming,
} from './maintenance-schedule'

describe('maintenance schedule calculations', () => {
  it('calculates a six-month calendar interval in the Site timezone', () => {
    const next = calculateNextCalendarDue({
      basis: new Date('2026-02-13T08:30:00.000Z'),
      intervalUnit: 'MONTH',
      intervalValue: 6,
      timeZone: 'Africa/Tunis',
    })

    expect(next.toISOString()).toBe('2026-08-13T08:30:00.000Z')
  })

  it('clamps month-end recurrence instead of overflowing into the following month', () => {
    const next = calculateNextCalendarDue({
      basis: new Date('2025-01-31T10:00:00.000Z'),
      intervalUnit: 'MONTH',
      intervalValue: 1,
      timeZone: 'UTC',
    })

    expect(next.toISOString()).toBe('2025-02-28T10:00:00.000Z')
  })

  it('classifies calendar lead windows and overdue dates deterministically', () => {
    const now = new Date('2026-08-13T12:00:00.000Z')

    expect(classifyCalendarTiming(new Date('2026-08-20T12:00:00.000Z'), 14, now)).toBe('DUE_SOON')
    expect(classifyCalendarTiming(new Date('2026-08-13T12:00:00.000Z'), 14, now)).toBe('OVERDUE')
    expect(classifyCalendarTiming(new Date('2026-10-13T12:00:00.000Z'), 14, now)).toBe('NOT_DUE')
  })

  it('calculates and evaluates a 2,000-runtime-hour trigger', () => {
    expect(calculateNextRuntimeDue(125.5, 2_000)).toBe(2_125.5)
    expect(classifyRuntimeTiming(1_850, 2_000, 200)).toBe('DUE_SOON')
    expect(classifyRuntimeTiming(2_000, 2_000, 200)).toBe('OVERDUE')
    expect(classifyRuntimeTiming(1_500, 2_000, 200)).toBe('NOT_DUE')
  })
})
