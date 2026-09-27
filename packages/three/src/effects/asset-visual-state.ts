import type {
  TwinComplianceVisualState,
  TwinAlertVisualState,
  TwinMaintenanceVisualState,
  TwinLiveVisualState,
  TwinIncidentSeverity,
  TwinIncidentVisualState,
  TwinMode,
  TwinOperationalStatus,
  TwinReplayVisualState,
} from '../types/twin'

export interface AssetVisualState {
  body: string
  emissive: string
  emissiveIntensity: number
  implementedMode: boolean
  opacity: number
  outline: string
  panel: string
  statusAccent: string
}

const OPERATIONAL_ACCENTS: Readonly<Record<TwinOperationalStatus, string>> = {
  FAULT: '#ef5c52',
  MAINTENANCE: '#788ee8',
  OFFLINE: '#77808c',
  RUNNING: '#3fb879',
  STOPPED: '#8290a3',
  WARNING: '#e6a93d',
}

export function getAssetVisualState({
  alertVisualState,
  hovered,
  complianceVisualState,
  energyIntensity = 0,
  energyValue = null,
  incidentSeverity = null,
  incidentVisualState = 'SECONDARY',
  maintenanceVisualState,
  liveVisualState,
  mode,
  operationalStatus,
  replayVisualState = 'SECONDARY',
  selected,
}: {
  alertVisualState: TwinAlertVisualState
  hovered: boolean
  complianceVisualState: TwinComplianceVisualState
  energyIntensity?: number
  energyValue?: number | null
  incidentSeverity?: TwinIncidentSeverity | null
  incidentVisualState?: TwinIncidentVisualState
  maintenanceVisualState: TwinMaintenanceVisualState
  liveVisualState: TwinLiveVisualState
  mode: TwinMode
  operationalStatus: TwinOperationalStatus
  replayVisualState?: TwinReplayVisualState
  selected: boolean
}): AssetVisualState {
  const emphasis = selected ? '#5ba5f5' : hovered ? '#9ec8f5' : '#8d99a8'

  if (mode === 'ENERGY') {
    const palette =
      energyValue === null
        ? { accent: '#64748b', body: '#3f4b59' }
        : energyIntensity >= 0.75
          ? { accent: '#fb7185', body: '#b93a34' }
          : energyIntensity >= 0.5
            ? { accent: '#fbbf24', body: '#9a6d1f' }
            : energyIntensity >= 0.25
              ? { accent: '#2dd4bf', body: '#24766f' }
              : { accent: '#60a5fa', body: '#3567a8' }
    return {
      body: palette.body,
      emissive: selected ? emphasis : palette.accent,
      emissiveIntensity: selected ? 0.5 : hovered ? 0.34 : energyValue === null ? 0 : 0.2,
      implementedMode: true,
      opacity: selected || hovered ? 1 : energyValue === null ? 0.3 : 0.9,
      outline: selected ? emphasis : palette.accent,
      panel: palette.accent,
      statusAccent: palette.accent,
    }
  }

  if (mode === 'INCIDENT') {
    const severity = {
      CRITICAL: { body: '#9f1239', accent: '#fb7185' },
      HIGH: { body: '#b93a34', accent: '#f87171' },
      LOW: { body: '#3567a8', accent: '#60a5fa' },
      MEDIUM: { body: '#9a6d1f', accent: '#fbbf24' },
    } as const
    const affected = incidentSeverity ? severity[incidentSeverity] : severity.MEDIUM
    const secondary = incidentVisualState === 'SECONDARY'
    const primary = incidentVisualState === 'PRIMARY'
    return {
      body: secondary ? '#3f4b59' : affected.body,
      emissive: selected ? emphasis : secondary ? '#000000' : affected.accent,
      emissiveIntensity: selected ? 0.42 : secondary ? 0 : primary ? 0.72 : 0.36,
      implementedMode: true,
      opacity: selected || hovered ? 0.82 : secondary ? 0.24 : 1,
      outline: selected ? emphasis : secondary ? '#64748b' : affected.accent,
      panel: secondary ? '#536171' : affected.accent,
      statusAccent: secondary ? '#64748b' : affected.accent,
    }
  }

  if (mode === 'REPLAY') {
    const replay = {
      FAULT: { body: '#b91c1c', accent: '#fb7185', intensity: 0.7, opacity: 1 },
      OFFLINE: { body: '#374151', accent: '#94a3b8', intensity: 0.1, opacity: 0.48 },
      RUNNING: { body: '#39745d', accent: '#34d399', intensity: 0.14, opacity: 0.92 },
      SECONDARY: { body: '#3f4b59', accent: '#64748b', intensity: 0, opacity: 0.22 },
      STOPPED: { body: '#536171', accent: '#94a3b8', intensity: 0.08, opacity: 0.72 },
      WARNING: { body: '#b7791f', accent: '#fbbf24', intensity: 0.4, opacity: 1 },
    } as const
    const visual = replay[replayVisualState]
    return {
      body: visual.body,
      emissive: selected ? emphasis : visual.accent,
      emissiveIntensity: selected ? Math.max(visual.intensity, 0.38) : visual.intensity,
      implementedMode: true,
      opacity: selected || hovered ? Math.max(visual.opacity, 0.78) : visual.opacity,
      outline: selected ? emphasis : visual.accent,
      panel: visual.accent,
      statusAccent: visual.accent,
    }
  }

  if (mode === 'ALERTS') {
    const alerts = {
      CRITICAL: {
        body: '#9f1239',
        emissive: '#fb7185',
        intensity: 0.72,
        opacity: 1,
        panel: '#fecdd3',
      },
      HIGH: {
        body: '#b93a34',
        emissive: '#f87171',
        intensity: 0.48,
        opacity: 1,
        panel: '#fecaca',
      },
      INFO: {
        body: '#3567a8',
        emissive: '#60a5fa',
        intensity: 0.18,
        opacity: 0.88,
        panel: '#bfdbfe',
      },
      NORMAL: {
        body: '#3f4b59',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.3,
        panel: '#536171',
      },
      WARNING: {
        body: '#9a6d1f',
        emissive: '#fbbf24',
        intensity: 0.3,
        opacity: 0.96,
        panel: '#fde68a',
      },
    } as const satisfies Record<
      TwinAlertVisualState,
      { body: string; emissive: string; intensity: number; opacity: number; panel: string }
    >
    const visual = alerts[alertVisualState]
    return {
      body: visual.body,
      emissive: selected ? emphasis : visual.emissive,
      emissiveIntensity: selected
        ? Math.max(visual.intensity, 0.36)
        : hovered
          ? Math.max(visual.intensity, 0.18)
          : visual.intensity,
      implementedMode: true,
      opacity: selected || hovered ? Math.max(visual.opacity, 0.72) : visual.opacity,
      outline: selected ? emphasis : visual.emissive === '#000000' ? '#64748b' : visual.emissive,
      panel: visual.panel,
      statusAccent: visual.emissive === '#000000' ? '#64748b' : visual.emissive,
    }
  }

  if (mode === 'MAINTENANCE') {
    const maintenance = {
      CRITICAL: {
        body: '#b91c1c',
        emissive: '#fb7185',
        intensity: 0.72,
        opacity: 1,
        panel: '#fecdd3',
      },
      DUE_SOON: {
        body: '#b7791f',
        emissive: '#fbbf24',
        intensity: 0.3,
        opacity: 1,
        panel: '#fde68a',
      },
      IN_MAINTENANCE: {
        body: '#3567a8',
        emissive: '#60a5fa',
        intensity: 0.24,
        opacity: 0.95,
        panel: '#bfdbfe',
      },
      OVERDUE: {
        body: '#c2413b',
        emissive: '#f87171',
        intensity: 0.46,
        opacity: 1,
        panel: '#fecaca',
      },
      SECONDARY: {
        body: '#3f4b59',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.34,
        panel: '#536171',
      },
      UP_TO_DATE: {
        body: '#4c5d69',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.52,
        panel: '#687785',
      },
    } as const satisfies Record<
      TwinMaintenanceVisualState,
      { body: string; emissive: string; intensity: number; opacity: number; panel: string }
    >
    const visual = maintenance[maintenanceVisualState]
    return {
      body: visual.body,
      emissive: selected ? emphasis : visual.emissive,
      emissiveIntensity: selected
        ? 0.35
        : hovered
          ? Math.max(visual.intensity, 0.16)
          : visual.intensity,
      implementedMode: true,
      opacity: selected || hovered ? Math.max(visual.opacity, 0.72) : visual.opacity,
      outline: selected ? emphasis : visual.emissive === '#000000' ? '#64748b' : visual.emissive,
      panel: visual.panel,
      statusAccent: visual.emissive === '#000000' ? '#64748b' : visual.emissive,
    }
  }

  if (mode === 'COMPLIANCE') {
    const compliance = {
      DUE_SOON: {
        body: '#b7791f',
        emissive: '#fbbf24',
        intensity: 0.32,
        opacity: 1,
        panel: '#fde68a',
      },
      NON_COMPLIANT: {
        body: '#b91c1c',
        emissive: '#fb7185',
        intensity: 0.62,
        opacity: 1,
        panel: '#fecdd3',
      },
      OUT_OF_SERVICE: {
        body: '#881337',
        emissive: '#fb7185',
        intensity: 0.82,
        opacity: 1,
        panel: '#fda4af',
      },
      OVERDUE: {
        body: '#c2413b',
        emissive: '#f87171',
        intensity: 0.5,
        opacity: 1,
        panel: '#fecaca',
      },
      SAFE: {
        body: '#39745d',
        emissive: '#34d399',
        intensity: 0.12,
        opacity: 0.82,
        panel: '#a7f3d0',
      },
      SECONDARY: {
        body: '#3f4b59',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.28,
        panel: '#536171',
      },
      TO_SCHEDULE: {
        body: '#6d4bb3',
        emissive: '#a78bfa',
        intensity: 0.3,
        opacity: 0.95,
        panel: '#ddd6fe',
      },
      WARNING: {
        body: '#8a6b25',
        emissive: '#facc15',
        intensity: 0.18,
        opacity: 0.9,
        panel: '#fef08a',
      },
    } as const satisfies Record<
      TwinComplianceVisualState,
      { body: string; emissive: string; intensity: number; opacity: number; panel: string }
    >
    const visual = compliance[complianceVisualState]
    return {
      body: visual.body,
      emissive: selected ? emphasis : visual.emissive,
      emissiveIntensity: selected
        ? Math.max(visual.intensity, 0.36)
        : hovered
          ? Math.max(visual.intensity, 0.18)
          : visual.intensity,
      implementedMode: true,
      opacity: selected || hovered ? Math.max(visual.opacity, 0.72) : visual.opacity,
      outline: selected ? emphasis : visual.emissive === '#000000' ? '#64748b' : visual.emissive,
      panel: visual.panel,
      statusAccent: visual.emissive === '#000000' ? '#64748b' : visual.emissive,
    }
  }

  if (mode === 'LIVE') {
    const live = {
      BAD: { body: '#9f1239', emissive: '#fb7185', intensity: 0.65, opacity: 1, panel: '#fecdd3' },
      DEGRADED: {
        body: '#8a6b25',
        emissive: '#facc15',
        intensity: 0.22,
        opacity: 0.92,
        panel: '#fef08a',
      },
      FAULT: {
        body: '#b91c1c',
        emissive: '#f87171',
        intensity: 0.76,
        opacity: 1,
        panel: '#fecaca',
      },
      HEALTHY: {
        body: '#39745d',
        emissive: '#34d399',
        intensity: 0.12,
        opacity: 0.9,
        panel: '#a7f3d0',
      },
      NO_DATA: {
        body: '#3f4b59',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.3,
        panel: '#536171',
      },
      OFFLINE: {
        body: '#374151',
        emissive: '#94a3b8',
        intensity: 0.12,
        opacity: 0.42,
        panel: '#cbd5e1',
      },
      SECONDARY: {
        body: '#3f4b59',
        emissive: '#000000',
        intensity: 0,
        opacity: 0.3,
        panel: '#536171',
      },
      STALE: {
        body: '#5b6470',
        emissive: '#94a3b8',
        intensity: 0.16,
        opacity: 0.52,
        panel: '#cbd5e1',
      },
      STOPPED: {
        body: '#536171',
        emissive: '#94a3b8',
        intensity: 0.08,
        opacity: 0.72,
        panel: '#cbd5e1',
      },
      WARNING: {
        body: '#b7791f',
        emissive: '#fbbf24',
        intensity: 0.4,
        opacity: 1,
        panel: '#fde68a',
      },
    } as const satisfies Record<
      TwinLiveVisualState,
      { body: string; emissive: string; intensity: number; opacity: number; panel: string }
    >
    const visual = live[liveVisualState]
    return {
      body: visual.body,
      emissive: selected ? emphasis : visual.emissive,
      emissiveIntensity: selected
        ? Math.max(visual.intensity, 0.36)
        : hovered
          ? Math.max(visual.intensity, 0.18)
          : visual.intensity,
      implementedMode: true,
      opacity: selected || hovered ? Math.max(visual.opacity, 0.72) : visual.opacity,
      outline: selected ? emphasis : visual.emissive === '#000000' ? '#64748b' : visual.emissive,
      panel: visual.panel,
      statusAccent: visual.emissive === '#000000' ? '#64748b' : visual.emissive,
    }
  }

  return {
    body: selected ? '#8397ad' : hovered ? '#74879b' : '#657384',
    emissive: emphasis,
    emissiveIntensity: selected ? 0.28 : hovered ? 0.14 : 0,
    implementedMode: mode === 'NORMAL',
    opacity: operationalStatus === 'OFFLINE' ? 0.68 : 1,
    outline: emphasis,
    panel: selected ? '#b9c8d8' : '#a7b1bd',
    statusAccent: OPERATIONAL_ACCENTS[operationalStatus],
  }
}
