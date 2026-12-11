import React from 'react'
import { EmptyState } from './EmptyState'
import { cn } from '@/lib/utils'

export interface ColumnDef<T> {
  key: string
  header: string
  align?: 'left' | 'right' | 'center'
  render: (row: T) => React.ReactNode
  className?: string
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  emptyTitle = 'No records yet',
  emptyDescription = 'Add a record or import a CSV/Excel file to populate this table.',
  emptyAction,
  className,
}: {
  data: T[]
  columns: ColumnDef<T>[]
  keyExtractor: (row: T) => string | number
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  className?: string
}) {
  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-[#26305A] bg-[#121A3A]',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#26305A] bg-[#0B1026]/70">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#9AA6D1]',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#26305A]/70">
            {data.map((row) => (
              <tr
                key={keyExtractor(row)}
                className="transition-colors hover:bg-[#172149]/60"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3 text-sm text-[#E8ECFF] tabular-nums',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.className
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
