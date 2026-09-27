export type RuleEvaluationDecision =
  | 'AUTO_RESOLVE'
  | 'CLEAR'
  | 'CONDITION_REACTIVATED'
  | 'NOOP'
  | 'START_RECOVERY'
  | 'TRACK_TRIGGER_DURATION'
  | 'TRIGGER'

export function decideRuleEvaluation(input: {
  active: boolean
  autoResolve: boolean
  durationSeconds: number
  matches: boolean
  now: Date
  recoveryDurationSeconds: number
  recoveryStartedAt?: string | undefined
  startedAt?: string | undefined
}): RuleEvaluationDecision {
  if (input.matches) {
    if (input.active) {
      return input.recoveryStartedAt ? 'CONDITION_REACTIVATED' : 'NOOP'
    }
    if (!input.startedAt && input.durationSeconds > 0) return 'TRACK_TRIGGER_DURATION'
    if (
      input.durationSeconds > 0 &&
      input.startedAt &&
      input.now.getTime() - new Date(input.startedAt).getTime() < input.durationSeconds * 1_000
    ) {
      return 'TRACK_TRIGGER_DURATION'
    }
    return 'TRIGGER'
  }

  if (!input.active || !input.autoResolve) return 'CLEAR'
  if (input.recoveryDurationSeconds === 0) return 'AUTO_RESOLVE'
  if (!input.recoveryStartedAt) return 'START_RECOVERY'
  return input.now.getTime() - new Date(input.recoveryStartedAt).getTime() >=
    input.recoveryDurationSeconds * 1_000
    ? 'AUTO_RESOLVE'
    : 'NOOP'
}
