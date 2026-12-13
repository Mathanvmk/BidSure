import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Info,
  Landmark,
  Lock,
  Plus,
  ReceiptIndianRupee,
  Shield,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiClient, ApiError } from '@/api/client'
import { CurrencyText } from '@/components/CurrencyText'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { FileUpload } from '@/components/FileUpload'
import { KpiCard } from '@/components/KpiCard'
import { Loader } from '@/components/Loader'
import { StatusBadge } from '@/components/StatusBadge'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ProgressBar,
} from '@/components/ui/primitives'
import { formatDateIN, formatINRCompact, formatPercent } from '@/lib/format'
import { CsvMappingResponse, ProjectProfitRow } from '@/types/bidsure'

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [mappingPreview, setMappingPreview] = useState<CsvMappingResponse | null>(null)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [showQuickUpload, setShowQuickUpload] = useState(false)
  const [projectFilter, setProjectFilter] = useState<'ALL' | 'Ongoing' | 'Completed'>('ALL')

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
        const mapping = await apiClient.previewCsvImport(file)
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
      header: 'Contract Value',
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
      header: 'Profit / Loss',
      align: 'right',
      render: (p) => (
        <span
          className={`font-semibold ${
            p.profit < 0 ? 'text-[var(--status-defer)]' : 'text-[var(--status-proceed)]'
          }`}
        >
          <CurrencyText value={p.profit} />
        </span>
      ),
    },
    {
      key: 'profit_pct',
      header: 'Margin',
      align: 'right',
      render: (p) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            p.profit_pct < 0
              ? 'bg-[var(--status-defer-bg)] text-[var(--status-defer)]'
              : 'bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]'
          }`}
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

  const chartData = (summary?.projects ?? []).map((p) => ({
    name: p.name.split(' ').slice(0, 2).join(' '),
    total_cost: p.total_cost,
    profit: p.profit,
  }))

  const recentDecisions = (decisionsQuery.data ?? []).slice(0, 3)
  const topAlerts = (alertsQuery.data ?? []).slice(0, 3)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            Your Financial Position
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Available cash, bank capacity, and commitments at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasData && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowQuickUpload((v) => !v)}
            >
              {showQuickUpload ? 'Hide Upload' : 'Import / Upload'}
            </Button>
          )}
          <Button onClick={() => navigate('/new-project')}>
            Evaluate New Project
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

              <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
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
          {/* Data freshness label */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Liquidity &amp; Limits
            </span>
            <span
              data-testid="data-as-of-label"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--text-secondary)]"
            >
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              Data as of {summary?.data_as_of || summary?.data_readiness?.as_of_date || 'today'}
            </span>
          </div>

          {/* 5 Horizontal KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard
              title="Available Cash"
              value={<CurrencyText value={summary?.cash_in_hand} />}
              badge="Liquid balance"
              badgeTone="proceed"
              subtitle="Usable liquid bank balance"
              icon={<Wallet className="h-4 w-4" />}
              to="/projects?tab=bank"
            />

            <KpiCard
              title="Locked Cash"
              value={<CurrencyText value={summary?.locked_cash_total} />}
              badge="Restricted"
              badgeTone="reassess"
              subtitle="Retention & BG FD margins"
              icon={<Lock className="h-4 w-4" />}
              to="/projects?tab=projects"
            />

            <KpiCard
              title="CC / OD Headroom"
              value={
                ccOdMissing ? (
                  <span className="text-base font-semibold text-[var(--status-reassess)]">
                    Not provided
                  </span>
                ) : (
                  <CurrencyText value={summary?.cc_od_headroom} />
                )
              }
              badge={`${ccOdPct}% used`}
              badgeTone={ccOdMissing ? 'reassess' : ccOdPct > 85 ? 'defer' : 'accent'}
              subtitle={
                ccOdMissing
                  ? 'Add CC/OD limit in Projects & Data'
                  : `${ccOdPct}% of ${formatINRCompact(summary?.cc_od_limit ?? 0)} used`
              }
              icon={<Landmark className="h-4 w-4" />}
              to="/projects?tab=bank"
              progress={
                ccOdMissing
                  ? undefined
                  : {
                      value: summary?.cc_od_used ?? 0,
                      max: Math.max(1, summary?.cc_od_limit ?? 1),
                    }
              }
              progressColor={
                ccOdPct > 85 ? 'bg-[var(--status-defer)]' : 'bg-[var(--accent)]'
              }
            />

            <KpiCard
              title="BG Headroom"
              value={
                bgMissing ? (
                  <span className="text-base font-semibold text-[var(--status-reassess)]">
                    Not provided
                  </span>
                ) : (
                  <CurrencyText value={summary?.bg_headroom} />
                )
              }
              badge={`${bgPct}% used`}
              badgeTone={bgMissing ? 'reassess' : 'proceed'}
              subtitle={
                bgMissing
                  ? `Active BGs: ${formatINRCompact(summary?.bg_used ?? 0)}`
                  : `${bgPct}% of ${formatINRCompact(summary?.bg_limit ?? 0)} used`
              }
              icon={<Shield className="h-4 w-4" />}
              to="/projects?tab=bgs"
              progress={
                bgMissing
                  ? undefined
                  : {
                      value: summary?.bg_used ?? 0,
                      max: Math.max(1, summary?.bg_limit ?? 1),
                    }
              }
              progressColor="bg-[var(--status-proceed)]"
            />

            <KpiCard
              title="Pending Receivables"
              value={<CurrencyText value={summary?.pending_receivables} />}
              badge="RA bills"
              badgeTone="accent"
              subtitle="Uncollected RA bills"
              icon={<ReceiptIndianRupee className="h-4 w-4" />}
              to="/projects?tab=ra_bills"
            />
          </div>

          {/* Restricted Cash & Financial Readiness */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Financial Readiness */}
            {summary?.data_readiness && (
              <Card data-testid="data-readiness-card" className="lg:col-span-7">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base">Financial Readiness</CardTitle>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Status across your 5 core financial inputs
                    </p>
                  </div>
                  {summary.data_readiness.warnings.length > 0 && (
                    <span className="rounded-full border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-reassess)]">
                      {summary.data_readiness.warnings.length} notice(s)
                    </span>
                  )}
                </CardHeader>
                <CardContent className="grid gap-2.5 sm:grid-cols-2">
                  {summary.data_readiness.items.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {item.status === 'Provided'
                            ? `Updated ${item.last_updated || summary.data_readiness?.as_of_date}`
                            : 'Missing'}
                        </p>
                      </div>
                      {item.status === 'Provided' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-proceed)]" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-reassess)]" />
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Locked Cash Breakdown */}
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    Locked Cash Breakdown
                    <span
                      className="group relative inline-flex cursor-help items-center"
                      tabIndex={0}
                      aria-label="Locked cash explanation"
                    >
                      <Info className="h-4 w-4 text-[var(--text-muted)] hover:text-[var(--accent)]" />
                      <span className="pointer-events-none absolute right-0 top-6 z-30 hidden w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs font-normal leading-relaxed text-[var(--text-secondary)] shadow-lg group-hover:block group-focus:block">
                        Retention withheld by clients and FD margins pledged on active BGs are reserved for obligations and excluded from liquid cash.
                      </span>
                    </span>
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Cash reserved for other obligations
                  </p>
                </div>
                <span className="font-heading text-lg font-semibold text-[var(--status-reassess)] tabular-nums">
                  <CurrencyText value={summary?.locked_cash_total} />
                </span>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-muted)]">Retention Held</p>
                  <p className="mt-1 font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                    <CurrencyText value={summary?.retention_held} />
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                  <p className="text-xs text-[var(--text-muted)]">BG FD Margin</p>
                  <p className="mt-1 font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                    <CurrencyText value={summary?.bg_margin_blocked} />
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <ProgressBar
                    value={summary?.cc_od_headroom ?? 0}
                    max={Math.max(1, summary?.cc_od_limit ?? 1)}
                    colorClass="bg-[var(--accent)]"
                  />
                  <div className="mt-1.5 flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>CC/OD Used: <CurrencyText value={summary?.cc_od_used} /></span>
                    <span>Limit: <CurrencyText value={summary?.cc_od_limit} /></span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Decisions & Important Alerts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="h-4 w-4 text-[var(--accent)]" />
                  Recent Decisions
                </CardTitle>
                <Link
                  to="/decisions"
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  View all →
                </Link>
              </CardHeader>
              <CardContent>
                {recentDecisions.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--text-muted)]">
                    No saved decisions yet. Evaluate a new tender to create your first decision snapshot.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {recentDecisions.map((d) => (
                      <Link
                        key={d.id}
                        to={`/decisions?id=${encodeURIComponent(d.id)}`}
                        className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {d.tender_title || 'Tender Evaluation'}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {formatDateIN(d.saved_at.slice(0, 10))}
                          </p>
                        </div>
                        <StatusBadge status={d.outcome} />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="h-4 w-4 text-[var(--status-reassess)]" />
                  Important Alerts
                </CardTitle>
                <Link
                  to="/alerts"
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  View all ({summary?.alert_count ?? topAlerts.length}) →
                </Link>
              </CardHeader>
              <CardContent>
                {topAlerts.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--text-muted)]">
                    No active risk alerts. Facilities, receivables, and BGs are within thresholds.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {topAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {a.title}
                          </p>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            {a.recommended_action || a.description}
                          </p>
                        </div>
                        <StatusBadge
                          status={a.severity === 'critical' ? 'Critical' : 'Needs review'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Active Projects & Profit Trend */}
          <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-semibold text-[var(--text-primary)]">
                  Active &amp; Previous Projects
                </h2>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    {(['ALL', 'Ongoing', 'Completed'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setProjectFilter(tab)}
                        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                          projectFilter === tab
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {tab === 'ALL' ? 'All' : tab}
                      </button>
                    ))}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/projects')}
                  >
                    Manage data →
                  </Button>
                </div>
              </div>
              <DataTable
                data={(summary?.projects ?? []).filter((p) =>
                  projectFilter === 'ALL'
                    ? true
                    : p.status.toLowerCase() === projectFilter.toLowerCase()
                )}
                columns={projectColumns}
                keyExtractor={(p) => p.id}
                emptyTitle="No projects match this filter."
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Profit &amp; Cost Overview</CardTitle>
                <p className="text-xs text-[var(--text-muted)]">
                  Contract cost vs margin across recorded projects
                </p>
              </CardHeader>
              <CardContent>
                {chartData.length === 0 ? (
                  <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                    Add projects to visualize margin history.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 10, left: 4, bottom: 0 }}
                      >
                        <CartesianGrid
                          stroke="var(--chart-grid)"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          stroke="var(--text-muted)"
                          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        />
                        <YAxis
                          stroke="var(--text-muted)"
                          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                          tickFormatter={(v: number) => formatINRCompact(v)}
                          width={68}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            borderRadius: '10px',
                            color: 'var(--text-primary)',
                            fontSize: '12px',
                          }}
                          formatter={(val: number) => formatINRCompact(val)}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', color: 'var(--text-muted)' }} />
                        <Bar
                          dataKey="total_cost"
                          name="Cost"
                          fill="var(--chart-project)"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="profit"
                          name="Profit"
                          fill="var(--status-proceed)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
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
