import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7B04A]/60 disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#F7B04A] text-[#0B1026] font-semibold hover:bg-[#f9be68] shadow-sm shadow-[#F7B04A]/15',
        secondary:
          'bg-[#1A244D] text-[#E8ECFF] border border-[#26305A] hover:bg-[#223064] hover:border-[#364580]',
        outline:
          'border border-[#26305A] bg-transparent text-[#E8ECFF] hover:bg-[#172149]',
        ghost: 'text-[#9AA6D1] hover:text-[#E8ECFF] hover:bg-[#172149]',
        danger:
          'bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/30 hover:bg-[#F87171]/25',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 py-2',
        lg: 'h-11 px-5 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
)
Button.displayName = 'Button'

export const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'rounded-xl border border-[#26305A] bg-[#121A3A] text-[#E8ECFF] shadow-lg shadow-black/20',
      className
    )}
    {...props}
  />
))
Card.displayName = 'Card'

export const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex flex-col space-y-1 p-5 pb-3', className)}
    {...props}
  />
))
CardHeader.displayName = 'CardHeader'

export const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      'font-heading text-base font-semibold tracking-tight text-[#E8ECFF]',
      className
    )}
    {...props}
  />
))
CardTitle.displayName = 'CardTitle'

export const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('p-5 pt-2', className)} {...props} />
))
CardContent.displayName = 'CardContent'

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-[#26305A] bg-[#0B1026] px-3 py-1.5 text-sm text-[#E8ECFF] placeholder:text-[#9AA6D1]/50 focus:border-[#F7B04A] focus:outline-none focus:ring-1 focus:ring-[#F7B04A]/50 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
))
Input.displayName = 'Input'

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-[#26305A] bg-[#0B1026] px-3 py-1.5 text-sm text-[#E8ECFF] focus:border-[#F7B04A] focus:outline-none focus:ring-1 focus:ring-[#F7B04A]/50 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
))
Select.displayName = 'Select'

export function ProgressBar({
  value,
  max = 100,
  colorClass = 'bg-[#F7B04A]',
  className,
}: {
  value: number
  max?: number
  colorClass?: string
  className?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-[#0B1026] border border-[#26305A]/70',
        className
      )}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-300', colorClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-xl',
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  maxWidthClass?: string
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'w-full rounded-xl border border-[#26305A] bg-[#121A3A] shadow-2xl',
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between border-b border-[#26305A] px-5 py-4">
          <div>
            <h3 className="font-heading text-lg font-semibold text-[#E8ECFF]">{title}</h3>
            {description && (
              <p className="mt-0.5 text-xs text-[#9AA6D1]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#9AA6D1] hover:bg-[#1A244D] hover:text-[#E8ECFF]"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}
