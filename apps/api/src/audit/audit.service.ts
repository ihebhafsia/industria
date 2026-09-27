import { createHmac } from 'node:crypto'

import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AuditOutcome, Prisma } from '@prisma/client'

import { PrismaService } from '../database/prisma.service'

import type { ApiEnvironment } from '@industria/validation'

export { AuditOutcome }

export interface AuditEvent {
  action: string
  actorUserId?: string
  authSessionId?: string
  correlationId?: string
  ipAddress?: string
  metadata?: Prisma.InputJsonObject
  organizationId?: string
  outcome: AuditOutcome
  targetId?: string
  targetType?: string
  userAgent?: string
}

@Injectable()
export class AuditService {
  private readonly hashSecret: string
  private readonly logger = new Logger(AuditService.name)

  constructor(
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    this.hashSecret = config.getOrThrow('AUDIT_HASH_SECRET', { infer: true })
  }

  hashSensitive(value: string): string {
    return createHmac('sha256', this.hashSecret).update(value).digest('hex')
  }

  async record(event: AuditEvent): Promise<void> {
    await this.recordInTransaction(this.prisma, event)
  }

  async recordInTransaction(
    database: Pick<Prisma.TransactionClient, 'auditLog'>,
    event: AuditEvent,
  ): Promise<void> {
    await database.auditLog.create({ data: this.toCreateData(event) })
  }

  async recordSafely(event: AuditEvent): Promise<void> {
    try {
      await this.record(event)
    } catch (error: unknown) {
      this.logger.error(`Unable to persist audit event ${event.action}.`, error)
    }
  }

  private toCreateData(event: AuditEvent): Prisma.AuditLogUncheckedCreateInput {
    return {
      action: event.action,
      outcome: event.outcome,
      ...(event.actorUserId ? { actorUserId: event.actorUserId } : {}),
      ...(event.authSessionId ? { authSessionId: event.authSessionId } : {}),
      ...(event.correlationId ? { correlationId: event.correlationId } : {}),
      ...(event.ipAddress ? { ipAddressHash: this.hashSensitive(event.ipAddress) } : {}),
      ...(event.metadata ? { metadata: event.metadata } : {}),
      ...(event.organizationId ? { organizationId: event.organizationId } : {}),
      ...(event.targetId ? { targetId: event.targetId } : {}),
      ...(event.targetType ? { targetType: event.targetType } : {}),
      ...(event.userAgent ? { userAgentHash: this.hashSensitive(event.userAgent) } : {}),
    }
  }
}
