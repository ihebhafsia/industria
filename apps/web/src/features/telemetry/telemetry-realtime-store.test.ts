import { describe, expect, it, vi } from 'vitest'

import { TelemetryRealtimeStore } from './telemetry-realtime-store'

import type { AssetTelemetrySnapshot, TelemetryRealtimeEnvelope } from '@industria/types'

const base: AssetTelemetrySnapshot = {
  assetId: '50000000-0000-4000-8000-000000000004',
  calculatedAt: null,
  derivedOperationalStatus: null,
  organizationId: '10000000-0000-4000-8000-000000000001',
  readings: [],
  reason: 'No values.',
  siteId: '20000000-0000-4000-8000-000000000001',
  telemetryHealth: 'NO_DATA',
  version: 0,
}

function envelope(
  type: TelemetryRealtimeEnvelope['type'],
  payload: unknown,
): TelemetryRealtimeEnvelope {
  return {
    assetId: base.assetId,
    correlationId: 'a0000000-0000-4000-8000-000000000001',
    eventId: 'a0000000-0000-4000-8000-000000000002',
    occurredAt: '2026-08-20T10:00:00.000Z',
    organizationId: base.organizationId,
    payload,
    schemaVersion: 1,
    siteId: base.siteId,
    type,
  }
}

describe('bounded realtime telemetry store', () => {
  it('updates only selected-Asset listeners for raw readings', () => {
    const store = new TelemetryRealtimeStore()
    store.replaceSite([base])
    const assetListener = vi.fn()
    const siteListener = vi.fn()
    store.subscribeAsset(base.assetId, assetListener)
    store.subscribeSite(siteListener)

    store.apply(
      envelope('asset.telemetry.updated', {
        assetId: base.assetId,
        canonicalUnit: 'Cel',
        health: 'HEALTHY',
        measurement: 'temperature',
        quality: 'GOOD',
        receivedAt: '2026-08-20T10:00:00.100Z',
        sensorCode: 'C01_TEMPERATURE',
        sensorId: '90000000-0000-4000-8000-000000000011',
        sensorName: 'Discharge temperature',
        sourceTimestamp: '2026-08-20T10:00:00.000Z',
        value: 81.4,
      }),
    )

    expect(store.getAsset(base.assetId)?.readings[0]?.value).toBe(81.4)
    expect(assetListener).toHaveBeenCalledOnce()
    expect(siteListener).not.toHaveBeenCalled()
  })

  it('updates the Site projection for derived state changes', () => {
    const store = new TelemetryRealtimeStore()
    store.replaceSite([base])
    store.apply(
      envelope('asset.operational-status.updated', {
        calculatedAt: '2026-08-20T10:02:00.000Z',
        derivedOperationalStatus: 'WARNING',
        reason: 'Temperature warning threshold crossed.',
        telemetryHealth: 'HEALTHY',
        version: 2,
      }),
    )

    expect(store.getSite()[0]?.derivedOperationalStatus).toBe('WARNING')
  })

  it('notifies an Asset subscriber when a resync removes its snapshot', () => {
    const store = new TelemetryRealtimeStore()
    const assetListener = vi.fn()
    store.replaceSite([base])
    store.subscribeAsset(base.assetId, assetListener)

    store.replaceSite([])

    expect(store.getAsset(base.assetId)).toBeNull()
    expect(assetListener).toHaveBeenCalledOnce()
  })
})
