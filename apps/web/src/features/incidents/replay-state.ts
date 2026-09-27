import type {
  IncidentReplayPayload,
  IncidentReplayState,
  IncidentReplayTelemetryPoint,
} from '@/lib/api/contracts'
import type { TwinReplayVisualState } from '@industria/three/types/twin'

export function reconstructIncidentReplay(
  source: IncidentReplayPayload['source'],
  timestamp: string,
): IncidentReplayState {
  const cursor = new Date(timestamp).getTime()
  const assetStates = new Map<
    string,
    { operationalStatus: string; telemetry: Map<string, IncidentReplayTelemetryPoint> }
  >(
    source.assets.map((asset) => [
      asset.id,
      {
        operationalStatus: asset.operationalStatus,
        telemetry: new Map<string, IncidentReplayTelemetryPoint>(),
      },
    ]),
  )
  for (const series of source.series) {
    const state = assetStates.get(series.assetId)
    if (!state) continue
    let latest: IncidentReplayTelemetryPoint | undefined
    for (const point of series.points) {
      if (new Date(point.at).getTime() > cursor) break
      latest = point
    }
    if (!latest) continue
    state.telemetry.set(series.measurement, latest)
    if (series.measurement === 'machine_state' && typeof latest.value === 'string') {
      state.operationalStatus = latest.value.toUpperCase()
    }
  }
  let incidentStatus: IncidentReplayState['incidentStatus'] = 'OPEN'
  for (const event of source.events) {
    if (new Date(event.effectiveAt).getTime() > cursor) continue
    const metadata = event.metadata
    if (
      event.type === 'ASSET_STATUS_CHANGED' &&
      typeof metadata === 'object' &&
      metadata !== null &&
      'assetId' in metadata &&
      'toStatus' in metadata
    ) {
      const state = assetStates.get(String(metadata.assetId))
      if (state) state.operationalStatus = String(metadata.toStatus).toUpperCase()
    }
    if (event.type !== 'STATUS_CHANGED') continue
    if (typeof metadata !== 'object' || metadata === null || !('toStatus' in metadata)) continue
    const next = String(metadata.toStatus)
    if (
      next === 'OPEN' ||
      next === 'INVESTIGATING' ||
      next === 'MITIGATED' ||
      next === 'RESOLVED'
    ) {
      incidentStatus = next
    }
  }
  return {
    activeAlerts: source.alerts.filter((alert) => {
      const triggered = new Date(alert.triggeredAt).getTime()
      const resolved = alert.resolvedAt
        ? new Date(alert.resolvedAt).getTime()
        : Number.POSITIVE_INFINITY
      return triggered <= cursor && resolved > cursor
    }),
    assetStates: Object.fromEntries(
      [...assetStates].map(([assetId, state]) => [
        assetId,
        {
          operationalStatus: state.operationalStatus,
          telemetry: Object.fromEntries(state.telemetry),
        },
      ]),
    ),
    incidentStatus,
    timestamp,
  }
}

export function replayVisualState(
  assetId: string,
  state: IncidentReplayState,
): TwinReplayVisualState {
  const alerts = state.activeAlerts.filter((alert) => alert.assetId === assetId)
  if (alerts.some((alert) => alert.severity === 'CRITICAL' || alert.severity === 'HIGH'))
    return 'FAULT'
  if (alerts.some((alert) => alert.severity === 'WARNING')) return 'WARNING'
  const status = state.assetStates[assetId]?.operationalStatus
  if (status === 'FAULT') return 'FAULT'
  if (status === 'WARNING' || status === 'DEGRADED') return 'WARNING'
  if (status === 'RUNNING' || status === 'IDLE') return 'RUNNING'
  if (status === 'STOPPED') return 'STOPPED'
  if (status === 'OFFLINE') return 'OFFLINE'
  return 'SECONDARY'
}
