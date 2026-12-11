import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Wallet,
  Landmark,
  Shield,
  ReceiptIndianRupee,
  Lock,
  Sparkles,
  ArrowRight,
  Database,
  AlertCircle,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { apiClient } from '@/api/client'
import { CsvMappingResponse, ProjectProfitRow } from '@/types/bidsure'
import { formatINRCompact, formatPercent } from '@/lib/format'
import { KpiCard } from '@/components/KpiCard'
import { CurrencyText } from '@/components/CurrencyText'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { FileUpload } from '@/components/FileUpload'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { Loader } from '@/components/Loader'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ProgressBar,
} from '@/components/ui/primitives'

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [mappingPreview, setMappingPreview] = useState<CsvMappingResponse | null>(null)
  const [uploadLoading, setUploadLoading] = useState(false)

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

  const loadSampleMutation = useMutation({
    mutationFn: () => apiClient.loadSampleData(),
    onSuccess: async () => {
      await queryClient.invalidateQueries()
      toast({
        type: 'success',
        title: 'Sharma Constructions sample data loaded',
        description: '5 projects, RA bills, SBI/HDFC CC/OD, and BG facilities are ready.',
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Failed to load sample data',
        description: err.message,
      })
    },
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
          description: 'Review extracted terms before running simulation.',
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
          <p className="font-medium text-[#E8ECFF]">{p.name}</p>
          <p className="text-xs text-[#9AA6D1]">{p.client_name}</p>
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
      header: 'Profit',
      align: 'right',
      render: (p) => (
        <span className="font-semibold text-[#34D399]">
          <CurrencyText value={p.profit} />
        </span>
      ),
    },
    {
      key: 'profit_pct',
      header: 'Profit %',
      align: 'right',
      render: (p) => (
        <span className="rounded-md bg-[#34D399]/10 px-2 py-0.5 text-xs font-semibold text-[#34D399]">
          {formatPercent(p.profit_pct)}
        </span>
      ),
    },
  ]

  if (isLoading) {
    return (
      <Loader
        label="Loading contractor dashboard..."
        sublabel="Fetching cash position, bank facilities, and active projects"
      />
    )
  }

  if (isError) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[#F87171]" />}
        title="Unable to load dashboard"
        description={
          error instanceof Error
            ? error.message
            : 'Check that the FastAPI server is running on port 8000.'
        }
        action={
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
            <Button onClick={() => loadSampleMutation.mutate()}>
              Load sample data
            </Button>
          </div>
        }
      />
    )
  }

  const hasData = Boolean(
    summary && (summary.projects_count > 0 || summary.projects.length > 0 || summary.cc_od_limit > 0)
  )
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

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[#E8ECFF]">
            Liquidity &amp; Guarantee Overview
          </h1>
          <p className="mt-1 text-sm text-[#9AA6D1]">
            Real-time working capital, locked retention, and bank limit headroom before bidding
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => loadSampleMutation.mutate()}
            disabled={loadSampleMutation.isPending}
          >
            <Database className="h-4 w-4 text-[#22D3EE]" />
            {loadSampleMutation.isPending ? 'Loading...' : 'Load sample data'}
          </Button>
          <Button onClick={() => navigate('/new-project')}>
            <Sparkles className="h-4 w-4" />
            Evaluate a new project
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Upload / Quick Onboard Card */}
      <Card>
        <CardContent className="grid gap-5 p-5 lg:grid-cols-[1.5fr_1fr] lg:items-center">
          <div>
            <h2 className="font-heading text-base font-semibold text-[#E8ECFF]">
              Upload Contractor Data or New Tender LOA
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9AA6D1]">
              Drop a <strong className="text-[#E8ECFF]">Tender / LOA PDF</strong> to jump straight into
              clause extraction &amp; cash-flow decision analysis, or drop a{' '}
              <strong className="text-[#E8ECFF]">CSV / Excel</strong> sheet to import ongoing projects.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#9AA6D1]">
              <span className="rounded-md border border-[#26305A] bg-[#0B1026] px-2.5 py-1">
                PDF → LOA Verification
              </span>
              <span className="rounded-md border border-[#26305A] bg-[#0B1026] px-2.5 py-1">
                CSV / XLSX → Fuzzy Column Mapper
              </span>
            </div>
          </div>

          <FileUpload
            compact
            loading={uploadLoading}
            loadingLabel="Reading uploaded document..."
            title="Drop CSV, Excel, or Tender PDF"
            subtitle="Max 25 MB · Instant preview"
            onFileSelected={handleFileUpload}
          />
        </CardContent>
      </Card>

      {!hasData ? (
        <EmptyState
          title="No contractor baseline loaded yet"
          description="Load the Sharma Constructions demo dataset or import your CSV/Excel sheets to view cash, CC/OD, BG headroom, and project profitability."
          action={
            <Button onClick={() => loadSampleMutation.mutate()}>
              <Database className="h-4 w-4" />
              Load sample data
            </Button>
          }
        />
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Cash in Hand"
              value={<CurrencyText value={summary?.cash_in_hand} />}
              subtitle="Liquid bank balance across active accounts"
              icon={<Wallet className="h-5 w-5" />}
              accentColor="text-[#34D399]"
            />
            <KpiCard
              title="CC / OD Facility"
              value={
                <span>
                  <CurrencyText value={summary?.cc_od_used} />{' '}
                  <span className="text-sm font-normal text-[#9AA6D1]">
                    / <CurrencyText value={summary?.cc_od_limit} />
                  </span>
                </span>
              }
              subtitle={`${ccOdPct}% utilized`}
              icon={<Landmark className="h-5 w-5" />}
              progress={{
                value: summary?.cc_od_used ?? 0,
                max: summary?.cc_od_limit ?? 1,
              }}
              progressColor={ccOdPct > 85 ? 'bg-[#F87171]' : 'bg-[#22D3EE]'}
            />
            <KpiCard
              title="Bank Guarantee (BG)"
              value={
                <span>
                  <CurrencyText value={summary?.bg_used} />{' '}
                  <span className="text-sm font-normal text-[#9AA6D1]">
                    / <CurrencyText value={summary?.bg_limit} />
                  </span>
                </span>
              }
              subtitle={`${bgPct}% utilized`}
              icon={<Shield className="h-5 w-5" />}
              progress={{
                value: summary?.bg_used ?? 0,
                max: summary?.bg_limit ?? 1,
              }}
              progressColor="bg-[#A78BFA]"
            />
            <KpiCard
              title="Pending Receivables"
              value={<CurrencyText value={summary?.pending_receivables} />}
              subtitle="Certified & uncollected RA bills (net of retention)"
              icon={<ReceiptIndianRupee className="h-5 w-5" />}
              accentColor="text-[#F7B04A]"
            />
          </div>

          {/* Locked Cash & Bank Headroom */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#FBBF24]" />
                    Locked Cash
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-[#9AA6D1]">
                    Capital immobilized in client retention and bank guarantee FD margins
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-[#9AA6D1]">
                    Total Locked
                  </p>
                  <p className="font-heading text-xl font-bold text-[#FBBF24] tabular-nums">
                    <CurrencyText value={summary?.locked_cash_total} />
                  </p>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
                  <p className="text-xs text-[#9AA6D1]">Retention Held by Clients</p>
                  <p className="mt-1 font-heading text-lg font-bold text-[#E8ECFF] tabular-nums">
                    <CurrencyText value={summary?.retention_held} />
                  </p>
                  <p className="mt-1 text-[11px] text-[#9AA6D1]">
                    Released post DLP completion
                  </p>
                </div>
                <div className="rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-4">
                  <p className="text-xs text-[#9AA6D1]">BG Margin Blocked (FD)</p>
                  <p className="mt-1 font-heading text-lg font-bold text-[#E8ECFF] tabular-nums">
                    <CurrencyText value={summary?.bg_margin_blocked} />
                  </p>
                  <p className="mt-1 text-[11px] text-[#9AA6D1]">
                    Cash collateral on active BGs
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Available Bank Headroom</CardTitle>
                <p className="mt-0.5 text-xs text-[#9AA6D1]">
                  Unused borrowing and guarantee capacity available for new bids
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-3.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#E8ECFF]">Unused CC / OD Limit</span>
                    <span className="font-heading font-bold text-[#22D3EE] tabular-nums">
                      <CurrencyText value={summary?.cc_od_headroom} />
                    </span>
                  </div>
                  <ProgressBar
                    value={summary?.cc_od_headroom ?? 0}
                    max={summary?.cc_od_limit ?? 1}
                    colorClass="bg-[#22D3EE]"
                  />
                  <div className="flex justify-between text-[11px] text-[#9AA6D1] tabular-nums">
                    <span>Used: <CurrencyText value={summary?.cc_od_used} /></span>
                    <span>Limit: <CurrencyText value={summary?.cc_od_limit} /></span>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-[#26305A] bg-[#0B1026]/70 p-3.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#E8ECFF]">Unused BG Limit</span>
                    <span className="font-heading font-bold text-[#A78BFA] tabular-nums">
                      <CurrencyText value={summary?.bg_headroom} />
                    </span>
                  </div>
                  <ProgressBar
                    value={summary?.bg_headroom ?? 0}
                    max={summary?.bg_limit ?? 1}
                    colorClass="bg-[#A78BFA]"
                  />
                  <div className="flex justify-between text-[11px] text-[#9AA6D1] tabular-nums">
                    <span>Used: <CurrencyText value={summary?.bg_used} /></span>
                    <span>Limit: <CurrencyText value={summary?.bg_limit} /></span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Projects Table & Profit Trend Chart */}
          <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-semibold text-[#E8ECFF]">
                  Active &amp; Previous Projects
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/projects')}
                >
                  Manage all data →
                </Button>
              </div>
              <DataTable
                data={summary?.projects ?? []}
                columns={projectColumns}
                keyExtractor={(p) => p.id}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Profit &amp; Cost Trend</CardTitle>
                <p className="text-xs text-[#9AA6D1]">
                  Estimated cost vs net margin across contractor portfolio
                </p>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 10, right: 10, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid stroke="#26305A" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="name"
                        stroke="#9AA6D1"
                        tick={{ fill: '#9AA6D1', fontSize: 11 }}
                      />
                      <YAxis
                        stroke="#9AA6D1"
                        tick={{ fill: '#9AA6D1', fontSize: 11 }}
                        tickFormatter={(v: number) => formatINRCompact(v)}
                        width={68}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1026',
                          borderColor: '#26305A',
                          borderRadius: '10px',
                          color: '#E8ECFF',
                          fontSize: '12px',
                        }}
                        formatter={(val: number) => formatINRCompact(val)}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#9AA6D1' }} />
                      <Bar
                        dataKey="total_cost"
                        name="Cost"
                        fill="#22D3EE"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="profit"
                        name="Profit"
                        fill="#34D399"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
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
