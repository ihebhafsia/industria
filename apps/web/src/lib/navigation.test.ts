import { describe, expect, it } from 'vitest'

import { primaryNavigation, secondaryNavigation } from './navigation'

describe('application information architecture', () => {
  it('provides every required workspace route exactly once', () => {
    const paths = [...primaryNavigation, ...secondaryNavigation].map((item) => item.href)

    expect(paths).toEqual([
      '/overview',
      '/twin',
      '/assets',
      '/maintenance',
      '/inspections',
      '/alerts',
      '/incidents',
      '/energy',
      '/ai',
      '/settings',
    ])
    expect(new Set(paths).size).toBe(paths.length)
  })
})
