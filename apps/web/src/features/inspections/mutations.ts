'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import type {
  ComplianceDocumentSummary,
  ComplianceDocumentType,
  CreateInspectionTypeInput,
  InspectionResult,
  InspectionSummary,
  InspectionTypeSummary,
  ScheduleInspectionInput,
} from '@/lib/api/contracts'

import { useAuth } from '@/features/auth/auth-provider'
import { inspectionQueryKeys } from '@/features/inspections/queries'

function useRefreshInspections(organizationId: string, siteId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: inspectionQueryKeys.root(organizationId, siteId) }),
      queryClient.invalidateQueries({ queryKey: inspectionQueryKeys.types(organizationId) }),
    ])
}

export function useCreateInspectionTypeMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: (input: CreateInspectionTypeInput) =>
      apiRequest<InspectionTypeSummary>(`organizations/${organizationId}/inspection-types`, {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

export function useScheduleInspectionMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: (input: ScheduleInspectionInput) =>
      apiRequest<InspectionSummary>(`organizations/${organizationId}/sites/${siteId}/inspections`, {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: refresh,
  })
}

export function useRecordInspectionMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      checklist,
      expectedVersion,
      inspectionId,
      observations,
      result,
    }: {
      checklist: readonly { completed: boolean; id: string; note?: string | null }[]
      expectedVersion: number
      inspectionId: string
      observations?: string | null
      result: InspectionResult
    }) =>
      apiRequest<InspectionSummary>(
        `organizations/${organizationId}/sites/${siteId}/inspections/${inspectionId}/record`,
        {
          body: JSON.stringify({ checklist, expectedVersion, observations, result }),
          method: 'POST',
        },
      ),
    onSuccess: refresh,
  })
}

interface ComplianceMetadata {
  documentType: ComplianceDocumentType
  effectiveAt?: string | null
  expiresAt?: string | null
  inspectionId: string
  issuedAt?: string | null
  issuer?: string | null
  referenceNumber?: string | null
  title: string
}

export function useReferenceComplianceDocumentMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      assetId,
      externalUrl,
      ...metadata
    }: ComplianceMetadata & { assetId: string; externalUrl: string }) =>
      apiRequest<ComplianceDocumentSummary>(
        `organizations/${organizationId}/sites/${siteId}/assets/${assetId}/compliance-documents/references`,
        { body: JSON.stringify({ ...metadata, externalUrl }), method: 'POST' },
      ),
    onSuccess: refresh,
  })
}

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function useUploadComplianceDocumentMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: async ({
      assetId,
      file,
      ...metadata
    }: ComplianceMetadata & { assetId: string; file: File }) => {
      const checksum = await sha256(file)
      const initiated = await apiRequest<{
        document: ComplianceDocumentSummary
        requiredHeaders: Record<string, string>
        uploadUrl: string
      }>(
        `organizations/${organizationId}/sites/${siteId}/assets/${assetId}/compliance-documents/uploads`,
        {
          body: JSON.stringify({
            ...metadata,
            fileName: file.name,
            mediaType: file.type,
            sha256: checksum,
            sizeBytes: file.size,
          }),
          method: 'POST',
        },
      )
      const uploaded = await fetch(initiated.uploadUrl, {
        body: file,
        headers: initiated.requiredHeaders,
        method: 'PUT',
      })
      if (!uploaded.ok) throw new Error('The document upload was not accepted by object storage.')
      return apiRequest<ComplianceDocumentSummary>(
        `organizations/${organizationId}/sites/${siteId}/compliance-documents/${initiated.document.id}/finalize`,
        {
          body: JSON.stringify({ expectedVersion: initiated.document.version }),
          method: 'POST',
        },
      )
    },
    onSuccess: refresh,
  })
}

export function useVerifyComplianceDocumentMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const refresh = useRefreshInspections(organizationId, siteId)
  return useMutation({
    mutationFn: ({
      documentId,
      expectedVersion,
      verificationStatus,
    }: {
      documentId: string
      expectedVersion: number
      verificationStatus: 'VERIFIED' | 'REJECTED'
    }) =>
      apiRequest<ComplianceDocumentSummary>(
        `organizations/${organizationId}/sites/${siteId}/compliance-documents/${documentId}/verification`,
        {
          body: JSON.stringify({ expectedVersion, verificationStatus }),
          method: 'PATCH',
        },
      ),
    onSuccess: refresh,
  })
}
