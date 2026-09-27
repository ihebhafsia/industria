import { ENERGY_INTERVALS, ENERGY_TWIN_METRICS } from '@industria/types'
import { z } from 'zod'

export const energyIntervalSchema = z.enum(ENERGY_INTERVALS)
export const energyTwinMetricSchema = z.enum(ENERGY_TWIN_METRICS)
