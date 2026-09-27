export const ENERGY_INTERVALS = ['15m', 'hour', 'day', 'month'] as const
export const ENERGY_TWIN_METRICS = ['CURRENT_POWER', 'ENERGY_TODAY', 'ENERGY_MONTH'] as const
export const ENERGY_DATA_QUALITY_STATES = ['GOOD', 'PARTIAL', 'INSUFFICIENT'] as const

export type EnergyInterval = (typeof ENERGY_INTERVALS)[number]
export type EnergyTwinMetric = (typeof ENERGY_TWIN_METRICS)[number]
export type EnergyDataQualityState = (typeof ENERGY_DATA_QUALITY_STATES)[number]

export interface EnergyDataQuality {
  badSampleCount: number
  coverageRatio: number
  gapCount: number
  sampleCount: number
  status: EnergyDataQualityState
  uncertainSampleCount: number
}

export interface EnergyCurrentAssetDemand {
  assetCode: string
  assetId: string
  assetName: string
  currentPowerKw: number | null
  latestAt: string | null
  quality: 'GOOD' | 'UNCERTAIN' | 'BAD' | 'STALE' | 'NO_DATA'
  zoneId: string
  zoneName: string
}

export interface EnergyCurrentZoneDemand {
  currentPowerKw: number
  measuredAssetCount: number
  staleAssetCount: number
  zoneId: string
  zoneName: string
}

export interface EnergyCurrentDemand {
  assets: EnergyCurrentAssetDemand[]
  calculatedAt: string
  currentDemandKw: number
  excludedBadSensorCount: number
  excludedStaleSensorCount: number
  quality: EnergyDataQualityState
  siteId: string
  zones: EnergyCurrentZoneDemand[]
}

export interface EnergyTimelinePoint {
  avgPowerKw: number
  bucketEnd: string
  bucketStart: string
  energyKwh: number
  maxPowerKw: number
  quality: EnergyDataQuality
}

export interface EnergyDimensionSummary {
  assetCode?: string
  assetId?: string
  assetName?: string
  avgPowerKw: number
  currentPowerKw?: number | null
  energyKwh: number
  maxPowerKw: number
  percentage: number
  quality: EnergyDataQuality
  zoneId?: string
  zoneName?: string
}

export interface EnergyPeakPeriod {
  demandKw: number
  endedAt: string
  startedAt: string
}

export interface EnergyBaselineComparison {
  actualKwh: number
  baselineKwh: number | null
  comparableDayCount: number
  differenceKwh: number | null
  differencePercent: number | null
}

export interface EnergySummary {
  baseline: EnergyBaselineComparison
  currentDemand: EnergyCurrentDemand
  energyThisMonthKwh: number
  energyTodayKwh: number
  generatedAt: string
  peakDemandTodayKw: number
  quality: EnergyDataQuality
  siteId: string
  timezone: string
  topConsumerToday: EnergyDimensionSummary | null
}

export interface EnergyTwinAssetSummary extends EnergyCurrentAssetDemand {
  baselineDifferencePercent: number | null
  energyMonthKwh: number
  energyTodayKwh: number
  intensity: number
  metric: EnergyTwinMetric
  peakDemandTodayKw: number
  qualityCoverageRatio: number
  value: number | null
  valueUnit: 'kW' | 'kWh'
}

export interface EnergyTwinSummary {
  assets: EnergyTwinAssetSummary[]
  generatedAt: string
  maximumValue: number
  metric: EnergyTwinMetric
  siteId: string
}
