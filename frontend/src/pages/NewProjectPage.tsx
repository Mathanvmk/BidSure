import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  FileText,
  Highlighter,
  CheckCheck,
  ArrowRight,
  Upload,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react'
import { apiClient, getTenderPdfUrl, USE_MOCK } from '@/api/client'
import { TenderDocument, TenderField } from '@/types/bidsure'
import { FileUpload } from '@/components/FileUpload'
import { FieldRow } from '@/components/FieldRow'
import { Loader } from '@/components/Loader'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/Toast'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives'
import {
  applyCandidateValue,
  applyFieldEdit,
  evaluateAnalyzeGating,
  normalizeServerStatus,
  sanitizeFieldsForAnalyze,
  toggleFieldVerified,
  verifyAutoMatchedOnly,
} from '@/lib/verification'
import { cn } from '@/lib/utils'

function findQuoteRange(text: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim()
  if (q.length < 3) return null
  const directIdx = text.toLowerCase().indexOf(q.toLowerCase())
  if (directIdx !== -1) {
    return { start: directIdx, end: directIdx + q.length }
  }
  // Whitespace-tolerant regex fallback
  const tokens = q.split(/\s+/).filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (tokens.length === 0) return null
  const regex = new RegExp(tokens.join('\\s+'), 'i')
  const match = regex.exec(text)
  if (!match) return null
  return { start: match.index, end: match.index + match[0].length }
}

function renderHighlightedText(
  text: string,
  quote: string | null,
  markRef: React.RefObject<HTMLElement>
) {
  if (!quote) return text
  const range = findQuoteRange(text, quote)
  if (!range) return text

  const before = text.slice(0, range.start)
  const match = text.slice(range.start, range.end)
  const after = text.slice(range.end)

  return (
    <>
      {before}
      <mark
        ref={markRef}
        className="rounded bg-[#F7B04A]/35 px-1 py-0.5 text-[#E8ECFF] ring-1 ring-[#F7B04A]"
      >
        {match}
      </mark>
      {after}
    </>
  )
}

