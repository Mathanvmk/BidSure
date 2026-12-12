import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  FileDown,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { apiClient, ApiError, getReportPdfUrl, IS_DEMO, USE_MOCK } from '@/api/client'
import { DEFAULT_ASSUMPTIONS, MANDATORY_DISCLAIMER } from '@/api/mockData'
import { AssumptionsPanel } from '@/components/AssumptionsPanel'
import { BeforeAfterCard } from '@/components/BeforeAfterCard'
import { CashFlowChart } from '@/components/CashFlowChart'
import { EmptyState } from '@/components/EmptyState'
import { InputsUsedPanel } from '@/components/InputsUsedPanel'
import { Loader } from '@/components/Loader'
import { SliderControl } from '@/components/SliderControl'
import { useToast } from '@/components/Toast'
import { WeeklyBreakdownTable } from '@/components/WeeklyBreakdownTable'
import { Button, Card } from '@/components/ui/primitives'
import { formatINRCompact } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  explainRule,
  leverAction,
  lateRiskSentence,
  leverCurrent,
  rankLevers,
  RULE_LABEL,
  VERDICT_COPY,
} from '@/lib/decisionCopy'
import {
  Assumptions,
  CloseGapLever,
  DecisionOutcome,
  ScenarioParams,
  SimulationResult,
} from '@/types/bidsure'

const DELAY_OPTIONS = [0, 30, 60, 90]

const OUTCOME_COLOR: Record<DecisionOutcome, string> = {
  PROCEED: 'var(--status-proceed)',
  REASSESS: 'var(--status-reassess)',
  DEFER: 'var(--status-defer)',
  RENEGOTIATE: 'var(--status-renegotiate)',
  INCOMPLETE: 'var(--status-incomplete)',
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'danger' | 'ok' | 'warn'
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p
        className={cn(
          'mt-1 whitespace-nowrap text-lg font-semibold tabular-nums tracking-tight sm:text-xl',
          tone === 'danger'
            ? 'text-[var(--status-defer)]'
            : tone === 'warn'
              ? 'text-[var(--status-reassess)]'
              : 'text-[var(--text-primary)]'
        )}
      >
        {value}
      </p>
    </div>
  )
}

