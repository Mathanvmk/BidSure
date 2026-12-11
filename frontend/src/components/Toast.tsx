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
              ? 'border-[#34D399]/50'
              : item.type === 'warning'
                ? 'border-[#FBBF24]/50'
                : item.type === 'error'
                  ? 'border-[#F87171]/50'
                  : 'border-[#22D3EE]/50'
          const iconColor =
            item.type === 'success'
              ? 'text-[#34D399]'
              : item.type === 'warning'
                ? 'text-[#FBBF24]'
                : item.type === 'error'
                  ? 'text-[#F87171]'
                  : 'text-[#22D3EE]'

          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-xl border bg-[#121A3A] p-3.5 shadow-xl shadow-black/40',
                borderColor
              )}
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconColor)} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#E8ECFF]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[#9AA6D1]">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-[#9AA6D1] hover:text-[#E8ECFF]"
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
