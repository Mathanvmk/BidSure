import { cn } from '@/lib/utils'

export function BidSureLogo({
  size = 'md',
  showTagline = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg'
  showTagline?: boolean
  className?: string
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9'
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[19px]'

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      {/* Architectural shield + precision ledger mark inspired by IBM Carbon + Groww */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSize, 'shrink-0')}
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          fill="#0F62FE"
        />
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
        />
        {/* Rising structural liquidity pillars + checkmark ledger notch */}
        <path
          d="M9.5 23.5V16.5H13.5V23.5H9.5Z"
          fill="rgba(255,255,255,0.72)"
        />
        <path
          d="M16 23.5V13H20V23.5H16Z"
          fill="#FFFFFF"
        />
        <path
          d="M22.5 23.5V10.5L26.5 13V23.5H22.5Z"
          fill="#00E0A8"
        />
        <path
          d="M8.5 26H27.5"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>

      <div className="leading-none">
        <span
          className={cn(
            'font-brand inline-flex items-baseline font-extrabold tracking-[-0.04em] text-[var(--text-primary)]',
            textSize
          )}
        >
          <span>Bid</span>
          <span className="text-[#00A87E]">Sure</span>
          <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
        </span>
        {showTagline && (
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Commit with clarity
          </p>
        )}
      </div>
    </div>
  )
}
