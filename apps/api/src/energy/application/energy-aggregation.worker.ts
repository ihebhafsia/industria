import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'

import { TelemetryEventBus } from '../../telemetry/application/telemetry-event-bus'

import { EnergyAggregationService } from './energy-aggregation.service'

import type { AcceptedTelemetryEvent } from '../../telemetry/application/telemetry-event-bus'

@Injectable()
export class EnergyAggregationWorker implements OnModuleDestroy, OnModuleInit {
  private readonly logger = new Logger(EnergyAggregationWorker.name)
  private readonly pending = new Map<string, AcceptedTelemetryEvent>()
  private drainTimer: ReturnType<typeof setInterval> | undefined
  private reconcileTimer: ReturnType<typeof setInterval> | undefined
  private removeListener: (() => void) | undefined
  private running = false

  constructor(
    @Inject(EnergyAggregationService) private readonly aggregation: EnergyAggregationService,
    @Inject(TelemetryEventBus) private readonly telemetryEvents: TelemetryEventBus,
  ) {}

  onModuleInit(): void {
    this.removeListener = this.telemetryEvents.listenAccepted(async (event) => {
      if (event.measurement !== 'power') return
      const bucket = Math.floor(new Date(event.sourceTimestamp).getTime() / (15 * 60_000))
      this.pending.set(`${event.organizationId}:${event.siteId}:${event.assetId}:${bucket}`, event)
    })
    this.drainTimer = setInterval(() => void this.drain(), 750)
    this.reconcileTimer = setInterval(() => void this.reconcile(), 60_000)
    this.drainTimer.unref?.()
    this.reconcileTimer.unref?.()
  }

  onModuleDestroy(): void {
    this.removeListener?.()
    if (this.drainTimer) clearInterval(this.drainTimer)
    if (this.reconcileTimer) clearInterval(this.reconcileTimer)
  }

  private async drain(): Promise<void> {
    if (this.running || this.pending.size === 0) return
    this.running = true
    const batch = [...this.pending.values()].slice(0, 50)
    for (const event of batch) {
      const bucket = Math.floor(new Date(event.sourceTimestamp).getTime() / (15 * 60_000))
      this.pending.delete(`${event.organizationId}:${event.siteId}:${event.assetId}:${bucket}`)
    }
    try {
      await Promise.all(batch.map((event) => this.aggregation.refreshAcceptedReading(event)))
    } catch (error: unknown) {
      this.logger.error(
        `Energy aggregation batch failed and will be recovered by reconciliation: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    } finally {
      this.running = false
    }
  }

  private async reconcile(): Promise<void> {
    try {
      await this.aggregation.reconcileRecent()
    } catch (error: unknown) {
      this.logger.error(
        `Energy reconciliation failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }
}
