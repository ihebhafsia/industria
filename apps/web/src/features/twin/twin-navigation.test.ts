import { describe, expect, it } from 'vitest'

import { createTwinHref, resolveImplementedTwinMode } from './twin-navigation'

describe('Digital Twin URL state', () => {
  it('creates a shareable canonical Asset selection deep link', () => {
    expect(createTwinHref('50000000-0000-4000-8000-000000000001')).toBe(
      '/twin?mode=NORMAL&asset=50000000-0000-4000-8000-000000000001',
    )
  })

  it('accepts implemented modes and keeps malformed requests in NORMAL', () => {
    expect(resolveImplementedTwinMode('ENERGY')).toBe('ENERGY')
    expect(resolveImplementedTwinMode('UNKNOWN')).toBe('NORMAL')
    expect(resolveImplementedTwinMode('NORMAL')).toBe('NORMAL')
    expect(resolveImplementedTwinMode('MAINTENANCE')).toBe('MAINTENANCE')
    expect(resolveImplementedTwinMode('COMPLIANCE')).toBe('COMPLIANCE')
    expect(resolveImplementedTwinMode('ALERTS')).toBe('ALERTS')
    expect(resolveImplementedTwinMode('LIVE')).toBe('LIVE')
    expect(resolveImplementedTwinMode('INCIDENT')).toBe('INCIDENT')
    expect(resolveImplementedTwinMode('REPLAY')).toBe('REPLAY')
  })

  it('preserves the explicit Incident context for incident and replay deep links', () => {
    expect(createTwinHref('asset-1', 'REPLAY', false, 'incident-1')).toBe(
      '/twin?mode=REPLAY&asset=asset-1&incident=incident-1',
    )
  })
})
