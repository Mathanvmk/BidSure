import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { apiClient, ApiError } from '@/api/client'
import { CurrencyText } from '@/components/CurrencyText'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { Loader } from '@/components/Loader'
import { StatusBadge } from '@/components/StatusBadge'
import { useToast } from '@/components/Toast'
import { Button, Dialog, Input, Select } from '@/components/ui/primitives'
import { formatDateIN, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  BankFacility,
  BankFacilityInput,
  BankGuarantee,
  BankGuaranteeInput,
  CsvMappingResponse,
  Project,
  ProjectInput,
  RABill,
  RABillInput,
} from '@/types/bidsure'

type TabKey = 'projects' | 'ra_bills' | 'payables' | 'bank_facilities' | 'bank_guarantees'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'projects', label: 'Projects' },
  { key: 'ra_bills', label: 'Receivables' },
  { key: 'payables', label: 'Payables' },
  { key: 'bank_facilities', label: 'Bank Facilities' },
  { key: 'bank_guarantees', label: 'Bank Guarantees' },
]

const TAB_PARAM_MAP: Record<string, TabKey> = {
  projects: 'projects',
  bills: 'ra_bills',
  ra_bills: 'ra_bills',
  receivables: 'ra_bills',
  payables: 'payables',
  bank: 'bank_facilities',
  bank_facilities: 'bank_facilities',
  bgs: 'bank_guarantees',
  bank_guarantees: 'bank_guarantees',
}

type DeleteConfirmTarget =
  | { type: 'project'; id: string; label: string }
  | { type: 'bill'; id: string; label: string }
  | { type: 'facility'; id: string; label: string }
  | { type: 'bg'; id: string; label: string }
  | null

