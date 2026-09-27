'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { AlertRuleSummary, AlertSummary, CreateAlertRuleInput } from '@/lib/api/contracts'

import { alertQueryKeys } from '@/features/alerts/queries'
import { useAuth } from '@/features/auth/auth-provider'

function useRefreshAlerts(organizationId: string, siteId: string) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['alerts', organizationId] })
    void queryClient.invalidateQueries({ queryKey: alertQueryKeys.rules(organizationId, siteId) })
  }
}

export function useCreateAlertRuleMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: (input: CreateAlertRuleInput) =>
      apiRequest<AlertRuleSummary>(`organizations/${organizationId}/alert-rules`, {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

export function useSetAlertRuleEnabledMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: ({ enabled, ruleId }: { enabled: boolean; ruleId: string }) =>
      apiRequest<AlertRuleSummary>(
        `organizations/${organizationId}/alert-rules/${ruleId}/${enabled ? 'enable' : 'disable'}`,
        { method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useUpdateAlertRuleMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      expectedVersion,
      input,
      ruleId,
    }: {
      expectedVersion: number
      input: CreateAlertRuleInput
      ruleId: string
    }) =>
      apiRequest<AlertRuleSummary>(`organizations/${organizationId}/alert-rules/${ruleId}`, {
        body: JSON.stringify({ ...input, expectedVersion }),
        method: 'PATCH',
      }),
    onSuccess: refresh,
  })
}

export function useArchiveAlertRuleMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: (ruleId: string) =>
      apiRequest<AlertRuleSummary>(`organizations/${organizationId}/alert-rules/${ruleId}`, {
        method: 'DELETE',
      }),
    onSuccess: refresh,
  })
}

export function useAcknowledgeAlertMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: ({ alertId, expectedVersion }: { alertId: string; expectedVersion: number }) =>
      apiRequest<AlertSummary>(`organizations/${organizationId}/alerts/${alertId}/acknowledge`, {
        body: JSON.stringify({ expectedVersion }),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

export function useResolveAlertMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshAlerts(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      alertId,
      expectedVersion,
      resolutionNote,
    }: {
      alertId: string
      expectedVersion: number
      resolutionNote: string
    }) =>
      apiRequest<AlertSummary>(`organizations/${organizationId}/alerts/${alertId}/resolve`, {
        body: JSON.stringify({ expectedVersion, resolutionNote }),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}
