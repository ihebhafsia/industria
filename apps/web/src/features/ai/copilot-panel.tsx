'use client'

import { Badge, Button, cn } from '@industria/ui'
import { aiCopilotResponseSchema, aiTwinModeSchema } from '@industria/validation'
import { Bot, Maximize2, MessageSquarePlus, Send, Sparkles, X } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useMemo, useState } from 'react'

import { actionHref, validatedActions } from './ai-actions'
import { ContextIndicator } from './context-indicator'
import { MessageList } from './message-list'
import {
  useAiConversationsQuery,
  useAiMessagesQuery,
  useAiStatusQuery,
  useSendAiMessageMutation,
} from './queries'
import { SuggestedQuestions } from './suggested-questions'
import { ToolExecutionIndicator } from './tool-execution-indicator'

import type { AiConversationMessage, AiInterfaceContext, AiToolExecution } from '@industria/types'

import { useFactoryScope } from '@/features/factory/queries'

const STARTERS = [
  'Give me the factory status.',
  'What requires attention?',
  'Any critical alerts?',
  'What consumes most energy?',
] as const

export function CopilotPanel({ variant = 'floating' }: { variant?: 'floating' | 'page' }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParameters = useSearchParams()
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id
  const siteId = scope.site?.id
  const [open, setOpen] = useState(variant === 'page')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [newConversationSelected, setNewConversationSelected] = useState(false)
  const [messageOverrides, setMessageOverrides] = useState<Record<string, AiConversationMessage[]>>(
    {},
  )
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [executions, setExecutions] = useState<AiToolExecution[]>([])
  const status = useAiStatusQuery(organizationId, siteId)
  const conversations = useAiConversationsQuery(organizationId, siteId)
  const activeConversationId = newConversationSelected
    ? null
    : (conversationId ?? conversations.data?.at(0)?.id ?? null)
  const messageQuery = useAiMessagesQuery(organizationId, siteId, activeConversationId)
  const send = useSendAiMessageMutation(organizationId ?? '', siteId ?? '')
  const context = useMemo(
    () => interfaceContext(pathname, searchParameters),
    [pathname, searchParameters],
  )
  const messageKey = activeConversationId ?? 'NEW'
  const serverMessages = useMemo(
    () => (messageQuery.data ?? []).map(validatedMessage),
    [messageQuery.data],
  )
  const messages = messageOverrides[messageKey] ?? serverMessages

  const navigate = useCallback(
    (href: string) => {
      router.push(href)
      if (variant === 'floating') setOpen(true)
    },
    [router, variant],
  )

  const submit = useCallback(
    async (proposed?: string) => {
      const content = (proposed ?? input).trim()
      if (!content || !organizationId || !siteId || send.isPending) return
      setError(null)
      setExecutions([])
      const userMessage: AiConversationMessage = {
        content,
        createdAt: new Date().toISOString(),
        id: crypto.randomUUID(),
        response: null,
        role: 'USER',
      }
      setMessageOverrides((current) => ({
        ...current,
        [messageKey]: [...(current[messageKey] ?? messages), userMessage],
      }))
      setInput('')
      try {
        const result = await send.mutateAsync({
          context,
          ...(activeConversationId ? { conversationId: activeConversationId } : {}),
          message: content,
        })
        const parsed = aiCopilotResponseSchema.safeParse(result.message.response)
        if (!parsed.success) {
          setError(
            'The Copilot response was rejected because it did not match the safe UI contract.',
          )
          return
        }
        const assistant = { ...result.message, response: parsed.data }
        setConversationId(result.conversationId)
        setNewConversationSelected(false)
        setMessageOverrides((current) => {
          const optimistic = current[messageKey] ?? [...messages, userMessage]
          return { ...current, [result.conversationId]: [...optimistic, assistant] }
        })
        setExecutions(result.toolExecutions)
        const href = actionHref(validatedActions(parsed.data), pathname, searchParameters)
        if (href) router.push(href)
      } catch {
        setError(
          'The Copilot request could not be completed. Core INDUSTRIA modules are unaffected.',
        )
      }
    },
    [
      activeConversationId,
      context,
      input,
      messageKey,
      messages,
      organizationId,
      pathname,
      router,
      searchParameters,
      send,
      siteId,
    ],
  )

  function newConversation() {
    setConversationId(null)
    setNewConversationSelected(true)
    setMessageOverrides((current) => ({ ...current, NEW: [] }))
    setExecutions([])
    setError(null)
  }

  if (variant === 'floating' && pathname === '/ai') return null
  if (variant === 'floating' && !open) {
    return (
      <Button
        aria-label="Open INDUSTRIA Copilot"
        className="fixed right-5 bottom-5 z-40 size-12 rounded-full shadow-xl"
        onClick={() => setOpen(true)}
        size="icon"
      >
        <Sparkles aria-hidden="true" className="size-5" />
      </Button>
    )
  }

  const lastResponse = [...messages].reverse().find(({ response }) => response)?.response
  const suggestions = lastResponse?.suggestedQuestions.length
    ? lastResponse.suggestedQuestions
    : STARTERS
  const providerUnavailable = status.data?.available === false

  return (
    <section
      aria-label="INDUSTRIA Copilot"
      className={cn(
        'bg-card flex min-h-0 flex-col overflow-hidden border shadow-2xl',
        variant === 'floating'
          ? 'fixed top-20 right-4 bottom-4 z-40 w-[min(27rem,calc(100vw-2rem))] rounded-xl'
          : 'h-[calc(100svh-8rem)] min-h-[36rem] rounded-xl',
      )}
    >
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <Bot aria-hidden="true" className="size-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">INDUSTRIA Copilot</h2>
            <Badge variant={providerUnavailable ? 'outline' : 'secondary'}>
              {providerUnavailable ? 'Unavailable' : 'Read only'}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            {status.data?.model ?? 'Provider model not configured'}
          </p>
        </div>
        <Button aria-label="New conversation" onClick={newConversation} size="icon" variant="ghost">
          <MessageSquarePlus aria-hidden="true" className="size-4" />
        </Button>
        {variant === 'floating' ? (
          <>
            <Button
              aria-label="Open full Copilot"
              onClick={() => router.push('/ai')}
              size="icon"
              variant="ghost"
            >
              <Maximize2 aria-hidden="true" className="size-4" />
            </Button>
            <Button
              aria-label="Close Copilot"
              onClick={() => setOpen(false)}
              size="icon"
              variant="ghost"
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </>
        ) : null}
      </header>

      <div className="border-b px-4 py-2.5">
        <ContextIndicator context={context} siteName={scope.site?.name ?? 'Active site'} />
        {conversations.data && conversations.data.length > 1 ? (
          <select
            aria-label="Conversation history"
            className="bg-background mt-2 h-8 w-full rounded-md border px-2 text-xs"
            onChange={(event) => {
              setConversationId(event.target.value || null)
              setNewConversationSelected(event.target.value.length === 0)
              setExecutions([])
            }}
            value={activeConversationId ?? ''}
          >
            <option value="">New conversation</option>
            {conversations.data.map((conversation) => (
              <option key={conversation.id} value={conversation.id}>
                {conversation.title}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {providerUnavailable ? (
        <div className="border-b border-amber-300/45 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          AI Copilot temporarily unavailable. MQTT, alerts, maintenance, and the Twin remain
          operational.
        </div>
      ) : null}

      <MessageList messages={messages} onNavigate={navigate} />

      <div className="space-y-3 border-t px-4 py-3">
        <ToolExecutionIndicator executions={executions} running={send.isPending} />
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
        <SuggestedQuestions
          disabled={send.isPending || providerUnavailable}
          onSelect={(question) => void submit(question)}
          questions={suggestions}
        />
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Ask INDUSTRIA Copilot"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/20 max-h-28 min-h-10 flex-1 resize-none rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
            disabled={providerUnavailable}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void submit()
              }
            }}
            placeholder="Ask about this factory…"
            rows={1}
            value={input}
          />
          <Button
            aria-label="Send message"
            disabled={!input.trim() || send.isPending || providerUnavailable}
            onClick={() => void submit()}
            size="icon"
          >
            <Send aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <p className="text-muted-foreground text-[0.625rem] leading-4">
          Read-only assistant. Verify recommendations before operational action.
        </p>
      </div>
    </section>
  )
}

function interfaceContext(pathname: string, searchParameters: URLSearchParams): AiInterfaceContext {
  const assetFromPath = pathname.match(/^\/assets\/([0-9a-f-]{36})$/i)?.[1]
  const selectedAssetId =
    validUuid(searchParameters.get('asset')) ?? validUuid(assetFromPath ?? null)
  const selectedZoneId = validUuid(searchParameters.get('zone'))
  const openIncidentId = validUuid(searchParameters.get('incident'))
  const twinMode = aiTwinModeSchema.safeParse(searchParameters.get('mode'))
  return {
    currentPage: pathname,
    ...(openIncidentId ? { openIncidentId } : {}),
    ...(selectedAssetId ? { selectedAssetId } : {}),
    ...(selectedZoneId ? { selectedZoneId } : {}),
    ...(pathname === '/twin' && twinMode.success ? { twinMode: twinMode.data } : {}),
  }
}

function validUuid(value: string | null): string | null {
  return value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null
}

function validatedMessage(message: AiConversationMessage): AiConversationMessage {
  if (!message.response) return message
  const response = aiCopilotResponseSchema.safeParse(message.response)
  return { ...message, response: response.success ? response.data : null }
}
