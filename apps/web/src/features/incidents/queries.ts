'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  CursorPage,
  IncidentAssignee,
  IncidentCorrelation,
  IncidentDetail,
  IncidentHealth,
  IncidentReplayPayload,
  IncidentRootCauseCategory,
  IncidentSeverity,
  IncidentStatus,
  IncidentSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

export interface IncidentListFilters {
  assetId?: string
  assignedToUserId?: string
  dateFrom?: string
  dateTo?: string
  rootCauseCategory?: IncidentRootCauseCategory
  severity?: IncidentSeverity
  status?: IncidentStatus
}

export const incidentQueryKeys = {
  assignees: (organizationId: string, siteId: string) =>
    ['incidents', organizationId, siteId, 'assignees'] as const,
  correlation: (organizationId: string, alertId: string) =>
    ['incidents', organizationId, 'correlation', alertId] as const,
  detail: (organizationId: string, incidentId: string) =>
    ['incidents', organizationId, 'detail', incidentId] as const,
  health: (organizationId: string, siteId: string) =>
    ['incidents', organizationId, siteId, 'health'] as const,
  list: (organizationId: string, siteId: string, filters: IncidentListFilters) =>
    ['incidents', organizationId, siteId, 'list', filters] as const,
  replay: (organizationId: string, incidentId: string, maximum: number) =>
    ['incidents', organizationId, 'replay', incidentId, maximum] as const,
}

function parameters(values: Record<string, string | undefined>): string {
  const result = new URLSearchParams({ limit: '100' })
  for (const [key, value] of Object.entries(values)) {
    if (value) result.set(key, value)
  }
  return result.toString()
}

export function useIncidentsQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: IncidentListFilters,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<IncidentSummary>>(
        `organizations/${organizationId ?? ''}/incidents?${parameters({ ...filters, siteId })}`,
      ),
    queryKey: incidentQueryKeys.list(organizationId ?? 'pending', siteId ?? 'pending', filters),
  })
}

export function useIncidentQuery(organizationId: string | undefined, incidentId: string | null) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && incidentId !== null,
    queryFn: () =>
      apiRequest<IncidentDetail>(
        `organizations/${organizationId ?? ''}/incidents/${incidentId ?? ''}`,
      ),
    queryKey: incidentQueryKeys.detail(organizationId ?? 'pending', incidentId ?? 'pending'),
  })
}

export function useIncidentHealthQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<IncidentHealth>(
        `organizations/${organizationId ?? ''}/incidents/health?siteId=${siteId ?? ''}`,
      ),
    queryKey: incidentQueryKeys.health(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useIncidentAssigneesQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<IncidentAssignee[]>(
        `organizations/${organizationId ?? ''}/incidents/assignees?siteId=${siteId ?? ''}`,
      ),
    queryKey: incidentQueryKeys.assignees(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useIncidentCorrelationQuery(
  organizationId: string | undefined,
  alertId: string | null,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && alertId !== null,
    queryFn: () =>
      apiRequest<IncidentCorrelation>(
        `organizations/${organizationId ?? ''}/incidents/correlation?alertId=${alertId ?? ''}`,
      ),
    queryKey: incidentQueryKeys.correlation(organizationId ?? 'pending', alertId ?? 'pending'),
  })
}

export function useIncidentReplayQuery(
  organizationId: string | undefined,
  incidentId: string | null,
  maximum = 180,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && incidentId !== null,
    queryFn: () =>
      apiRequest<IncidentReplayPayload>(
        `organizations/${organizationId ?? ''}/incidents/${incidentId ?? ''}/replay?maxPointsPerSeries=${maximum}`,
      ),
    queryKey: incidentQueryKeys.replay(
      organizationId ?? 'pending',
      incidentId ?? 'pending',
      maximum,
    ),
  })
}
