import { Injectable, Logger } from '@nestjs/common'

import type { SensorLatestReading } from '@industria/types'

export interface CommittedTelemetryEvent {
  correlationId: string
  latest: SensorLatestReading
  organizationId: string
  siteId: string
}

type Listener = (event: CommittedTelemetryEvent) => Promise<void>

export interface AcceptedTelemetryEvent {
  assetId: string
  correlationId: string
  measurement: string
  organizationId: string
  quality: string
  sensorId: string
  siteId: string
  sourceTimestamp: string
}

type AcceptedListener = (event: AcceptedTelemetryEvent) => Promise<void>

@Injectable()
export class TelemetryEventBus {
  private readonly acceptedListeners = new Set<AcceptedListener>()
  private readonly listeners = new Set<Listener>()
  private readonly logger = new Logger(TelemetryEventBus.name)

  listen(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  listenAccepted(listener: AcceptedListener): () => void {
    this.acceptedListeners.add(listener)
    return () => this.acceptedListeners.delete(listener)
  }

  async emitAccepted(event: AcceptedTelemetryEvent): Promise<void> {
    await this.notify([...this.acceptedListeners].map((listener) => listener(event)))
  }

  async emit(event: CommittedTelemetryEvent): Promise<void> {
    await this.notify([...this.listeners].map((listener) => listener(event)))
  }

  private async notify(pending: Promise<void>[]): Promise<void> {
    const results = await Promise.allSettled(pending)
    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `A committed telemetry consumer failed without stopping ingestion: ${result.reason instanceof Error ? result.reason.message : 'unknown error'}`,
        )
      }
    }
  }
}
