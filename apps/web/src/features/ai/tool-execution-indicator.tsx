import { CheckCircle2, LoaderCircle, ShieldX, TimerOff } from 'lucide-react'

import type { AiToolExecution } from '@industria/types'

export function ToolExecutionIndicator({
  executions,
  running,
}: {
  executions: readonly AiToolExecution[]
  running: boolean
}) {
  if (running) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-xs" role="status">
        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
        Checking authorized operational sources…
      </div>
    )
  }
  if (executions.length === 0) return null
  return (
    <div className="space-y-1" aria-label="Operational checks">
      {executions.map((execution, index) => {
        const Icon =
          execution.status === 'SUCCESS'
            ? CheckCircle2
            : execution.status === 'TIMEOUT'
              ? TimerOff
              : ShieldX
        return (
          <div
            className="text-muted-foreground flex items-center gap-2 text-xs"
            key={`${execution.name}:${index}`}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span>{execution.activity}</span>
            <span className="ml-auto font-mono text-[0.625rem]">{execution.durationMs} ms</span>
          </div>
        )
      })}
    </div>
  )
}
