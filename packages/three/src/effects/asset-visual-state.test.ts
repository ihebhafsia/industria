import { describe, expect, it } from 'vitest'

import { getAssetVisualState } from './asset-visual-state'

describe('centralized Asset visual state', () => {
  it('uses explicit operational accents while selection remains an independent cue', () => {
    const normal = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      mode: 'NORMAL',
      operationalStatus: 'WARNING',
      selected: false,
    })
    const selected = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      mode: 'NORMAL',
      operationalStatus: 'WARNING',
      selected: true,
    })

    expect(selected.statusAccent).toBe(normal.statusAccent)
    expect(selected.outline).not.toBe(normal.outline)
  })

  it('renders application-computed maintenance states without calculating due logic', () => {
    const secondary = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      mode: 'MAINTENANCE',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const overdue = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'OVERDUE',
      liveVisualState: 'NO_DATA',
      mode: 'MAINTENANCE',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const critical = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'CRITICAL',
      liveVisualState: 'NO_DATA',
      mode: 'MAINTENANCE',
      operationalStatus: 'STOPPED',
      selected: false,
    })

    expect(secondary.implementedMode).toBe(true)
    expect(secondary.opacity).toBeLessThan(overdue.opacity)
    expect(critical.emissiveIntensity).toBeGreaterThan(overdue.emissiveIntensity)
    expect(overdue.statusAccent).not.toBe(secondary.statusAccent)
  })

  it('renders compliance semantics supplied by the application layer', () => {
    const secondary = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      maintenanceVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      mode: 'COMPLIANCE',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const overdue = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'OVERDUE',
      hovered: false,
      maintenanceVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      mode: 'COMPLIANCE',
      operationalStatus: 'RUNNING',
      selected: false,
    })

    expect(overdue.implementedMode).toBe(true)
    expect(overdue.opacity).toBeGreaterThan(secondary.opacity)
    expect(overdue.emissiveIntensity).toBeGreaterThan(secondary.emissiveIntensity)
  })

  it('renders application-computed LIVE states without evaluating Sensor thresholds', () => {
    const healthy = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      liveVisualState: 'HEALTHY',
      maintenanceVisualState: 'SECONDARY',
      mode: 'LIVE',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const fault = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      liveVisualState: 'FAULT',
      maintenanceVisualState: 'SECONDARY',
      mode: 'LIVE',
      operationalStatus: 'RUNNING',
      selected: false,
    })

    expect(healthy.implementedMode).toBe(true)
    expect(fault.emissiveIntensity).toBeGreaterThan(healthy.emissiveIntensity)
    expect(fault.statusAccent).not.toBe(healthy.statusAccent)
  })

  it('emphasizes alert severity without flashing or recomputing rules', () => {
    const normal = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'ALERTS',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const critical = getAssetVisualState({
      alertVisualState: 'CRITICAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'ALERTS',
      operationalStatus: 'RUNNING',
      selected: false,
    })

    expect(critical.implementedMode).toBe(true)
    expect(critical.opacity).toBeGreaterThan(normal.opacity)
    expect(critical.emissiveIntensity).toBeGreaterThan(normal.emissiveIntensity)
  })

  it('maps supplied energy intensity without calculating consumption in Three.js', () => {
    const low = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      energyIntensity: 0.1,
      energyValue: 4,
      hovered: false,
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'ENERGY',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    const high = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      energyIntensity: 0.9,
      energyValue: 38,
      hovered: false,
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'ENERGY',
      operationalStatus: 'RUNNING',
      selected: false,
    })

    expect(high.implementedMode).toBe(true)
    expect(high.statusAccent).not.toBe(low.statusAccent)
  })

  it('distinguishes primary and affected Incident Assets while dimming unrelated Assets', () => {
    const secondary = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      incidentSeverity: null,
      incidentVisualState: 'SECONDARY',
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'INCIDENT',
      operationalStatus: 'RUNNING',
      replayVisualState: 'SECONDARY',
      selected: false,
    })
    const primary = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      incidentSeverity: 'CRITICAL',
      incidentVisualState: 'PRIMARY',
      liveVisualState: 'NO_DATA',
      maintenanceVisualState: 'SECONDARY',
      mode: 'INCIDENT',
      operationalStatus: 'RUNNING',
      replayVisualState: 'SECONDARY',
      selected: false,
    })
    expect(primary.implementedMode).toBe(true)
    expect(primary.opacity).toBeGreaterThan(secondary.opacity)
    expect(primary.emissiveIntensity).toBeGreaterThan(secondary.emissiveIntensity)
  })

  it('renders replay state independently from the live state', () => {
    const replay = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      incidentSeverity: 'HIGH',
      incidentVisualState: 'PRIMARY',
      liveVisualState: 'HEALTHY',
      maintenanceVisualState: 'SECONDARY',
      mode: 'REPLAY',
      operationalStatus: 'RUNNING',
      replayVisualState: 'FAULT',
      selected: false,
    })
    const live = getAssetVisualState({
      alertVisualState: 'NORMAL',
      complianceVisualState: 'SECONDARY',
      hovered: false,
      liveVisualState: 'HEALTHY',
      maintenanceVisualState: 'SECONDARY',
      mode: 'LIVE',
      operationalStatus: 'RUNNING',
      selected: false,
    })
    expect(replay.implementedMode).toBe(true)
    expect(replay.statusAccent).not.toBe(live.statusAccent)
    expect(replay.emissiveIntensity).toBeGreaterThan(live.emissiveIntensity)
  })
})
