export { AssetMesh } from './assets/asset-mesh'
export { AssetRenderer } from './assets/asset-renderer'
export { CameraController } from './camera/camera-controller'
export { FactoryCanvas } from './components/factory-canvas'
export { TwinPerformanceMonitor } from './components/twin-performance-monitor'
export { TwinModeControl, TwinToolbar } from './components/twin-toolbar'
export { ZoneRenderer } from './components/zone-renderer'
export { getAssetVisualState } from './effects/asset-visual-state'
export { FactoryBuilding } from './environment/factory-building'
export { FactoryEnvironment } from './environment/factory-environment'
export { FactoryFloor } from './environment/factory-floor'
export { getDefaultZoneLayout } from './environment/zone-layout'
export { AssetSelection } from './interaction/asset-selection'
export { AssetTransformControl } from './interaction/asset-transform-control'
export {
  initialTwinSelectionState,
  resolveTwinSelection,
  twinSelectionReducer,
} from './interaction/selection-state'
export {
  createTwinPlacementDraft,
  isTwinPlacementDirty,
  type TwinPlacementDraft,
  type TwinPlacementSnapshot,
} from './interaction/transform-edit-state'
export { AssetLabel } from './labels/asset-label'
export {
  createAssetCameraView,
  createFactoryCameraView,
  createZoneCameraView,
} from './utils/camera-view'
export { getAssetDimensions, getAssetVisualKind, parseTwinTransform } from './utils/twin-transform'
export {
  IMPLEMENTED_TWIN_MODES,
  TWIN_MODES,
  type AssetVisualKind,
  type CameraView,
  type TwinAsset,
  type TwinMode,
  type TwinMaintenanceVisualState,
  type TwinOperationalStatus,
  type TwinRendererSnapshot,
  type TwinTransform,
  type TwinTransformMode,
  type TwinZone,
  type TwinZoneLayout,
  type Vector3Tuple,
} from './types/twin'

/** This package is presentation-only. Domain truth and authorization remain outside the scene. */
export const DIGITAL_TWIN_PACKAGE_SCOPE = 'presentation-only' as const
