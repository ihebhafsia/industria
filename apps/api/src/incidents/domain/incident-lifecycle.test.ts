import { describe, expect, it } from 'vitest'

import { canTransitionIncident, isActiveIncidentStatus } from './incident-lifecycle'

describe('incident lifecycle', () => {
  it('permits only forward operational-response transitions', () => {
    expect(canTransitionIncident('OPEN', 'INVESTIGATING')).toBe(true)
    expect(canTransitionIncident('INVESTIGATING', 'MITIGATED')).toBe(true)
    expect(canTransitionIncident('MITIGATED', 'RESOLVED')).toBe(true)
    expect(canTransitionIncident('RESOLVED', 'INVESTIGATING')).toBe(false)
    expect(canTransitionIncident('OPEN', 'RESOLVED')).toBe(false)
  })

  it('treats resolved as the only terminal status', () => {
    expect(isActiveIncidentStatus('MITIGATED')).toBe(true)
    expect(isActiveIncidentStatus('RESOLVED')).toBe(false)
  })
})
