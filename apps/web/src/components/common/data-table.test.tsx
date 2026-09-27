import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { DataTable, type DataTableColumn } from './data-table'

interface TestRow {
  code: string
  id: string
  name: string
}

const columns: readonly DataTableColumn<TestRow>[] = [
  { cell: (row) => row.code, header: 'Code', id: 'code' },
  { cell: (row) => row.name, header: 'Asset', id: 'name' },
]

describe('DataTable', () => {
  it('renders semantic headings, caption, and row data', () => {
    const markup = renderToStaticMarkup(
      <DataTable
        caption="Factory assets"
        columns={columns}
        data={[{ code: 'M01', id: 'asset-1', name: 'Injection Machine 01' }]}
        getRowKey={(row) => row.id}
      />,
    )

    expect(markup).toContain('<caption class="sr-only">Factory assets</caption>')
    expect(markup).toContain('scope="col"')
    expect(markup).toContain('Injection Machine 01')
  })
})
