'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  AlertDetail,
  AlertHealth,
  AlertRuleSummary,
  AlertSeverity,
  AlertStatus,
  AlertSummary,
  AlertTwinSummary,
  CursorPage,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

export interface AlertListFilters {
  assetId?: string
  dateFrom?: string
  dateTo?: string
  ruleId?: string
  severity?: AlertSeverity
  status?: AlertStatus
  zoneId?: string
}

export const alertQueryKeys = {
  detail: (organizationId: string, alertId: string) =>
    ['alerts', organizationId, 'detail', alertId] as const,
  health: (organizationId: string, siteId: string) =>
    ['alerts', organizationId, siteId, 'health'] as const,
  list: (organizationId: string, siteId: string, filters: AlertListFilters) =>
    ['alerts', organizationId, siteId, 'list', filters] as const,
  root: (organizationId: string, siteId: string) => ['alerts', organizationId, siteId] as const,
  rules: (organizationId: string, siteId: string) =>
    ['alert-rules', organizationId, siteId] as const,
  twin: (organizationId: string, siteId: string) =>
    ['alerts', organizationId, siteId, 'twin'] as const,
}

function parameters(values: Record<string, string | undefined>): string {
  const result = new URLSearchParams({ limit: '100' })
  for (const [key, value] of Object.entries(values)) {
    if (value) result.set(key, value)
  }
  return result.toString()
}

export function useAlertsQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: AlertListFilters,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<AlertSummary>>(
        `organizations/${organizationId ?? ''}/alerts?${parameters({ ...filters, siteId })}`,
      ),
    queryKey: alertQueryKeys.list(organizationId ?? 'pending', siteId ?? 'pending', filters),
  })
}

export function useAlertRulesQuery(organizationId: string | undefined, siteId: string | undefined) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<AlertRuleSummary>>(
        `organizations/${organizationId ?? ''}/alert-rules?${parameters({ siteId })}`,
      ),
    queryKey: alertQueryKeys.rules(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useAlertQuery(organizationId: string | undefined, alertId: string | null) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && alertId !== null,
    queryFn: () =>
      apiRequest<AlertDetail>(`organizations/${organizationId ?? ''}/alerts/${alertId ?? ''}`),
    queryKey: alertQueryKeys.detail(organizationId ?? 'pending', alertId ?? 'pending'),
  })
}

export function useAlertHealthQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<AlertHealth>(
        `organizations/${organizationId ?? ''}/alerts/health?siteId=${siteId ?? ''}`,
      ),
    queryKey: alertQueryKeys.health(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useAlertTwinQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  enabled = true,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled:
      enabled && status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<AlertTwinSummary>(
        `organizations/${organizationId ?? ''}/alerts/twin-summary?siteId=${siteId ?? ''}`,
      ),
    queryKey: alertQueryKeys.twin(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}
