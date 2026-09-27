'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  CursorPage,
  MaintenanceAssignee,
  MaintenanceDashboard,
  MaintenanceEventSummary,
  MaintenancePlanSummary,
  MaintenanceTwinSummary,
  WorkOrderSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

export const maintenanceQueryKeys = {
  assignees: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId, 'assignees'] as const,
  dashboard: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId, 'dashboard'] as const,
  history: (organizationId: string, siteId: string, assetId: string) =>
    ['maintenance', organizationId, siteId, 'assets', assetId, 'history'] as const,
  plans: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId, 'plans'] as const,
  root: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId] as const,
  twin: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId, 'twin'] as const,
  workOrders: (organizationId: string, siteId: string) =>
    ['maintenance', organizationId, siteId, 'work-orders'] as const,
}

function useMaintenanceQuery<T>(
  organizationId: string | undefined,
  siteId: string | undefined,
  suffix: string,
  queryKey: readonly unknown[],
  requested = true,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled:
      requested &&
      status === 'authenticated' &&
      organizationId !== undefined &&
      siteId !== undefined,
    queryFn: () =>
      apiRequest<T>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/maintenance/${suffix}`,
      ),
    queryKey,
  })
}

export function useMaintenanceDashboardQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  return useMaintenanceQuery<MaintenanceDashboard>(
    organizationId,
    siteId,
    'dashboard',
    maintenanceQueryKeys.dashboard(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useMaintenancePlansQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  return useMaintenanceQuery<CursorPage<MaintenancePlanSummary>>(
    organizationId,
    siteId,
    'plans?limit=100',
    maintenanceQueryKeys.plans(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useWorkOrdersQuery(organizationId: string | undefined, siteId: string | undefined) {
  return useMaintenanceQuery<CursorPage<WorkOrderSummary>>(
    organizationId,
    siteId,
    'work-orders?limit=100',
    maintenanceQueryKeys.workOrders(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useMaintenanceAssigneesQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  return useMaintenanceQuery<{ data: MaintenanceAssignee[] }>(
    organizationId,
    siteId,
    'assignees',
    maintenanceQueryKeys.assignees(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useMaintenanceTwinQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  enabled = true,
) {
  const query = useMaintenanceQuery<MaintenanceTwinSummary>(
    organizationId,
    siteId,
    'twin-summary',
    maintenanceQueryKeys.twin(organizationId ?? 'pending', siteId ?? 'pending'),
    enabled,
  )
  return query
}

export function useAssetMaintenanceHistoryQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  assetId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled:
      status === 'authenticated' &&
      organizationId !== undefined &&
      siteId !== undefined &&
      assetId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<MaintenanceEventSummary>>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/maintenance/assets/${assetId ?? ''}/history?limit=100`,
      ),
    queryKey: maintenanceQueryKeys.history(
      organizationId ?? 'pending',
      siteId ?? 'pending',
      assetId ?? 'pending',
    ),
  })
}
