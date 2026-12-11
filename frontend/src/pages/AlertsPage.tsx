import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  BellRing,
  Clock,
  Landmark,
  ShieldAlert,
  CheckCircle2,
  Database,
} from 'lucide-react'
import { apiClient } from '@/api/client'
import { AlertItem } from '@/types/bidsure'
import { formatDateIN, formatINRCompact } from '@/lib/format'
import { Loader } from '@/components/Loader'
import { EmptyState } from '@/components/EmptyState'
import { Button, Card, CardContent } from '@/components/ui/primitives'
import { useToast } from '@/components/Toast'
import { cn } from '@/lib/utils'

const SEVERITY_STYLE = {
  critical: {
    border: 'border-[#F87171]/45',
    bg: 'bg-[#F87171]/10',
    badge: 'bg-[#F87171]/20 text-[#F87171] border-[#F87171]/40',
    label: 'Critical',
  },
  warning: {
    border: 'border-[#FBBF24]/45',
    bg: 'bg-[#FBBF24]/10',
    badge: 'bg-[#FBBF24]/20 text-[#FBBF24] border-[#FBBF24]/40',
    label: 'Warning',
  },
  info: {
    border: 'border-[#22D3EE]/40',
    bg: 'bg-[#22D3EE]/10',
    badge: 'bg-[#22D3EE]/20 text-[#22D3EE] border-[#22D3EE]/40',
    label: 'Notice',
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
  if (alert.category === 'retention_overdue') {
    return formatINRCompact(val)
  }
  return formatINRCompact(val)
}

export function AlertsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: alerts, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiClient.getAlerts(),
  })

  const loadSampleMutation = useMutation({
    mutationFn: () => apiClient.loadSampleData(),
    onSuccess: async () => {
      await queryClient.invalidateQueries()
      toast({ type: 'success', title: 'Sample data loaded' })
    },
  })

  if (isLoading) {
    return (
      <Loader
        label="Checking risk alerts..."
        sublabel="Scanning BG expiries, overdue RA bills, CC/OD utilization, and retention schedules"
      />
    )
  }

  if (isError) {
    return (
      <EmptyState
        title="Unable to load alerts"
        description={error instanceof Error ? error.message : 'Backend error'}
        action={<Button onClick={() => refetch()}>Retry</Button>}
      />
    )
  }

  const list = alerts ?? []
  const criticalCount = list.filter((a) => a.severity === 'critical').length
  const warningCount = list.filter((a) => a.severity === 'warning').length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[#E8ECFF]">
            Liquidity &amp; Compliance Alerts
          </h1>
          <p className="mt-1 text-sm text-[#9AA6D1]">
            Automated early-warning flags: BG expiring &lt;30d, RA bills unpaid 60+d, CC/OD &gt;85%, and overdue retention
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full border border-[#F87171]/40 bg-[#F87171]/15 px-3 py-1 font-semibold text-[#F87171] tabular-nums">
            {criticalCount} Critical
          </span>
          <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-3 py-1 font-semibold text-[#FBBF24] tabular-nums">
            {warningCount} Warning
          </span>
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6 text-[#34D399]" />}
          title="No active risk alerts"
          description="All bank guarantees, RA bills, CC/OD limits, and retention releases are currently within healthy thresholds."
          action={
            <Button variant="secondary" onClick={() => loadSampleMutation.mutate()}>
              <Database className="h-4 w-4" />
              Load Sharma Constructions sample alerts
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {list.map((alert) => {
            const style = SEVERITY_STYLE[alert.severity] ?? SEVERITY_STYLE.warning
            const Icon = getCategoryIcon(alert.category)

            return (
              <Card key={alert.id} className={cn('border', style.border)}>
                <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-start gap-4">
                    <div
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
                        style.border,
                        style.bg
                      )}
                    >
                      <Icon className="h-5 w-5 text-[#E8ECFF]" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                            style.badge
                          )}
                        >
                          {style.label}
                        </span>
                        <h3 className="font-heading text-base font-semibold text-[#E8ECFF]">
                          {alert.title}
                        </h3>
                      </div>
                      <p className="mt-1 text-sm text-[#9AA6D1]">{alert.description}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                        <span className="rounded-md border border-[#26305A] bg-[#0B1026] px-2.5 py-1 text-[#E8ECFF]">
                          {alert.entity_type}: {alert.entity_id}
                        </span>
                        {alert.due_or_expiry_date && (
                          <span className="text-[#22D3EE]">
                            Date: {formatDateIN(alert.due_or_expiry_date)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 md:flex-col md:items-end">
                    <div className="rounded-lg border border-[#26305A] bg-[#0B1026] px-3 py-1.5 text-right tabular-nums">
                      <p className="text-[10px] uppercase tracking-wider text-[#9AA6D1]">
                        Exposure
                      </p>
                      <p className="font-heading text-sm font-bold text-[#F7B04A]">
                        {formatAlertMetric(alert)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#9AA6D1]">
                      <BellRing className="h-3 w-3" />
                      Active rule trigger
                    </span>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
