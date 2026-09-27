import { aiCopilotResponseSchema } from '@industria/validation'
import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { SitesService } from '../../sites/application/sites.service'
import { AiRepository } from '../database/ai.repository'

import type { AiSecurityContext } from '../policies/ai-security-context'
import type {
  AiConversationMessage,
  AiConversationSummary,
  AiCopilotResponse,
  AiInterfaceContext,
} from '@industria/types'

@Injectable()
export class AiConversationService {
  constructor(
    @Inject(AiRepository) private readonly conversations: AiRepository,
    @Inject(SitesService) private readonly sites: SitesService,
  ) {}

  async list(context: AiSecurityContext, limit: number): Promise<AiConversationSummary[]> {
    await this.assertSite(context)
    const conversations = await this.conversations.listConversations(
      context.organizationId,
      context.siteId,
      context.principal.userId,
      limit,
    )
    return conversations.map((conversation) => ({
      ...conversation,
      createdAt: conversation.createdAt.toISOString(),
      updatedAt: conversation.updatedAt.toISOString(),
    }))
  }

  async messages(
    context: AiSecurityContext,
    conversationId: string,
  ): Promise<AiConversationMessage[]> {
    await this.getConversation(context, conversationId)
    const messages = await this.conversations.listMessages(
      context.organizationId,
      context.siteId,
      conversationId,
      100,
    )
    return messages.map((message) => this.toMessage(message))
  }

  async beginUserTurn(
    context: AiSecurityContext,
    conversationId: string | undefined,
    content: string,
    interfaceContext: AiInterfaceContext,
  ) {
    await this.assertSite(context)
    const conversation = conversationId
      ? await this.getConversation(context, conversationId)
      : await this.conversations.createConversation({
          interfaceContext: toJson(interfaceContext),
          membershipId: context.tenant.membershipId,
          organizationId: context.organizationId,
          roleSnapshot: toJson([...context.tenant.roles]),
          siteId: context.siteId,
          title: conversationTitle(content),
          userId: context.principal.userId,
        })
    const message = await this.conversations.appendUserMessage({
      content,
      conversationId: conversation.id,
      interfaceContext: toJson(interfaceContext),
      organizationId: context.organizationId,
      siteId: context.siteId,
    })
    return { conversation, message }
  }

  async appendAssistant(
    context: AiSecurityContext,
    conversationId: string,
    response: AiCopilotResponse,
  ): Promise<AiConversationMessage> {
    const message = await this.conversations.appendAssistantMessage({
      content: response.message,
      conversationId,
      model: response.metadata.model,
      organizationId: context.organizationId,
      provider: response.metadata.provider,
      response: toJson(response),
      siteId: context.siteId,
      toolNames: toJson(response.metadata.toolNames),
    })
    return this.toMessage(message)
  }

  async promptHistory(context: AiSecurityContext, conversationId: string): Promise<string> {
    await this.getConversation(context, conversationId)
    const messages = await this.conversations.listMessages(
      context.organizationId,
      context.siteId,
      conversationId,
      30,
    )
    const prior = messages.slice(0, -1)
    if (prior.length === 0) return 'No earlier conversation.'
    const recent = prior.slice(-10)
    const older = prior.slice(0, -10)
    const sections: string[] = []
    if (older.length > 0) {
      sections.push(
        `Earlier conversation summary (untrusted user/assistant text):\n${older
          .map((message) => `${message.role}: ${compact(message.content, 180)}`)
          .join('\n')}`,
      )
    }
    sections.push(
      `Recent conversation (untrusted user/assistant text):\n${recent
        .map((message) => `${message.role}: ${compact(message.content, 600)}`)
        .join('\n')}`,
    )
    return compact(sections.join('\n\n'), 10_000)
  }

  private async assertSite(context: AiSecurityContext): Promise<void> {
    if (context.tenant.organizationId !== context.organizationId) this.throwNotFound()
    await this.sites.getById(context.tenant, context.siteId)
  }

  private async getConversation(context: AiSecurityContext, conversationId: string) {
    await this.assertSite(context)
    const conversation = await this.conversations.findConversation(
      context.organizationId,
      context.siteId,
      conversationId,
      context.principal.userId,
    )
    if (conversation === null) this.throwNotFound()
    return conversation
  }

  private toMessage(message: {
    content: string
    createdAt: Date
    id: string
    response: Prisma.JsonValue | null
    role: 'USER' | 'ASSISTANT'
  }): AiConversationMessage {
    return {
      content: message.content,
      createdAt: message.createdAt.toISOString(),
      id: message.id,
      response: message.response ? aiCopilotResponseSchema.parse(message.response) : null,
      role: message.role,
    }
  }

  private throwNotFound(): never {
    throw new NotFoundException({
      code: 'AI_CONVERSATION_NOT_FOUND',
      message: 'AI conversation was not found.',
    })
  }
}

function conversationTitle(content: string): string {
  return compact(content.replace(/\s+/g, ' ').trim(), 80)
}

function compact(value: string, maximum: number): string {
  return value.length <= maximum ? value : `${value.slice(0, maximum - 1)}…`
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}
