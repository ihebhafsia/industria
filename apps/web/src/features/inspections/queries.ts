'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  ComplianceTwinSummary,
  CursorPage,
  InspectionDashboard,
  InspectionSummary,
  InspectionTypeSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

export const inspectionQueryKeys = {
  dashboard: (organizationId: string, siteId: string) =>
    ['inspections', organizationId, siteId, 'dashboard'] as const,
  history: (organizationId: string, siteId: string, assetId: string) =>
    ['inspections', organizationId, siteId, 'assets', assetId, 'history'] as const,
  list: (organizationId: string, siteId: string) =>
    ['inspections', organizationId, siteId, 'list'] as const,
  root: (organizationId: string, siteId: string) =>
    ['inspections', organizationId, siteId] as const,
  twin: (organizationId: string, siteId: string) =>
    ['inspections', organizationId, siteId, 'twin'] as const,
  types: (organizationId: string) => ['inspections', organizationId, 'types'] as const,
}

function useSiteInspectionQuery<T>(
  organizationId: string | undefined,
  siteId: string | undefined,
  suffix: string,
  queryKey: readonly unknown[],
  requested = true,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: requested && status === 'authenticated' && !!organizationId && !!siteId,
    queryFn: () =>
      apiRequest<T>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/inspections/${suffix}`,
      ),
    queryKey,
  })
}

export function useInspectionDashboardQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  return useSiteInspectionQuery<InspectionDashboard>(
    organizationId,
    siteId,
    'dashboard',
    inspectionQueryKeys.dashboard(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useInspectionsQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  return useSiteInspectionQuery<CursorPage<InspectionSummary>>(
    organizationId,
    siteId,
    '?limit=100',
    inspectionQueryKeys.list(organizationId ?? 'pending', siteId ?? 'pending'),
  )
}

export function useInspectionTypesQuery(organizationId: string | undefined) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && !!organizationId,
    queryFn: () =>
      apiRequest<CursorPage<InspectionTypeSummary>>(
        `organizations/${organizationId ?? ''}/inspection-types?limit=100`,
      ),
    queryKey: inspectionQueryKeys.types(organizationId ?? 'pending'),
  })
}

export function useComplianceTwinQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  enabled = true,
) {
  return useSiteInspectionQuery<ComplianceTwinSummary>(
    organizationId,
    siteId,
    'twin-summary',
    inspectionQueryKeys.twin(organizationId ?? 'pending', siteId ?? 'pending'),
    enabled,
  )
}

export function useAssetInspectionHistoryQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  assetId: string | undefined,
) {
  return useSiteInspectionQuery<CursorPage<InspectionSummary>>(
    organizationId,
    siteId,
    `assets/${assetId ?? ''}/history?limit=100`,
    inspectionQueryKeys.history(
      organizationId ?? 'pending',
      siteId ?? 'pending',
      assetId ?? 'pending',
    ),
    !!assetId,
  )
}
