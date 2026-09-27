import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Button } from './button'

describe('Button', () => {
  it('renders an accessible native button with a safe default type', () => {
    const markup = renderToStaticMarkup(<Button>Check health</Button>)

    expect(markup).toContain('type="button"')
    expect(markup).toContain('Check health')
  })
})
