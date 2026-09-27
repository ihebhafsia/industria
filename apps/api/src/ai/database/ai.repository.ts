import { Inject, Injectable } from '@nestjs/common'
import { AiMessageRole, Prisma } from '@prisma/client'

import { PrismaService } from '../../database/prisma.service'

@Injectable()
export class AiRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  listConversations(organizationId: string, siteId: string, userId: string, limit: number) {
    return this.prisma.aiConversation.findMany({
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: { createdAt: true, id: true, siteId: true, title: true, updatedAt: true },
      take: limit,
      where: { organizationId, siteId, userId },
    })
  }

  findConversation(organizationId: string, siteId: string, conversationId: string, userId: string) {
    return this.prisma.aiConversation.findFirst({
      where: { id: conversationId, organizationId, siteId, userId },
    })
  }

  createConversation(input: {
    interfaceContext: Prisma.InputJsonValue
    membershipId: string
    organizationId: string
    roleSnapshot: Prisma.InputJsonValue
    siteId: string
    title: string
    userId: string
  }) {
    return this.prisma.aiConversation.create({ data: input })
  }

  async appendUserMessage(input: {
    content: string
    conversationId: string
    interfaceContext: Prisma.InputJsonValue
    organizationId: string
    siteId: string
  }) {
    return this.prisma.$transaction(async (transaction) => {
      const message = await transaction.aiMessage.create({
        data: {
          content: input.content,
          conversationId: input.conversationId,
          organizationId: input.organizationId,
          role: AiMessageRole.USER,
          siteId: input.siteId,
        },
      })
      await transaction.aiConversation.update({
        data: { interfaceContext: input.interfaceContext, updatedAt: new Date() },
        where: { id: input.conversationId },
      })
      return message
    })
  }

  async appendAssistantMessage(input: {
    content: string
    conversationId: string
    model: string | null
    organizationId: string
    provider: string
    response: Prisma.InputJsonValue
    siteId: string
    toolNames: Prisma.InputJsonValue
  }) {
    return this.prisma.$transaction(async (transaction) => {
      const message = await transaction.aiMessage.create({
        data: {
          content: input.content,
          conversationId: input.conversationId,
          model: input.model,
          organizationId: input.organizationId,
          provider: input.provider,
          response: input.response,
          role: AiMessageRole.ASSISTANT,
          siteId: input.siteId,
          toolNames: input.toolNames,
        },
      })
      await transaction.aiConversation.update({
        data: { updatedAt: new Date() },
        where: { id: input.conversationId },
      })
      return message
    })
  }

  async listMessages(
    organizationId: string,
    siteId: string,
    conversationId: string,
    limit: number,
  ) {
    const messages = await this.prisma.aiMessage.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      where: { conversationId, organizationId, siteId },
    })
    return messages.reverse()
  }
}
