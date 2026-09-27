import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn } from '@industria/ui'

import type { ReactNode } from 'react'

export interface DataTableColumn<T> {
  cell(item: T): ReactNode
  className?: string
  header: string
  id: string
}

interface DataTableProps<T> {
  caption: string
  columns: readonly DataTableColumn<T>[]
  data: readonly T[]
  getRowKey(item: T): string
}

export function DataTable<T>({ caption, columns, data, getRowKey }: DataTableProps<T>) {
  return (
    <Table>
      <caption className="sr-only">{caption}</caption>
      <TableHeader>
        <TableRow className="bg-muted/55 hover:bg-muted/55">
          {columns.map((column) => (
            <TableHead className={column.className} key={column.id} scope="col">
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((item) => (
          <TableRow key={getRowKey(item)}>
            {columns.map((column) => (
              <TableCell className={cn(column.className)} key={column.id}>
                {column.cell(item)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
