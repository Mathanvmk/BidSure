import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Loader({
  label = 'Loading...',
  sublabel,
  className,
}: {
  label?: string
  sublabel?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-[#26305A] bg-[#121A3A]/70 p-10 text-center',
        className
      )}
    >
      <Loader2 className="h-8 w-8 animate-spin text-[#F7B04A]" />
      <p className="mt-3 font-heading text-sm font-semibold text-[#E8ECFF]">{label}</p>
      {sublabel && <p className="mt-1 text-xs text-[#9AA6D1]">{sublabel}</p>}
    </div>
  )
}
