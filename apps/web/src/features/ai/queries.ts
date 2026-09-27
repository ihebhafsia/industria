'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type {
  AiConversationMessage,
  AiConversationSummary,
  AiProviderStatus,
  AiSendMessageResult,
} from '@industria/types'
import type { AiSendMessageInput } from '@industria/validation'

import { useAuth } from '@/features/auth/auth-provider'

export const aiQueryKeys = {
  conversations: (organizationId: string, siteId: string) =>
    ['ai', organizationId, siteId, 'conversations'] as const,
  messages: (organizationId: string, siteId: string, conversationId: string) =>
    ['ai', organizationId, siteId, 'conversations', conversationId, 'messages'] as const,
  status: (organizationId: string, siteId: string) =>
    ['ai', organizationId, siteId, 'status'] as const,
}

function aiPath(organizationId: string, siteId: string, suffix: string): string {
  return `organizations/${organizationId}/sites/${siteId}/ai/${suffix}`
}

export function useAiStatusQuery(organizationId: string | undefined, siteId: string | undefined) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && !!organizationId && !!siteId,
    queryFn: () => apiRequest<AiProviderStatus>(aiPath(organizationId!, siteId!, 'status')),
    queryKey: aiQueryKeys.status(organizationId ?? 'pending', siteId ?? 'pending'),
    refetchInterval: 30_000,
    retry: false,
  })
}

export function useAiConversationsQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && !!organizationId && !!siteId,
    queryFn: () =>
      apiRequest<AiConversationSummary[]>(
        aiPath(organizationId!, siteId!, 'conversations?limit=20'),
      ),
    queryKey: aiQueryKeys.conversations(organizationId ?? 'pending', siteId ?? 'pending'),
  })
}

export function useAiMessagesQuery(
  organizationId: string | undefined,
  siteId: string | undefined,
  conversationId: string | null,
) {
  const { apiRequest, status } = useAuth()
  return useQuery({
    enabled: status === 'authenticated' && !!organizationId && !!siteId && !!conversationId,
    queryFn: () =>
      apiRequest<AiConversationMessage[]>(
        aiPath(organizationId!, siteId!, `conversations/${conversationId!}/messages`),
      ),
    queryKey: aiQueryKeys.messages(
      organizationId ?? 'pending',
      siteId ?? 'pending',
      conversationId ?? 'pending',
    ),
  })
}

export function useSendAiMessageMutation(organizationId: string, siteId: string) {
  const { apiRequest } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AiSendMessageInput) =>
      apiRequest<AiSendMessageResult>(aiPath(organizationId, siteId, 'messages'), {
        body: JSON.stringify(input),
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: aiQueryKeys.conversations(organizationId, siteId),
      })
    },
  })
}