export function ProjectsDataPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [searchParams] = useSearchParams()
  const paramTab = TAB_PARAM_MAP[searchParams.get('tab') ?? '']

  const [activeTab, setActiveTab] = useState<TabKey>(paramTab ?? 'projects')
  const [mappingPreview, setMappingPreview] = useState<CsvMappingResponse | null>(null)
  const [importingCsv, setImportingCsv] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<DeleteConfirmTarget>(null)

  const [projectModal, setProjectModal] = useState<{ open: boolean; editing: Project | null }>({
    open: false,
    editing: null,
  })
  const [billModal, setBillModal] = useState<{ open: boolean; editing: RABill | null }>({
    open: false,
    editing: null,
  })
  const [facilityModal, setFacilityModal] = useState<{
    open: boolean
    editing: BankFacility | null
  }>({ open: false, editing: null })
  const [bgModal, setBgModal] = useState<{ open: boolean; editing: BankGuarantee | null }>({
    open: false,
    editing: null,
  })

  useEffect(() => {
    if (paramTab) setActiveTab(paramTab)
  }, [paramTab])

  const projectsQuery = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiClient.listProjects(),
  })
  const billsQuery = useQuery({
    queryKey: ['ra-bills'],
    queryFn: () => apiClient.listRABills(),
  })
  const facilitiesQuery = useQuery({
    queryKey: ['bank-facilities'],
    queryFn: () => apiClient.listBankFacilities(),
  })
  const bgsQuery = useQuery({
    queryKey: ['bank-guarantees'],
    queryFn: () => apiClient.listBankGuarantees(),
  })

  const invalidateAll = async () => {
    await queryClient.invalidateQueries()
  }

  const deleteProject = useMutation({
    mutationFn: (id: string) => apiClient.deleteProject(id),
    onSuccess: async () => {
      setConfirmDelete(null)
      await invalidateAll()
      toast({ type: 'success', title: 'Project deleted' })
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Delete failed', description: err.message }),
  })
  const deleteBill = useMutation({
    mutationFn: (id: string) => apiClient.deleteRABill(id),
    onSuccess: async () => {
      setConfirmDelete(null)
      await invalidateAll()
      toast({ type: 'success', title: 'Receivable deleted' })
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Delete failed', description: err.message }),
  })
  const deleteFacility = useMutation({
    mutationFn: (id: string) => apiClient.deleteBankFacility(id),
    onSuccess: async () => {
      setConfirmDelete(null)
      await invalidateAll()
      toast({ type: 'success', title: 'Bank facility deleted' })
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Delete failed', description: err.message }),
  })
  const deleteBg = useMutation({
    mutationFn: (id: string) => apiClient.deleteBankGuarantee(id),
    onSuccess: async () => {
      setConfirmDelete(null)
      await invalidateAll()
      toast({ type: 'success', title: 'Bank guarantee deleted' })
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Delete failed', description: err.message }),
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
      await invalidateAll()
      toast({
        type: 'success',
        title: 'Import complete',
        description: res.message ?? `Imported ${res.imported_count} rows`,
      })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Import failed', description: err.message })
    },
  })

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const importEntity = activeTab === 'payables' ? 'projects' : activeTab
    setImportingCsv(true)
    try {
      const mapping = await apiClient.previewCsvImport(file, importEntity)
      setMappingPreview(mapping)
    } catch (err) {
      toast({
        type: 'error',
        title: 'CSV/Excel parse error',
        description: err instanceof Error ? err.message : 'Invalid file',
      })
    } finally {
      setImportingCsv(false)
      e.target.value = ''
    }
  }

  const projects = projectsQuery.data ?? []
  const bills = billsQuery.data ?? []
  const facilities = facilitiesQuery.data ?? []
  const bgs = bgsQuery.data ?? []

  const isLoading =
    ((activeTab === 'projects' || activeTab === 'payables') && projectsQuery.isLoading) ||
    (activeTab === 'ra_bills' && billsQuery.isLoading) ||
    (activeTab === 'bank_facilities' && facilitiesQuery.isLoading) ||
    (activeTab === 'bank_guarantees' && bgsQuery.isLoading)

  const tabError =
    activeTab === 'projects' || activeTab === 'payables'
      ? projectsQuery.error
      : activeTab === 'ra_bills'
      ? billsQuery.error
      : activeTab === 'bank_facilities'
      ? facilitiesQuery.error
      : bgsQuery.error

  const projectCols: ColumnDef<Project>[] = [
    {
      key: 'name',
      header: 'Project',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.name}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.client_name}</p>
        </div>
      ),
    },
    {
      key: 'contract_value',
      header: 'Contract Value',
      align: 'right',
      render: (r) => <CurrencyText value={r.contract_value} />,
    },
    {
      key: 'total_cost',
      header: 'Total Cost',
      align: 'right',
      render: (r) => <CurrencyText value={r.total_cost} />,
    },
    {
      key: 'profit_pct',
      header: 'Margin',
      align: 'right',
      render: (r) => {
        const profitPct =
          r.contract_value > 0
            ? ((r.contract_value - r.total_cost) / r.contract_value) * 100
            : 0
        return (
          <span className="font-semibold text-[var(--status-proceed)]">
            {formatPercent(profitPct)}
          </span>
        )
      },
    },
    {
      key: 'retention_held',
      header: 'Retention Held',
      align: 'right',
      render: (r) => <CurrencyText value={r.retention_held} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setProjectModal({ open: true, editing: r })}
            aria-label={`Edit ${r.name}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setConfirmDelete({ type: 'project', id: r.id, label: r.name })}
            aria-label={`Delete ${r.name}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--status-defer)]" />
          </Button>
        </div>
      ),
    },
  ]

  const payableCols: ColumnDef<Project>[] = [
    {
      key: 'name',
      header: 'Project',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.name}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.client_name}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'vendor_dues',
      header: 'Supplier & Subcontractor Dues',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[var(--text-primary)]">
          <CurrencyText value={r.vendor_dues} />
        </span>
      ),
    },
    {
      key: 'monthly_burn',
      header: 'Monthly Burn',
      align: 'right',
      render: (r) => <CurrencyText value={r.monthly_burn} />,
    },
    {
      key: 'actions',
      header: 'Edit',
      align: 'right',
      render: (r) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setProjectModal({ open: true, editing: r })}
        >
          Update Payables
        </Button>
      ),
    },
  ]

  const billCols: ColumnDef<RABill>[] = [
    {
      key: 'bill_number',
      header: 'Bill #',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.bill_number}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.project_name || r.project_id}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Gross Amount',
      align: 'right',
      render: (r) => <CurrencyText value={r.amount} />,
    },
    {
      key: 'net_receivable',
      header: 'Net Receivable',
      align: 'right',
      render: (r) => <CurrencyText value={r.amount * (1 - (r.retention_pct || 0) / 100)} />,
    },
    {
      key: 'due_date',
      header: 'Due Date',
      render: (r) => formatDateIN(r.due_date || r.raised_date),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setBillModal({ open: true, editing: r })}
            aria-label={`Edit ${r.bill_number}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setConfirmDelete({ type: 'bill', id: r.id, label: r.bill_number })}
            aria-label={`Delete ${r.bill_number}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--status-defer)]" />
          </Button>
        </div>
      ),
    },
  ]

  const facilityCols: ColumnDef<BankFacility>[] = [
    {
      key: 'bank_name',
      header: 'Bank',
      render: (r) => <span className="font-medium text-[var(--text-primary)]">{r.bank_name}</span>,
    },
    {
      key: 'facility_type',
      header: 'Type',
      render: (r) => (
        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
          {r.facility_type}
        </span>
      ),
    },
    {
      key: 'limit_amount',
      header: 'Limit',
      align: 'right',
      render: (r) => <CurrencyText value={r.limit_amount} />,
    },
    {
      key: 'used_amount',
      header: 'Used',
      align: 'right',
      render: (r) => <CurrencyText value={r.used_amount} />,
    },
    {
      key: 'cash_in_hand',
      header: 'Cash Balance',
      align: 'right',
      render: (r) => <CurrencyText value={r.cash_in_hand} />,
    },
    {
      key: 'available_headroom',
      header: 'Headroom',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[var(--status-proceed)]">
          <CurrencyText value={Math.max(0, r.limit_amount - r.used_amount)} />
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setFacilityModal({ open: true, editing: r })}
            aria-label={`Edit ${r.bank_name}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() =>
              setConfirmDelete({
                type: 'facility',
                id: r.id,
                label: `${r.bank_name} (${r.facility_type})`,
              })
            }
            aria-label={`Delete ${r.bank_name}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--status-defer)]" />
          </Button>
        </div>
      ),
    },
  ]

  const bgCols: ColumnDef<BankGuarantee>[] = [
    {
      key: 'bg_number',
      header: 'BG Reference',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.bg_number}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.bank_name}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'BG Amount',
      align: 'right',
      render: (r) => <CurrencyText value={r.amount} />,
    },
    {
      key: 'margin_amount',
      header: 'Margin Blocked',
      align: 'right',
      render: (r) => <CurrencyText value={r.margin_amount} />,
    },
    {
      key: 'expiry_date',
      header: 'Expiry Date',
      render: (r) => formatDateIN(r.expiry_date),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setBgModal({ open: true, editing: r })}
            aria-label={`Edit ${r.bg_number}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setConfirmDelete({ type: 'bg', id: r.id, label: r.bg_number })}
            aria-label={`Delete ${r.bg_number}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--status-defer)]" />
          </Button>
        </div>
      ),
    },
  ]

  const openAddModal = () => {
    if (activeTab === 'projects' || activeTab === 'payables') {
      setProjectModal({ open: true, editing: null })
    } else if (activeTab === 'ra_bills') {
      setBillModal({ open: true, editing: null })
    } else if (activeTab === 'bank_facilities') {
      setFacilityModal({ open: true, editing: null })
    } else {
      setBgModal({ open: true, editing: null })
    }
  }

  const totalPayables = projects.reduce((acc, p) => acc + (p.vendor_dues || 0), 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Projects &amp; Data
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Maintain projects, receivables, payables, bank limits, and bank guarantees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]">
            <FileSpreadsheet className="h-4 w-4 text-[var(--accent)]" />
            <span>{importingCsv ? 'Parsing...' : 'Import CSV / Excel'}</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={handleImportFile}
              disabled={importingCsv}
            />
          </label>
          <Button onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add Entry
          </Button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer',
              activeTab === tab.key
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Loader label="Loading records..." />
      ) : tabError ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
          title={tabError instanceof ApiError && tabError.status >= 500 ? 'Cannot reach the server' : 'Could not load records'}
          description={tabError instanceof Error ? tabError.message : 'Try again.'}
          action={<Button onClick={() => invalidateAll()}>Retry</Button>}
        />
      ) : (
        <>
          {activeTab === 'projects' && (
            <DataTable
              data={projects}
              columns={projectCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No projects recorded"
              emptyDescription="Add ongoing or completed contracts, or import a projects sheet."
              emptyAction={<Button onClick={openAddModal}>Add Project</Button>}
            />
          )}
          {activeTab === 'ra_bills' && (
            <DataTable
              data={bills}
              columns={billCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No receivables recorded"
              emptyDescription="Add pending or paid RA bills to model incoming receipts."
              emptyAction={<Button onClick={openAddModal}>Add RA Bill</Button>}
            />
          )}
          {activeTab === 'payables' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm">
                <span className="text-[var(--text-secondary)]">
                  Total Supplier &amp; Subcontractor Payables
                </span>
                <span className="font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                  <CurrencyText value={totalPayables} />
                </span>
              </div>
              <DataTable
                data={projects}
                columns={payableCols}
                keyExtractor={(r) => r.id}
                emptyTitle="No projects with payables"
                emptyDescription="Add an active project to record supplier or subcontractor dues."
                emptyAction={<Button onClick={openAddModal}>Add Project</Button>}
              />
            </div>
          )}
          {activeTab === 'bank_facilities' && (
            <DataTable
              data={facilities}
              columns={facilityCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No bank facilities recorded"
              emptyDescription="Add your CC/OD limit, cash balance, and BG limit."
              emptyAction={<Button onClick={openAddModal}>Add Bank Facility</Button>}
            />
          )}
          {activeTab === 'bank_guarantees' && (
            <DataTable
              data={bgs}
              columns={bgCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No Bank Guarantees recorded"
              emptyDescription="Add active Performance or Financial BGs."
              emptyAction={<Button onClick={openAddModal}>Add Bank Guarantee</Button>}
            />
          )}
        </>
      )}

      <CsvMappingDialog
        open={Boolean(mappingPreview)}
        mappingData={mappingPreview}
        confirming={confirmCsvMutation.isPending}
        onClose={() => setMappingPreview(null)}
        onConfirm={(colMap) => confirmCsvMutation.mutate(colMap)}
      />

      <ProjectFormDialog
        open={projectModal.open}
        initial={projectModal.editing}
        onClose={() => setProjectModal({ open: false, editing: null })}
        onSaved={invalidateAll}
      />

      <RABillFormDialog
        open={billModal.open}
        initial={billModal.editing}
        projects={projects}
        onClose={() => setBillModal({ open: false, editing: null })}
        onSaved={invalidateAll}
      />

      <FacilityFormDialog
        open={facilityModal.open}
        initial={facilityModal.editing}
        onClose={() => setFacilityModal({ open: false, editing: null })}
        onSaved={invalidateAll}
      />

      <BGFormDialog
        open={bgModal.open}
        initial={bgModal.editing}
        projects={projects}
        onClose={() => setBgModal({ open: false, editing: null })}
        onSaved={invalidateAll}
      />

      <Dialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete record?"
        description="This action permanently removes the selected entry from your workspace."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!confirmDelete) return
                if (confirmDelete.type === 'project') deleteProject.mutate(confirmDelete.id)
                else if (confirmDelete.type === 'bill') deleteBill.mutate(confirmDelete.id)
                else if (confirmDelete.type === 'facility') deleteFacility.mutate(confirmDelete.id)
                else deleteBg.mutate(confirmDelete.id)
              }}
            >
              Confirm Delete
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)]">
          Record: <strong>{confirmDelete?.label}</strong>
        </p>
      </Dialog>
    </div>
  )
}

function ProjectFormDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean
  initial: Project | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { toast } = useToast()
  const [name, setName] = useState('')
  const [clientName, setClientName] = useState('')
  const [contractValue, setContractValue] = useState(50000000)
  const [totalCost, setTotalCost] = useState(43500000)
  const [monthlyBurn, setMonthlyBurn] = useState(0)
  const [retentionHeld, setRetentionHeld] = useState(0)
  const [vendorDues, setVendorDues] = useState(0)
  const [startDate, setStartDate] = useState('2026-06-01')
  const [endDate, setEndDate] = useState('2027-06-01')
  const [status, setStatus] = useState('Ongoing')
  const [formError, setFormError] = useState<string | null>(null)

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setFormError(null)
      setName(initial?.name ?? '')
      setClientName(initial?.client_name ?? '')
      setContractValue(initial?.contract_value ?? 50000000)
      setTotalCost(initial?.total_cost ?? 43500000)
      setMonthlyBurn(initial?.monthly_burn ?? 0)
      setRetentionHeld(initial?.retention_held ?? 0)
      setVendorDues(initial?.vendor_dues ?? 0)
      setStartDate(initial?.start_date ?? '2026-06-01')
      setEndDate(initial?.end_date ?? '2027-06-01')
      setStatus(initial?.status ?? 'Ongoing')
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: ProjectInput) =>
      initial ? apiClient.updateProject(initial.id, payload) : apiClient.createProject(payload),
    onSuccess: async () => {
      await onSaved()
      toast({ type: 'success', title: initial ? 'Project updated' : 'Project added' })
      onClose()
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Save failed', description: err.message })
    },
  })

  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit Project' : 'Add Project'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          setFormError(null)
          if (contractValue < 0 || totalCost < 0 || retentionHeld < 0 || vendorDues < 0) {
            setFormError('Amounts must be zero or positive.')
            return
          }
          if (endDate && endDate <= startDate) {
            setFormError('End date must be after start date.')
            return
          }
          mutation.mutate({
            name: name.trim(),
            client_name: clientName.trim(),
            contract_value: contractValue,
            total_cost: totalCost,
            monthly_burn: monthlyBurn,
            retention_pct: initial?.retention_pct ?? 5.0,
            retention_held: retentionHeld,
            vendor_dues: vendorDues,
            start_date: startDate,
            end_date: endDate || null,
            status,
          })
        }}
      >
        {formError && (
          <p className="rounded-lg bg-[var(--status-defer-bg)] px-3 py-2 text-xs text-[var(--status-defer)]">
            {formError}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Project Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Client Authority</label>
            <Input value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Contract Value (₹)</label>
            <Input
              type="number"
              min={0}
              value={contractValue}
              onChange={(e) => setContractValue(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Total Cost (₹)</label>
            <Input
              type="number"
              min={0}
              value={totalCost}
              onChange={(e) => setTotalCost(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Retention Held (₹)</label>
            <Input
              type="number"
              min={0}
              value={retentionHeld}
              onChange={(e) => setRetentionHeld(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Vendor Payables (₹)</label>
            <Input
              type="number"
              min={0}
              value={vendorDues}
              onChange={(e) => setVendorDues(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Start Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">End Date</label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Ongoing">Ongoing</option>
              <option value="Completed">Completed</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Monthly Burn (optional ₹)</label>
            <Input
              type="number"
              min={0}
              value={monthlyBurn}
              onChange={(e) => setMonthlyBurn(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Project'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function RABillFormDialog({
  open,
  initial,
  projects,
  onClose,
  onSaved,
}: {
  open: boolean
  initial: RABill | null
  projects: Project[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { toast } = useToast()
  const [projectId, setProjectId] = useState('')
  const [billNumber, setBillNumber] = useState('RA-01')
  const [amount, setAmount] = useState(10000000)
  const [retentionPct, setRetentionPct] = useState(5.0)
  const [raisedDate, setRaisedDate] = useState('2026-11-15')
  const [dueDate, setDueDate] = useState('2026-12-15')
  const [paidDate, setPaidDate] = useState('')
  const [status, setStatus] = useState('Pending')
  const [formError, setFormError] = useState<string | null>(null)

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setFormError(null)
      setProjectId(initial?.project_id ?? projects[0]?.id ?? '')
      setBillNumber(initial?.bill_number ?? 'RA-01')
      setAmount(initial?.amount ?? 10000000)
      setRetentionPct(initial?.retention_pct ?? 5.0)
      setRaisedDate(initial?.raised_date ?? '2026-11-15')
      setDueDate(initial?.due_date ?? '2026-12-15')
      setPaidDate(initial?.paid_date ?? '')
      setStatus(initial?.status ?? 'Pending')
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: RABillInput) =>
      initial ? apiClient.updateRABill(initial.id, payload) : apiClient.createRABill(payload),
    onSuccess: async () => {
      await onSaved()
      toast({ type: 'success', title: initial ? 'RA Bill updated' : 'RA Bill added' })
      onClose()
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Save failed', description: err.message })
    },
  })

  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit RA Bill' : 'Add RA Bill'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          setFormError(null)
          if (amount < 0 || retentionPct < 0) {
            setFormError('Amount and retention must be non-negative.')
            return
          }
          if (status === 'Paid') {
            if (!paidDate) {
              setFormError('Paid date is required when status is Paid.')
              return
            }
            if (paidDate < raisedDate) {
              setFormError('Paid date must be on or after the raised date.')
              return
            }
          }
          const proj = projects.find((p) => p.id === projectId)
          mutation.mutate({
            project_id: projectId,
            project_name: proj?.name ?? '',
            bill_number: billNumber.trim(),
            amount,
            retention_pct: retentionPct,
            raised_date: raisedDate,
            due_date: dueDate || null,
            paid_date: status === 'Paid' ? paidDate || null : paidDate || null,
            status,
          })
        }}
      >
        {formError && (
          <p className="rounded-lg bg-[var(--status-defer-bg)] px-3 py-2 text-xs text-[var(--status-defer)]">
            {formError}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Project</label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">General / Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Bill Number</label>
            <Input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Gross Amount (₹)</label>
            <Input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Retention %</label>
            <Input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={retentionPct}
              onChange={(e) => setRetentionPct(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Pending">Pending</option>
              <option value="Overdue">Overdue</option>
              <option value="Paid">Paid</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Raised Date</label>
            <Input
              type="date"
              value={raisedDate}
              onChange={(e) => setRaisedDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Due Date</label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          {status === 'Paid' && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Paid Date</label>
              <Input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
              />
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Bill'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function FacilityFormDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean
  initial: BankFacility | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { toast } = useToast()
  const [bankName, setBankName] = useState('SBI')
  const [facilityType, setFacilityType] = useState<'CC/OD' | 'BG' | 'Cash'>('CC/OD')
  const [limitAmount, setLimitAmount] = useState(30000000)
  const [usedAmount, setUsedAmount] = useState(10000000)
  const [cashInHand, setCashInHand] = useState(5000000)
  const [interestRatePct, setInterestRatePct] = useState(10.5)

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setBankName(initial?.bank_name ?? 'SBI')
      setFacilityType(initial?.facility_type ?? 'CC/OD')
      setLimitAmount(initial?.limit_amount ?? 30000000)
      setUsedAmount(initial?.used_amount ?? 10000000)
      setCashInHand(initial?.cash_in_hand ?? 5000000)
      setInterestRatePct(initial?.interest_rate_pct ?? 10.5)
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: BankFacilityInput) =>
      initial ? apiClient.updateBankFacility(initial.id, payload) : apiClient.createBankFacility(payload),
    onSuccess: async () => {
      await onSaved()
      toast({ type: 'success', title: initial ? 'Facility updated' : 'Facility added' })
      onClose()
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Save failed', description: err.message }),
  })

  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit Bank Facility' : 'Add Bank Facility'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          mutation.mutate({
            bank_name: bankName.trim(),
            facility_type: facilityType,
            limit_amount: Math.max(0, limitAmount),
            used_amount: Math.max(0, usedAmount),
            cash_in_hand: Math.max(0, cashInHand),
            interest_rate_pct: Math.max(0, interestRatePct),
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Bank Name</label>
            <Input value={bankName} onChange={(e) => setBankName(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Facility Type</label>
            <Select
              value={facilityType}
              onChange={(e) => setFacilityType(e.target.value as 'CC/OD' | 'BG' | 'Cash')}
            >
              <option value="CC/OD">CC / OD</option>
              <option value="BG">BG Limit</option>
              <option value="Cash">Cash / Current Account</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Sanctioned Limit (₹)</label>
            <Input
              type="number"
              min={0}
              value={limitAmount}
              onChange={(e) => setLimitAmount(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Used Amount (₹)</label>
            <Input
              type="number"
              min={0}
              value={usedAmount}
              onChange={(e) => setUsedAmount(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Available Cash (₹)</label>
            <Input
              type="number"
              min={0}
              value={cashInHand}
              onChange={(e) => setCashInHand(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Interest / Commission (%)</label>
            <Input
              type="number"
              min={0}
              step="0.25"
              value={interestRatePct}
              onChange={(e) => setInterestRatePct(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Facility'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function BGFormDialog({
  open,
  initial,
  projects,
  onClose,
  onSaved,
}: {
  open: boolean
  initial: BankGuarantee | null
  projects: Project[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { toast } = useToast()
  const [projectId, setProjectId] = useState('')
  const [bgNumber, setBgNumber] = useState('BG-SBI-001')
  const [bankName, setBankName] = useState('SBI')
  const [amount, setAmount] = useState(5000000)
  const [marginPct, setMarginPct] = useState(20)
  const [issueDate, setIssueDate] = useState('2026-01-01')
  const [expiryDate, setExpiryDate] = useState('2027-12-31')
  const [status, setStatus] = useState('Active')

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setProjectId(initial?.project_id ?? projects[0]?.id ?? '')
      setBgNumber(initial?.bg_number ?? 'BG-SBI-001')
      setBankName(initial?.bank_name ?? 'SBI')
      setAmount(initial?.amount ?? 5000000)
      setMarginPct(initial?.margin_pct ?? 20)
      setIssueDate(initial?.issue_date ?? '2026-01-01')
      setExpiryDate(initial?.expiry_date ?? '2027-12-31')
      setStatus(initial?.status ?? 'Active')
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: BankGuaranteeInput) =>
      initial ? apiClient.updateBankGuarantee(initial.id, payload) : apiClient.createBankGuarantee(payload),
    onSuccess: async () => {
      await onSaved()
      toast({ type: 'success', title: initial ? 'BG updated' : 'BG added' })
      onClose()
    },
    onError: (err: Error) => toast({ type: 'error', title: 'Save failed', description: err.message }),
  })

  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Edit Bank Guarantee' : 'Add Bank Guarantee'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const proj = projects.find((p) => p.id === projectId)
          mutation.mutate({
            project_id: projectId,
            project_name: proj?.name ?? '',
            bg_number: bgNumber.trim(),
            bank_name: bankName.trim(),
            amount: Math.max(0, amount),
            margin_pct: Math.max(0, marginPct),
            margin_amount: Math.round(Math.max(0, amount) * (Math.max(0, marginPct) / 100)),
            issue_date: issueDate,
            expiry_date: expiryDate,
            status,
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">BG Number</label>
            <Input value={bgNumber} onChange={(e) => setBgNumber(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Issuing Bank</label>
            <Input value={bankName} onChange={(e) => setBankName(e.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Linked Project</label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">General / Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Amount (₹)</label>
            <Input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Margin (%)</label>
            <Input
              type="number"
              min={0}
              max={100}
              value={marginPct}
              onChange={(e) => setMarginPct(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Issue Date</label>
            <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Expiry Date</label>
            <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Active">Active</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Released">Released</option>
            </Select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save BG'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
