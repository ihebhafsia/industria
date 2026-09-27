import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'

import { TelemetryService } from './telemetry.service'

@Injectable()
export class TelemetryFreshnessMonitor implements OnModuleInit, OnModuleDestroy {
  private running = false
  private timer: NodeJS.Timeout | undefined
  private readonly logger = new Logger(TelemetryFreshnessMonitor.name)

  constructor(@Inject(TelemetryService) private readonly telemetry: TelemetryService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), 2_000)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  private async tick(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      await this.telemetry.refreshFreshness()
    } catch (error: unknown) {
      this.logger.warn(
        `Telemetry freshness refresh failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    } finally {
      this.running = false
    }
  }
}
