import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastType = 'success' | 'warning' | 'error' | 'info'

interface ToastItem {
  id: string
  title: string
  description?: string
  type: ToastType
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, 'id'>) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (item: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setItems((prev) => [...prev, { ...item, id }])
      setTimeout(() => {
        dismiss(id)
      }, 4200)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
        {items.map((item) => {
          const Icon =
            item.type === 'success'
              ? CheckCircle2
              : item.type === 'warning'
                ? AlertTriangle
                : item.type === 'error'
                  ? XCircle
                  : Info
          const borderColor =
            item.type === 'success'
              ? 'border-[var(--status-proceed-border)]'
              : item.type === 'warning'
                ? 'border-[var(--status-reassess-border)]'
                : item.type === 'error'
                  ? 'border-[var(--status-defer-border)]'
                  : 'border-[var(--accent)]/40'
          const iconColor =
            item.type === 'success'
              ? 'text-[var(--status-proceed)]'
              : item.type === 'warning'
                ? 'text-[var(--status-reassess)]'
                : item.type === 'error'
                  ? 'text-[var(--status-defer)]'
                  : 'text-[var(--accent)]'

          return (
            <div
              key={item.id}
              style={{ boxShadow: 'var(--shadow-card)' }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-2xl border bg-[var(--bg-surface)] p-3.5',
                borderColor
              )}
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconColor)} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return ctx
}
