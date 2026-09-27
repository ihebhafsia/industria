import { describe, expect, it } from 'vitest'

import { decideRuleEvaluation } from './rule-evaluation-state'

const now = new Date('2026-08-22T12:00:10.000Z')
const base = {
  active: false,
  autoResolve: true,
  durationSeconds: 10,
  matches: true,
  now,
  recoveryDurationSeconds: 5,
}

describe('alert duration and recovery state machine', () => {
  it('tracks continuous duration before triggering exactly once', () => {
    expect(decideRuleEvaluation(base)).toBe('TRACK_TRIGGER_DURATION')
    expect(decideRuleEvaluation({ ...base, startedAt: '2026-08-22T12:00:05.000Z' })).toBe(
      'TRACK_TRIGGER_DURATION',
    )
    expect(decideRuleEvaluation({ ...base, startedAt: '2026-08-22T12:00:00.000Z' })).toBe('TRIGGER')
    expect(decideRuleEvaluation({ ...base, active: true })).toBe('NOOP')
  })

  it('starts recovery, auto-resolves after persistence, and detects reactivation', () => {
    expect(decideRuleEvaluation({ ...base, active: true, matches: false })).toBe('START_RECOVERY')
    expect(
      decideRuleEvaluation({
        ...base,
        active: true,
        matches: false,
        recoveryStartedAt: '2026-08-22T12:00:07.000Z',
      }),
    ).toBe('NOOP')
    expect(
      decideRuleEvaluation({
        ...base,
        active: true,
        matches: false,
        recoveryStartedAt: '2026-08-22T12:00:05.000Z',
      }),
    ).toBe('AUTO_RESOLVE')
    expect(
      decideRuleEvaluation({
        ...base,
        active: true,
        recoveryStartedAt: '2026-08-22T12:00:05.000Z',
      }),
    ).toBe('CONDITION_REACTIVATED')
  })

  it('supports immediate trigger/recovery and disabled auto-resolution', () => {
    expect(decideRuleEvaluation({ ...base, durationSeconds: 0 })).toBe('TRIGGER')
    expect(
      decideRuleEvaluation({ ...base, active: true, matches: false, recoveryDurationSeconds: 0 }),
    ).toBe('AUTO_RESOLVE')
    expect(
      decideRuleEvaluation({ ...base, active: true, autoResolve: false, matches: false }),
    ).toBe('CLEAR')
  })
})
