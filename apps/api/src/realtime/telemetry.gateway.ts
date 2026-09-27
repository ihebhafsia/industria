import { randomUUID } from 'node:crypto'

import { Inject, type OnModuleDestroy } from '@nestjs/common'
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets'
import { z } from 'zod'

import { AssetsService } from '../assets/application/assets.service'
import { AuthService } from '../auth/auth.service'
import { Public } from '../auth/public.decorator'
import { Permission } from '../authorization/permission'
import { AuthorizationService } from '../organizations/application/authorization.service'

import { RealtimeEventBus } from './realtime-event-bus.service'

import type { AuthPrincipal } from '../auth/auth.types'
import type {
  AlertRealtimeEnvelope,
  IncidentRealtimeEnvelope,
  TelemetryRealtimeEnvelope,
  TelemetrySubscriptionAcknowledgement,
} from '@industria/types'
import type { Server, Socket } from 'socket.io'

interface RealtimeSocketData {
  principal?: AuthPrincipal
}

const subscriptionSchema = z
  .object({
    assetIds: z.array(z.string().uuid()).max(8).default([]),
    organizationId: z.string().uuid(),
    siteId: z.string().uuid(),
  })
  .strict()

@Public()
@WebSocketGateway({ namespace: '/realtime/v1' })
export class TelemetryGateway implements OnGatewayInit, OnModuleDestroy {
  @WebSocketServer()
  private server!: Server

  private removeEventListener: (() => void) | undefined

  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(RealtimeEventBus) private readonly events: RealtimeEventBus,
  ) {}

  afterInit(server: Server): void {
    server.use((socket: Socket<never, never, never, RealtimeSocketData>, next) => {
      void this.authenticate(socket)
        .then(() => next())
        .catch(() => next(new Error('unauthorized')))
    })
    this.removeEventListener = this.events.listen((event) => this.broadcast(event))
  }

  onModuleDestroy(): void {
    this.removeEventListener?.()
  }

  @SubscribeMessage('telemetry.subscribe')
  async subscribe(
    @ConnectedSocket() socket: Socket<never, never, never, RealtimeSocketData>,
    @MessageBody() input: unknown,
  ): Promise<TelemetrySubscriptionAcknowledgement> {
    const parsed = subscriptionSchema.safeParse(input)
    if (!parsed.success) throw new WsException('invalid subscription')
    const principal = socket.data.principal
    if (principal === undefined) throw new WsException('authentication required')

    const tenant = await this.authorization.authorize(
      principal.userId,
      parsed.data.organizationId,
      Permission.TELEMETRY_READ,
    )
    this.authorization.assertSiteAccess(tenant, parsed.data.siteId)

    for (const assetId of parsed.data.assetIds) {
      const asset = await this.assets.getById(parsed.data.organizationId, assetId, tenant)
      if (asset.siteId !== parsed.data.siteId) throw new WsException('asset not found')
    }

    for (const room of socket.rooms) {
      if (room.startsWith('site:') || room.startsWith('asset:')) await socket.leave(room)
    }
    await socket.join(this.siteRoom(parsed.data.organizationId, parsed.data.siteId))
    for (const assetId of parsed.data.assetIds) await socket.join(this.assetRoom(assetId))

    return {
      assetIds: parsed.data.assetIds,
      serverTime: new Date().toISOString(),
      siteId: parsed.data.siteId,
      subscriptionId: randomUUID(),
    }
  }

  @SubscribeMessage('telemetry.unsubscribe')
  async unsubscribe(
    @ConnectedSocket() socket: Socket<never, never, never, RealtimeSocketData>,
  ): Promise<{ unsubscribed: true }> {
    for (const room of socket.rooms) {
      if (room.startsWith('site:') || room.startsWith('asset:')) await socket.leave(room)
    }
    return { unsubscribed: true }
  }

  private async authenticate(
    socket: Socket<never, never, never, RealtimeSocketData>,
  ): Promise<void> {
    const token = socket.handshake.auth.token
    if (typeof token !== 'string' || token.length > 4_096) throw new Error('invalid token')
    socket.data.principal = await this.auth.authenticateAccessToken(token)
  }

  private broadcast(
    event: TelemetryRealtimeEnvelope | AlertRealtimeEnvelope | IncidentRealtimeEnvelope,
  ): void {
    const target =
      event.type === 'asset.telemetry.updated'
        ? this.server.to(this.assetRoom(event.assetId))
        : this.server.to(this.siteRoom(event.organizationId, event.siteId))
    target.emit(event.type, event)
  }

  private assetRoom(assetId: string): string {
    return `asset:${assetId}`
  }

  private siteRoom(organizationId: string, siteId: string): string {
    return `org:${organizationId}:site:${siteId}`
  }
}
