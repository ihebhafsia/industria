import { describe, expect, it } from 'vitest'

import {
  resolveAlertVisualState,
  resolveComplianceVisualState,
  resolveLiveVisualState,
  resolveMaintenanceVisualState,
} from './twin-scene-adapter'

describe('alerts Twin presentation adapter', () => {
  it('uses the highest unresolved severity supplied by the API', () => {
    expect(resolveAlertVisualState(undefined)).toBe('NORMAL')
    expect(resolveAlertVisualState({ assetId: 'asset-1', count: 3, severity: 'CRITICAL' })).toBe(
      'CRITICAL',
    )
  })
})

describe('maintenance Twin presentation adapter', () => {
  it('prioritizes an open critical work order over the base maintenance condition', () => {
    expect(
      resolveMaintenanceVisualState({
        activeWorkOrderCount: 1,
        assetId: 'asset-1',
        condition: 'DUE_SOON',
        hasOpenCriticalWorkOrder: true,
        nextDueAt: null,
        nextDueRuntimeHours: 2000,
        reason: 'Critical work is open.',
      }),
    ).toBe('CRITICAL')
  })

  it('maps computed application conditions and leaves unprojected assets secondary', () => {
    expect(
      resolveMaintenanceVisualState({
        activeWorkOrderCount: 1,
        assetId: 'asset-2',
        condition: 'OVERDUE',
        hasOpenCriticalWorkOrder: false,
        nextDueAt: '2026-08-01T00:00:00.000Z',
        nextDueRuntimeHours: null,
        reason: 'Overdue.',
      }),
    ).toBe('OVERDUE')
    expect(resolveMaintenanceVisualState(undefined)).toBe('SECONDARY')
  })
})

describe('compliance Twin presentation adapter', () => {
  it('prioritizes outcomes before deadline categories', () => {
    expect(resolveComplianceVisualState(undefined)).toBe('SECONDARY')
    expect(
      resolveComplianceVisualState({
        assetId: 'asset-1',
        condition: 'COMPLIANT',
        daysRemaining: -2,
        deadlineCategory: 'OVERDUE',
        documentCount: 1,
        expiredDocumentCount: 0,
        lastInspectionAt: null,
        latestResult: 'COMPLIANT',
        nextInspectionAt: '2026-08-12T00:00:00.000Z',
        reason: 'Deadline passed.',
      }),
    ).toBe('OVERDUE')
    expect(
      resolveComplianceVisualState({
        assetId: 'asset-2',
        condition: 'NON_COMPLIANT',
        daysRemaining: 100,
        deadlineCategory: 'SAFE',
        documentCount: 0,
        expiredDocumentCount: 0,
        lastInspectionAt: null,
        latestResult: 'NON_COMPLIANT',
        nextInspectionAt: null,
        reason: 'Outcome failed.',
      }),
    ).toBe('NON_COMPLIANT')
  })
})

describe('live Twin presentation adapter', () => {
  it('prioritizes a derived operational fault over healthy transport telemetry', () => {
    expect(resolveLiveVisualState(undefined)).toBe('NO_DATA')
    expect(
      resolveLiveVisualState({
        assetId: '50000000-0000-4000-8000-000000000004',
        calculatedAt: '2026-08-20T10:00:00.000Z',
        derivedOperationalStatus: 'FAULT',
        organizationId: '10000000-0000-4000-8000-000000000001',
        readings: [],
        reason: 'Threshold crossed.',
        siteId: '20000000-0000-4000-8000-000000000001',
        telemetryHealth: 'HEALTHY',
        version: 2,
      }),
    ).toBe('FAULT')
  })
})
