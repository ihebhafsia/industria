import { randomUUID } from 'node:crypto'

import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AuditOutcome } from '@prisma/client'

import { AuditService } from '../../audit/audit.service'
import { AiMetricsService } from '../metrics/ai-metrics.service'
import { buildCopilotPrompt, INDUSTRIA_AI_SYSTEM_POLICY } from '../prompts/system-policy'
import { AiProviderRegistry } from '../providers/ai-provider.registry'
import { AiToolRegistry } from '../tools/ai-tool.registry'

import { AiConversationService } from './ai-conversation.service'
import { AiResponseValidatorService } from './ai-response-validator.service'

import type { AiSecurityContext } from '../policies/ai-security-context'
import type { AiCopilotResponse, AiProviderStatus, AiSendMessageResult } from '@industria/types'
import type { AiSendMessageInput } from '@industria/validation'
import type { ApiEnvironment } from '@industria/validation'

@Injectable()
export class AiOrchestratorService {
  private readonly logger = new Logger(AiOrchestratorService.name)
  private readonly timeoutMs: number

  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AiConversationService) private readonly conversations: AiConversationService,
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(AiMetricsService) private readonly metrics: AiMetricsService,
    @Inject(AiProviderRegistry) private readonly providers: AiProviderRegistry,
    @Inject(AiResponseValidatorService)
    private readonly responseValidator: AiResponseValidatorService,
    @Inject(AiToolRegistry) private readonly toolRegistry: AiToolRegistry,
  ) {
    this.timeoutMs = config.getOrThrow('AI_PROVIDER_TIMEOUT_MS', { infer: true })
  }

  async status(): Promise<AiProviderStatus> {
    const provider = this.providers.current()
    return {
      available: await provider.isAvailable(),
      model: provider.model,
      provider: provider.name,
    }
  }

  listConversations(context: AiSecurityContext, limit: number) {
    return this.conversations.list(context, limit)
  }

  messages(context: AiSecurityContext, conversationId: string) {
    return this.conversations.messages(context, conversationId)
  }

  async sendMessage(
    input: AiSendMessageInput,
    initialContext: AiSecurityContext,
  ): Promise<AiSendMessageResult> {
    const startedAt = Date.now()
    const requestId = initialContext.correlationId || randomUUID()
    const context: AiSecurityContext = {
      ...initialContext,
      correlationId: requestId,
      interfaceContext: input.context,
    }
    const { conversation } = await this.conversations.beginUserTurn(
      context,
      input.conversationId,
      input.message,
      input.context,
    )
    const history = await this.conversations.promptHistory(context, conversation.id)
    const session = this.toolRegistry.createSession(context)
    const provider = this.providers.current()
    let response: AiCopilotResponse

    try {
      const generation = await provider.generateStructured({
        instructions: INDUSTRIA_AI_SYSTEM_POLICY,
        prompt: buildCopilotPrompt(history, input.message, input.context),
        timeoutMs: this.timeoutMs,
        tools: session.tools,
      })
      try {
        response = this.responseValidator.validate(generation.output, session.results, {
          generatedAt: new Date().toISOString(),
          model: generation.model,
          provider: generation.provider,
          requestId,
          toolNames: session.executions.map(({ name }) => name),
        })
      } catch {
        this.metrics.recordInvalidOutput()
        response = unavailableResponse(
          provider.name,
          provider.model,
          requestId,
          session.executions.map(({ name }) => name),
        )
      }
    } catch (cause) {
      this.logger.warn(
        `Provider generation failed: provider=${provider.name} error=${providerFailure(cause)}`,
      )
      this.metrics.recordProviderError()
      response = unavailableResponse(
        provider.name,
        provider.model,
        requestId,
        session.executions.map(({ name }) => name),
      )
    }

    const message = await this.conversations.appendAssistant(context, conversation.id, response)
    const durationMs = Date.now() - startedAt
    this.metrics.recordRequest(durationMs)
    await this.audit.recordSafely({
      action: 'ai.request.completed',
      actorUserId: context.principal.userId,
      authSessionId: context.principal.sessionId,
      correlationId: requestId,
      metadata: {
        dataStatus: response.dataStatus,
        durationMs,
        model: response.metadata.model,
        provider: response.metadata.provider,
        siteId: context.siteId,
        toolCount: session.executions.length,
      },
      organizationId: context.organizationId,
      outcome: response.dataStatus === 'UNAVAILABLE' ? AuditOutcome.FAILURE : AuditOutcome.SUCCESS,
      targetId: conversation.id,
      targetType: 'AiConversation',
    })
    return { conversationId: conversation.id, message, toolExecutions: session.executions }
  }
}

function providerFailure(cause: unknown): string {
  if (!(cause instanceof Error)) return 'UNKNOWN'
  const detail = cause.message
    .replace(/sk-or-v1-[A-Za-z0-9_-]+/giu, '[REDACTED]')
    .replace(/\s+/gu, ' ')
    .slice(0, 500)
  return `${cause.name}: ${detail}`
}

function unavailableResponse(
  provider: string,
  model: string | null,
  requestId: string,
  toolNames: string[],
): AiCopilotResponse {
  return {
    dataStatus: 'UNAVAILABLE',
    message:
      "AI Copilot is temporarily unavailable. INDUSTRIA's core operational modules remain available.",
    metadata: { generatedAt: new Date().toISOString(), model, provider, requestId, toolNames },
    references: [],
    suggestedQuestions: [],
    uiActions: [],
  }
}
