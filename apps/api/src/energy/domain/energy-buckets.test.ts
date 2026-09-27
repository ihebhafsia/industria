import { describe, expect, it } from 'vitest'

import { energyBucketBounds, intervalToBucket } from './energy-buckets'

describe('energyBucketBounds', () => {
  it('maps public intervals to the four persisted rollup types', () => {
    expect((['15m', 'hour', 'day', 'month'] as const).map(intervalToBucket)).toEqual([
      'QUARTER_HOUR',
      'HOUR',
      'DAY',
      'MONTH',
    ])
  })
  it('uses the Site timezone for local day boundaries', () => {
    const tunis = energyBucketBounds(new Date('2026-08-22T14:00:00.000Z'), 'DAY', 'Africa/Tunis')
    expect(tunis.start.toISOString()).toBe('2026-08-21T23:00:00.000Z')
    expect(tunis.end.toISOString()).toBe('2026-08-22T23:00:00.000Z')
  })

  it('preserves 23-hour and 25-hour local days across daylight-saving transitions', () => {
    const spring = energyBucketBounds(
      new Date('2026-03-08T16:00:00.000Z'),
      'DAY',
      'America/New_York',
    )
    const autumn = energyBucketBounds(
      new Date('2026-11-01T16:00:00.000Z'),
      'DAY',
      'America/New_York',
    )
    expect((spring.end.getTime() - spring.start.getTime()) / 3_600_000).toBe(23)
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3_600_000).toBe(25)
  })
})
