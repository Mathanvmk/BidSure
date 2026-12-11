import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { apiClient } from '@/api/client'
import { CsvMappingDialog } from '@/components/CsvMappingDialog'
import { Loader } from '@/components/Loader'
import { StatusBadge } from '@/components/StatusBadge'
import { useToast } from '@/components/Toast'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, ProgressBar, Select } from '@/components/ui/primitives'
import { useAuth } from '@/lib/auth'
import { CsvMappingResponse } from '@/types/bidsure'

const CONTRACTOR_TYPES = [
  'Roads & Highways',
  'Buildings & Civil',
  'EPC & Infrastructure',
  'Water & Utilities',
  'Industrial & Structural',
  'Other Contractor',
]

export function OnboardingPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { refreshAuth } = useAuth()
  const queryClient = useQueryClient()

  const pushToast = (title: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') =>
    toast({ title, type })

  const onboardingQuery = useQuery({
    queryKey: ['onboarding'],
    queryFn: () => apiClient.getOnboarding(),
  })

  const [step, setStep] = useState<number>(1)

  const [companyName, setCompanyName] = useState('')
  const [contractorType, setContractorType] = useState('Roads & Highways')
  const [gstin, setGstin] = useState('')
  const [city, setCity] = useState('')
  const [annualTurnover, setAnnualTurnover] = useState('')

  const [entryMode, setEntryMode] = useState<'manual' | 'csv' | 'pdf'>('manual')
  const [bankName, setBankName] = useState('SBI')
  const [ccLimit, setCcLimit] = useState('')
  const [ccUsed, setCcUsed] = useState('')
  const [cashBalance, setCashBalance] = useState('')
  const [bgLimit, setBgLimit] = useState('')
  const [bgUsed, setBgUsed] = useState('')

  const [projName, setProjName] = useState('')
  const [projClient, setProjClient] = useState('')
  const [projValue, setProjValue] = useState('')
  const [projRetention, setProjRetention] = useState('')
  const [projPayables, setProjPayables] = useState('')

  const [billNumber, setBillNumber] = useState('')
  const [billAmount, setBillAmount] = useState('')
  const [billRaised, setBillRaised] = useState(new Date().toISOString().slice(0, 10))

  const [csvResponse, setCsvResponse] = useState<CsvMappingResponse | null>(null)
  const [csvEntity, setCsvEntity] = useState<'bank_facilities' | 'bank_guarantees' | 'projects' | 'ra_bills'>('bank_facilities')
  const [csvUploading, setCsvUploading] = useState(false)
  const [csvConfirming, setCsvConfirming] = useState(false)
  const [pdfUploading, setPdfUploading] = useState(false)

  useEffect(() => {
    const ob = onboardingQuery.data
    if (!ob) return
    setCompanyName(ob.contractor.name)
    if (ob.contractor.contractor_type) setContractorType(ob.contractor.contractor_type)
    setGstin(ob.contractor.gstin || '')
    setCity(ob.contractor.city || '')
    const turnover = ob.contractor.business_details?.annual_turnover
    if (typeof turnover === 'string') setAnnualTurnover(turnover)
  }, [onboardingQuery.data])

  const saveProfileMutation = useMutation({
    mutationFn: (payload: Parameters<typeof apiClient.updateOnboarding>[0]) =>
      apiClient.updateOnboarding(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['onboarding'] })
      await refreshAuth()
    },
  })

  const handleSaveStep1 = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!companyName.trim()) {
      pushToast('Enter your company name.', 'error')
      return
    }
    try {
      await saveProfileMutation.mutateAsync({
        company_name: companyName.trim(),
        contractor_type: contractorType,
        gstin: gstin.trim(),
        city: city.trim(),
        business_details: { annual_turnover: annualTurnover.trim() },
        onboarding_step: 2,
      })
      setStep(2)
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save profile', 'error')
    }
  }

  const handleAddBankAndCash = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bankName.trim()) {
      pushToast('Enter a bank name.', 'error')
      return
    }
    if (!ccLimit && !bgLimit && !cashBalance) {
      pushToast('Enter at least one facility limit or cash balance.', 'error')
      return
    }
    try {
      if (ccLimit || cashBalance) {
        await apiClient.createBankFacility({
          bank_name: bankName.trim(),
          facility_type: 'CC/OD',
          limit_amount: Number(ccLimit) || 0,
          used_amount: Number(ccUsed) || 0,
          cash_in_hand: Number(cashBalance) || 0,
          interest_rate_pct: 10.5,
        })
      }
      if (bgLimit) {
        await apiClient.createBankFacility({
          bank_name: bankName.trim(),
          facility_type: 'BG',
          limit_amount: Number(bgLimit) || 0,
          used_amount: Number(bgUsed) || 0,
          cash_in_hand: 0,
          interest_rate_pct: 0,
        })
      }
      pushToast('Bank facilities saved.', 'success')
      setCcLimit('')
      setCcUsed('')
      setCashBalance('')
      setBgLimit('')
      setBgUsed('')
      await queryClient.invalidateQueries({ queryKey: ['onboarding'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save bank facility', 'error')
    }
  }

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!projName.trim() || !projValue) {
      pushToast('Project name and contract value are required.', 'error')
      return
    }
    try {
      await apiClient.createProject({
        name: projName.trim(),
        client_name: projClient.trim() || 'Client',
        contract_value: Number(projValue),
        total_cost: Number(projValue) * 0.85,
        monthly_burn: 0,
        retention_pct: 5,
        retention_held: Number(projRetention) || 0,
        vendor_dues: Number(projPayables) || 0,
        start_date: new Date().toISOString().slice(0, 10),
        status: 'Ongoing',
      })
      pushToast('Project saved.', 'success')
      setProjName('')
      setProjClient('')
      setProjValue('')
      setProjRetention('')
      setProjPayables('')
      await queryClient.invalidateQueries({ queryKey: ['onboarding'] })
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save project', 'error')
    }
  }

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!billNumber.trim() || !billAmount) {
      pushToast('Bill number and amount are required.', 'error')
      return
    }
    try {
      await apiClient.createRABill({
        project_id: '',
        project_name: projName.trim() || 'Ongoing Work',
        bill_number: billNumber.trim(),
        amount: Number(billAmount),
        retention_pct: 5,
        raised_date: billRaised,
        status: 'Pending',
      })
      pushToast('Receivable added.', 'success')
      setBillNumber('')
      setBillAmount('')
      await queryClient.invalidateQueries({ queryKey: ['onboarding'] })
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save RA bill', 'error')
    }
  }

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCsvUploading(true)
    try {
      const res = await apiClient.previewCsvImport(file, csvEntity)
      setCsvResponse(res)
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import failed', 'error')
    } finally {
      setCsvUploading(false)
      e.target.value = ''
    }
  }

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPdfUploading(true)
    try {
      const tender = await apiClient.uploadTenderPdf(file)
      localStorage.setItem('bidsure:lastTenderId', tender.id)
      pushToast(`Extracted ${tender.fields.length} fields from ${tender.filename}.`, 'success')
      navigate(`/new-project?tenderId=${encodeURIComponent(tender.id)}`)
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'PDF upload failed', 'error')
    } finally {
      setPdfUploading(false)
      e.target.value = ''
    }
  }

  const handleFinish = async (goToEvaluate: boolean) => {
    try {
      await saveProfileMutation.mutateAsync({
        onboarding_step: 4,
        onboarding_completed: true,
      })
      navigate(goToEvaluate ? '/new-project' : '/', { replace: true })
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to finish onboarding', 'error')
    }
  }

  if (onboardingQuery.isLoading || !onboardingQuery.data) {
    return <Loader label="Loading onboarding..." />
  }

  const ob = onboardingQuery.data
  const steps = [
    { id: 1, title: 'Company Profile' },
    { id: 2, title: 'Financial Data' },
    { id: 3, title: 'Verify Details' },
    { id: 4, title: 'Readiness' },
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Set up your financial profile
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Add your bank limits and active projects, or save progress and finish later.
          </p>
        </div>
        <Button variant="ghost" onClick={() => void handleFinish(false)}>
          Save &amp; complete later
        </Button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => {
          const active = s.id === step
          const done = s.id < step
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : done
                  ? 'border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-semibold">
                {done ? '✓' : s.id}
              </span>
              <span className="truncate">{s.title}</span>
            </button>
          )
        })}
      </div>

      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--accent)]" />
              Step 1 — Company Profile
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveStep1} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Company name
                </label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Contractor type
                </label>
                <Select
                  value={contractorType}
                  onChange={(e) => setContractorType(e.target.value)}
                >
                  {CONTRACTOR_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  City / Head office
                </label>
                <Input
                  placeholder="Jaipur, Pune, Bengaluru..."
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  GSTIN (optional)
                </label>
                <Input
                  placeholder="08AABCS1429B1Z5"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Approximate annual turnover (optional)
                </label>
                <Input
                  placeholder="e.g. ₹25 Cr - ₹50 Cr"
                  value={annualTurnover}
                  onChange={(e) => setAnnualTurnover(e.target.value)}
                />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={saveProfileMutation.isPending}>
                  Continue to Financial Data
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              variant={entryMode === 'manual' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setEntryMode('manual')}
            >
              <Plus className="h-3.5 w-3.5" />
              Enter manually
            </Button>
            <Button
              variant={entryMode === 'csv' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setEntryMode('csv')}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Import CSV / Excel
            </Button>
            <Button
              variant={entryMode === 'pdf' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setEntryMode('pdf')}
            >
              <FileText className="h-3.5 w-3.5" />
              Upload supporting PDF
            </Button>
          </div>

          {entryMode === 'manual' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-[var(--accent)]" />
                    Bank Facilities, Cash &amp; BG Limit
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddBankAndCash} className="space-y-3">
                    <Input
                      placeholder="Bank name (e.g. SBI, HDFC)"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <Input
                        type="number"
                        min={0}
                        placeholder="CC/OD Limit (₹)"
                        value={ccLimit}
                        onChange={(e) => setCcLimit(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="CC/OD Used (₹)"
                        value={ccUsed}
                        onChange={(e) => setCcUsed(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="Available Cash (₹)"
                        value={cashBalance}
                        onChange={(e) => setCashBalance(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="BG Limit (₹)"
                        value={bgLimit}
                        onChange={(e) => setBgLimit(e.target.value)}
                      />
                    </div>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Active BGs Issued / Used (₹)"
                      value={bgUsed}
                      onChange={(e) => setBgUsed(e.target.value)}
                    />
                    <Button type="submit" variant="secondary" size="sm" className="w-full justify-center">
                      Save Bank Facilities ({ob.counts.bank_facilities} saved)
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Ongoing Project &amp; Retention (optional)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddProject} className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <Input
                          placeholder="Project name"
                          value={projName}
                          onChange={(e) => setProjName(e.target.value)}
                        />
                        <Input
                          placeholder="Client (e.g. NHAI)"
                          value={projClient}
                          onChange={(e) => setProjClient(e.target.value)}
                        />
                        <Input
                          type="number"
                          min={0}
                          placeholder="Contract value (₹)"
                          value={projValue}
                          onChange={(e) => setProjValue(e.target.value)}
                        />
                        <Input
                          type="number"
                          min={0}
                          placeholder="Retention held (₹)"
                          value={projRetention}
                          onChange={(e) => setProjRetention(e.target.value)}
                        />
                      </div>
                      <Input
                        type="number"
                        min={0}
                        placeholder="Supplier / subcontractor payables (₹)"
                        value={projPayables}
                        onChange={(e) => setProjPayables(e.target.value)}
                      />
                      <Button type="submit" variant="outline" size="sm" className="w-full justify-center">
                        Add Project ({ob.counts.projects} saved)
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Pending Receivable / RA Bill (optional)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddBill} className="grid grid-cols-3 gap-2">
                      <Input
                        placeholder="Bill #"
                        value={billNumber}
                        onChange={(e) => setBillNumber(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="Amount (₹)"
                        value={billAmount}
                        onChange={(e) => setBillAmount(e.target.value)}
                      />
                      <Input
                        type="date"
                        value={billRaised}
                        onChange={(e) => setBillRaised(e.target.value)}
                      />
                      <Button type="submit" variant="outline" size="sm" className="col-span-3 justify-center">
                        Add RA Bill ({ob.counts.ra_bills} saved)
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {entryMode === 'csv' && (
            <Card>
              <CardHeader>
                <CardTitle>Import CSV or Excel Sheet</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="max-w-xs">
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Data category
                  </label>
                  <Select
                    value={csvEntity}
                    onChange={(e) =>
                      setCsvEntity(
                        e.target.value as 'bank_facilities' | 'bank_guarantees' | 'projects' | 'ra_bills'
                      )
                    }
                  >
                    <option value="bank_facilities">Bank Facilities &amp; Cash</option>
                    <option value="bank_guarantees">Bank Guarantees</option>
                    <option value="projects">Projects &amp; Payables</option>
                    <option value="ra_bills">RA Bills / Receivables</option>
                  </Select>
                </div>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center hover:border-[var(--accent)]">
                  <Upload className="h-6 w-6 text-[var(--accent)]" />
                  <span className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                    {csvUploading ? 'Reading spreadsheet...' : 'Choose .csv or .xlsx file'}
                  </span>
                  <span className="mt-1 text-xs text-[var(--text-muted)]">
                    Columns are auto-mapped and confirmed before import.
                  </span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleCsvFile}
                    className="hidden"
                  />
                </label>
              </CardContent>
            </Card>
          )}

          {entryMode === 'pdf' && (
            <Card>
              <CardHeader>
                <CardTitle>Upload Tender / LOA PDF Document</CardTitle>
              </CardHeader>
              <CardContent>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center hover:border-[var(--accent)]">
                  <FileText className="h-6 w-6 text-[var(--accent)]" />
                  <span className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                    {pdfUploading ? 'Reading PDF...' : 'Upload Offer Letter or Tender PDF'}
                  </span>
                  <span className="mt-1 text-xs text-[var(--text-muted)]">
                    AI extracts financial terms so you can verify them directly.
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handlePdfUpload}
                    className="hidden"
                  />
                </label>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button onClick={() => setStep(3)}>
              Continue to Verify
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
              Step 3 — Verify Your Financial Inputs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
              {ob.verification_items.map((item) => (
                <div
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{item.label}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.detail}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={
                        item.status === 'verified'
                          ? 'Verified'
                          : item.status === 'missing'
                          ? 'Missing'
                          : 'Needs review'
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep(item.key === 'company_profile' ? 1 : 2)}
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button onClick={() => setStep(4)}>
                View Readiness
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 4 — Financial Readiness</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {(() => {
              const totalChecks = ob.verification_items.length
              const doneChecks = ob.verification_items.filter((v) => v.status === 'verified').length
              const pct = totalChecks > 0 ? Math.round((doneChecks / totalChecks) * 100) : 0
              return (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">
                      Profile completeness ({doneChecks} of {totalChecks} verified)
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">{pct}%</span>
                  </div>
                  <ProgressBar
                    value={pct}
                    colorClass={
                      ob.ready_to_evaluate ? 'bg-[var(--status-proceed)]' : 'bg-[var(--status-reassess)]'
                    }
                  />
                </div>
              )
            })()}

            {ob.ready_to_evaluate ? (
              <div className="rounded-2xl border border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-[var(--status-proceed)]">
                  <CheckCircle2 className="h-4 w-4" />
                  Ready to evaluate a new project
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Critical bank limits are verified. You can upload an LOA or add additional project history anytime.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-[var(--status-reassess)]">
                  <AlertTriangle className="h-4 w-4" />
                  Missing critical details — evaluations will show INCOMPLETE
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  BidSure never assumes missing limits are zero. Missing:{' '}
                  <strong>{ob.missing_critical.join(', ')}</strong>.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="outline" onClick={() => setStep(3)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void handleFinish(false)}>
                  Go to Overview
                </Button>
                <Button onClick={() => void handleFinish(true)}>
                  Evaluate New Project
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <CsvMappingDialog
        open={Boolean(csvResponse)}
        mappingData={csvResponse}
        confirming={csvConfirming}
        onClose={() => setCsvResponse(null)}
        onConfirm={async (mapping) => {
          if (!csvResponse) return
          setCsvConfirming(true)
          try {
            const res = await apiClient.confirmCsvImport({
              entity_type: csvResponse.entity_type,
              filename: csvResponse.filename,
              column_map: mapping,
            })
            setCsvResponse(null)
            pushToast(`Imported ${res.imported_count} records.`, 'success')
            await queryClient.invalidateQueries({ queryKey: ['onboarding'] })
          } catch (err) {
            pushToast(err instanceof Error ? err.message : 'Import failed', 'error')
          } finally {
            setCsvConfirming(false)
          }
        }}
      />
    </div>
  )
}
