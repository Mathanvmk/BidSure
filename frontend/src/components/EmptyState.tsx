import React from 'react'
import { Inbox } from 'lucide-react'
import { cn } from '@/lib/utils'

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#26305A] bg-[#121A3A]/50 p-10 text-center',
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1A244D] text-[#F7B04A]">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="mt-4 font-heading text-base font-semibold text-[#E8ECFF]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#9AA6D1]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
