import type { EnergyDataQuality, EnergyDataQualityState } from '@industria/types'

export const ENERGY_MAX_GAP_SECONDS = 300

export interface PowerPoint {
  at: Date
  powerKw: number | null
  quality: 'GOOD' | 'UNCERTAIN' | 'BAD'
}

export interface IntegratedEnergy extends EnergyDataQuality {
  avgPowerKw: number
  coveredSeconds: number
  energyKwh: number
  expectedSeconds: number
  goodSampleCount: number
  maxPowerKw: number
}

const qualityRank = { BAD: 0, UNCERTAIN: 1, GOOD: 2 } as const

function dataQualityStatus(
  coverageRatio: number,
  uncertainSampleCount: number,
  badSampleCount: number,
): EnergyDataQualityState {
  if (coverageRatio < 0.5) return 'INSUFFICIENT'
  if (coverageRatio < 0.9 || uncertainSampleCount > 0 || badSampleCount > 0) return 'PARTIAL'
  return 'GOOD'
}

export function integratePower(
  input: readonly PowerPoint[],
  from: Date,
  to: Date,
  maximumGapSeconds = ENERGY_MAX_GAP_SECONDS,
): IntegratedEnergy {
  const fromMs = from.getTime()
  const toMs = to.getTime()
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs >= toMs) {
    throw new Error('Energy integration requires an ordered finite time window.')
  }
  if (!Number.isFinite(maximumGapSeconds) || maximumGapSeconds <= 0) {
    throw new Error('Energy integration requires a positive gap threshold.')
  }

  const byTimestamp = new Map<number, PowerPoint>()
  for (const point of input) {
    const timestamp = point.at.getTime()
    if (!Number.isFinite(timestamp)) continue
    const current = byTimestamp.get(timestamp)
    if (!current || qualityRank[point.quality] >= qualityRank[current.quality]) {
      byTimestamp.set(timestamp, point)
    }
  }
  const points = [...byTimestamp.values()].sort(
    (left, right) => left.at.getTime() - right.at.getTime(),
  )
  const samplesInWindow = points.filter((point) => {
    const timestamp = point.at.getTime()
    return timestamp >= fromMs && timestamp < toMs
  })
  const goodSampleCount = samplesInWindow.filter(({ quality }) => quality === 'GOOD').length
  const uncertainSampleCount = samplesInWindow.filter(
    ({ quality }) => quality === 'UNCERTAIN',
  ).length
  const badSampleCount = samplesInWindow.filter(({ quality }) => quality === 'BAD').length

  let coveredSeconds = 0
  let energyKwh = 0
  let gapCount = 0
  let maxPowerKw = 0

  for (const point of points) {
    if (
      point.quality !== 'BAD' &&
      point.powerKw !== null &&
      Number.isFinite(point.powerKw) &&
      point.powerKw >= 0 &&
      point.at.getTime() >= fromMs &&
      point.at.getTime() < toMs
    ) {
      maxPowerKw = Math.max(maxPowerKw, point.powerKw)
    }
  }

  for (let index = 1; index < points.length; index += 1) {
    const left = points[index - 1]
    const right = points[index]
    if (!left || !right) continue
    const leftMs = left.at.getTime()
    const rightMs = right.at.getTime()
    const segmentStart = Math.max(fromMs, leftMs)
    const segmentEnd = Math.min(toMs, rightMs)
    if (segmentStart >= segmentEnd) continue
    const fullGapSeconds = (rightMs - leftMs) / 1_000
    const leftPower = left.powerKw
    const rightPower = right.powerKw
    const validValues =
      left.quality !== 'BAD' &&
      right.quality !== 'BAD' &&
      leftPower !== null &&
      rightPower !== null &&
      Number.isFinite(leftPower) &&
      Number.isFinite(rightPower) &&
      leftPower >= 0 &&
      rightPower >= 0
    if (!validValues || fullGapSeconds <= 0 || fullGapSeconds > maximumGapSeconds) {
      gapCount += 1
      continue
    }

    const covered = (segmentEnd - segmentStart) / 1_000
    const leftRatio = (segmentStart - leftMs) / (rightMs - leftMs)
    const rightRatio = (segmentEnd - leftMs) / (rightMs - leftMs)
    const startPower = leftPower + (rightPower - leftPower) * leftRatio
    const endPower = leftPower + (rightPower - leftPower) * rightRatio
    energyKwh += ((startPower + endPower) / 2) * (covered / 3_600)
    coveredSeconds += covered
    maxPowerKw = Math.max(maxPowerKw, startPower, endPower)
  }

  const expectedSeconds = (toMs - fromMs) / 1_000
  const coverageRatio = Math.min(1, coveredSeconds / expectedSeconds)
  return {
    avgPowerKw: coveredSeconds > 0 ? energyKwh / (coveredSeconds / 3_600) : 0,
    badSampleCount,
    coverageRatio,
    coveredSeconds: Math.round(coveredSeconds),
    energyKwh,
    expectedSeconds: Math.round(expectedSeconds),
    gapCount,
    goodSampleCount,
    maxPowerKw,
    sampleCount: samplesInWindow.length,
    status: dataQualityStatus(coverageRatio, uncertainSampleCount, badSampleCount),
    uncertainSampleCount,
  }
}

export function mergeEnergyQuality(
  values: readonly Pick<
    IntegratedEnergy,
    | 'badSampleCount'
    | 'coveredSeconds'
    | 'expectedSeconds'
    | 'gapCount'
    | 'sampleCount'
    | 'uncertainSampleCount'
  >[],
): EnergyDataQuality {
  const totals = values.reduce(
    (current, value) => ({
      badSampleCount: current.badSampleCount + value.badSampleCount,
      coveredSeconds: current.coveredSeconds + value.coveredSeconds,
      expectedSeconds: current.expectedSeconds + value.expectedSeconds,
      gapCount: current.gapCount + value.gapCount,
      sampleCount: current.sampleCount + value.sampleCount,
      uncertainSampleCount: current.uncertainSampleCount + value.uncertainSampleCount,
    }),
    {
      badSampleCount: 0,
      coveredSeconds: 0,
      expectedSeconds: 0,
      gapCount: 0,
      sampleCount: 0,
      uncertainSampleCount: 0,
    },
  )
  const coverageRatio =
    totals.expectedSeconds > 0 ? Math.min(1, totals.coveredSeconds / totals.expectedSeconds) : 0
  return {
    badSampleCount: totals.badSampleCount,
    coverageRatio,
    gapCount: totals.gapCount,
    sampleCount: totals.sampleCount,
    status: dataQualityStatus(coverageRatio, totals.uncertainSampleCount, totals.badSampleCount),
    uncertainSampleCount: totals.uncertainSampleCount,
  }
}
