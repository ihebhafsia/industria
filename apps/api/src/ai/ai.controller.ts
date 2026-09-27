import { randomUUID } from 'node:crypto'

import { aiConversationListQuerySchema, aiSendMessageSchema } from '@industria/validation'
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common'

import { CurrentPrincipal } from '../auth/current-principal.decorator'
import { Permission } from '../authorization/permission'
import { RequirePermission } from '../authorization/require-permission.decorator'
import { CurrentTenant } from '../authorization/tenant-context.decorator'
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe'

import { AiOrchestratorService } from './services/ai-orchestrator.service'

import type { AuthPrincipal, AuthenticatedHttpRequest } from '../auth/auth.types'
import type { TenantContext } from '../authorization/tenant-context'
import type { AiSecurityContext } from './policies/ai-security-context'
import type { AiConversationListQueryInput, AiSendMessageInput } from '@industria/validation'

@Controller('organizations/:organizationId/sites/:siteId/ai')
@RequirePermission(Permission.AI_USE)
export class AiController {
  constructor(@Inject(AiOrchestratorService) private readonly ai: AiOrchestratorService) {}

  @Get('status')
  status() {
    return this.ai.status()
  }

  @Get('conversations')
  listConversations(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Query(new ZodValidationPipe(aiConversationListQuerySchema))
    query: AiConversationListQueryInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: AuthenticatedHttpRequest,
  ) {
    return this.ai.listConversations(
      this.context(organizationId, siteId, tenant, principal, request),
      query.limit,
    )
  }

  @Get('conversations/:conversationId/messages')
  messages(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Param('conversationId', new ParseUUIDPipe({ version: '4' })) conversationId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: AuthenticatedHttpRequest,
  ) {
    return this.ai.messages(
      this.context(organizationId, siteId, tenant, principal, request),
      conversationId,
    )
  }

  @Post('messages')
  sendMessage(
    @Param('organizationId', new ParseUUIDPipe({ version: '4' })) organizationId: string,
    @Param('siteId', new ParseUUIDPipe({ version: '4' })) siteId: string,
    @Body(new ZodValidationPipe(aiSendMessageSchema)) input: AiSendMessageInput,
    @CurrentTenant() tenant: TenantContext,
    @CurrentPrincipal() principal: AuthPrincipal,
    @Req() request: AuthenticatedHttpRequest,
  ) {
    return this.ai.sendMessage(
      input,
      this.context(organizationId, siteId, tenant, principal, request),
    )
  }

  private context(
    organizationId: string,
    siteId: string,
    tenant: TenantContext,
    principal: AuthPrincipal,
    request: AuthenticatedHttpRequest,
  ): AiSecurityContext {
    return {
      correlationId: request.correlationId ?? randomUUID(),
      interfaceContext: {},
      organizationId,
      principal,
      siteId,
      tenant,
    }
  }
}