export function VerificationWorkspace({
  initialTender,
  onUploadDifferent,
  onAnalyzed,
}: {
  initialTender: TenderDocument
  onUploadDifferent: () => void
  onAnalyzed: (tenderId: string) => void
}) {
  const { toast } = useToast()
  const [tender] = useState<TenderDocument>(initialTender)
  const [fields, setFields] = useState<TenderField[]>(() =>
    initialTender.fields.map((f) => ({
      ...f,
      status: normalizeServerStatus(f.status),
    }))
  )
  const [previewTab, setPreviewTab] = useState<'text' | 'pdf'>('text')
  const [activePage, setActivePage] = useState<number>(
    initialTender.fields[0]?.page || 1
  )
  const [focusedQuote, setFocusedQuote] = useState<string | null>(
    initialTender.fields[0]?.source_quote || null
  )
  const [focusedFieldName, setFocusedFieldName] = useState<string | null>(
    initialTender.fields[0]?.field_name || null
  )

  const markRef = useRef<HTMLElement>(null)
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    if (previewTab === 'text' && focusedQuote && markRef.current) {
      markRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [previewTab, activePage, focusedQuote])

  const gating = useMemo(() => evaluateAnalyzeGating(fields), [fields])

  const analyzeMutation = useMutation({
    mutationFn: async () => {
      if (!gating.canAnalyze) {
        throw new Error('Verify all 5 key fields within valid ranges before analyzing.')
      }
      const sanitized = sanitizeFieldsForAnalyze(fields)
      return apiClient.updateTenderFields(tender.id, sanitized)
    },
    onSuccess: (updated) => {
      toast({
        type: 'success',
        title: 'Verified inputs saved',
        description: 'Running deterministic 13-week cash-flow & BG engine...',
      })
      onAnalyzed(updated.id)
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Failed to save fields',
        description: err.message,
      })
    },
  })

  const handleFieldValueChange = (
    fieldName: string,
    nextValue: string | number | null
  ) => {
    setFields((prev) => applyFieldEdit(prev, fieldName, nextValue))
  }

  const handleToggleVerify = (fieldName: string, verified: boolean) => {
    setFields((prev) => toggleFieldVerified(prev, fieldName, verified))
  }

  const handleUseCandidate = (fieldName: string) => {
    setFields((prev) => applyCandidateValue(prev, fieldName))
  }

  const handleFocusQuote = (field: TenderField) => {
    setActivePage(field.page || 1)
    setFocusedQuote(field.source_quote)
    setFocusedFieldName(field.field_name)
    setPreviewTab('text')
  }

  const handleFocusFieldInput = (fieldName: string) => {
    setFocusedFieldName(fieldName)
    const row = document.getElementById(`field-row-${fieldName}`)
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const inputEl = inputRefs.current[fieldName]
    if (inputEl) {
      inputEl.focus()
    }
  }

  const currentPageText = useMemo(() => {
    const found = tender.pages.find((p) => p.page === activePage)
    return found?.text ?? tender.pages[0]?.text ?? ''
  }, [tender, activePage])

  const autoMatchedCount = fields.filter(
    (f) => f.status === 'auto_verified' && !f.verified
  ).length

  const pdfUrl = getTenderPdfUrl(tender.id)

  return (
    <div className="space-y-5">
      {/* Extraction / Scanned PDF warning banner */}
      {tender.extraction_warning && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F87171]/45 bg-[#F87171]/10 px-4 py-3 text-sm text-[#E8ECFF]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
          <div>
            <p className="font-heading font-semibold text-[#F87171]">
              {tender.is_scanned
                ? 'Scanned PDF Detected — Manual Entry Required'
                : 'Manual Verification Required'}
            </p>
            <p className="mt-0.5 text-xs text-[#E8ECFF]/90">
              {tender.extraction_warning}
            </p>
          </div>
        </div>
      )}

      {/* Header bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#26305A] bg-[#121A3A] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#F7B04A]/15 px-2 py-0.5 text-[11px] font-semibold text-[#F7B04A] border border-[#F7B04A]/30">
              Human Verification Gate
            </span>
            <span
              data-testid="key-progress-chip"
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums',
                gating.canAnalyze
                  ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#34D399]'
                  : 'border-[#FBBF24]/40 bg-[#FBBF24]/15 text-[#FBBF24]'
              )}
            >
              {gating.verifiedKeyCount} of {gating.totalKeyCount} key fields verified
            </span>
            <span className="text-xs text-[#9AA6D1]">{tender.filename}</span>
          </div>
          <h1 className="mt-1 font-heading text-xl font-bold text-[#E8ECFF]">
            {tender.title || 'Verify Extracted Tender Terms'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={onUploadDifferent}>
            <Upload className="h-3.5 w-3.5" />
            Upload Different PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={autoMatchedCount === 0}
            onClick={() => setFields((prev) => verifyAutoMatchedOnly(prev))}
          >
            <CheckCheck className="h-4 w-4 text-[#34D399]" />
            Verify all auto-matched fields
          </Button>
          <Button
            disabled={!gating.canAnalyze || analyzeMutation.isPending}
            onClick={() => analyzeMutation.mutate()}
          >
            {analyzeMutation.isPending ? 'Analyzing...' : 'Analyze'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Clickable Analyze Gating Checklist */}
      {!gating.canAnalyze && (
        <div
          data-testid="analyze-gating-checklist"
          className="rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FBBF24]"
        >
          <p className="font-semibold">
            Analyze locked — resolve {gating.issues.length} item(s) below (click an item to jump to field):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {gating.issues.map((issue) => (
              <button
                key={issue.field_name}
                type="button"
                onClick={() => handleFocusFieldInput(issue.field_name)}
                className="rounded-lg border border-[#FBBF24]/40 bg-[#0B1026]/80 px-2.5 py-1 text-left text-xs font-medium text-[#E8ECFF] hover:border-[#F7B04A] hover:text-[#F7B04A] cursor-pointer"
              >
                {issue.message}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Split Verification Screen */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1.15fr]">
        <Card className="flex h-[720px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26305A] px-4 py-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewTab('text')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer',
                  previewTab === 'text'
                    ? 'bg-[#F7B04A] text-[#0B1026]'
                    : 'bg-[#0B1026] text-[#9AA6D1] hover:text-[#E8ECFF]'
                )}
              >
                <Highlighter className="h-3.5 w-3.5" />
                Highlighted Page Text
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('pdf')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer',
                  previewTab === 'pdf'
                    ? 'bg-[#F7B04A] text-[#0B1026]'
                    : 'bg-[#0B1026] text-[#9AA6D1] hover:text-[#E8ECFF]'
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF Preview
              </button>
            </div>

            {previewTab === 'text' && tender.pages.length > 0 && (
              <div className="flex items-center gap-1">
                {tender.pages.map((p) => (
                  <button
                    key={p.page}
                    type="button"
                    onClick={() => setActivePage(p.page)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums cursor-pointer',
                      activePage === p.page
                        ? 'bg-[#22D3EE]/20 text-[#22D3EE] border border-[#22D3EE]/40'
                        : 'bg-[#0B1026] text-[#9AA6D1] hover:text-[#E8ECFF]'
                    )}
                  >
                    P{p.page}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-hidden bg-[#0B1026]/80">
            {previewTab === 'pdf' ? (
              USE_MOCK || !pdfUrl ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <FileText className="h-10 w-10 text-[#9AA6D1]" />
                  <p className="mt-3 text-sm font-medium text-[#E8ECFF]">
                    Live PDF iframe preview requires the FastAPI backend
                  </p>
                  <p className="mt-1 text-xs text-[#9AA6D1]">
                    Switch to Highlighted Page Text to inspect extracted clauses.
                  </p>
                </div>
              ) : (
                <iframe
                  title="Tender PDF Preview"
                  src={pdfUrl}
                  className="h-full w-full border-0"
                />
              )
            ) : currentPageText.trim() ? (
              <div className="h-full overflow-y-auto p-5">
                <div className="mb-3 flex items-center justify-between text-xs text-[#9AA6D1]">
                  <span>
                    Page {activePage} of {tender.page_count}
                  </span>
                  {focusedQuote && (
                    <span className="text-[#F7B04A]">Highlighting quote match</span>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#E8ECFF]/90">
                  {renderHighlightedText(currentPageText, focusedQuote, markRef)}
                </pre>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <AlertTriangle className="h-10 w-10 text-[#FBBF24]" />
                <p className="mt-3 text-sm font-medium text-[#E8ECFF]">
                  No extractable text found on this page
                </p>
                <p className="mt-1 text-xs text-[#9AA6D1]">
                  Switch to PDF Preview to read the scanned document visually and enter key fields manually on the right.
                </p>
              </div>
            )}
          </div>
        </Card>

        <div className="h-[720px] space-y-3 overflow-y-auto pr-1">
          {fields.map((field) => (
            <FieldRow
              key={field.field_name}
              field={field}
              isHighlighted={focusedFieldName === field.field_name}
              inputRef={(el) => {
                inputRefs.current[field.field_name] = el
              }}
              onChangeValue={handleFieldValueChange}
              onToggleVerify={handleToggleVerify}
              onUseCandidate={handleUseCandidate}
              onFocusQuote={handleFocusQuote}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export function NewProjectPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()

  const tenderId =
    searchParams.get('tenderId') ?? localStorage.getItem('bidsure:lastTenderId')

  const [uploadedTender, setUploadedTender] = useState<TenderDocument | null>(null)

  const tenderQuery = useQuery({
    queryKey: ['tender', tenderId],
    queryFn: () => apiClient.getTender(tenderId!),
    enabled: Boolean(tenderId) && !uploadedTender,
  })

  const uploadMutation = useMutation({
    mutationFn: (file: File) => apiClient.uploadTenderPdf(file),
    onSuccess: (doc) => {
      setUploadedTender(doc)
      localStorage.setItem('bidsure:lastTenderId', doc.id)
      setSearchParams({ tenderId: doc.id })
      toast({
        type: doc.extraction_warning ? 'warning' : 'success',
        title: doc.is_scanned ? 'Scanned PDF detected' : 'Tender terms extracted',
        description:
          doc.extraction_warning ||
          `${doc.fields.length} contract fields parsed from ${doc.filename}`,
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'PDF extraction failed',
        description: err.message,
      })
    },
  })

  const activeTender = uploadedTender ?? tenderQuery.data ?? null

  if (uploadMutation.isPending) {
    return (
      <Loader
        label="Reading document..."
        sublabel="Extracting LOA contract clauses, verifying source quotes with rapidfuzz, and flagging fields for human review"
      />
    )
  }

  if (tenderId && tenderQuery.isLoading && !activeTender) {
    return <Loader label="Loading extracted tender..." />
  }

  if (tenderId && tenderQuery.isError && !activeTender) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[#F87171]" />}
        title="Tender not found"
        description="Upload a Tender or LOA PDF below to start verification."
        action={
          <Button
            onClick={() => {
              localStorage.removeItem('bidsure:lastTenderId')
              setSearchParams({})
            }}
          >
            Upload New PDF
          </Button>
        }
      />
    )
  }

  if (!activeTender) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[#E8ECFF]">
            Evaluate New Project Tender / LOA
          </h1>
          <p className="mt-1 text-sm text-[#9AA6D1]">
            Upload your Letter of Acceptance (LOA) or tender PDF. Every extracted figure is paired with its exact source quote and page number for human verification.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Upload Tender or LOA PDF</CardTitle>
            <p className="text-xs text-[#9AA6D1]">
              Supports multi-page text PDFs (try <code className="text-[#F7B04A]">sample/LOA_New_Project_20Cr.pdf</code>)
            </p>
          </CardHeader>
          <CardContent>
            <FileUpload
              accept={{ 'application/pdf': ['.pdf'] }}
              title="Drop LOA / Tender PDF here or click to browse"
              subtitle="Only PDF files · Verified quote-to-field matching"
              onFileSelected={(file) => uploadMutation.mutate(file)}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <VerificationWorkspace
      key={activeTender.id}
      initialTender={activeTender}
      onUploadDifferent={() => {
        setUploadedTender(null)
        localStorage.removeItem('bidsure:lastTenderId')
        setSearchParams({})
      }}
      onAnalyzed={(id) => navigate(`/results?tenderId=${encodeURIComponent(id)}`)}
    />
  )
}
