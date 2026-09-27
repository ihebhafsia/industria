import { describe, expect, it } from 'vitest'

import { downsampleReplayPoints, reconstructReplayState } from './incident-replay'

describe('incident replay', () => {
  it('keeps bounded first and final telemetry evidence', () => {
    const points = Array.from({ length: 100 }, (_, index) => ({
      at: new Date(index * 1_000).toISOString(),
      value: index,
    }))
    const sampled = downsampleReplayPoints(points, 10)
    expect(sampled).toHaveLength(10)
    expect(sampled[0]?.value).toBe(0)
    expect(sampled.at(-1)?.value).toBe(99)
  })

  it('reconstructs historical state without mutating its source', () => {
    const source = {
      alerts: [
        {
          assetId: 'asset-1',
          id: 'alert-1',
          resolvedAt: '2026-08-22T10:08:00.000Z',
          severity: 'CRITICAL',
          triggeredAt: '2026-08-22T10:02:00.000Z',
        },
      ],
      assets: [{ id: 'asset-1', operationalStatus: 'RUNNING' }],
      events: [
        {
          effectiveAt: '2026-08-22T10:03:00.000Z',
          metadata: { kind: 'status-change', toStatus: 'INVESTIGATING' },
          type: 'STATUS_CHANGED',
        },
      ],
      series: [
        {
          assetId: 'asset-1',
          measurement: 'machine_state',
          sensorId: 'sensor-1',
          unit: 'state',
          points: [
            { at: '2026-08-22T10:00:00.000Z', quality: 'GOOD', value: 'running' },
            { at: '2026-08-22T10:04:00.000Z', quality: 'GOOD', value: 'fault' },
          ],
        },
      ],
    } as const
    const snapshot = JSON.stringify(source)
    const state = reconstructReplayState(source, '2026-08-22T10:05:00.000Z')
    expect(state.assetStates['asset-1']?.operationalStatus).toBe('FAULT')
    expect(state.incidentStatus).toBe('INVESTIGATING')
    expect(state.activeAlerts).toHaveLength(1)
    expect(JSON.stringify(source)).toBe(snapshot)
  })
})
