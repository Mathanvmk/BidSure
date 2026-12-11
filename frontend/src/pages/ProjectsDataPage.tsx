import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react'
import { apiClient } from '@/api/client'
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
import { formatDateIN, formatPercent } from '@/lib/format'
import { CurrencyText } from '@/components/CurrencyText'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { Loader } from '@/components/Loader'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/Toast'
import { Button, Dialog, Input, Select } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

type TabKey = 'projects' | 'ra_bills' | 'bank_facilities' | 'bank_guarantees'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'projects', label: 'Projects' },
  { key: 'ra_bills', label: 'RA Bills' },
  { key: 'bank_facilities', label: 'Bank Facilities' },
  { key: 'bank_guarantees', label: 'BG Register' },
]

export function ProjectsDataPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<TabKey>('projects')
  const [mappingPreview, setMappingPreview] = useState<CsvMappingResponse | null>(null)
  const [importingCsv, setImportingCsv] = useState(false)

  const [projectModal, setProjectModal] = useState<{
    open: boolean
    editing: Project | null
  }>({ open: false, editing: null })
  const [billModal, setBillModal] = useState<{
    open: boolean
    editing: RABill | null
  }>({ open: false, editing: null })
  const [facilityModal, setFacilityModal] = useState<{
    open: boolean
    editing: BankFacility | null
  }>({ open: false, editing: null })
  const [bgModal, setBgModal] = useState<{
    open: boolean
    editing: BankGuarantee | null
  }>({ open: false, editing: null })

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
      await invalidateAll()
      toast({ type: 'success', title: 'Project deleted' })
    },
  })
  const deleteBill = useMutation({
    mutationFn: (id: string) => apiClient.deleteRABill(id),
    onSuccess: async () => {
      await invalidateAll()
      toast({ type: 'success', title: 'RA Bill deleted' })
    },
  })
  const deleteFacility = useMutation({
    mutationFn: (id: string) => apiClient.deleteBankFacility(id),
    onSuccess: async () => {
      await invalidateAll()
      toast({ type: 'success', title: 'Bank facility deleted' })
    },
  })
  const deleteBg = useMutation({
    mutationFn: (id: string) => apiClient.deleteBankGuarantee(id),
    onSuccess: async () => {
      await invalidateAll()
      toast({ type: 'success', title: 'Bank guarantee deleted' })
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
    setImportingCsv(true)
    try {
      const mapping = await apiClient.previewCsvImport(file, activeTab)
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
    (activeTab === 'projects' && projectsQuery.isLoading) ||
    (activeTab === 'ra_bills' && billsQuery.isLoading) ||
    (activeTab === 'bank_facilities' && facilitiesQuery.isLoading) ||
    (activeTab === 'bank_guarantees' && bgsQuery.isLoading)

  const isError =
    (activeTab === 'projects' && projectsQuery.isError) ||
    (activeTab === 'ra_bills' && billsQuery.isError) ||
    (activeTab === 'bank_facilities' && facilitiesQuery.isError) ||
    (activeTab === 'bank_guarantees' && bgsQuery.isError)

  const projectCols: ColumnDef<Project>[] = [
    {
      key: 'name',
      header: 'Project',
      render: (r) => (
        <div>
          <p className="font-medium text-[#E8ECFF]">{r.name}</p>
          <p className="text-xs text-[#9AA6D1]">{r.client_name}</p>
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
      header: 'Profit %',
      align: 'right',
      render: (r) => {
        const profitPct =
          r.contract_value > 0
            ? ((r.contract_value - r.total_cost) / r.contract_value) * 100
            : 0
        return (
          <span className="text-[#34D399] font-semibold">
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
      render: (r) => (
        <span className="rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2.5 py-0.5 text-xs text-[#22D3EE]">
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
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
            onClick={() => deleteProject.mutate(r.id)}
            aria-label={`Delete ${r.name}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
          </Button>
        </div>
      ),
    },
  ]

  const billCols: ColumnDef<RABill>[] = [
    {
      key: 'bill_number',
      header: 'Bill #',
      render: (r) => (
        <div>
          <p className="font-medium text-[#E8ECFF]">{r.bill_number}</p>
          <p className="text-xs text-[#9AA6D1]">{r.project_name || r.project_id}</p>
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
      render: (r) => (
        <CurrencyText value={r.amount * (1 - (r.retention_pct || 0) / 100)} />
      ),
    },
    {
      key: 'due_date',
      header: 'Due Date',
      render: (r) => formatDateIN(r.due_date),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-xs font-medium',
            r.status === 'Paid'
              ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399]'
              : r.status === 'Overdue'
                ? 'border-[#F87171]/40 bg-[#F87171]/15 text-[#F87171]'
                : 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FBBF24]'
          )}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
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
            onClick={() => deleteBill.mutate(r.id)}
            aria-label={`Delete ${r.bill_number}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
          </Button>
        </div>
      ),
    },
  ]

  const facilityCols: ColumnDef<BankFacility>[] = [
    {
      key: 'bank_name',
      header: 'Bank',
      render: (r) => <span className="font-medium text-[#E8ECFF]">{r.bank_name}</span>,
    },
    {
      key: 'facility_type',
      header: 'Type',
      render: (r) => (
        <span className="rounded bg-[#1A244D] px-2 py-0.5 text-xs font-semibold text-[#F7B04A]">
          {r.facility_type}
        </span>
      ),
    },
    {
      key: 'limit_amount',
      header: 'Sanctioned Limit',
      align: 'right',
      render: (r) => <CurrencyText value={r.limit_amount} />,
    },
    {
      key: 'used_amount',
      header: 'Utilized',
      align: 'right',
      render: (r) => <CurrencyText value={r.used_amount} />,
    },
    {
      key: 'available_headroom',
      header: 'Available Headroom',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[#34D399]">
          <CurrencyText value={Math.max(0, r.limit_amount - r.used_amount)} />
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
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
            onClick={() => deleteFacility.mutate(r.id)}
            aria-label={`Delete ${r.bank_name}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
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
          <p className="font-medium text-[#E8ECFF]">{r.bg_number}</p>
          <p className="text-xs text-[#9AA6D1]">{r.bank_name}</p>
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
      render: (r) => (
        <span
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-xs font-medium',
            r.status === 'Expiring Soon'
              ? 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FBBF24]'
              : 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399]'
          )}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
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
            onClick={() => deleteBg.mutate(r.id)}
            aria-label={`Delete ${r.bg_number}`}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
          </Button>
        </div>
      ),
    },
  ]

  const openAddModal = () => {
    if (activeTab === 'projects') setProjectModal({ open: true, editing: null })
    else if (activeTab === 'ra_bills') setBillModal({ open: true, editing: null })
    else if (activeTab === 'bank_facilities')
      setFacilityModal({ open: true, editing: null })
    else setBgModal({ open: true, editing: null })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[#E8ECFF]">
            Projects &amp; Financial Registers
          </h1>
          <p className="mt-1 text-sm text-[#9AA6D1]">
            Manage ongoing projects, RA bills, CC/OD &amp; BG limits, or bulk-import CSV/Excel with fuzzy column matching
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#26305A] bg-[#1A244D] px-4 py-2 text-sm font-medium text-[#E8ECFF] transition-colors hover:bg-[#223064]">
            <FileSpreadsheet className="h-4 w-4 text-[#22D3EE]" />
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
            Add {TABS.find((t) => t.key === activeTab)?.label.replace(/s$/, '')}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#26305A] pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-medium transition-all cursor-pointer',
              activeTab === tab.key
                ? 'bg-[#F7B04A] text-[#0B1026] font-semibold'
                : 'bg-[#121A3A] text-[#9AA6D1] border border-[#26305A] hover:text-[#E8ECFF]'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Loader label="Loading register data..." />
      ) : isError ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6 text-[#F87171]" />}
          title="Could not load records"
          description="Verify the backend server is reachable."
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
              emptyDescription="Add an ongoing project or import projects.csv."
              emptyAction={<Button onClick={openAddModal}>Add Project</Button>}
            />
          )}
          {activeTab === 'ra_bills' && (
            <DataTable
              data={bills}
              columns={billCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No RA bills recorded"
              emptyDescription="Add pending or paid Running Account bills."
              emptyAction={<Button onClick={openAddModal}>Add RA Bill</Button>}
            />
          )}
          {activeTab === 'bank_facilities' && (
            <DataTable
              data={facilities}
              columns={facilityCols}
              keyExtractor={(r) => r.id}
              emptyTitle="No bank facilities recorded"
              emptyDescription="Add sanctioned CC/OD and Bank Guarantee limits."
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
  const [startDate, setStartDate] = useState('2026-06-01')
  const [endDate, setEndDate] = useState('2027-06-01')
  const [status, setStatus] = useState('Ongoing')
  const [retentionHeld, setRetentionHeld] = useState(2500000)

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setName(initial?.name ?? '')
      setClientName(initial?.client_name ?? '')
      setContractValue(initial?.contract_value ?? 50000000)
      setTotalCost(initial?.total_cost ?? 43500000)
      setStartDate(initial?.start_date ?? '2026-06-01')
      setEndDate(initial?.end_date ?? '2027-06-01')
      setStatus(initial?.status ?? 'Ongoing')
      setRetentionHeld(initial?.retention_held ?? 2500000)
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
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit Project' : 'Add Project'}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          mutation.mutate({
            name,
            client_name: clientName,
            contract_value: contractValue,
            total_cost: totalCost,
            monthly_burn: initial?.monthly_burn ?? 0,
            retention_pct: initial?.retention_pct ?? 5.0,
            retention_held: retentionHeld,
            vendor_dues: initial?.vendor_dues ?? 0,
            start_date: startDate,
            end_date: endDate || null,
            status,
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#9AA6D1]">Project Name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#9AA6D1]">Client Authority</label>
            <Input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Contract Value (INR)</label>
            <Input
              type="number"
              value={contractValue}
              onChange={(e) => setContractValue(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Total Cost (INR)</label>
            <Input
              type="number"
              value={totalCost}
              onChange={(e) => setTotalCost(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Start Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">End Date</label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Retention Held (INR)</label>
            <Input
              type="number"
              value={retentionHeld}
              onChange={(e) => setRetentionHeld(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Ongoing">Ongoing</option>
              <option value="Completed">Completed</option>
              <option value="Bidding">Bidding</option>
            </Select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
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
  const [projectId, setProjectId] = useState(projects[0]?.id ?? 'proj-1')
  const [billNumber, setBillNumber] = useState('RA-01')
  const [amount, setAmount] = useState(10000000)
  const [retentionPct, setRetentionPct] = useState(5.0)
  const [raisedDate, setRaisedDate] = useState('2026-11-15')
  const [dueDate, setDueDate] = useState('2026-12-15')
  const [status, setStatus] = useState('Pending')

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setProjectId(initial?.project_id ?? projects[0]?.id ?? 'proj-1')
      setBillNumber(initial?.bill_number ?? 'RA-01')
      setAmount(initial?.amount ?? 10000000)
      setRetentionPct(initial?.retention_pct ?? 5.0)
      setRaisedDate(initial?.raised_date ?? '2026-11-15')
      setDueDate(initial?.due_date ?? '2026-12-15')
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
          const proj = projects.find((p) => p.id === projectId)
          mutation.mutate({
            project_id: projectId,
            project_name: proj?.name ?? '',
            bill_number: billNumber,
            amount,
            retention_pct: retentionPct,
            raised_date: raisedDate,
            due_date: dueDate || null,
            paid_date: initial?.paid_date ?? null,
            status,
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#9AA6D1]">Project</label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {projects.length === 0 && <option value="proj-1">Project #1</option>}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Bill Number</label>
            <Input
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Pending">Pending</option>
              <option value="Overdue">Overdue</option>
              <option value="Paid">Paid</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Gross Amount (INR)</label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Retention (%)</label>
            <Input
              type="number"
              step="0.5"
              value={retentionPct}
              onChange={(e) => setRetentionPct(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Raised Date</label>
            <Input
              type="date"
              value={raisedDate}
              onChange={(e) => setRaisedDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Due Date</label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save RA Bill'}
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
  const [bankName, setBankName] = useState('State Bank of India (SBI)')
  const [facilityType, setFacilityType] = useState<'CC/OD' | 'BG' | 'Cash'>('CC/OD')
  const [limitAmount, setLimitAmount] = useState(35000000)
  const [usedAmount, setUsedAmount] = useState(30500000)
  const [cashInHand, setCashInHand] = useState(16500000)
  const [interestRatePct, setInterestRatePct] = useState(10.25)

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setBankName(initial?.bank_name ?? 'State Bank of India (SBI)')
      setFacilityType(initial?.facility_type ?? 'CC/OD')
      setLimitAmount(initial?.limit_amount ?? 35000000)
      setUsedAmount(initial?.used_amount ?? 30500000)
      setCashInHand(initial?.cash_in_hand ?? 16500000)
      setInterestRatePct(initial?.interest_rate_pct ?? 10.25)
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: BankFacilityInput) =>
      initial
        ? apiClient.updateBankFacility(initial.id, payload)
        : apiClient.createBankFacility(payload),
    onSuccess: async () => {
      await onSaved()
      toast({
        type: 'success',
        title: initial ? 'Facility updated' : 'Bank facility added',
      })
      onClose()
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Save failed', description: err.message })
    },
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit Bank Facility' : 'Add Bank Facility'}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          mutation.mutate({
            bank_name: bankName,
            facility_type: facilityType,
            limit_amount: limitAmount,
            used_amount: usedAmount,
            cash_in_hand: cashInHand,
            interest_rate_pct: interestRatePct,
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#9AA6D1]">Bank Name</label>
            <Input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Facility Type</label>
            <Select
              value={facilityType}
              onChange={(e) =>
                setFacilityType(e.target.value as 'CC/OD' | 'BG' | 'Cash')
              }
            >
              <option value="CC/OD">CC/OD</option>
              <option value="BG">BG</option>
              <option value="Cash">Cash</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Cash in Hand (INR)</label>
            <Input
              type="number"
              value={cashInHand}
              onChange={(e) => setCashInHand(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">
              Sanctioned Limit (INR)
            </label>
            <Input
              type="number"
              value={limitAmount}
              onChange={(e) => setLimitAmount(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">
              Utilized Amount (INR)
            </label>
            <Input
              type="number"
              value={usedAmount}
              onChange={(e) => setUsedAmount(Number(e.target.value))}
              required
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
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
  const [bgNumber, setBgNumber] = useState('BG-SBI-2026-2201')
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? 'proj-1')
  const [bankName, setBankName] = useState('State Bank of India (SBI)')
  const [amount, setAmount] = useState(10000000)
  const [marginPct, setMarginPct] = useState(20.0)
  const [issueDate, setIssueDate] = useState('2026-06-01')
  const [expiryDate, setExpiryDate] = useState('2027-12-31')
  const [status, setStatus] = useState('Active')

  const [lastId, setLastId] = useState<string | null>(null)
  const currentKey = open ? (initial?.id ?? 'new') : null
  if (currentKey !== lastId) {
    setLastId(currentKey)
    if (open) {
      setBgNumber(initial?.bg_number ?? 'BG-SBI-2026-2201')
      setProjectId(initial?.project_id ?? projects[0]?.id ?? 'proj-1')
      setBankName(initial?.bank_name ?? 'State Bank of India (SBI)')
      setAmount(initial?.amount ?? 10000000)
      setMarginPct(initial?.margin_pct ?? 20.0)
      setIssueDate(initial?.issue_date ?? '2026-06-01')
      setExpiryDate(initial?.expiry_date ?? '2027-12-31')
      setStatus(initial?.status ?? 'Active')
    }
  }

  const mutation = useMutation({
    mutationFn: (payload: BankGuaranteeInput) =>
      initial
        ? apiClient.updateBankGuarantee(initial.id, payload)
        : apiClient.createBankGuarantee(payload),
    onSuccess: async () => {
      await onSaved()
      toast({ type: 'success', title: initial ? 'BG updated' : 'BG added' })
      onClose()
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Save failed', description: err.message })
    },
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit Bank Guarantee' : 'Add Bank Guarantee'}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const proj = projects.find((p) => p.id === projectId)
          mutation.mutate({
            bg_number: bgNumber,
            project_id: projectId,
            project_name: proj?.name ?? '',
            bank_name: bankName,
            amount,
            margin_pct: marginPct,
            margin_amount: Math.round((amount * marginPct) / 100),
            issue_date: issueDate,
            expiry_date: expiryDate,
            status,
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">BG Number</label>
            <Input
              value={bgNumber}
              onChange={(e) => setBgNumber(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Bank Name</label>
            <Input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#9AA6D1]">Linked Project</label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {projects.length === 0 && <option value="proj-1">Project #1</option>}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">BG Amount (INR)</label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Margin %</label>
            <Input
              type="number"
              value={marginPct}
              onChange={(e) => setMarginPct(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Issue Date</label>
            <Input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Expiry Date</label>
            <Input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#9AA6D1]">Status</label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Active">Active</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Released">Released</option>
            </Select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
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
