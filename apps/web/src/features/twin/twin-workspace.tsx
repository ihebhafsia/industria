'use client'

import { TwinModeControl, TwinToolbar } from '@industria/three/components/twin-toolbar'
import { resolveTwinSelection } from '@industria/three/interaction/selection-state'
import {
  createTwinPlacementDraft,
  isTwinPlacementDirty,
  type TwinPlacementDraft,
  type TwinPlacementSnapshot,
} from '@industria/three/interaction/transform-edit-state'
import {
  createAssetCameraView,
  createFactoryCameraView,
  createZoneCameraView,
} from '@industria/three/utils/camera-view'
import { Button } from '@industria/ui'
import { PanelRightClose, PanelRightOpen, Siren } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type {
  TwinAsset,
  TwinTransform,
  TwinTransformMode,
  TwinZone,
} from '@industria/three/types/twin'
import type { EnergyTwinMetric } from '@industria/types'

import { ErrorState } from '@/components/common/error-state'
import { useAlertTwinQuery } from '@/features/alerts/queries'
import { AssetDetailDrawer } from '@/features/assets/asset-detail-drawer'
import { useUpdateTwinTransformMutation } from '@/features/assets/mutations'
import { useEnergyTwinQuery } from '@/features/energy/queries'
import { useAssetsQuery, useFactoryScope, useZonesQuery } from '@/features/factory/queries'
import { useIncidentQuery, useIncidentReplayQuery } from '@/features/incidents/queries'
import { reconstructIncidentReplay, replayVisualState } from '@/features/incidents/replay-state'
import { useComplianceTwinQuery } from '@/features/inspections/queries'
import { useMaintenanceTwinQuery } from '@/features/maintenance/queries'
import {
  useAssetTelemetry,
  useSiteTelemetry,
  useTelemetryScope,
} from '@/features/telemetry/telemetry-realtime-provider'
import { AlertsTwinLegend } from '@/features/twin/alerts-twin-legend'
import { ComplianceTwinLegend } from '@/features/twin/compliance-twin-legend'
import { EnergyTwinLegend } from '@/features/twin/energy-twin-legend'
import { IncidentReplayControls } from '@/features/twin/incident-replay-controls'
import { LiveTwinLegend } from '@/features/twin/live-twin-legend'
import { MaintenanceTwinLegend } from '@/features/twin/maintenance-twin-legend'
import { TwinEditPanel } from '@/features/twin/twin-edit-panel'
import { TwinInspector } from '@/features/twin/twin-inspector'
import { createTwinHref, resolveImplementedTwinMode } from '@/features/twin/twin-navigation'
import { toTwinAsset, toTwinZone } from '@/features/twin/twin-scene-adapter'
import { TwinViewport } from '@/features/twin/twin-viewport'
import { useReducedMotion } from '@/features/twin/use-reduced-motion'

type CameraIntent =
  | { kind: 'factory'; nonce: number; selectionKey: string | null }
  | { assetId: string; kind: 'asset'; nonce: number }
  | { kind: 'route' }
  | { kind: 'zone'; nonce: number; selectionKey: string | null; zoneId: string }

type ReplayPlayback = {
  cursor: number
  playing: boolean
  sessionKey: string | null
}

function energyHeatColor(intensity: number): string {
  if (intensity >= 0.75) return '#ef5c52'
  if (intensity >= 0.5) return '#e6a93d'
  if (intensity >= 0.25) return '#2bb7a7'
  return '#4b91df'
}

