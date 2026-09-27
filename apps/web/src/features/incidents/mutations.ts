'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type {
  CreateIncidentInput,
  IncidentDetail,
  IncidentRootCauseCategory,
  WorkOrderPriority,
  WorkOrderSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'

function useRefreshIncidents(organizationId: string) {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: ['incidents', organizationId] })
}

export function useCreateIncidentMutation(organizationId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshIncidents(organizationId)
  return useMutation({
    mutationFn: (input: CreateIncidentInput) =>
      apiRequest<IncidentDetail>(`organizations/${organizationId}/incidents`, {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

type IncidentCommand =
  | { command: 'acknowledge' | 'investigate'; expectedVersion: number }
  | { command: 'assign'; assignedToUserId: string; expectedVersion: number }
  | { command: 'notes'; effectiveAt?: string; expectedVersion: number; note: string }
  | { command: 'mitigation/start'; expectedVersion: number; note: string }
  | { command: 'mitigate'; expectedVersion: number; summary: string }
  | {
      category: IncidentRootCauseCategory
      command: 'root-cause'
      expectedVersion: number
      summary: string
    }
  | { command: 'resolve'; expectedVersion: number; resolutionSummary: string }

export function useIncidentCommandMutation(organizationId: string, incidentId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshIncidents(organizationId)
  return useMutation({
    mutationFn: ({ command, ...input }: IncidentCommand) =>
      apiRequest<IncidentDetail>(
        `organizations/${organizationId}/incidents/${incidentId}/${command}`,
        { body: JSON.stringify(input), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useCreateIncidentWorkOrderMutation(organizationId: string, incidentId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshIncidents(organizationId)
  return useMutation({
    mutationFn: (input: {
      assetId?: string
      description?: string
      expectedVersion: number
      priority: WorkOrderPriority
      title: string
    }) =>
      apiRequest<{ incident: IncidentDetail; workOrder: WorkOrderSummary }>(
        `organizations/${organizationId}/incidents/${incidentId}/work-orders`,
        { body: JSON.stringify({ ...input, checklist: [] }), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useAttachIncidentEvidenceMutation(organizationId: string, incidentId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshIncidents(organizationId)
  return useMutation({
    mutationFn: (input: { expectedVersion: number; id: string; kind: 'alerts' | 'assets' }) =>
      apiRequest<IncidentDetail>(
        `organizations/${organizationId}/incidents/${incidentId}/${input.kind}`,
        {
          body: JSON.stringify({
            [input.kind === 'alerts' ? 'alertId' : 'assetId']: input.id,
            expectedVersion: input.expectedVersion,
          }),
          method: 'POST',
        },
      ),
    onSuccess: refresh,
  })
}
