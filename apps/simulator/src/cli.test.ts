import { describe, expect, it } from 'vitest'

import { parseCommand } from './cli'

describe('parseCommand', () => {
  it('uses status as the safe default', () => {
    expect(parseCommand([])).toEqual({ kind: 'status' })
  })

  it('parses scenario aliases and normal reset', () => {
    expect(parseCommand(['scenario', 'c01', 'vibration-degradation'])).toEqual({
      assetCode: 'C01',
      kind: 'scenario',
      scenario: 'VIBRATION_DEGRADATION',
    })
    expect(parseCommand(['scenario', 'C01', 'normal'])).toMatchObject({
      scenario: 'NORMAL',
    })
  })

  it('parses bounded start controls', () => {
    expect(
      parseCommand([
        'start',
        '--speed',
        '10',
        '--interval-ms',
        '500',
        '--seed',
        'test-seed',
        '--ticks',
        '2',
      ]),
    ).toMatchObject({
      intervalMs: 500,
      kind: 'start',
      seed: 'test-seed',
      speed: 10,
      ticks: 2,
    })
  })

  it('rejects unknown commands and unsafe publish rates', () => {
    expect(() => parseCommand(['publish'])).toThrow('Unknown simulator command')
    expect(() => parseCommand(['start', '--interval-ms', '10'])).toThrow('at least 250')
  })
})