export function ResultsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const tenderId =
    searchParams.get('tenderId') ??
    localStorage.getItem('bidsure:lastTenderId') ??
    (USE_MOCK ? 'tender-1' : null)

  useEffect(() => {
    if (tenderId) localStorage.setItem('bidsure:lastTenderId', tenderId)
  }, [tenderId])

  const [scenario, setScenario] = useState<ScenarioParams>({
    delay_days: 0,
    cost_overrun_pct: 0,
  })
  const [assumptions, setAssumptions] = useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [appliedAssumptions, setAppliedAssumptions] =
    useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [appliedLever, setAppliedLever] = useState<{
    lever: CloseGapLever
    result: SimulationResult
  } | null>(null)
  const [caVerified, setCaVerified] = useState(false)
  const [savedDecisionId, setSavedDecisionId] = useState<string | null>(null)

  const tenderQuery = useQuery({
    queryKey: ['tender', tenderId],
    queryFn: () => apiClient.getTender(tenderId!),
    enabled: Boolean(tenderId),
    retry: false,
  })

  const decisionQuery = useQuery({
    queryKey: ['decision', tenderId],
    queryFn: () => apiClient.getDecision(tenderId!),
    enabled: Boolean(tenderId),
    retry: false,
  })

  useEffect(() => {
    if (decisionQuery.data) {
      setCaVerified(decisionQuery.data.ca_verified)
      setSavedDecisionId(decisionQuery.data.id)
    }
  }, [decisionQuery.data])

  const simQuery = useQuery({
    queryKey: ['simulate', tenderId, scenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulate({
        tender_id: tenderId,
        scenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    retry: 1,
    placeholderData: (prev) => prev,
  })

  const reverseQuery = useQuery({
    queryKey: ['simulate-reverse', tenderId, scenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulateReverse({
        tender_id: tenderId,
        scenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    retry: 1,
  })

  const displayedResult: SimulationResult | undefined =
    appliedLever?.result ?? simQuery.data

  const resetScenarioState = () => {
    setAppliedLever(null)
    setSavedDecisionId(null)
  }

  const applyLeverMutation = useMutation({
    mutationFn: async (lever: CloseGapLever) => {
      if (!tenderId) throw new Error('No tender selected')
      const changes = lever.apply_changes ?? {}
      const extraCcOd = Number(changes.additional_cc_od_limit ?? 0) || 0
      const extraBg = Number(changes.additional_bg_limit ?? 0) || 0

      let modifiedFields = undefined
      if (
        changes.mobilisation_advance_pct !== undefined ||
        changes.payment_terms_days !== undefined
      ) {
        const tender = tenderQuery.data ?? (await apiClient.getTender(tenderId))
        modifiedFields = tender.fields.map((f) => {
          if (
            f.field_name === 'mobilisation_advance_pct' &&
            changes.mobilisation_advance_pct !== undefined
          ) {
            return { ...f, value: changes.mobilisation_advance_pct as number }
          }
          if (
            f.field_name === 'payment_terms_days' &&
            changes.payment_terms_days !== undefined
          ) {
            return { ...f, value: changes.payment_terms_days as number }
          }
          return f
        })
      }

      const nextRes = await apiClient.simulate({
        tender_id: modifiedFields ? undefined : tenderId,
        tender_fields: modifiedFields,
        scenario,
        assumptions: appliedAssumptions,
        additional_cc_od_limit: extraCcOd,
        additional_bg_limit: extraBg,
      })
      return { lever, result: nextRes }
    },
    onSuccess: ({ lever, result }) => {
      setAppliedLever({ lever, result })
      setSavedDecisionId(null)
      toast({
        type: result.outcome === 'PROCEED' ? 'success' : 'info',
        title: 'Fix applied to the graph',
        description: `${leverAction(lever)} → ${result.outcome}`,
      })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Could not apply this fix', description: err.message })
    },
  })

  const saveDecisionMutation = useMutation({
    mutationFn: (verifiedFlag: boolean) => {
      if (!displayedResult || !tenderId) {
        throw new Error('No simulation result to save')
      }
      return apiClient.saveDecision(tenderId, {
        tender_id: tenderId,
        simulation_result: displayedResult,
        assumptions: appliedAssumptions,
        scenario,
        ca_verified: verifiedFlag,
        notes: appliedLever ? `Applied fix: ${leverAction(appliedLever.lever)}` : '',
      })
    },
    onSuccess: async (saved) => {
      setCaVerified(saved.ca_verified)
      setSavedDecisionId(saved.id)
      queryClient.setQueryData(['decision', tenderId], saved)
      await queryClient.invalidateQueries({ queryKey: ['decisions'] })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Save failed', description: err.message })
    },
  })

  if (!tenderId) {
    return (
      <EmptyState
        title="No project evaluation selected"
        description="Upload a Tender or LOA PDF on New Evaluation and verify key fields to view the report."
        action={<Button onClick={() => navigate('/new-project')}>Evaluate new project</Button>}
      />
    )
  }

  if (simQuery.isLoading && !displayedResult) {
    return (
      <Loader
        label="Running 13-week simulation..."
        sublabel="Testing cash position, bank headroom, and 60-day delay stress"
      />
    )
  }

  if (simQuery.isError && !displayedResult) {
    const isNetworkErr =
      simQuery.error instanceof TypeError ||
      (simQuery.error instanceof ApiError && simQuery.error.status >= 500)
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
        title={isNetworkErr ? 'Cannot reach the server' : 'No tender ready for simulation'}
        description={
          simQuery.error instanceof Error
            ? simQuery.error.message
            : 'Upload and verify a tender LOA first.'
        }
        action={
          <Button onClick={() => (isNetworkErr ? simQuery.refetch() : navigate('/new-project'))}>
            {isNetworkErr ? 'Retry' : 'Evaluate new project'}
          </Button>
        }
      />
    )
  }

  if (!displayedResult) return null

  const result = displayedResult
  const baseResult = simQuery.data ?? result
  const verdict = VERDICT_COPY[result.outcome] ?? VERDICT_COPY.REASSESS
  const color = OUTCOME_COLOR[result.outcome] ?? OUTCOME_COLOR.REASSESS
  const lowest = result.before_after.lowest_cash_point
  const failedRules = result.rules.filter((r) => !r.passed)
  const closeGap = baseResult.close_gap
  const fixes = closeGap?.needed ? rankLevers(closeGap.levers) : []
  const recommended = fixes[0]
  const otherFixes = fixes.slice(1)
  const contractValue = tenderQuery.data?.fields.find(
    (f) => f.field_name === 'contract_value'
  )?.value
  const maxSafe = reverseQuery.data?.max_safe_contract_value

  // The PDF report is rendered from the saved decision. Save the scenario on screen first,
  // otherwise the export would show the previously saved (or original) numbers.
  const handleExportPdf = async () => {
    if (USE_MOCK || IS_DEMO) {
      if (IS_DEMO && !savedDecisionId) await saveDecisionMutation.mutateAsync(caVerified).catch(() => null)
      toast({
        type: 'info',
        title: 'PDF export needs the live backend',
        description: 'Decision saved. Run BidSure locally to download the PDF report.',
      })
      return
    }
    try {
      if (!savedDecisionId) await saveDecisionMutation.mutateAsync(caVerified)
      const a = document.createElement('a')
      a.href = getReportPdfUrl(tenderId)
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch {
      /* toast already shown by the mutation */
    }
  }

  const delayToolbar = (
    <div className="flex shrink-0 flex-col gap-1.5 md:items-end">
      <span className="text-xs font-medium text-[var(--text-secondary)]">
        What if the client pays late?
      </span>
      <div
        role="radiogroup"
        aria-label="Client payment delay"
        className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
      >
        {DELAY_OPTIONS.map((d) => {
          const active = scenario.delay_days === d
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                resetScenarioState()
                setScenario((prev) => ({ ...prev, delay_days: d }))
              }}
              className={cn(
                'rounded px-3 py-1 text-xs font-medium tabular-nums transition-colors',
                active
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {d === 0 ? 'On time' : `+${d} days`}
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <Link
            to="/new-project"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            New evaluation
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Decision report
          </h1>
          <p className="mt-1 truncate text-sm text-[var(--text-muted)]">
            {tenderQuery.data?.title || 'Can you take this project without running short of cash?'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 px-2 text-xs font-medium text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={caVerified}
              disabled={saveDecisionMutation.isPending}
              onChange={(e) => {
                const next = e.target.checked
                setCaVerified(next)
                saveDecisionMutation.mutate(next, {
                  onSuccess: () =>
                    toast({
                      type: 'success',
                      title: next ? 'Marked as verified by CA' : 'CA verification removed',
                    }),
                })
              }}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Verified by CA
          </label>

          {savedDecisionId ? (
            <Link to={`/decisions?id=${encodeURIComponent(savedDecisionId)}`}>
              <Button variant="outline" size="sm">
                <Check className="h-4 w-4 text-[var(--status-proceed)]" />
                Saved
              </Button>
            </Link>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                saveDecisionMutation.mutate(caVerified, {
                  onSuccess: () => toast({ type: 'success', title: 'Decision saved' }),
                })
              }
              disabled={saveDecisionMutation.isPending}
            >
              {saveDecisionMutation.isPending ? 'Saving…' : 'Save decision'}
            </Button>
          )}

          <Button size="sm" onClick={handleExportPdf} disabled={saveDecisionMutation.isPending}>
            <FileDown className="h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Missing data warning */}
      {result.data_readiness && result.data_readiness.warnings.length > 0 && (
        <div
          data-testid="data-readiness-banner"
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-4 py-3 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-reassess)]" />
            <div>
              <p className="font-medium text-[var(--text-primary)]">
                Some financial inputs are missing or out of date
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--text-secondary)]">
                {result.data_readiness.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
          <Link to="/projects?tab=bank">
            <Button variant="outline" size="sm">
              Update data
            </Button>
          </Link>
        </div>
      )}

      {/* 1. Verdict */}
      <Card className="overflow-hidden" data-testid="verdict-card">
        <div className="h-1 w-full" style={{ backgroundColor: color }} />
        <div className="flex flex-col gap-6 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 max-w-2xl">
            <p
              className="text-xs font-semibold uppercase tracking-[0.08em]"
              style={{ color }}
              data-testid="verdict-outcome"
            >
              {result.outcome}
              {appliedLever && (
                <span className="ml-2 font-medium normal-case tracking-normal text-[var(--text-muted)]">
                  · with fix applied
                </span>
              )}
            </p>
            <h2 className="mt-1.5 text-[22px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
              {verdict.title}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {failedRules.length > 0
                ? explainRule(failedRules[0], result)
                : 'All four bank and cash checks pass, including a 60-day late-payment test.'}
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-4 border-t sm:gap-6 border-[var(--border-subtle)] pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <Metric
              label={`Lowest cash (W${result.before_after.lowest_cash_week})`}
              value={formatINRCompact(lowest)}
              tone={lowest < 0 ? 'warn' : undefined}
            />
            <Metric
              label="CC/OD available"
              value={
                result.cc_od_limit_provided === false
                  ? 'Not given'
                  : formatINRCompact(result.cc_od_headroom)
              }
            />
            <Metric
              label="BG headroom"
              value={
                result.bg_limit_provided === false
                  ? 'Not given'
                  : formatINRCompact(result.bg_headroom)
              }
              tone={result.bg_headroom < 0 ? 'danger' : undefined}
            />
          </div>
        </div>
      </Card>

      {/* Active fix banner */}
      {appliedLever && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-2.5 text-sm">
          <span className="text-[var(--text-primary)]">
            Showing the graph with: <strong>{leverAction(appliedLever.lever)}</strong>
          </span>
          <Button variant="ghost" size="sm" onClick={resetScenarioState}>
            <RotateCcw className="h-3.5 w-3.5" />
            Back to original LOA
          </Button>
        </div>
      )}

      {/* 2. The graph */}
      <CashFlowChart
        data={result.weekly_series}
        ccOdHeadroom={result.cc_od_headroom}
        toolbar={delayToolbar}
      />

      {/* 3. Solution + simple justification */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-3" data-testid="recommended-fix">
          {result.outcome === 'PROCEED' && !appliedLever ? (
            <>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Recommendation: go ahead
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Your cash never drops past the safety line, and the bank guarantee fits within
                your limit. Keep collections on schedule to preserve this headroom.
              </p>
              {maxSafe !== undefined && (
                <div className="mt-5 rounded-lg bg-[var(--bg-subtle)] px-4 py-3">
                  <p className="text-xs text-[var(--text-muted)]">
                    Largest contract you could safely take on today
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatINRCompact(maxSafe)}
                  </p>
                </div>
              )}
            </>
          ) : recommended ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                Recommended fix
              </p>
              <h3 className="mt-1.5 text-lg font-semibold leading-snug text-[var(--text-primary)]">
                {leverAction(recommended)}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{leverCurrent(recommended)}</p>

              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex gap-3">
                  <dt className="w-24 shrink-0 text-[var(--text-muted)]">Problem</dt>
                  <dd className="text-[var(--text-primary)]">
                    {failedRules.length > 0 && !appliedLever
                      ? explainRule(failedRules[0], result)
                      : closeGap?.blocking_rule
                        ? `${closeGap.blocking_rule} fails on the original LOA.`
                        : 'The original LOA does not pass every check.'}
                  </dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-24 shrink-0 text-[var(--text-muted)]">Why it works</dt>
                  <dd className="text-[var(--text-primary)]">
                    With this change the same 13-week model returns{' '}
                    <strong className="text-[var(--status-proceed)]">PROCEED</strong>: all four checks pass.
                  </dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-24 shrink-0 text-[var(--text-muted)]">Late payment</dt>
                  <dd className="text-[var(--text-primary)]">
                    {lateRiskSentence(recommended.risks_that_remain)}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {appliedLever?.lever.id === recommended.id ? (
                  <Button variant="outline" onClick={resetScenarioState}>
                    <RotateCcw className="h-4 w-4" />
                    Undo
                  </Button>
                ) : (
                  <Button
                    onClick={() => applyLeverMutation.mutate(recommended)}
                    disabled={applyLeverMutation.isPending}
                  >
                    {applyLeverMutation.isPending ? 'Applying…' : 'Apply and show on graph'}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
                {maxSafe !== undefined && (
                  <span className="text-xs text-[var(--text-muted)]">
                    Or bid at most <strong className="text-[var(--text-primary)]">{formatINRCompact(maxSafe)}</strong>
                    {typeof contractValue === 'number' && ` (this LOA: ${formatINRCompact(contractValue)})`}
                  </span>
                )}
              </div>

              {otherFixes.length > 0 && (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
                  <p className="text-xs font-medium text-[var(--text-muted)]">Other ways to get to PROCEED</p>
                  <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
                    {otherFixes.map((lever) => {
                      const active = appliedLever?.lever.id === lever.id
                      return (
                        <li key={lever.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="text-sm text-[var(--text-primary)]">{leverAction(lever)}</span>
                          <button
                            type="button"
                            disabled={applyLeverMutation.isPending}
                            onClick={() =>
                              active ? resetScenarioState() : applyLeverMutation.mutate(lever)
                            }
                            className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline disabled:opacity-50"
                          >
                            {active ? 'Undo' : 'Try it'}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {result.outcome === 'INCOMPLETE' ? 'What to do next' : 'No single change fixes this'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {result.outcome === 'INCOMPLETE'
                  ? 'Add your CC/OD and bank guarantee limits so the engine can test this project against them.'
                  : 'Better advance or payment terms alone do not bring this project within your bank limits.'}
              </p>
              {result.outcome === 'INCOMPLETE' ? (
                <Link to="/projects?tab=bank" className="mt-5 inline-block">
                  <Button>Add bank limits</Button>
                </Link>
              ) : (
                maxSafe !== undefined && (
                  <div className="mt-5 rounded-lg bg-[var(--bg-subtle)] px-4 py-3">
                    <p className="text-xs text-[var(--text-muted)]">
                      Largest contract you could safely take on today
                    </p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatINRCompact(maxSafe)}
                    </p>
                  </div>
                )
              )}
            </>
          )}
        </Card>

        <Card className="p-6 lg:col-span-2" data-testid="decision-checks">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">How we decided</h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Four checks against your bank limits. All must pass to proceed.
          </p>
          <ul className="mt-4 space-y-4">
            {result.rules.map((rule) => (
              <li key={rule.rule_id} className="flex gap-3">
                {rule.passed ? (
                  <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--status-proceed)]" />
                ) : (
                  <XCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--status-defer)]" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {RULE_LABEL[rule.rule_id] ?? rule.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {explainRule(rule, result)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Everything else, collapsed */}
      <details className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 text-sm font-medium text-[var(--text-primary)]">
          <span>
            Full analysis
            <span className="ml-2 font-normal text-[var(--text-muted)]">
              before/after, cost overrun, assumptions, week-by-week numbers
            </span>
          </span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-6 border-t border-[var(--border-subtle)] p-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <BeforeAfterCard metrics={result.before_after} />
            <Card className="p-5">
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">Cost overrun</h4>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Test what happens if site costs run over budget.
              </p>
              <SliderControl
                className="mt-4"
                label="Cost overrun"
                value={scenario.cost_overrun_pct}
                min={0}
                max={10}
                step={1}
                unit="%"
                onChange={(cost_overrun_pct) => {
                  resetScenarioState()
                  setScenario((prev) => ({ ...prev, cost_overrun_pct }))
                }}
              />
            </Card>
          </div>
          {result.inputs_used && <InputsUsedPanel inputsUsed={result.inputs_used} />}
          <AssumptionsPanel
            assumptions={assumptions}
            onChange={setAssumptions}
            onReset={() => {
              setAssumptions(DEFAULT_ASSUMPTIONS)
              setAppliedAssumptions(DEFAULT_ASSUMPTIONS)
              resetScenarioState()
            }}
            onApply={() => {
              resetScenarioState()
              setAppliedAssumptions(assumptions)
            }}
            loading={simQuery.isFetching}
            bgMarginSource={result.bg_margin_source}
            effectiveBgMarginPct={result.effective_bg_margin_pct}
          />
          <WeeklyBreakdownTable weeks={result.weekly_series} />
        </div>
      </details>

      <p className="text-center text-xs text-[var(--text-muted)]">
        {result.disclaimer || MANDATORY_DISCLAIMER}
      </p>
    </div>
  )
}
