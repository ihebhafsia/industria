import { alertRealtimeEnvelopeSchema } from '@industria/validation'
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'

import { RealtimeEventBus } from '../../realtime/realtime-event-bus.service'
import { AlertsRepository } from '../database/alerts.repository'

@Injectable()
export class AlertOutboxPublisher implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined
  private draining = false
  private readonly logger = new Logger(AlertOutboxPublisher.name)

  constructor(
    @Inject(AlertsRepository) private readonly alerts: AlertsRepository,
    @Inject(RealtimeEventBus) private readonly realtime: RealtimeEventBus,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.drain(), 500)
    this.timer.unref()
    void this.drain()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  private async drain(): Promise<void> {
    if (this.draining) return
    this.draining = true
    try {
      const pending = await this.alerts.listPendingOutbox()
      for (const event of pending) {
        const parsed = alertRealtimeEnvelopeSchema.safeParse(event.payload)
        if (!parsed.success) {
          await this.alerts.markOutboxFailed(
            event.id,
            'Invalid alert realtime envelope.',
            event.attempts,
          )
          continue
        }
        const published = await this.realtime.publish(parsed.data)
        if (published) {
          await this.alerts.markOutboxPublished(event.id)
        } else {
          await this.alerts.markOutboxFailed(
            event.id,
            'Redis realtime fan-out unavailable.',
            event.attempts,
          )
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Alert outbox drain failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    } finally {
      this.draining = false
    }
  }
}
