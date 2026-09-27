'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type {
  CreateMaintenancePlanInput,
  CreateManualWorkOrderInput,
  MaintenancePlanSummary,
  WorkOrderStatus,
  WorkOrderSummary,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'
import { maintenanceQueryKeys } from '@/features/maintenance/queries'

function useRefreshMaintenance(organizationId: string, siteId: string) {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({ queryKey: maintenanceQueryKeys.root(organizationId, siteId) })
}

export function useCreateMaintenancePlanMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: (input: CreateMaintenancePlanInput) =>
      apiRequest<MaintenancePlanSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/plans`,
        { body: JSON.stringify(input), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useCreateWorkOrderMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: (input: CreateManualWorkOrderInput) =>
      apiRequest<WorkOrderSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders`,
        { body: JSON.stringify(input), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useGenerateMaintenanceMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: () =>
      apiRequest<{ generatedCount: number }>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/generate`,
        { method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useTriggerMaintenancePlanMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: (planId: string) =>
      apiRequest<WorkOrderSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/plans/${planId}/generate`,
        { method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

export function useUpdateMaintenanceRuntimeMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      currentRuntimeHours,
      expectedVersion,
      planId,
    }: {
      currentRuntimeHours: number
      expectedVersion: number
      planId: string
    }) =>
      apiRequest<{ generatedWorkOrder: WorkOrderSummary | null; plan: MaintenancePlanSummary }>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/plans/${planId}/runtime`,
        {
          body: JSON.stringify({ currentRuntimeHours, expectedVersion }),
          method: 'PATCH',
        },
      ),
    onSuccess: refresh,
  })
}

export function useTransitionWorkOrderMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      completionSummary,
      expectedVersion,
      status,
      workOrderId,
    }: {
      completionSummary?: string
      expectedVersion: number
      status: WorkOrderStatus
      workOrderId: string
    }) =>
      apiRequest<WorkOrderSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders/${workOrderId}/transitions`,
        {
          body: JSON.stringify({ completionSummary, expectedVersion, status }),
          method: 'POST',
        },
      ),
    onSuccess: refresh,
  })
}

export function useUpdateChecklistMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      completed,
      expectedVersion,
      itemId,
      workOrderId,
    }: {
      completed: boolean
      expectedVersion: number
      itemId: string
      workOrderId: string
    }) =>
      apiRequest<WorkOrderSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders/${workOrderId}/checklist`,
        {
          body: JSON.stringify({
            expectedVersion,
            items: [{ completed, id: itemId }],
          }),
          method: 'PATCH',
        },
      ),
    onSuccess: refresh,
  })
}

export function useAssignWorkOrderMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      assignedMembershipId,
      expectedVersion,
      workOrderId,
    }: {
      assignedMembershipId: string | null
      expectedVersion: number
      workOrderId: string
    }) =>
      apiRequest<WorkOrderSummary>(
        `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders/${workOrderId}/assignment`,
        {
          body: JSON.stringify({ assignedMembershipId, expectedVersion }),
          method: 'PATCH',
        },
      ),
    onSuccess: refresh,
  })
}

export function useAddWorkOrderNoteMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshMaintenance(organizationId, siteId)
  return useMutation({
    mutationFn: ({ note, workOrderId }: { note: string; workOrderId: string }) =>
      apiRequest(
        `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders/${workOrderId}/notes`,
        { body: JSON.stringify({ note }), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}
