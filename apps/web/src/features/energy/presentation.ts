import type { EnergyDataQualityState } from '@industria/types'

export function formatEnergy(value: number): string {
  return `${new Intl.NumberFormat('en', { maximumFractionDigits: value >= 100 ? 0 : 1 }).format(value)} kWh`
}

export function formatPower(value: number): string {
  return `${new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(value)} kW`
}

export function formatPercent(value: number | null): string {
  if (value === null) return 'Not enough history'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

export function qualityLabel(status: EnergyDataQualityState): string {
  if (status === 'GOOD') return 'Good coverage'
  if (status === 'PARTIAL') return 'Partial coverage'
  return 'Insufficient coverage'
}
