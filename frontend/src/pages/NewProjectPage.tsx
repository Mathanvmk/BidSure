import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  FileText,
  Highlighter,
  Upload,
} from 'lucide-react'
import { apiClient, getTenderPdfUrl, USE_MOCK } from '@/api/client'
import { EmptyState } from '@/components/EmptyState'
import { FieldRow } from '@/components/FieldRow'
import { FileUpload } from '@/components/FileUpload'
import { Loader } from '@/components/Loader'
import { useToast } from '@/components/Toast'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import {
  applyCandidateValue,
  applyFieldEdit,
  evaluateAnalyzeGating,
  KEY_FIELD_NAMES,
  normalizeServerStatus,
  sanitizeFieldsForAnalyze,
  toggleFieldVerified,
  verifyAutoMatchedOnly,
} from '@/lib/verification'
import { TenderDocument, TenderField } from '@/types/bidsure'

function findQuoteRange(text: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim()
  if (q.length < 3) return null
  const directIdx = text.toLowerCase().indexOf(q.toLowerCase())
  if (directIdx !== -1) {
    return { start: directIdx, end: directIdx + q.length }
  }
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
        className="rounded bg-[var(--status-reassess-bg)] px-1 py-0.5 text-[var(--text-primary)] ring-1 ring-[var(--status-reassess)]"
      >
        {match}
      </mark>
      {after}
    </>
  )
}

