'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  EnergyCurrentDemand,
  EnergyDimensionSummary,
  EnergyInterval,
  EnergyPeakPeriod,
  EnergySummary,
  EnergyTimelinePoint,
  EnergyTwinMetric,
  EnergyTwinSummary,
} from '@industria/types'

import { useAuth } from '@/features/auth/auth-provider'

export interface EnergyRangeFilters {
  assetId?: string
  dateFrom: string
  dateTo: string
  interval: EnergyInterval
  zoneId?: string
}

export const energyQueryKeys = {
  current: (organizationId: string, siteId: string) =>
    ['energy', organizationId, siteId, 'current'] as const,
  range: (organizationId: string, siteId: string, resource: string, filters: EnergyRangeFilters) =>
    ['energy', organizationId, siteId, resource, filters] as const,
  summary: (organizationId: string, siteId: string) =>
    ['energy', organizationId, siteId, 'summary'] as const,
  twin: (organizationId: string, siteId: string, metric: EnergyTwinMetric) =>
    ['energy', organizationId, siteId, 'twin', metric] as const,
}

function queryString(filters: EnergyRangeFilters, limit?: number): string {
  const parameters = new URLSearchParams({
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    interval: filters.interval,
  })
  if (filters.assetId) parameters.set('assetId', filters.assetId)
  if (filters.zoneId) parameters.set('zoneId', filters.zoneId)
  if (limit !== undefined) parameters.set('limit', String(limit))
  return parameters.toString()
}

function useEnergyQuery<T>(
  organizationId: string | undefined,
  siteId: string | undefined,
  resource: string,
  filters: EnergyRangeFilters,
  limit?: number,
  enabled = true,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled:
      enabled && status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<T>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/energy/${resource}?${queryString(filters, limit)}`,
      ),
    queryKey: energyQueryKeys.range(
      organizationId ?? 'pending',
      siteId ?? 'pending',
      resource,
      filters,
    ),
  })
}

export function useEnergySummaryQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<EnergySummary>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/energy/summary`,
      ),
    queryKey: energyQueryKeys.summary(organizationId ?? 'pending', siteId ?? 'pending'),
    refetchInterval: 15_000,
  })
}

export function useEnergyCurrentDemandQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<EnergyCurrentDemand>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/energy/current-demand`,
      ),
    queryKey: energyQueryKeys.current(organizationId ?? 'pending', siteId ?? 'pending'),
    refetchInterval: 15_000,
  })
}

export function useEnergyTimelineQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: EnergyRangeFilters,
  enabled = true,
) {
  return useEnergyQuery<{
    data: EnergyTimelinePoint[]
    interval: EnergyInterval
    timezone: string
  }>(organizationId, siteId, 'timeline', filters, undefined, enabled)
}

export function useEnergyByZoneQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: EnergyRangeFilters,
) {
  return useEnergyQuery<{ data: EnergyDimensionSummary[]; timezone: string }>(
    organizationId,
    siteId,
    'by-zone',
    filters,
  )
}

export function useEnergyByAssetQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: EnergyRangeFilters,
) {
  return useEnergyQuery<{ data: EnergyDimensionSummary[]; timezone: string }>(
    organizationId,
    siteId,
    'by-asset',
    filters,
  )
}

export function useEnergyTopConsumersQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: EnergyRangeFilters,
) {
  return useEnergyQuery<{ data: EnergyDimensionSummary[]; timezone: string }>(
    organizationId,
    siteId,
    'top-consumers',
    filters,
    8,
  )
}

export function useEnergyPeaksQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: EnergyRangeFilters,
) {
  return useEnergyQuery<{ data: EnergyPeakPeriod[]; timezone: string }>(
    organizationId,
    siteId,
    'peaks',
    filters,
    6,
  )
}

export function useEnergyTwinQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  metric: EnergyTwinMetric,
  enabled = true,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled:
      enabled && status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<EnergyTwinSummary>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/energy/twin-summary?metric=${metric}`,
      ),
    queryKey: energyQueryKeys.twin(organizationId ?? 'pending', siteId ?? 'pending', metric),
    refetchInterval: metric === 'CURRENT_POWER' ? 15_000 : false,
  })
}
