export interface ReplayTelemetryPoint {
  at: string
  quality: string
  value: number | string
}

export interface ReplayTelemetrySeries {
  assetId: string
  measurement: string
  points: readonly ReplayTelemetryPoint[]
  sensorId: string
  unit: string
}

export interface ReplayAssetBaseline {
  id: string
  operationalStatus: string
}

export interface ReplayAlertState {
  assetId: string
  id: string
  resolvedAt: string | null
  severity: string
  triggeredAt: string
}

export interface ReplayIncidentEvent {
  effectiveAt: string
  metadata: unknown
  type: string
}

export interface IncidentReplaySource {
  alerts: readonly ReplayAlertState[]
  assets: readonly ReplayAssetBaseline[]
  events: readonly ReplayIncidentEvent[]
  series: readonly ReplayTelemetrySeries[]
}

export interface ReconstructedReplayState {
  activeAlerts: readonly ReplayAlertState[]
  assetStates: Readonly<
    Record<
      string,
      { operationalStatus: string; telemetry: Readonly<Record<string, ReplayTelemetryPoint>> }
    >
  >
  incidentStatus: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED'
  timestamp: string
}

export function downsampleReplayPoints<T extends { at: string }>(
  points: readonly T[],
  maximum: number,
): readonly T[] {
  if (points.length <= maximum) return points
  if (maximum <= 2)
    return [points[0], points.at(-1)].filter((point): point is T => point !== undefined)
  const result: T[] = [points[0]!]
  const interior = maximum - 2
  const step = (points.length - 2) / interior
  for (let index = 0; index < interior; index += 1) {
    result.push(points[Math.min(points.length - 2, 1 + Math.floor(index * step))]!)
  }
  result.push(points.at(-1)!)
  return result
}

export function reconstructReplayState(
  source: IncidentReplaySource,
  timestamp: string,
): ReconstructedReplayState {
  const cursor = new Date(timestamp).getTime()
  const mutable = new Map(
    source.assets.map((asset) => [
      asset.id,
      {
        operationalStatus: asset.operationalStatus,
        telemetry: new Map<string, ReplayTelemetryPoint>(),
      },
    ]),
  )

  for (const series of source.series) {
    const asset = mutable.get(series.assetId)
    if (!asset) continue
    const latest = [...series.points]
      .reverse()
      .find((point) => new Date(point.at).getTime() <= cursor)
    if (!latest) continue
    asset.telemetry.set(series.measurement, latest)
    if (series.measurement === 'machine_state' && typeof latest.value === 'string') {
      asset.operationalStatus = latest.value.toUpperCase()
    }
  }

  let incidentStatus: ReconstructedReplayState['incidentStatus'] = 'OPEN'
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
      const asset = mutable.get(String(metadata.assetId))
      if (asset) asset.operationalStatus = String(metadata.toStatus).toUpperCase()
    }
    if (event.type !== 'STATUS_CHANGED') continue
    if (
      typeof metadata === 'object' &&
      metadata !== null &&
      'toStatus' in metadata &&
      ['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED'].includes(String(metadata.toStatus))
    ) {
      incidentStatus = String(metadata.toStatus) as ReconstructedReplayState['incidentStatus']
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
      [...mutable].map(([assetId, state]) => [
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
