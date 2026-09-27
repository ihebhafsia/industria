import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { operationalStatusPresentation } from './status'

import type { OperationalStatus } from './api/contracts'

import { StatusBadge } from '@/components/common/status-badge'

const expectedStatuses: readonly OperationalStatus[] = [
  'RUNNING',
  'STOPPED',
  'WARNING',
  'FAULT',
  'MAINTENANCE',
  'OFFLINE',
]

describe('industrial operational status design system', () => {
  it('defines every supported operational state centrally', () => {
    expect(Object.keys(operationalStatusPresentation).sort()).toEqual([...expectedStatuses].sort())
  })

  it.each(expectedStatuses)('renders %s with a text label and semantic token classes', (status) => {
    const presentation = operationalStatusPresentation[status]
    const markup = renderToStaticMarkup(<StatusBadge status={status} />)

    expect(markup).toContain(presentation.label)
    expect(presentation.className.split(' ')[0]).toBeTruthy()
    expect(markup).toContain(presentation.dotClassName)
  })
})
