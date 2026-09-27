'use client'

import {
  alertRealtimeEnvelopeSchema,
  incidentRealtimeEnvelopeSchema,
  telemetryRealtimeEnvelopeSchema,
} from '@industria/validation'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { io, type Socket } from 'socket.io-client'

import { TelemetryRealtimeStore } from './telemetry-realtime-store'

import type { AssetTelemetrySnapshot, TelemetrySubscriptionAcknowledgement } from '@industria/types'

import { getWebEnvironment } from '@/env'
import { useAuth } from '@/features/auth/auth-provider'

export type TelemetryConnectionState = 'OFFLINE' | 'CONNECTING' | 'LIVE' | 'RESYNCING' | 'DEGRADED'

interface RealtimeScope {
  assetIds: readonly string[]
  organizationId: string
  siteId: string
}

interface RealtimeContextValue {
  configure(scope: RealtimeScope | null): void
  connectionState: TelemetryConnectionState
  store: TelemetryRealtimeStore
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null)
const emptySiteSnapshots: readonly AssetTelemetrySnapshot[] = Object.freeze([])

export function TelemetryRealtimeProvider({ children }: { children: ReactNode }) {
  const { apiRequest, getAccessToken, status: authStatus } = useAuth()
  const queryClient = useQueryClient()
  const [connectionState, setConnectionState] = useState<TelemetryConnectionState>('OFFLINE')
  const [scope, setScope] = useState<RealtimeScope | null>(null)
  const scopeRef = useRef<RealtimeScope | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const [store] = useState(() => new TelemetryRealtimeStore())
  const connectionScopeKey = scope === null ? null : `${scope.organizationId}:${scope.siteId}`

  const configure = useCallback((nextScope: RealtimeScope | null) => {
    if (sameScope(scopeRef.current, nextScope)) return
    scopeRef.current = nextScope
    setScope(nextScope)
    setConnectionState(nextScope === null ? 'OFFLINE' : 'CONNECTING')
  }, [])

  const resynchronize = useCallback(
    async (activeScope: RealtimeScope) => {
      setConnectionState('RESYNCING')
      try {
        const snapshot = await queryClient.fetchQuery<{
          data: AssetTelemetrySnapshot[]
          generatedAt: string
        }>({
          queryFn: () =>
            apiRequest(
              `organizations/${activeScope.organizationId}/sites/${activeScope.siteId}/telemetry/latest`,
            ),
          queryKey: ['telemetry', 'latest', activeScope.organizationId, activeScope.siteId],
          staleTime: 0,
        })
        if (sameSite(scopeRef.current, activeScope)) store.replaceSite(snapshot.data)
        setConnectionState('LIVE')
      } catch {
        setConnectionState('DEGRADED')
      }
    },
    [apiRequest, queryClient, store],
  )

  const subscribe = useCallback(
    (socket: Socket, activeScope: RealtimeScope) => {
      socket
        .timeout(8_000)
        .emit(
          'telemetry.subscribe',
          activeScope,
          (error: Error | null, acknowledgement?: TelemetrySubscriptionAcknowledgement) => {
            if (error || acknowledgement?.siteId !== activeScope.siteId) {
              if (sameSite(scopeRef.current, activeScope)) setConnectionState('DEGRADED')
              return
            }
            if (sameSite(scopeRef.current, activeScope)) void resynchronize(activeScope)
          },
        )
    },
    [resynchronize],
  )

  useEffect(() => {
    if (authStatus !== 'authenticated' || connectionScopeKey === null) {
      socketRef.current?.disconnect()
      socketRef.current = null
      store.clear()
      return
    }

    let cancelled = false
    void getAccessToken().then((token) => {
      if (cancelled || token === null) return
      const socket = io(`${getWebEnvironment().NEXT_PUBLIC_REALTIME_URL}/realtime/v1`, {
        auth: { token },
        reconnection: true,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5_000,
        timeout: 8_000,
        transports: ['websocket'],
      })
      socketRef.current = socket
      socket.on('connect', () => {
        const activeScope = scopeRef.current
        if (activeScope) subscribe(socket, activeScope)
      })
      socket.on('disconnect', () => setConnectionState('DEGRADED'))
      socket.on('connect_error', (error) => {
        setConnectionState('DEGRADED')
        if (error.message !== 'unauthorized') return
        void getAccessToken(true).then((freshToken) => {
          if (!freshToken || cancelled) return
          socket.auth = { token: freshToken }
          socket.connect()
        })
      })
      for (const eventType of [
        'asset.telemetry.updated',
        'asset.operational-status.updated',
        'sensor.quality.updated',
      ] as const) {
        socket.on(eventType, (candidate: unknown) => {
          const parsed = telemetryRealtimeEnvelopeSchema.safeParse(candidate)
          const activeScope = scopeRef.current
          if (
            !parsed.success ||
            !activeScope ||
            parsed.data.organizationId !== activeScope.organizationId ||
            parsed.data.siteId !== activeScope.siteId
          ) {
            return
          }
          store.apply(parsed.data)
        })
      }
      for (const eventType of [
        'alert.created',
        'alert.updated',
        'alert.acknowledged',
        'alert.resolved',
      ] as const) {
        socket.on(eventType, (candidate: unknown) => {
          const parsed = alertRealtimeEnvelopeSchema.safeParse(candidate)
          const activeScope = scopeRef.current
          if (
            !parsed.success ||
            !activeScope ||
            parsed.data.organizationId !== activeScope.organizationId ||
            parsed.data.siteId !== activeScope.siteId
          ) {
            return
          }
          void queryClient.invalidateQueries({
            queryKey: ['alerts', activeScope.organizationId],
          })
        })
      }
      for (const eventType of [
        'incident.created',
        'incident.updated',
        'incident.assigned',
        'incident.mitigated',
        'incident.resolved',
        'incident.event.created',
      ] as const) {
        socket.on(eventType, (candidate: unknown) => {
          const parsed = incidentRealtimeEnvelopeSchema.safeParse(candidate)
          const activeScope = scopeRef.current
          if (
            !parsed.success ||
            !activeScope ||
            parsed.data.organizationId !== activeScope.organizationId ||
            parsed.data.siteId !== activeScope.siteId
          ) {
            return
          }
          void queryClient.invalidateQueries({
            queryKey: ['incidents', activeScope.organizationId],
          })
        })
      }
    })

    return () => {
      cancelled = true
      socketRef.current?.disconnect()
      socketRef.current = null
    }
  }, [authStatus, connectionScopeKey, getAccessToken, queryClient, store, subscribe])

  useEffect(() => {
    const socket = socketRef.current
    if (socket?.connected && scope !== null) subscribe(socket, scope)
  }, [scope, subscribe])

  const displayedConnectionState =
    authStatus === 'authenticated' && scope !== null ? connectionState : 'OFFLINE'
  const value = useMemo(
    () => ({ configure, connectionState: displayedConnectionState, store }),
    [configure, displayedConnectionState, store],
  )
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useTelemetryScope(scope: RealtimeScope | null): TelemetryConnectionState {
  const { configure, connectionState } = useRealtime()
  useEffect(() => {
    configure(scope)
  }, [configure, scope])
  useEffect(() => () => configure(null), [configure])
  return connectionState
}

export function useAssetTelemetry(assetId: string | null): AssetTelemetrySnapshot | null {
  const { store } = useRealtime()
  return useSyncExternalStore(
    useCallback(
      (listener) => (assetId ? store.subscribeAsset(assetId, listener) : () => undefined),
      [assetId, store],
    ),
    useCallback(() => (assetId ? store.getAsset(assetId) : null), [assetId, store]),
    () => null,
  )
}

export function useSiteTelemetry(): readonly AssetTelemetrySnapshot[] {
  const { store } = useRealtime()
  return useSyncExternalStore(store.subscribeSite, store.getSite, () => emptySiteSnapshots)
}

function useRealtime(): RealtimeContextValue {
  const context = useContext(RealtimeContext)
  if (!context) throw new Error('Telemetry realtime hooks require TelemetryRealtimeProvider.')
  return context
}

function sameScope(left: RealtimeScope | null, right: RealtimeScope | null): boolean {
  return (
    sameSite(left, right) && (left?.assetIds.join(',') ?? '') === (right?.assetIds.join(',') ?? '')
  )
}

function sameSite(left: RealtimeScope | null, right: RealtimeScope | null): boolean {
  return left?.organizationId === right?.organizationId && left?.siteId === right?.siteId
}
