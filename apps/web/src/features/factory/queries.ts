'use client'

import { useQuery } from '@tanstack/react-query'

import type {
  AssetCriticality,
  AssetSummary,
  AssetTypeSummary,
  CurrentUserPayload,
  CursorPage,
  OperationalStatus,
  SiteSummary,
  ZoneSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

export interface AssetQueryFilters {
  archived?: 'exclude' | 'include' | 'only'
  assetTypeId?: string
  criticality?: AssetCriticality
  operationalStatus?: OperationalStatus
  search?: string
  zoneId?: string
}

export const factoryQueryKeys = {
  asset: (organizationId: string, assetId: string) =>
    ['organizations', organizationId, 'assets', assetId] as const,
  assetTypes: (organizationId: string) => ['organizations', organizationId, 'asset-types'] as const,
  assets: (organizationId: string, siteId: string, filters: AssetQueryFilters = {}) =>
    ['organizations', organizationId, 'sites', siteId, 'assets', filters] as const,
  assetsPrefix: (organizationId: string, siteId: string) =>
    ['organizations', organizationId, 'sites', siteId, 'assets'] as const,
  currentUser: ['current-user'] as const,
  sites: (organizationId: string) => ['organizations', organizationId, 'sites'] as const,
  zones: (organizationId: string, siteId: string) =>
    ['organizations', organizationId, 'sites', siteId, 'zones'] as const,
}

function assetQueryString(filters: AssetQueryFilters): string {
  const parameters = new URLSearchParams({ limit: '100' })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value.length > 0) parameters.set(key, value)
  }
  return parameters.toString()
}

export function useCurrentUserQuery() {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated',
    queryFn: () => apiRequest<CurrentUserPayload>('me'),
    queryKey: factoryQueryKeys.currentUser,
  })
}

export function useSitesQuery(organizationId: string | undefined) {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<SiteSummary>>(`organizations/${organizationId ?? ''}/sites?limit=50`),
    queryKey: factoryQueryKeys.sites(organizationId ?? 'pending'),
  })
}

export function useZonesQuery(organizationId: string | undefined, siteId: string | undefined) {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<ZoneSummary>>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/zones?limit=100`,
      ),
    queryKey: factoryQueryKeys.zones(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useAssetTypesQuery(organizationId: string | undefined) {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<AssetTypeSummary>>(
        `organizations/${organizationId ?? ''}/asset-types?limit=100`,
      ),
    queryKey: factoryQueryKeys.assetTypes(organizationId ?? 'pending'),
  })
}

export function useAssetsQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  filters: AssetQueryFilters = {},
) {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && siteId !== undefined,
    queryFn: () =>
      apiRequest<CursorPage<AssetSummary>>(
        `organizations/${organizationId ?? ''}/sites/${siteId ?? ''}/assets?${assetQueryString(filters)}`,
      ),
    queryKey: factoryQueryKeys.assets(organizationId ?? 'pending', siteId ?? 'pending', filters),
  })
}

export function useAssetQuery(organizationId: string | undefined, assetId: string | undefined) {
  const { apiRequest, status } = useAuth()

  return useQuery({
    enabled: status === 'authenticated' && organizationId !== undefined && assetId !== undefined,
    queryFn: () =>
      apiRequest<AssetSummary>(`organizations/${organizationId ?? ''}/assets/${assetId ?? ''}`),
    queryKey: factoryQueryKeys.asset(organizationId ?? 'pending', assetId ?? 'pending'),
  })
}

export function useFactoryScope() {
  const currentUser = useCurrentUserQuery()
  const membership = currentUser.data?.memberships.at(0)
  const sites = useSitesQuery(membership?.organizationId)
  const site = sites.data?.data.at(0)

  return {
    currentUser,
    membership,
    organization: membership?.organization,
    site,
    sites,
  }
}
