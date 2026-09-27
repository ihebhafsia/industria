import { describe, expect, it } from 'vitest'

import { integratePower } from './energy-integration'

const start = new Date('2026-08-22T08:00:00.000Z')
const end = new Date('2026-08-22T09:00:00.000Z')

describe('integratePower', () => {
  it('integrates irregular intervals with the trapezoidal rule', () => {
    const result = integratePower(
      [
        { at: start, powerKw: 10, quality: 'GOOD' },
        { at: new Date('2026-08-22T08:20:00.000Z'), powerKw: 20, quality: 'GOOD' },
        { at: end, powerKw: 20, quality: 'GOOD' },
      ],
      start,
      end,
      3_600,
    )

    expect(result.energyKwh).toBeCloseTo(18.333_333, 5)
    expect(result.avgPowerKw).toBeCloseTo(18.333_333, 5)
    expect(result.coverageRatio).toBe(1)
  })

  it('deduplicates timestamps, excludes BAD spans, and reports uncertain evidence', () => {
    const result = integratePower(
      [
        { at: start, powerKw: 50, quality: 'BAD' },
        { at: start, powerKw: 12, quality: 'GOOD' },
        { at: new Date('2026-08-22T08:05:00.000Z'), powerKw: 14, quality: 'UNCERTAIN' },
        { at: new Date('2026-08-22T08:10:00.000Z'), powerKw: 100, quality: 'BAD' },
        { at: new Date('2026-08-22T08:15:00.000Z'), powerKw: 16, quality: 'GOOD' },
      ],
      start,
      new Date('2026-08-22T08:15:00.000Z'),
    )

    expect(result.sampleCount).toBe(3)
    expect(result.uncertainSampleCount).toBe(1)
    expect(result.badSampleCount).toBe(1)
    expect(result.energyKwh).toBeCloseTo(1.083_333, 5)
    expect(result.status).toBe('INSUFFICIENT')
  })

  it('does not bridge long gaps or invent energy after an offline sensor', () => {
    const result = integratePower(
      [
        { at: start, powerKw: 12, quality: 'GOOD' },
        { at: new Date('2026-08-22T08:02:00.000Z'), powerKw: 14, quality: 'GOOD' },
        { at: new Date('2026-08-22T08:40:00.000Z'), powerKw: 16, quality: 'GOOD' },
      ],
      start,
      end,
    )

    expect(result.energyKwh).toBeCloseTo(0.433_333, 5)
    expect(result.gapCount).toBe(1)
    expect(result.coverageRatio).toBeCloseTo(2 / 60, 5)
    expect(result.status).toBe('INSUFFICIENT')
  })
})
