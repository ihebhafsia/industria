import { describe, expect, it } from 'vitest'

import { reconstructIncidentReplay, replayVisualState } from './replay-state'

import type { IncidentReplayPayload } from '@/lib/api/contracts'

const source: IncidentReplayPayload['source'] = {
  alerts: [
    {
      assetId: 'asset-1',
      id: 'alert-1',
      resolvedAt: '2026-01-01T00:03:00.000Z',
      severity: 'CRITICAL',
      triggeredAt: '2026-01-01T00:01:00.000Z',
    },
  ],
  assets: [{ id: 'asset-1', operationalStatus: 'RUNNING' }],
  events: [
    {
      effectiveAt: '2026-01-01T00:02:00.000Z',
      metadata: { toStatus: 'INVESTIGATING' },
      type: 'STATUS_CHANGED',
    },
  ],
  series: [
    {
      assetId: 'asset-1',
      downsampled: false,
      measurement: 'machine_state',
      points: [
        { at: '2025-12-31T23:59:00.000Z', quality: 'GOOD', value: 'running' },
        { at: '2026-01-01T00:01:30.000Z', quality: 'GOOD', value: 'fault' },
      ],
      sensorId: 'sensor-1',
      unit: 'state',
    },
  ],
}

describe('incident replay reconstruction', () => {
  it('reconstructs state from immutable telemetry and events at the selected timestamp', () => {
    const before = reconstructIncidentReplay(source, '2026-01-01T00:00:30.000Z')
    const during = reconstructIncidentReplay(source, '2026-01-01T00:02:30.000Z')
    expect(before.assetStates['asset-1']?.operationalStatus).toBe('RUNNING')
    expect(before.activeAlerts).toHaveLength(0)
    expect(during.assetStates['asset-1']?.operationalStatus).toBe('FAULT')
    expect(during.incidentStatus).toBe('INVESTIGATING')
    expect(replayVisualState('asset-1', during)).toBe('FAULT')
    expect(source.series[0]?.points).toHaveLength(2)
  })
})
