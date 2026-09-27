import type {
  AssetTelemetrySnapshot,
  SensorLatestReading,
  TelemetryRealtimeEnvelope,
} from '@industria/types'

type Listener = () => void

export class TelemetryRealtimeStore {
  private readonly assetListeners = new Map<string, Set<Listener>>()
  private readonly assets = new Map<string, AssetTelemetrySnapshot>()
  private siteListeners = new Set<Listener>()
  private siteSnapshot: readonly AssetTelemetrySnapshot[] = []

  getAsset = (assetId: string): AssetTelemetrySnapshot | null => this.assets.get(assetId) ?? null

  getSite = (): readonly AssetTelemetrySnapshot[] => this.siteSnapshot

  subscribeAsset = (assetId: string, listener: Listener): (() => void) => {
    const listeners = this.assetListeners.get(assetId) ?? new Set<Listener>()
    listeners.add(listener)
    this.assetListeners.set(assetId, listeners)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) this.assetListeners.delete(assetId)
    }
  }

  subscribeSite = (listener: Listener): (() => void) => {
    this.siteListeners.add(listener)
    return () => this.siteListeners.delete(listener)
  }

  replaceSite(snapshots: readonly AssetTelemetrySnapshot[]): void {
    const affectedAssetIds = new Set(this.assets.keys())
    this.assets.clear()
    for (const snapshot of snapshots.slice(0, 500)) {
      this.assets.set(snapshot.assetId, snapshot)
      affectedAssetIds.add(snapshot.assetId)
    }
    this.refreshSiteSnapshot()
    for (const assetId of affectedAssetIds) this.notifyAsset(assetId)
  }

  apply(event: TelemetryRealtimeEnvelope): void {
    const current = this.assets.get(event.assetId) ?? this.emptySnapshot(event)

    if (event.type === 'asset.telemetry.updated') {
      const reading = event.payload as SensorLatestReading
      const readings = current.readings.filter(
        (candidate) => candidate.sensorId !== reading.sensorId,
      )
      this.assets.set(event.assetId, { ...current, readings: [...readings, reading] })
      this.notifyAsset(event.assetId)
      return
    }

    if (event.type === 'sensor.quality.updated') {
      const quality = event.payload as {
        health: SensorLatestReading['health']
        quality: SensorLatestReading['quality']
        sensorId: string
      }
      this.assets.set(event.assetId, {
        ...current,
        readings: current.readings.map((reading) =>
          reading.sensorId === quality.sensorId
            ? { ...reading, health: quality.health, quality: quality.quality }
            : reading,
        ),
      })
      this.refreshSiteSnapshot()
      this.notifyAsset(event.assetId)
      return
    }

    const projection = event.payload as Pick<
      AssetTelemetrySnapshot,
      'calculatedAt' | 'derivedOperationalStatus' | 'reason' | 'telemetryHealth' | 'version'
    >
    this.assets.set(event.assetId, { ...current, ...projection })
    this.refreshSiteSnapshot()
    this.notifyAsset(event.assetId)
  }

  clear(): void {
    if (this.assets.size === 0) return
    const assetIds = [...this.assets.keys()]
    this.assets.clear()
    this.refreshSiteSnapshot()
    for (const assetId of assetIds) this.notifyAsset(assetId)
  }

  private emptySnapshot(event: TelemetryRealtimeEnvelope): AssetTelemetrySnapshot {
    return {
      assetId: event.assetId,
      calculatedAt: null,
      derivedOperationalStatus: null,
      organizationId: event.organizationId,
      readings: [],
      reason: 'No durable latest snapshot has been synchronized yet.',
      siteId: event.siteId,
      telemetryHealth: 'NO_DATA',
      version: 0,
    }
  }

  private refreshSiteSnapshot(): void {
    this.siteSnapshot = [...this.assets.values()]
    for (const listener of this.siteListeners) listener()
  }

  private notifyAsset(assetId: string): void {
    for (const listener of this.assetListeners.get(assetId) ?? []) listener()
  }
}