function GuidedStepBar({ current }: { current: 1 | 3 | 5 }) {
  const steps = [
    { n: 1, label: 'Upload PDF' },
    { n: 2, label: 'Extract Terms' },
    { n: 3, label: 'Verify Key Fields' },
    { n: 4, label: 'Analyze Impact' },
    { n: 5, label: 'Decision' },
  ]
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {steps.map((s) => {
        const done = s.n < current
        const active = s.n === current
        return (
          <span
            key={s.n}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium',
              active
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : done
                ? 'border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
            )}
          >
            <span>{done ? '✓' : s.n}.</span>
            <span>{s.label}</span>
          </span>
        )
      })}
    </div>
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
  const [activePage, setActivePage] = useState<number>(initialTender.fields[0]?.page || 1)
  const [focusedQuote, setFocusedQuote] = useState<string | null>(
    initialTender.fields[0]?.source_quote || null
  )
  const [focusedFieldName, setFocusedFieldName] = useState<string | null>(
    initialTender.fields[0]?.field_name || null
  )

  const markRef = useRef<HTMLElement>(null)
  const textPanelRef = useRef<HTMLDivElement>(null)
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    // Scroll only the page-text panel. scrollIntoView() would also scroll the main
    // window, which made the page jump past its header on load.
    const mark = markRef.current
    const panel = textPanelRef.current
    if (previewTab === 'text' && focusedQuote && mark && panel) {
      const markTop = mark.getBoundingClientRect().top - panel.getBoundingClientRect().top
      const top = panel.scrollTop + markTop - panel.clientHeight / 2 + mark.offsetHeight / 2
      if (typeof panel.scrollTo === 'function') panel.scrollTo({ top, behavior: 'smooth' })
      else panel.scrollTop = top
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
        description: 'Running deterministic cash-flow & BG engine...',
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

  const handleFieldValueChange = (fieldName: string, nextValue: string | number | null) => {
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

  const keySet = new Set<string>(KEY_FIELD_NAMES)
  const keyFields = fields.filter((f) => keySet.has(f.field_name))
  const optionalFields = fields.filter((f) => !keySet.has(f.field_name))
  const pdfUrl = getTenderPdfUrl(tender.id)

  return (
    <div className="space-y-5">
      <GuidedStepBar current={3} />

      {tender.extraction_warning && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[var(--status-defer-border)] bg-[var(--status-defer-bg)] px-4 py-3 text-sm text-[var(--text-primary)]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-defer)]" />
          <div>
            <p className="font-heading font-semibold text-[var(--status-defer)]">
              {tender.is_scanned
                ? 'Scanned PDF Detected — Manual Entry Required'
                : 'Manual Verification Required'}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {tender.extraction_warning}
            </p>
          </div>
        </div>
      )}

      {/* Header bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
              Verify Terms
            </span>
            <span
              data-testid="key-progress-chip"
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums',
                gating.canAnalyze
                  ? 'border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] text-[var(--status-proceed)]'
                  : 'border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] text-[var(--status-reassess)]'
              )}
            >
              {gating.verifiedKeyCount} of {gating.totalKeyCount} key fields verified
            </span>
            <span className="text-xs text-[var(--text-muted)]">{tender.filename}</span>
          </div>
          <h1 className="mt-1.5 font-heading text-xl font-semibold text-[var(--text-primary)]">
            {tender.title || 'Verify Extracted Tender Terms'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            <CheckCheck className="h-4 w-4 text-[var(--status-proceed)]" />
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
          className="rounded-xl border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-4 py-3 text-xs text-[var(--status-reassess)]"
        >
          <p className="font-semibold">
            Resolve {gating.issues.length} item(s) to enable Analyze (click to jump):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {gating.issues.map((issue) => (
              <button
                key={issue.field_name}
                type="button"
                onClick={() => handleFocusFieldInput(issue.field_name)}
                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-left text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                {issue.message}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Split Verification Screen */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1.15fr]">
        <Card className="flex h-[700px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewTab('text')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
                  previewTab === 'text'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                <Highlighter className="h-3.5 w-3.5" />
                Highlighted Text
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('pdf')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
                  previewTab === 'pdf'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                      'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium tabular-nums',
                      activePage === p.page
                        ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    P{p.page}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-hidden bg-[var(--bg-subtle)]">
            {previewTab === 'pdf' ? (
              USE_MOCK || !pdfUrl ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <FileText className="h-10 w-10 text-[var(--text-muted)]" />
                  <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                    Live PDF preview requires the backend server
                  </p>
                </div>
              ) : (
                <iframe title="Tender PDF Preview" src={pdfUrl} className="h-full w-full border-0" />
              )
            ) : currentPageText.trim() ? (
              <div ref={textPanelRef} className="h-full overflow-y-auto p-5">
                <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>
                    Page {activePage} of {tender.page_count}
                  </span>
                  {focusedQuote && (
                    <span className="text-[var(--accent)]">Source quote highlighted</span>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-primary)]">
                  {renderHighlightedText(currentPageText, focusedQuote, markRef)}
                </pre>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <AlertTriangle className="h-10 w-10 text-[var(--status-reassess)]" />
                <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                  No extractable text found on this page
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Switch to PDF Preview to read visually and enter key fields on the right.
                </p>
              </div>
            )}
          </div>
        </Card>

        <div className="h-[700px] space-y-4 overflow-y-auto pr-1">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Key Fields (Required for Analysis)
            </p>
            {keyFields.map((field) => (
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

          {optionalFields.length > 0 && (
            <details open className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
              <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Additional Contract Terms ({optionalFields.length})
              </summary>
              <div className="mt-3 space-y-3">
                {optionalFields.map((field) => (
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
            </details>
          )}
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
        sublabel="Extracting tender clauses and matching source quotes"
      />
    )
  }

  if (tenderId && tenderQuery.isLoading && !activeTender) {
    return <Loader label="Loading extracted tender..." />
  }

  if (tenderId && tenderQuery.isError && !activeTender) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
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
        <GuidedStepBar current={1} />
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Evaluate New Project
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Check whether you can take on this project. Upload the LOA or tender PDF to extract terms for review.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Upload Tender / LOA PDF</CardTitle>
            <p className="text-xs text-[var(--text-muted)]">
              Every extracted number stays linked to its page and source quote until you confirm it.
            </p>
          </CardHeader>
          <CardContent>
            <FileUpload
              accept={{ 'application/pdf': ['.pdf'] }}
              title="Drop LOA or Tender PDF here"
              subtitle="Supports text PDFs and scanned notices"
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
