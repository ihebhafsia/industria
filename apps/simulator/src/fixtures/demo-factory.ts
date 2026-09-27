import { machineProfiles, type MachineProfile, type MachineProfileKind } from '../profiles'

import type { SimulatorScenario } from '@industria/types'

export const DEMO_ORGANIZATION_KEY = 'org_industria_demo'
export const DEMO_SITE_KEY = 'site_sousse_factory'

export interface SimulatedAsset {
  assetCode: string
  assetKey: string
  name: string
  profile: MachineProfile
}

interface AssetFixture {
  assetCode: string
  assetKey: string
  name: string
  profileKind: MachineProfileKind
}

const assetFixtures: readonly AssetFixture[] = [
  {
    assetCode: 'M01',
    assetKey: 'asset_m01',
    name: 'Injection Machine 01',
    profileKind: 'PRODUCTION_MACHINE',
  },
  {
    assetCode: 'M02',
    assetKey: 'asset_m02',
    name: 'Injection Machine 02',
    profileKind: 'PRODUCTION_MACHINE',
  },
  {
    assetCode: 'C01',
    assetKey: 'asset_c01',
    name: 'Air Compressor',
    profileKind: 'COMPRESSOR',
  },
  {
    assetCode: 'HVAC01',
    assetKey: 'asset_hvac01',
    name: 'HVAC Unit',
    profileKind: 'HVAC',
  },
  {
    assetCode: 'T01',
    assetKey: 'asset_t01',
    name: 'Storage Tank',
    profileKind: 'TANK',
  },
  {
    assetCode: 'E01',
    assetKey: 'asset_e01',
    name: 'Electrical Cabinet',
    profileKind: 'ELECTRICAL_CABINET',
  },
]

export const simulatedAssets: readonly SimulatedAsset[] = assetFixtures.map((asset) => ({
  assetCode: asset.assetCode,
  assetKey: asset.assetKey,
  name: asset.name,
  profile: machineProfiles[asset.profileKind],
}))

export const uninstrumentedDemoAssets = [
  { assetCode: 'R01', name: 'Industrial Robot' },
  { assetCode: 'D01', name: 'Automatic Door' },
] as const

export function findSimulatedAsset(assetCode: string): SimulatedAsset | undefined {
  const normalizedCode = assetCode.trim().toUpperCase()
  return simulatedAssets.find((asset) => asset.assetCode === normalizedCode)
}

export function assertScenarioSupported(asset: SimulatedAsset, scenario: SimulatorScenario): void {
  if (!asset.profile.supportedScenarios.includes(scenario)) {
    throw new Error(
      `Scenario ${scenario} is not supported by ${asset.assetCode} (${asset.profile.kind})`,
    )
  }
}
