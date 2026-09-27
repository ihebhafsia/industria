import type { TwinZoneLayout } from '../types/twin'

const ZONE_LAYOUTS: Readonly<Record<string, TwinZoneLayout>> = {
  MAINT: {
    center: [0, 0.02, 11],
    color: '#657386',
    labelPosition: [-9.6, 0.16, 9.45],
    size: [21, 4],
  },
  PROD: {
    center: [-2.5, 0.02, -3],
    color: '#397fba',
    labelPosition: [-9.8, 0.16, -6.25],
    size: [16, 8],
  },
  STOR: {
    center: [7.5, 0.02, 4.5],
    color: '#c28b35',
    labelPosition: [5, 0.16, 1.1],
    size: [6, 8],
  },
  UTIL: {
    center: [-3, 0.02, 5],
    color: '#3d916e',
    labelPosition: [-9.8, 0.16, 2.05],
    size: [15, 7],
  },
}

export function getDefaultZoneLayout(zoneCode: string): TwinZoneLayout | null {
  const layout = ZONE_LAYOUTS[zoneCode.toUpperCase()]
  if (!layout) return null

  return {
    center: [...layout.center],
    color: layout.color,
    labelPosition: [...layout.labelPosition],
    size: [...layout.size],
  }
}
