'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type {
  AssetSummary,
  CreateAssetInput,
  UpdateAssetInput,
  UpdateTwinTransformInput,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'
import { factoryQueryKeys } from '@/features/factory/queries'

function useRefreshAssetQueries(organizationId: string, siteId: string) {
  const queryClient = useQueryClient()

  return async (asset: AssetSummary) => {
    queryClient.setQueryData(factoryQueryKeys.asset(organizationId, asset.id), asset)
    await queryClient.invalidateQueries({
      queryKey: factoryQueryKeys.assetsPrefix(organizationId, siteId),
    })
  }
}

export function useCreateAssetMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAssetQueries(organizationId, siteId)

  return useMutation({
    mutationFn: (input: CreateAssetInput) =>
      apiRequest<AssetSummary>(`organizations/${organizationId}/sites/${siteId}/assets`, {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

export function useUpdateAssetMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAssetQueries(organizationId, siteId)

  return useMutation({
    mutationFn: ({ assetId, input }: { assetId: string; input: UpdateAssetInput }) =>
      apiRequest<AssetSummary>(
        `organizations/${organizationId}/sites/${siteId}/assets/${assetId}`,
        { body: JSON.stringify(input), method: 'PATCH' },
      ),
    onSuccess: refresh,
  })
}

export function useArchiveAssetMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAssetQueries(organizationId, siteId)

  return useMutation({
    mutationFn: ({ assetId, expectedVersion }: { assetId: string; expectedVersion: number }) =>
      apiRequest<AssetSummary>(
        `organizations/${organizationId}/sites/${siteId}/assets/${assetId}/archive`,
        {
          body: JSON.stringify({
            expectedVersion,
            reason: 'Archived through Asset management.',
          }),
          method: 'POST',
        },
      ),
    onSuccess: refresh,
  })
}

export function useUpdateTwinTransformMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAssetQueries(organizationId, siteId)

  return useMutation({
    mutationFn: ({ assetId, input }: { assetId: string; input: UpdateTwinTransformInput }) =>
      apiRequest<AssetSummary>(
        `organizations/${organizationId}/sites/${siteId}/assets/${assetId}/twin-transform`,
        { body: JSON.stringify(input), method: 'PATCH' },
      ),
    onSuccess: refresh,
  })
}