export function TwinWorkspace() {
  const router = useRouter()
  const searchParameters = useSearchParams()
  const scope = useFactoryScope()
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const zones = useZonesQuery(scope.organization?.id, scope.site?.id)
  const liveSnapshots = useSiteTelemetry()
  const [assetBrowserOpen, setAssetBrowserOpen] = useState(false)
  const [cameraIntent, setCameraIntent] = useState<CameraIntent>({ kind: 'route' })
  const [drawerClosedAssetId, setDrawerClosedAssetId] = useState<string | null>(null)
  const [hoveredAssetId, setHoveredAssetId] = useState<string | null>(null)
  const [placementDraft, setPlacementDraft] = useState<TwinPlacementDraft | null>(null)
  const [transformMode, setTransformMode] = useState<TwinTransformMode>('translate')
  const [saveError, setSaveError] = useState<string | null>(null)
  const developmentMode = process.env.NODE_ENV === 'development'
  const [performancePanel, setPerformancePanel] = useState(developmentMode)
  const [energyMetric, setEnergyMetric] = useState<EnergyTwinMetric>('CURRENT_POWER')
  const cameraSequence = useRef(0)
  const reducedMotion = useReducedMotion()
  const mode = resolveImplementedTwinMode(searchParameters.get('mode'))
  const incidentId = searchParameters.get('incident')
  const requestedZoneId = searchParameters.get('zone')
  const highlightedAssetIds = useMemo(
    () =>
      new Set(
        (searchParameters.get('highlight') ?? '')
          .split(',')
          .filter((value) => /^[0-9a-f-]{36}$/i.test(value)),
      ),
    [searchParameters],
  )
  const activeIncidentId = mode === 'INCIDENT' || mode === 'REPLAY' ? incidentId : null
  const maintenance = useMaintenanceTwinQuery(
    scope.organization?.id,
    scope.site?.id,
    mode === 'MAINTENANCE',
  )
  const compliance = useComplianceTwinQuery(
    scope.organization?.id,
    scope.site?.id,
    mode === 'COMPLIANCE',
  )
  const alertSummary = useAlertTwinQuery(scope.organization?.id, scope.site?.id, mode === 'ALERTS')
  const energy = useEnergyTwinQuery(
    scope.organization?.id,
    scope.site?.id,
    energyMetric,
    mode === 'ENERGY',
  )
  const incident = useIncidentQuery(
    scope.organization?.id,
    mode === 'INCIDENT' || mode === 'REPLAY' ? incidentId : null,
  )
  const replay = useIncidentReplayQuery(
    scope.organization?.id,
    mode === 'REPLAY' ? incidentId : null,
  )
  const [replayPlayback, setReplayPlayback] = useState<ReplayPlayback>({
    cursor: 0,
    playing: false,
    sessionKey: null,
  })
  const [replaySpeed, setReplaySpeed] = useState(1)
  const [followIncident, setFollowIncident] = useState(false)
  const followedMarker = useRef<string | null>(null)
  const requestedAssetId = searchParameters.get('asset')
  const canEditTwin = scope.membership?.permissions.includes('asset.update') ?? false
  const requestedEdit = searchParameters.get('edit') === 'true'
  const editMode = canEditTwin && requestedEdit && mode === 'NORMAL'
  const updateTransform = useUpdateTwinTransformMutation(
    scope.organization?.id ?? '',
    scope.site?.id ?? '',
  )

  const maintenanceByAssetId = useMemo(
    () => new Map((maintenance.data?.data ?? []).map((summary) => [summary.assetId, summary])),
    [maintenance.data?.data],
  )
  const complianceByAssetId = useMemo(
    () => new Map((compliance.data?.data ?? []).map((summary) => [summary.assetId, summary])),
    [compliance.data?.data],
  )
  const alertsByAssetId = useMemo(
    () => new Map((alertSummary.data?.data ?? []).map((summary) => [summary.assetId, summary])),
    [alertSummary.data?.data],
  )
  const telemetryByAssetId = useMemo(
    () => new Map(liveSnapshots.map((snapshot) => [snapshot.assetId, snapshot])),
    [liveSnapshots],
  )
  const energyByAssetId = useMemo(() => {
    const summaries = energy.data?.assets ?? []
    if (energyMetric !== 'CURRENT_POWER') {
      return new Map(summaries.map((summary) => [summary.assetId, summary]))
    }
    const withRealtime = summaries.map((summary) => {
      const snapshot = telemetryByAssetId.get(summary.assetId)
      const power = snapshot?.readings.reduce<number | null>((total, reading) => {
        if (
          reading.measurement !== 'power' ||
          typeof reading.value !== 'number' ||
          ['BAD', 'STALE', 'NO_DATA'].includes(reading.health)
        ) {
          return total
        }
        return (total ?? 0) + reading.value
      }, null)
      return power === null || power === undefined
        ? summary
        : { ...summary, currentPowerKw: power, value: power }
    })
    const maximumValue = Math.max(0, ...withRealtime.map(({ value }) => value ?? 0))
    return new Map(
      withRealtime.map((summary) => [
        summary.assetId,
        {
          ...summary,
          intensity:
            summary.value === null || maximumValue === 0 ? 0 : summary.value / maximumValue,
        },
      ]),
    )
  }, [energy.data?.assets, energyMetric, telemetryByAssetId])
  const replaySessionKey = replay.data
    ? `${replay.data.incident.id}:${replay.data.window.from}:${replay.data.window.to}`
    : null
  const replayWindowStart = replay.data ? new Date(replay.data.window.from).getTime() : 0
  const replayCursor =
    replayPlayback.sessionKey === replaySessionKey ? replayPlayback.cursor : replayWindowStart
  const replayPlaying =
    replayPlayback.sessionKey === replaySessionKey ? replayPlayback.playing : false
  const setReplayCursor = useCallback(
    (cursor: number) => {
      if (!replaySessionKey) return
      setReplayPlayback((current) => ({
        cursor,
        playing: current.sessionKey === replaySessionKey ? current.playing : false,
        sessionKey: replaySessionKey,
      }))
    },
    [replaySessionKey],
  )
  const setReplayPlaying = useCallback(
    (playing: boolean) => {
      if (!replaySessionKey) return
      setReplayPlayback((current) => ({
        cursor: current.sessionKey === replaySessionKey ? current.cursor : replayWindowStart,
        playing,
        sessionKey: replaySessionKey,
      }))
    },
    [replaySessionKey, replayWindowStart],
  )
  const sceneAssets = useMemo(
    () =>
      (assets.data?.data ?? [])
        .map((asset) =>
          toTwinAsset(
            asset,
            maintenanceByAssetId.get(asset.id),
            complianceByAssetId.get(asset.id),
            telemetryByAssetId.get(asset.id),
            alertsByAssetId.get(asset.id),
          ),
        )
        .filter((asset): asset is TwinAsset => asset !== null)
        .map((asset) => {
          const energySummary = energyByAssetId.get(asset.id)
          return {
            ...asset,
            aiHighlighted: highlightedAssetIds.has(asset.id),
            energyIntensity: energySummary?.intensity ?? 0,
            energyUnit: energySummary?.valueUnit ?? 'kW',
            energyValue: energySummary?.value ?? null,
          }
        }),
    [
      alertsByAssetId,
      assets.data?.data,
      complianceByAssetId,
      energyByAssetId,
      highlightedAssetIds,
      maintenanceByAssetId,
      telemetryByAssetId,
    ],
  )
  const affectedAssetIds = useMemo(
    () => new Set((incident.data?.assets ?? []).map(({ asset }) => asset.id)),
    [incident.data?.assets],
  )
  const replayState = useMemo(
    () =>
      replay.data && replayCursor > 0
        ? reconstructIncidentReplay(replay.data.source, new Date(replayCursor).toISOString())
        : null,
    [replay.data, replayCursor],
  )
  const sceneZones = useMemo(() => {
    const valuesByZone = new Map<string, number>()
    for (const summary of energyByAssetId.values()) {
      valuesByZone.set(
        summary.zoneId,
        (valuesByZone.get(summary.zoneId) ?? 0) + (summary.value ?? 0),
      )
    }
    const maximum = Math.max(0, ...valuesByZone.values())
    return (zones.data?.data ?? [])
      .map(toTwinZone)
      .filter((zone): zone is TwinZone => zone !== null)
      .map((zone) =>
        mode === 'ENERGY' && maximum > 0
          ? {
              ...zone,
              layout: {
                ...zone.layout,
                color: energyHeatColor((valuesByZone.get(zone.id) ?? 0) / maximum),
              },
            }
          : zone,
      )
  }, [energyByAssetId, mode, zones.data?.data])
  const assetById = useMemo(
    () => new Map((assets.data?.data ?? []).map((asset) => [asset.id, asset])),
    [assets.data?.data],
  )
  const sceneAssetById = useMemo(
    () => new Map(sceneAssets.map((asset) => [asset.id, asset])),
    [sceneAssets],
  )
  const zoneById = useMemo(
    () => new Map((zones.data?.data ?? []).map((zone) => [zone.id, zone.name])),
    [zones.data?.data],
  )
  const availableAssetIds = useMemo(() => new Set(assetById.keys()), [assetById])
  const resolvedAssetId = assets.isSuccess
    ? resolveTwinSelection(requestedAssetId, availableAssetIds)
    : null
  const realtimeScope = useMemo(
    () =>
      scope.organization && scope.site && mode !== 'REPLAY'
        ? {
            assetIds: resolvedAssetId ? [resolvedAssetId] : [],
            organizationId: scope.organization.id,
            siteId: scope.site.id,
          }
        : null,
    [mode, resolvedAssetId, scope.organization, scope.site],
  )
  const telemetryConnectionState = useTelemetryScope(realtimeScope)
  const selectedTelemetry = useAssetTelemetry(resolvedAssetId)

  useEffect(() => {
    if (mode !== 'REPLAY' || !replayPlaying || !replay.data || !replaySessionKey) return
    const limit = new Date(replay.data.window.to).getTime()
    const timer = window.setInterval(() => {
      setReplayPlayback((current) => {
        const currentCursor =
          current.sessionKey === replaySessionKey ? current.cursor : replayWindowStart
        const cursor = Math.min(limit, currentCursor + 100 * replaySpeed)
        return {
          cursor,
          playing: cursor < limit,
          sessionKey: replaySessionKey,
        }
      })
    }, 100)
    return () => window.clearInterval(timer)
  }, [mode, replay.data, replayPlaying, replaySessionKey, replaySpeed, replayWindowStart])

  useEffect(() => {
    if (!followIncident || !replay.data || replayCursor <= 0) return
    const marker = replay.data.markers
      .filter((candidate) => new Date(candidate.at).getTime() <= replayCursor)
      .at(-1)
    if (!marker || marker.id === followedMarker.current) return
    followedMarker.current = marker.id
    const asset = sceneAssetById.get(marker.assetId)
    if (!asset) return
    cameraSequence.current += 1
    setCameraIntent({ assetId: asset.id, kind: 'asset', nonce: cameraSequence.current })
  }, [followIncident, replay.data, replayCursor, sceneAssetById])

  const committedPlacement = useMemo<TwinPlacementSnapshot | null>(() => {
    if (!resolvedAssetId) return null
    const asset = assetById.get(resolvedAssetId)
    const sceneAsset = sceneAssetById.get(resolvedAssetId)
    if (!asset || !sceneAsset) return null
    return {
      assetId: asset.id,
      assetVersion: asset.version,
      transform: sceneAsset.transform,
      zoneId: asset.zoneId,
    }
  }, [assetById, resolvedAssetId, sceneAssetById])
  const effectiveDraft = useMemo(
    () =>
      !editMode || committedPlacement === null
        ? null
        : placementDraft?.assetId === committedPlacement.assetId
          ? placementDraft
          : createTwinPlacementDraft(committedPlacement),
    [committedPlacement, editMode, placementDraft],
  )
  const dirty = isTwinPlacementDirty(effectiveDraft, committedPlacement)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (!assets.isSuccess) return
    if (requestedAssetId !== null && resolvedAssetId === null) {
      router.replace(createTwinHref(null, mode, editMode, activeIncidentId), { scroll: false })
    }
  }, [
    activeIncidentId,
    assets.isSuccess,
    editMode,
    mode,
    requestedAssetId,
    resolvedAssetId,
    router,
  ])

  useEffect(() => {
    if (assets.isSuccess && mode !== 'NORMAL' && requestedEdit) {
      router.replace(createTwinHref(resolvedAssetId, mode, false, activeIncidentId), {
        scroll: false,
      })
    }
  }, [activeIncidentId, assets.isSuccess, mode, requestedEdit, resolvedAssetId, router])

  const selectAsset = useCallback(
    (assetId: string) => {
      if (dirty && effectiveDraft?.assetId !== assetId) {
        setSaveError('Save or cancel the current placement before selecting another Asset.')
        return
      }
      cameraSequence.current += 1
      setCameraIntent({ assetId, kind: 'asset', nonce: cameraSequence.current })
      setDrawerClosedAssetId(null)
      setAssetBrowserOpen(false)
      router.replace(createTwinHref(assetId, mode, editMode, activeIncidentId), { scroll: false })
    },
    [activeIncidentId, dirty, editMode, effectiveDraft?.assetId, mode, router],
  )

  const clearSelection = useCallback(() => {
    setCameraIntent({ kind: 'route' })
    setDrawerClosedAssetId(null)
    if (dirty) return
    router.replace(createTwinHref(null, mode, editMode, activeIncidentId), { scroll: false })
  }, [activeIncidentId, dirty, editMode, mode, router])

  const updateDraftTransform = useCallback(
    (assetId: string, transform: TwinTransform) => {
      setPlacementDraft((current) =>
        current?.assetId === assetId
          ? { ...current, transform }
          : effectiveDraft?.assetId === assetId
            ? { ...effectiveDraft, transform }
            : current,
      )
      setSaveError(null)
    },
    [effectiveDraft],
  )

  function toggleEditMode() {
    if (dirty) {
      setSaveError('Save or cancel placement changes before leaving Twin Edit Mode.')
      return
    }
    router.replace(createTwinHref(resolvedAssetId, mode, !editMode, activeIncidentId), {
      scroll: false,
    })
  }

  function changeMode(nextMode: typeof mode) {
    if (dirty) {
      setSaveError('Save or cancel placement changes before changing Twin mode.')
      return
    }
    const nextIncidentId = nextMode === 'INCIDENT' || nextMode === 'REPLAY' ? incidentId : null
    router.replace(createTwinHref(resolvedAssetId, nextMode, false, nextIncidentId), {
      scroll: false,
    })
  }

  function cancelPlacement() {
    if (committedPlacement) setPlacementDraft(createTwinPlacementDraft(committedPlacement))
    setSaveError(null)
  }

  async function savePlacement() {
    if (!effectiveDraft || !dirty) return
    setSaveError(null)
    try {
      const saved = await updateTransform.mutateAsync({
        assetId: effectiveDraft.assetId,
        input: {
          expectedVersion: effectiveDraft.assetVersion,
          transform: effectiveDraft.transform,
          zoneId: effectiveDraft.zoneId,
        },
      })
      const nextSceneAsset = toTwinAsset(
        saved,
        maintenanceByAssetId.get(saved.id),
        complianceByAssetId.get(saved.id),
        telemetryByAssetId.get(saved.id),
        alertsByAssetId.get(saved.id),
      )
      if (nextSceneAsset) {
        setPlacementDraft(
          createTwinPlacementDraft({
            assetId: saved.id,
            assetVersion: saved.version,
            transform: nextSceneAsset.transform,
            zoneId: saved.zoneId,
          }),
        )
      }
    } catch (cause: unknown) {
      setSaveError(
        cause instanceof Error
          ? cause.message
          : 'Placement was not saved. The committed Twin remains unchanged.',
      )
    }
  }

  function focusFactory() {
    cameraSequence.current += 1
    setCameraIntent({
      kind: 'factory',
      nonce: cameraSequence.current,
      selectionKey: resolvedAssetId,
    })
  }

  function focusSelectedAsset() {
    if (!resolvedAssetId) return
    cameraSequence.current += 1
    setCameraIntent({
      assetId: resolvedAssetId,
      kind: 'asset',
      nonce: cameraSequence.current,
    })
  }

  function focusZone(zoneId: string) {
    if (!sceneZones.some((zone) => zone.id === zoneId)) return
    cameraSequence.current += 1
    setCameraIntent({
      kind: 'zone',
      nonce: cameraSequence.current,
      selectionKey: resolvedAssetId,
      zoneId,
    })
  }

  const selectedAsset = resolvedAssetId ? assetById.get(resolvedAssetId) : undefined
  const selectedSceneAsset = resolvedAssetId ? sceneAssetById.get(resolvedAssetId) : undefined
  const cameraIntentMatchesRoute =
    cameraIntent.kind === 'route' ||
    (cameraIntent.kind === 'asset'
      ? cameraIntent.assetId === resolvedAssetId
      : cameraIntent.selectionKey === resolvedAssetId)
  const cameraView = useMemo(() => {
    if (!cameraIntentMatchesRoute || cameraIntent.kind === 'route') {
      return selectedSceneAsset
        ? createAssetCameraView(selectedSceneAsset)
        : createFactoryCameraView()
    }

    if (cameraIntent.kind === 'zone') {
      const zone = sceneZones.find((candidate) => candidate.id === cameraIntent.zoneId)
      if (zone) return createZoneCameraView(zone, `zone:${zone.id}:${cameraIntent.nonce}`)
    }

    if (cameraIntent.kind === 'asset') {
      const asset = sceneAssetById.get(cameraIntent.assetId)
      if (asset) return createAssetCameraView(asset, `asset:${asset.id}:${cameraIntent.nonce}`)
    }

    return createFactoryCameraView(
      cameraIntent.kind === 'factory' ? `factory:${cameraIntent.nonce}` : 'factory',
    )
  }, [cameraIntent, cameraIntentMatchesRoute, sceneAssetById, sceneZones, selectedSceneAsset])
  const indicatedZoneId =
    cameraIntentMatchesRoute && cameraIntent.kind === 'zone'
      ? cameraIntent.zoneId
      : (effectiveDraft?.zoneId ??
        selectedSceneAsset?.zoneId ??
        (sceneZones.some(({ id }) => id === requestedZoneId) ? requestedZoneId : null))
  const detailOpen = resolvedAssetId !== null && drawerClosedAssetId !== resolvedAssetId
  const renderedAssets = useMemo(() => {
    const placed =
      !editMode || effectiveDraft === null
        ? sceneAssets
        : sceneAssets.map((asset) =>
            asset.id === effectiveDraft.assetId
              ? { ...asset, transform: effectiveDraft.transform, zoneId: effectiveDraft.zoneId }
              : asset,
          )
    if (mode !== 'INCIDENT' && mode !== 'REPLAY') return placed
    const severity = incident.data?.severity ?? replay.data?.incident.severity ?? null
    const primaryAssetId = incident.data?.primaryAssetId ?? replay.data?.incident.primaryAssetId
    const linked =
      mode === 'INCIDENT'
        ? affectedAssetIds
        : new Set((replay.data?.source.assets ?? []).map((asset) => asset.id))
    return placed.map((asset) => ({
      ...asset,
      incidentSeverity: linked.has(asset.id) ? severity : null,
      incidentVisualState: !linked.has(asset.id)
        ? ('SECONDARY' as const)
        : asset.id === primaryAssetId
          ? ('PRIMARY' as const)
          : ('AFFECTED' as const),
      replayVisualState:
        mode === 'REPLAY' && replayState ? replayVisualState(asset.id, replayState) : 'SECONDARY',
    }))
  }, [
    affectedAssetIds,
    editMode,
    effectiveDraft,
    incident.data,
    mode,
    replay.data,
    replayState,
    sceneAssets,
  ])
  const loading =
    scope.currentUser.isPending ||
    scope.sites.isPending ||
    assets.isPending ||
    zones.isPending ||
    (mode === 'MAINTENANCE' && maintenance.isPending) ||
    (mode === 'COMPLIANCE' && compliance.isPending) ||
    (mode === 'ALERTS' && alertSummary.isPending) ||
    (mode === 'ENERGY' && energy.isPending) ||
    ((mode === 'INCIDENT' || mode === 'REPLAY') && incidentId !== null && incident.isPending) ||
    (mode === 'REPLAY' && incidentId !== null && replay.isPending)
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    assets.isError ||
    zones.isError ||
    (mode === 'MAINTENANCE' && maintenance.isError) ||
    (mode === 'COMPLIANCE' && compliance.isError) ||
    (mode === 'ALERTS' && alertSummary.isError) ||
    (mode === 'ENERGY' && energy.isError) ||
    ((mode === 'INCIDENT' || mode === 'REPLAY') && incidentId !== null && incident.isError) ||
    (mode === 'REPLAY' && incidentId !== null && replay.isError)
  const unplacedAssetCount = (assets.data?.data.length ?? 0) - sceneAssets.length

  return (
    <div className="h-[calc(100svh-4rem)] min-h-[38rem] p-3 sm:p-4">
      <section
        aria-label="Digital Twin workspace"
        className="twin-grid relative h-full overflow-hidden rounded-xl border border-slate-600/70 text-slate-100 shadow-[0_12px_40px_rgba(15,23,42,0.16)]"
      >
        <div className="absolute inset-0">
          {loading ? (
            <div
              className="grid size-full place-items-center bg-slate-900 text-sm text-slate-400"
              role="status"
            >
              Loading factory placement data...
            </div>
          ) : null}
          {failed ? (
            <div className="grid size-full place-items-center bg-slate-900 p-8 text-slate-900">
              <div className="bg-card max-w-lg rounded-lg border shadow-xl">
                <ErrorState
                  onRetry={() => {
                    void scope.currentUser.refetch()
                    void scope.sites.refetch()
                    void assets.refetch()
                    void zones.refetch()
                    if (mode === 'MAINTENANCE') void maintenance.refetch()
                    if (mode === 'COMPLIANCE') void compliance.refetch()
                    if (mode === 'ALERTS') void alertSummary.refetch()
                    if (mode === 'ENERGY') void energy.refetch()
                    if (mode === 'INCIDENT' || mode === 'REPLAY') void incident.refetch()
                    if (mode === 'REPLAY') void replay.refetch()
                  }}
                  title="Factory scene data unavailable"
                />
              </div>
            </div>
          ) : null}
          {!loading && !failed ? (
            <TwinViewport
              activeZoneId={indicatedZoneId}
              assets={renderedAssets}
              cameraView={cameraView}
              editableAssetId={editMode ? resolvedAssetId : null}
              hoveredAssetId={hoveredAssetId}
              mode={mode}
              onClearSelection={clearSelection}
              onHoverAsset={setHoveredAssetId}
              onSelectAsset={selectAsset}
              onTransformChange={updateDraftTransform}
              performancePanel={performancePanel}
              reducedMotion={reducedMotion}
              selectedAssetId={resolvedAssetId}
              transformMode={transformMode}
              zones={sceneZones}
            />
          ) : null}
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 bg-gradient-to-b from-slate-950/78 to-transparent p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-[0.6875rem] font-semibold tracking-[0.12em] text-slate-300 uppercase">
              <span className="size-1.5 rounded-full bg-blue-400" />
              {scope.site?.code ?? 'SITE'} / {mode} /{' '}
              {mode === 'REPLAY' ? 'Historical projection' : 'Database placement'}
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-[-0.025em] text-white sm:text-2xl">
              {scope.site?.name ?? 'Digital Twin'}
            </h1>
            {unplacedAssetCount > 0 ? (
              <p className="mt-1 text-xs text-amber-300">
                {unplacedAssetCount} asset{unplacedAssetCount === 1 ? '' : 's'} excluded by invalid
                scene transforms
              </p>
            ) : null}
          </div>
          <Button
            aria-label={assetBrowserOpen ? 'Hide Asset browser' : 'Show Asset browser'}
            aria-pressed={assetBrowserOpen}
            className="pointer-events-auto border-white/15 bg-slate-950/55 text-slate-100 hover:bg-slate-800 hover:text-white"
            onClick={() => setAssetBrowserOpen((current) => !current)}
            size="icon"
            variant="outline"
          >
            {assetBrowserOpen ? (
              <PanelRightClose aria-hidden="true" className="size-4" />
            ) : (
              <PanelRightOpen aria-hidden="true" className="size-4" />
            )}
          </Button>
        </div>

        <TwinModeControl mode={mode} onModeChange={changeMode} />

        {(mode === 'INCIDENT' || mode === 'REPLAY') && incidentId === null && !loading ? (
          <div className="pointer-events-auto absolute top-1/2 left-1/2 z-30 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-amber-300/30 bg-slate-950/94 p-6 text-center shadow-2xl">
            <Siren aria-hidden="true" className="mx-auto size-6 text-amber-300" />
            <h2 className="mt-3 font-semibold text-white">Select an incident first</h2>
            <p className="mt-2 text-sm text-slate-400">
              Open an incident record to load its affected-asset view or historical replay.
            </p>
            <Button asChild className="mt-4">
              <Link href="/incidents">Open incidents</Link>
            </Button>
          </div>
        ) : null}

        {mode === 'INCIDENT' && incident.data ? (
          <div className="pointer-events-none absolute bottom-20 left-4 z-20 max-w-sm rounded-lg border border-white/12 bg-slate-950/82 p-3 shadow-xl backdrop-blur-sm">
            <p className="font-mono text-[0.625rem] font-semibold tracking-[0.12em] text-amber-300 uppercase">
              Incident scope
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {incident.data.reference} · {incident.data.title}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Primary asset has the strongest marker; linked assets remain emphasized and unrelated
              assets are dimmed.
            </p>
          </div>
        ) : null}

        {mode === 'REPLAY' && replay.data ? (
          <div className="pointer-events-none absolute top-36 left-1/2 z-30 -translate-x-1/2 rounded-md border border-amber-300/45 bg-amber-400/15 px-4 py-2 text-center shadow-xl backdrop-blur-sm">
            <p className="font-mono text-xs font-bold tracking-[0.16em] text-amber-100 uppercase">
              Replay — not live
            </p>
            <p className="mt-0.5 text-[0.625rem] text-amber-200/80">
              Historical state only · live mutations disabled ·{' '}
              {replayState?.incidentStatus ?? 'OPEN'}
            </p>
          </div>
        ) : null}

        {mode === 'MAINTENANCE' && !loading && !failed ? (
          <MaintenanceTwinLegend generatedAt={maintenance.data?.generatedAt} />
        ) : null}
        {mode === 'COMPLIANCE' && !loading && !failed ? (
          <ComplianceTwinLegend generatedAt={compliance.data?.generatedAt} />
        ) : null}
        {mode === 'ALERTS' && !loading && !failed ? (
          <AlertsTwinLegend generatedAt={alertSummary.data?.generatedAt} />
        ) : null}
        {mode === 'ENERGY' && !loading && !failed ? (
          <EnergyTwinLegend
            generatedAt={energy.data?.generatedAt}
            maximumValue={Math.max(
              0,
              ...[...energyByAssetId.values()].map(({ value }) => value ?? 0),
            )}
            metric={energyMetric}
            onMetricChange={setEnergyMetric}
          />
        ) : null}
        {mode === 'LIVE' && !loading && !failed ? (
          <LiveTwinLegend connectionState={telemetryConnectionState} />
        ) : null}

        {!loading && !failed && mode !== 'REPLAY' ? (
          <TwinToolbar
            assetBrowserOpen={assetBrowserOpen}
            canEditLayout={canEditTwin && mode === 'NORMAL'}
            canFocusSelected={resolvedAssetId !== null && sceneAssetById.has(resolvedAssetId)}
            onFitFactory={focusFactory}
            onFocusSelected={focusSelectedAsset}
            onFocusZone={focusZone}
            onResetCamera={focusFactory}
            onToggleAssetBrowser={() => setAssetBrowserOpen((current) => !current)}
            onToggleEdit={toggleEditMode}
            onTogglePerformance={() => setPerformancePanel((current) => !current)}
            performanceEnabled={performancePanel}
            performanceToggleVisible={developmentMode}
            zones={sceneZones}
            editMode={editMode}
          />
        ) : null}

        {mode === 'REPLAY' && replay.data && replayCursor > 0 ? (
          <IncidentReplayControls
            cursor={replayCursor}
            followIncident={followIncident}
            markers={replay.data.markers}
            onCursorChange={(cursor) => {
              setReplayCursor(cursor)
              setReplayPlaying(false)
            }}
            onFollowChange={setFollowIncident}
            onMarker={(marker) => {
              setReplayCursor(new Date(marker.at).getTime())
              setReplayPlaying(false)
              if (!followIncident) return
              const asset = sceneAssetById.get(marker.assetId)
              if (!asset) return
              cameraSequence.current += 1
              setCameraIntent({ assetId: asset.id, kind: 'asset', nonce: cameraSequence.current })
            }}
            onPlayingChange={setReplayPlaying}
            onRestart={() => {
              setReplayCursor(new Date(replay.data!.window.from).getTime())
              setReplayPlaying(false)
              followedMarker.current = null
            }}
            onSpeedChange={setReplaySpeed}
            playing={replayPlaying}
            speed={replaySpeed}
            window={replay.data.window}
          />
        ) : null}

        {assetBrowserOpen && !editMode ? (
          <TwinInspector
            assets={assets.data?.data ?? []}
            alertsByAssetId={alertsByAssetId}
            complianceByAssetId={complianceByAssetId}
            error={assets.isError}
            loading={assets.isPending}
            maintenanceByAssetId={maintenanceByAssetId}
            telemetryByAssetId={telemetryByAssetId}
            energyByAssetId={energyByAssetId}
            mode={mode}
            onRetry={() => void assets.refetch()}
            onSelect={selectAsset}
            selectedAssetId={resolvedAssetId}
            zoneById={zoneById}
          />
        ) : null}

        {editMode ? (
          <TwinEditPanel
            asset={selectedAsset}
            dirty={dirty}
            draft={effectiveDraft}
            error={saveError}
            onCancel={cancelPlacement}
            onSave={() => void savePlacement()}
            onTransformChange={(transform) => {
              if (resolvedAssetId) updateDraftTransform(resolvedAssetId, transform)
            }}
            onTransformModeChange={setTransformMode}
            onZoneChange={(nextZoneId) => {
              setPlacementDraft((current) => {
                const base =
                  current !== null && current.assetId === effectiveDraft?.assetId
                    ? current
                    : effectiveDraft
                return base === null ? current : { ...base, zoneId: nextZoneId }
              })
              setSaveError(null)
            }}
            saving={updateTransform.isPending}
            transformMode={transformMode}
            zones={zones.data?.data ?? []}
          />
        ) : null}

        {mode !== 'REPLAY' ? (
          <AssetDetailDrawer
            assetId={resolvedAssetId}
            onOpenChange={(open) => {
              setDrawerClosedAssetId(open ? null : resolvedAssetId)
            }}
            open={detailOpen && !editMode}
            organizationId={scope.organization?.id}
            telemetryConnectionState={telemetryConnectionState}
            telemetrySnapshot={selectedTelemetry}
            zoneName={selectedAsset ? zoneById.get(selectedAsset.zoneId) : undefined}
            {...(mode === 'MAINTENANCE'
              ? {
                  maintenanceSummary: resolvedAssetId
                    ? (maintenanceByAssetId.get(resolvedAssetId) ?? null)
                    : null,
                }
              : {})}
            {...(mode === 'COMPLIANCE'
              ? {
                  complianceSummary: resolvedAssetId
                    ? (complianceByAssetId.get(resolvedAssetId) ?? null)
                    : null,
                }
              : {})}
            {...(mode === 'ENERGY'
              ? {
                  energySharePercent: resolvedAssetId
                    ? ((energyByAssetId.get(resolvedAssetId)?.energyTodayKwh ?? 0) /
                        Math.max(
                          1,
                          [...energyByAssetId.values()].reduce(
                            (total, summary) => total + summary.energyTodayKwh,
                            0,
                          ),
                        )) *
                      100
                    : 0,
                  energySummary: resolvedAssetId
                    ? (energyByAssetId.get(resolvedAssetId) ?? null)
                    : null,
                }
              : {})}
          />
        ) : null}
      </section>
    </div>
  )
}
