import { Badge } from '@industria/ui'
import { Bot, UserRound } from 'lucide-react'

import { References } from './references'

import type { AiConversationMessage } from '@industria/types'

export function MessageList({
  messages,
  onNavigate,
}: {
  messages: readonly AiConversationMessage[]
  onNavigate(href: string): void
}) {
  if (messages.length === 0) {
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <div className="bg-primary/10 text-primary mx-auto grid size-11 place-items-center rounded-xl">
            <Bot aria-hidden="true" className="size-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold">Industrial operations Copilot</h3>
          <p className="text-muted-foreground mt-1 max-w-xs text-xs leading-5">
            Ask about factory status, assets, maintenance, compliance, alerts, incidents, or energy.
          </p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
      {messages.map((message) => (
        <article
          className={message.role === 'USER' ? 'ml-8 flex gap-2' : 'mr-3 flex gap-2'}
          key={message.id}
        >
          <div className="bg-muted mt-0.5 grid size-7 shrink-0 place-items-center rounded-full">
            {message.role === 'USER' ? (
              <UserRound aria-hidden="true" className="size-3.5" />
            ) : (
              <Bot aria-hidden="true" className="text-primary size-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div
              className={
                message.role === 'USER'
                  ? 'bg-primary text-primary-foreground rounded-xl rounded-tl-sm px-3 py-2.5'
                  : 'bg-muted/65 rounded-xl rounded-tl-sm px-3 py-2.5'
              }
            >
              <p className="text-sm leading-6 whitespace-pre-wrap">{message.content}</p>
            </div>
            {message.response ? (
              <>
                <Badge variant="outline">{message.response.dataStatus}</Badge>
                <References onNavigate={onNavigate} references={message.response.references} />
              </>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  )
}
