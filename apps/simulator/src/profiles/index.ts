import { compressorProfile } from './compressor'
import { electricalCabinetProfile } from './electrical-cabinet'
import { hvacProfile } from './hvac'
import { productionMachineProfile } from './production-machine'
import { tankProfile } from './tank'

import type { MachineProfile, MachineProfileKind } from './types'

export type { MachineProfile, MachineProfileKind, SensorDefinition } from './types'

export const machineProfiles = {
  COMPRESSOR: compressorProfile,
  ELECTRICAL_CABINET: electricalCabinetProfile,
  HVAC: hvacProfile,
  PRODUCTION_MACHINE: productionMachineProfile,
  TANK: tankProfile,
} as const satisfies Record<MachineProfileKind, MachineProfile>
