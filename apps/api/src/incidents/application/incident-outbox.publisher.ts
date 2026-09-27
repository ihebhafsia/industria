import { incidentRealtimeEnvelopeSchema } from '@industria/validation'
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'

import { RealtimeEventBus } from '../../realtime/realtime-event-bus.service'
import { IncidentsRepository } from '../database/incidents.repository'

@Injectable()
export class IncidentOutboxPublisher implements OnModuleInit, OnModuleDestroy {
  private draining = false
  private readonly logger = new Logger(IncidentOutboxPublisher.name)
  private timer: ReturnType<typeof setInterval> | undefined

  constructor(
    @Inject(IncidentsRepository) private readonly incidents: IncidentsRepository,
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
      const pending = await this.incidents.listPendingOutbox()
      for (const event of pending) {
        const parsed = incidentRealtimeEnvelopeSchema.safeParse(event.payload)
        if (!parsed.success) {
          await this.incidents.markOutboxFailed(
            event.id,
            'Invalid incident realtime envelope.',
            event.attempts,
          )
          continue
        }
        const published = await this.realtime.publish(parsed.data)
        if (published) {
          await this.incidents.markOutboxPublished(event.id)
        } else {
          await this.incidents.markOutboxFailed(
            event.id,
            'Redis realtime fan-out unavailable.',
            event.attempts,
          )
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Incident outbox drain failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    } finally {
      this.draining = false
    }
  }
}
