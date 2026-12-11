import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Landmark,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiClient, ApiError } from '@/api/client'
import { EmptyState } from '@/components/EmptyState'
import { Loader } from '@/components/Loader'
import { useToast } from '@/components/Toast'
import { Button, Card, CardContent, Dialog } from '@/components/ui/primitives'
import { formatDateIN, formatINRCompact } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AlertItem } from '@/types/bidsure'

const SEVERITY_STYLE = {
  critical: {
    border: 'border-[var(--status-defer-border)]',
    bg: 'bg-[var(--status-defer-bg)]',
    badge:
      'bg-[var(--status-defer-bg)] text-[var(--status-defer)] border-[var(--status-defer-border)]',
    label: 'Critical',
    iconColor: 'text-[var(--status-defer)]',
  },
  warning: {
    border: 'border-[var(--status-reassess-border)]',
    bg: 'bg-[var(--status-reassess-bg)]',
    badge:
      'bg-[var(--status-reassess-bg)] text-[var(--status-reassess)] border-[var(--status-reassess-border)]',
    label: 'Warning',
    iconColor: 'text-[var(--status-reassess)]',
  },
  info: {
    border: 'border-[var(--border-subtle)]',
    bg: 'bg-[var(--accent-soft)]',
    badge: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--border-subtle)]',
    label: 'Notice',
    iconColor: 'text-[var(--accent)]',
  },
}

function getCategoryIcon(category: AlertItem['category']) {
  switch (category) {
    case 'bg_expiry':
      return ShieldAlert
    case 'unpaid_ra_bill':
      return Clock
    case 'cc_od_utilization':
      return Landmark
    default:
      return AlertTriangle
  }
}

function formatAlertMetric(alert: AlertItem): string {
  const val = alert.metric_value
  if (val === null || val === undefined) return 'Action needed'
  if (alert.category === 'cc_od_utilization') {
    return `${val.toFixed(1)}% used`
  }
  if (alert.category === 'bg_expiry') {
    const days = Math.round(val)
    return days < 0 ? `Expired ${Math.abs(days)}d ago` : `${days}d left`
  }
  if (alert.category === 'unpaid_ra_bill') {
    return `${Math.round(val)} days unpaid`
  }
  return formatINRCompact(val)
}

export function AlertsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [showDismissed, setShowDismissed] = useState(false)
  const [clearAllOpen, setClearAllOpen] = useState(false)

  const { data: alerts, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['alerts', showDismissed],
    queryFn: () => apiClient.getAlerts(showDismissed),
  })

  const dismissMutation = useMutation({
    mutationFn: (key: string) => apiClient.dismissAlert(key),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['alerts'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast({ type: 'info', title: 'Alert dismissed' })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Could not dismiss alert', description: err.message })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (key: string) => apiClient.restoreAlert(key),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['alerts'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast({ type: 'success', title: 'Alert restored' })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Could not restore alert', description: err.message })
    },
  })

  const dismissAllMutation = useMutation({
    mutationFn: () => apiClient.dismissAllAlerts(),
    onSuccess: async (res) => {
      setClearAllOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['alerts'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast({ type: 'info', title: `Cleared ${res.dismissed_count} alerts` })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Could not clear alerts', description: err.message })
    },
  })

  if (isLoading) {
    return (
      <Loader
        label="Checking risk alerts..."
        sublabel="Scanning BGs, unpaid RA bills, CC/OD usage, and retention timelines"
      />
    )
  }

  if (isError) {
    const isNetworkErr =
      error instanceof TypeError || (error instanceof ApiError && error.status >= 500)
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
        title={isNetworkErr ? 'Cannot reach the server' : 'Unable to load alerts'}
        description={error instanceof Error ? error.message : 'Backend error'}
        action={<Button onClick={() => refetch()}>Retry</Button>}
      />
    )
  }

  const list = alerts ?? []
  const activeCount = list.filter((a) => !a.dismissed).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Alerts
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Actionable checks for expiring BGs, overdue receivables, and credit limits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={showDismissed}
              onChange={(e) => setShowDismissed(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent)]"
            />
            Show dismissed
          </label>
          {activeCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => setClearAllOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </Button>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6 text-[var(--status-proceed)]" />}
          title="No active alerts"
          description="Bank guarantees, RA bills, CC/OD limits, and retention releases are currently within thresholds."
          action={
            <Link to="/projects">
              <Button variant="secondary">Manage Projects &amp; Data</Button>
            </Link>
          }
        />
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
          {list.map((alert) => {
            const style = SEVERITY_STYLE[alert.severity] ?? SEVERITY_STYLE.warning
            const Icon = getCategoryIcon(alert.category)
            const alertKey = alert.key || `${alert.category}:${alert.entity_id}`

            return (
              <div
                key={alert.id}
                className={cn(
                  'flex flex-col gap-4 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between',
                  alert.dismissed && 'opacity-60'
                )}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={cn(
                      'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                      style.border,
                      style.bg
                    )}
                  >
                    <Icon className={cn('h-4 w-4', style.iconColor)} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          style.badge
                        )}
                      >
                        {style.label}
                      </span>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {alert.title}
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {alert.description}
                    </p>
                    {alert.recommended_action && (
                      <p className="text-xs font-medium text-[var(--accent)]">
                        Action: {alert.recommended_action}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                  <div className="text-right tabular-nums">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {formatAlertMetric(alert)}
                    </p>
                    {alert.due_or_expiry_date && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatDateIN(alert.due_or_expiry_date)}
                      </p>
                    )}
                  </div>

                  {alert.dismissed ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={restoreMutation.isPending}
                      onClick={() => restoreMutation.mutate(alertKey)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={dismissMutation.isPending}
                      onClick={() => dismissMutation.mutate(alertKey)}
                      aria-label={`Dismiss ${alert.title}`}
                    >
                      <X className="h-3.5 w-3.5" />
                      Dismiss
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog
        open={clearAllOpen}
        onClose={() => setClearAllOpen(false)}
        title="Dismiss all active alerts?"
        description="Dismissed alerts stay hidden unless the underlying issue resolves and later re-triggers."
        footer={
          <>
            <Button variant="ghost" onClick={() => setClearAllOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={dismissAllMutation.isPending}
              onClick={() => dismissAllMutation.mutate()}
            >
              {dismissAllMutation.isPending ? 'Clearing...' : 'Clear all'}
            </Button>
          </>
        }
      >
        <Card className="bg-[var(--bg-subtle)]">
          <CardContent className="p-3 text-xs text-[var(--text-secondary)]">
            You can view and restore dismissed alerts anytime using the &ldquo;Show dismissed&rdquo; toggle.
          </CardContent>
        </Card>
      </Dialog>
    </div>
  )
}
