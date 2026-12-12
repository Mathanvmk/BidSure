import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
} from 'lucide-react'
import { apiClient, ApiError } from '@/api/client'
import { CurrencyText } from '@/components/CurrencyText'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { FileUpload } from '@/components/FileUpload'
import { Loader } from '@/components/Loader'
import { StatusBadge } from '@/components/StatusBadge'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
} from '@/components/ui/primitives'
import { formatDateIN, formatINRCompact, formatPercent } from '@/lib/format'
import { CsvMappingResponse, ProjectProfitRow } from '@/types/bidsure'

function Stat({
  label,
  value,
  hint,
  usedPct,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  usedPct?: number
}) {
  return (
    <div className="min-w-0 px-6 py-5">
      <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
        {value}
      </p>
      {usedPct !== undefined && (
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.min(100, Math.max(0, usedPct))}%`,
              backgroundColor: usedPct > 85 ? 'var(--status-defer)' : 'var(--accent)',
            }}
          />
        </div>
      )}
      {hint && <p className="mt-1.5 text-xs text-[var(--text-secondary)] tabular-nums">{hint}</p>}
    </div>
  )
}

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [mappingPreview, setMappingPreview] = useState<CsvMappingResponse | null>(null)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [showQuickUpload, setShowQuickUpload] = useState(false)

  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiClient.getDashboard(),
  })

  const decisionsQuery = useQuery({
    queryKey: ['decisions'],
    queryFn: () => apiClient.listDecisions(),
  })

  const alertsQuery = useQuery({
    queryKey: ['alerts', false],
    queryFn: () => apiClient.getAlerts(false),
  })

  const confirmCsvMutation = useMutation({
    mutationFn: (columnMap: Record<string, string>) =>
      apiClient.confirmCsvImport({
        filename: mappingPreview!.filename,
        entity_type: mappingPreview!.entity_type,
        column_map: columnMap,
      }),
    onSuccess: async (res) => {
      setMappingPreview(null)
      await queryClient.invalidateQueries()
      toast({
        type: 'success',
        title: 'Data imported',
        description: res.message ?? `Imported ${res.imported_count} rows`,
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Import failed',
        description: err.message,
      })
    },
  })

  const handleFileUpload = async (file: File) => {
    setUploadLoading(true)
    try {
      const lower = file.name.toLowerCase()
      if (lower.endsWith('.pdf')) {
        const tender = await apiClient.uploadTenderPdf(file)
        localStorage.setItem('bidsure:lastTenderId', tender.id)
        toast({
          type: 'success',
          title: 'Tender PDF extracted',
          description: 'Review and verify extracted clauses before running analysis.',
        })
        navigate(`/new-project?tenderId=${encodeURIComponent(tender.id)}`)
      } else {
        const mapping = await apiClient.previewCsvImport(file, 'projects')
        setMappingPreview(mapping)
      }
    } catch (err) {
      toast({
        type: 'error',
        title: 'File upload failed',
        description: err instanceof Error ? err.message : 'Unable to parse file',
      })
    } finally {
      setUploadLoading(false)
    }
  }

  const projectColumns: ColumnDef<ProjectProfitRow>[] = [
    {
      key: 'name',
      header: 'Project',
      render: (p) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{p.name}</p>
          <p className="text-xs text-[var(--text-muted)]">{p.client_name}</p>
        </div>
      ),
    },
    {
      key: 'contract_value',
      header: 'Contract value',
      align: 'right',
      render: (p) => <CurrencyText value={p.contract_value} />,
    },
    {
      key: 'total_cost',
      header: 'Cost',
      align: 'right',
      render: (p) => <CurrencyText value={p.total_cost} />,
    },
    {
      key: 'profit',
      header: 'Profit',
      align: 'right',
      render: (p) => <CurrencyText value={p.profit} />,
    },
    {
      key: 'profit_pct',
      header: 'Margin',
      align: 'right',
      render: (p) => (
        <span
          className={
            'font-medium tabular-nums ' +
            (p.profit_pct < 0 ? 'text-[var(--status-defer)]' : 'text-[var(--status-proceed)]')
          }
        >
          {formatPercent(p.profit_pct)}
        </span>
      ),
    },
  ]

  if (isLoading) {
    return (
      <Loader
        label="Loading your financial position..."
        sublabel="Fetching cash balances, bank limits, and active projects"
      />
    )
  }

  if (isError) {
    const isNetworkErr =
      error instanceof TypeError || (error instanceof ApiError && error.status >= 500)
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
        title={isNetworkErr ? 'Cannot reach the server' : 'Unable to load overview'}
        description={
          error instanceof Error
            ? error.message
            : 'Check that the BidSure backend server is running and try again.'
        }
        action={
          <Button variant="primary" onClick={() => refetch()}>
            Retry
          </Button>
        }
      />
    )
  }

  const hasData = Boolean(
    summary &&
      (summary.projects_count > 0 ||
        summary.projects.length > 0 ||
        summary.cc_od_limit > 0 ||
        summary.bg_limit > 0 ||
        summary.cash_in_hand > 0)
  )

  const ccOdMissing = summary?.cc_od_limit_provided === false
  const bgMissing = summary?.bg_limit_provided === false
  const ccOdPct =
    summary && summary.cc_od_limit > 0
      ? Math.round((summary.cc_od_used / summary.cc_od_limit) * 100)
      : 0
  const bgPct =
    summary && summary.bg_limit > 0
      ? Math.round((summary.bg_used / summary.bg_limit) * 100)
      : 0

  const recentDecisions = (decisionsQuery.data ?? []).slice(0, 3)
  const topAlerts = (alertsQuery.data ?? []).slice(0, 3)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Your cash and bank capacity today — before you commit to a new project.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasData && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowQuickUpload((v) => !v)}
            >
              {showQuickUpload ? 'Hide upload' : 'Import data'}
            </Button>
          )}
          <Button onClick={() => navigate('/new-project')}>
            Evaluate a tender
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Collapsible Quick Upload Card when data exists */}
      {hasData && showQuickUpload && (
        <Card>
          <CardContent className="grid gap-5 p-5 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <h2 className="font-heading text-base font-semibold text-[var(--text-primary)]">
                Quick Upload — Tender PDF or Portfolio Sheet
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Drop an LOA/Tender PDF to extract terms, or a CSV/Excel file to import projects.
              </p>
            </div>
            <FileUpload
              compact
              loading={uploadLoading}
              loadingLabel="Reading uploaded file..."
              title="Drop CSV, Excel, or Tender PDF"
              subtitle="Instant preview"
              onFileSelected={handleFileUpload}
            />
          </CardContent>
        </Card>
      )}

      {!hasData ? (
        <div className="space-y-5">
          <Card data-testid="first-run-checklist" className="p-2">
            <CardContent className="flex flex-col items-start justify-between gap-6 p-6 md:flex-row md:items-center">
              <div className="max-w-xl space-y-2">
                <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]">
                  Getting Started
                </span>
                <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  Let&apos;s build your financial picture.
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Add your bank limits, cash balance, and ongoing work so BidSure can calculate real capacity before you accept a project.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-3">
                  <Button onClick={() => navigate('/projects?tab=bank')}>
                    <Plus className="h-4 w-4" />
                    Enter details manually
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate('/projects')}
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Import financial data
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate('/new-project')}
                  >
                    <FileText className="h-4 w-4" />
                    Upload documents
                  </Button>
                </div>
              </div>

              <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Guided setup
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Need a step-by-step walkthrough for bank limits, receivables, and projects?
                </p>
                <Link to="/onboarding" className="mt-3 inline-flex">
                  <Button variant="secondary" size="sm">
                    Open setup wizard
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          <FileUpload
            loading={uploadLoading}
            loadingLabel="Reading uploaded file..."
            title="Drop a Tender PDF, CSV, or Excel sheet here"
            subtitle="Supports .pdf, .csv, and .xlsx"
            onFileSelected={handleFileUpload}
          />
        </div>
      ) : (
        <>
          {/* Position summary: one calm strip instead of five competing cards */}
          <Card className="p-0" data-testid="position-summary">
            <div className="grid divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              <Stat
                label="Available cash"
                value={<CurrencyText value={summary?.cash_in_hand} />}
                hint="Liquid bank balance"
              />
              <Stat
                label="CC/OD headroom"
                value={
                  ccOdMissing ? (
                    <span className="text-[var(--status-reassess)]">Not provided</span>
                  ) : (
                    <CurrencyText value={summary?.cc_od_headroom} />
                  )
                }
                hint={
                  ccOdMissing
                    ? 'Add your CC/OD limit'
                    : `${ccOdPct}% of ${formatINRCompact(summary?.cc_od_limit ?? 0)} used`
                }
                usedPct={ccOdMissing ? undefined : ccOdPct}
              />
              <Stat
                label="BG headroom"
                value={
                  bgMissing ? (
                    <span className="text-[var(--status-reassess)]">Not provided</span>
                  ) : (
                    <CurrencyText value={summary?.bg_headroom} />
                  )
                }
                hint={
                  bgMissing
                    ? `Active BGs ${formatINRCompact(summary?.bg_used ?? 0)}`
                    : `${bgPct}% of ${formatINRCompact(summary?.bg_limit ?? 0)} used`
                }
                usedPct={bgMissing ? undefined : bgPct}
              />
              <Stat
                label="Pending receivables"
                value={<CurrencyText value={summary?.pending_receivables} />}
                hint="Uncollected RA bills"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-6 py-3 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5" title="Retention withheld by clients and FD margin pledged on active BGs are not counted as available cash.">
                <Lock className="h-3.5 w-3.5" />
                Locked cash{' '}
                <strong className="font-semibold text-[var(--text-primary)]">
                  <CurrencyText value={summary?.locked_cash_total} />
                </strong>
                <span>
                  · retention <CurrencyText value={summary?.retention_held} /> · BG margin{' '}
                  <CurrencyText value={summary?.bg_margin_blocked} />
                </span>
              </span>
              <span data-testid="data-as-of-label" className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Data as of {summary?.data_as_of || summary?.data_readiness?.as_of_date || 'today'}
              </span>
            </div>
          </Card>

          {/* Data readiness: only shown when something needs attention */}
          {summary?.data_readiness &&
            (summary.data_readiness.warnings.length > 0 ||
              summary.data_readiness.items.some((i) => i.status !== 'Provided')) && (
              <div
                data-testid="data-readiness-card"
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-4 py-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-reassess)]" />
                  <div className="text-sm">
                    <p className="font-medium text-[var(--text-primary)]">
                      Some data is missing or out of date — results may be less accurate
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {summary.data_readiness.items
                        .filter((i) => i.status !== 'Provided' || i.is_stale)
                        .map((i) => `${i.label} (${i.status === 'Provided' ? 'old' : 'missing'})`)
                        .join(' · ') || summary.data_readiness.warnings.join(' · ')}
                    </p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate('/projects')}>
                  Update data
                </Button>
              </div>
            )}

          {/* Alerts & Decisions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Needs attention</h2>
                <Link to="/alerts" className="text-xs font-medium text-[var(--accent)] hover:underline">
                  All alerts ({summary?.alert_count ?? topAlerts.length})
                </Link>
              </div>
              {topAlerts.length === 0 ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-[var(--text-muted)]">
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-proceed)]" />
                  Nothing urgent. Limits, receivables and BGs are within thresholds.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {topAlerts.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 py-3">
                      <span
                        className={
                          'mt-1.5 h-2 w-2 shrink-0 rounded-full ' +
                          (a.severity === 'critical'
                            ? 'bg-[var(--status-defer)]'
                            : 'bg-[var(--status-reassess)]')
                        }
                        aria-label={a.severity === 'critical' ? 'Critical' : 'Warning'}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{a.title}</p>
                        <p className="truncate text-xs text-[var(--text-muted)]">
                          {a.recommended_action || a.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Recent decisions</h2>
                <Link to="/decisions" className="text-xs font-medium text-[var(--accent)] hover:underline">
                  View all
                </Link>
              </div>
              {recentDecisions.length === 0 ? (
                <div className="mt-4">
                  <p className="text-sm text-[var(--text-muted)]">
                    No saved decisions yet. Evaluate a tender to see if you can take it on.
                  </p>
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate('/new-project')}>
                    Evaluate a tender
                  </Button>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {recentDecisions.map((d) => (
                    <li key={d.id}>
                      <Link
                        to={`/decisions?id=${encodeURIComponent(d.id)}`}
                        className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {d.tender_title || 'Tender evaluation'}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {formatDateIN(d.saved_at.slice(0, 10))}
                          </p>
                        </div>
                        <StatusBadge status={d.outcome} size="sm" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Projects */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Projects</h2>
              <Link to="/projects" className="text-xs font-medium text-[var(--accent)] hover:underline">
                Manage data
              </Link>
            </div>
            <DataTable
              data={summary?.projects ?? []}
              columns={projectColumns}
              keyExtractor={(p) => p.id}
              emptyTitle="No projects added yet."
            />
          </div>
        </>
      )}

      <CsvMappingDialog
        open={Boolean(mappingPreview)}
        mappingData={mappingPreview}
        confirming={confirmCsvMutation.isPending}
        onClose={() => setMappingPreview(null)}
        onConfirm={(colMap) => confirmCsvMutation.mutate(colMap)}
      />
    </div>
  )
}
