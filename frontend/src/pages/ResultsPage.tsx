import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Check,
  ChevronDown,
  FileDown,
  Gauge,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { apiClient, ApiError, getReportPdfUrl, USE_MOCK } from '@/api/client'
import { DEFAULT_ASSUMPTIONS, MANDATORY_DISCLAIMER } from '@/api/mockData'
import { AssumptionsPanel } from '@/components/AssumptionsPanel'
import { BeforeAfterCard } from '@/components/BeforeAfterCard'
import { CashFlowChart } from '@/components/CashFlowChart'
import { CloseGapCard } from '@/components/CloseGapCard'
import { CurrencyText } from '@/components/CurrencyText'
import { DecisionBanner } from '@/components/DecisionBanner'
import { EmptyState } from '@/components/EmptyState'
import { FixItButton } from '@/components/FixItButton'
import { InputsUsedPanel } from '@/components/InputsUsedPanel'
import { Loader } from '@/components/Loader'
import { ReasonCard } from '@/components/ReasonCard'
import { RuleChecklist } from '@/components/RuleChecklist'
import { SliderControl } from '@/components/SliderControl'
import { useToast } from '@/components/Toast'
import { WeeklyBreakdownTable } from '@/components/WeeklyBreakdownTable'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives'
import {
  Assumptions,
  CloseGapLever,
  FixItSuggestion,
  ScenarioParams,
  SimulationResult,
} from '@/types/bidsure'

export function ResultsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const urlTenderId = searchParams.get('tenderId')
  const storedTenderId = localStorage.getItem('bidsure:lastTenderId')

  const latestTenderQuery = useQuery({
    queryKey: ['latest-tender'],
    queryFn: () => apiClient.getLatestTender(),
    enabled: !urlTenderId && !storedTenderId && !USE_MOCK,
    retry: false,
  })

  const tenderId =
    urlTenderId ??
    storedTenderId ??
    latestTenderQuery.data?.id ??
    (USE_MOCK ? 'tender-1' : null)

  useEffect(() => {
    if (latestTenderQuery.data?.id) {
      localStorage.setItem('bidsure:lastTenderId', latestTenderQuery.data.id)
    }
  }, [latestTenderQuery.data?.id])

  const [scenario, setScenario] = useState<ScenarioParams>({
    delay_days: 0,
    cost_overrun_pct: 0,
  })
  const [debouncedScenario, setDebouncedScenario] = useState<ScenarioParams>({
    delay_days: 0,
    cost_overrun_pct: 0,
  })

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedScenario(scenario)
    }, 140)
    return () => window.clearTimeout(timer)
  }, [scenario])

  const [assumptions, setAssumptions] = useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [appliedAssumptions, setAppliedAssumptions] =
    useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [activeFixIt, setActiveFixIt] = useState<FixItSuggestion | null>(null)
  const [appliedLever, setAppliedLever] = useState<{
    lever: CloseGapLever
    result: SimulationResult
  } | null>(null)
  const [caVerified, setCaVerified] = useState(false)
  const [savedDecisionId, setSavedDecisionId] = useState<string | null>(null)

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
    queryKey: ['simulate', tenderId, debouncedScenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulate({
        tender_id: tenderId,
        scenario: debouncedScenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    placeholderData: keepPreviousData,
    retry: 1,
  })

  const reverseQuery = useQuery({
    queryKey: ['simulate-reverse', tenderId, debouncedScenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulateReverse({
        tender_id: tenderId,
        scenario: debouncedScenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    placeholderData: keepPreviousData,
    retry: 1,
  })

  const fixItQuery = useQuery({
    queryKey: ['simulate-fix', tenderId, debouncedScenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulateFixIt({
        tender_id: tenderId,
        scenario: debouncedScenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    placeholderData: keepPreviousData,
    retry: 1,
  })

  const displayedResult: SimulationResult | undefined =
    appliedLever?.result ?? activeFixIt?.result ?? simQuery.data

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
        const tender = await apiClient.getTender(tenderId)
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
      setActiveFixIt(null)
      setAppliedLever({ lever, result })
      setSavedDecisionId(null)
      toast({
        type: result.outcome === 'PROCEED' ? 'success' : 'info',
        title: `Applied: ${lever.lever}`,
        description: `Outcome updated to ${result.outcome}`,
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Failed to apply lever',
        description: err.message,
      })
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
        notes: activeFixIt ? `Applied fix-it: ${activeFixIt.label}` : '',
      })
    },
    onSuccess: async (saved) => {
      setCaVerified(saved.ca_verified)
      setSavedDecisionId(saved.id)
      await queryClient.invalidateQueries({ queryKey: ['decisions'] })
      toast({
        type: 'success',
        title: saved.ca_verified
          ? 'Decision saved & CA verified'
          : 'Decision snapshot saved',
      })
    },
    onError: (err: Error) => {
      toast({
        type: 'error',
        title: 'Save failed',
        description: err.message,
      })
    },
  })

  useEffect(() => {
    if (
      simQuery.isError &&
      simQuery.error instanceof ApiError &&
      simQuery.error.status === 404 &&
      !urlTenderId
    ) {
      localStorage.removeItem('bidsure:lastTenderId')
    }
  }, [simQuery.isError, simQuery.error, urlTenderId])

  if (latestTenderQuery.isLoading && !tenderId) {
    return (
      <Loader
        label="Loading your latest evaluation..."
        sublabel="Fetching verified tender details"
      />
    )
  }

  if (!tenderId) {
    return (
      <EmptyState
        title="No project evaluation selected"
        description="Upload a Tender or LOA PDF on New Evaluation and verify key fields to view the finalized decision report."
        action={<Button onClick={() => navigate('/new-project')}>Evaluate New Project</Button>}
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
    const isNotFound = simQuery.error instanceof ApiError && simQuery.error.status === 404
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[var(--status-defer)]" />}
        title={
          isNetworkErr
            ? 'Cannot reach the server'
            : isNotFound
              ? 'No finalized report found'
              : 'No tender ready for simulation'
        }
        description={
          isNotFound
            ? 'Evaluate a Tender / LOA PDF on New Evaluation or open one from Decisions.'
            : simQuery.error instanceof Error
              ? simQuery.error.message
              : 'Upload and verify a tender LOA first.'
        }
        action={
          <Button onClick={() => (isNetworkErr ? simQuery.refetch() : navigate('/new-project'))}>
            {isNetworkErr ? 'Retry' : 'Evaluate New Project'}
          </Button>
        }
      />
    )
  }

  if (!displayedResult) return null

  const handleExportPdf = () => {
    if (USE_MOCK) {
      toast({
        type: 'info',
        title: 'PDF export requires live backend',
      })
      return
    }
    const url = getReportPdfUrl(tenderId)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Decision Report
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            See how your cash position changes over the next 13 weeks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={caVerified}
              onChange={(e) => {
                const next = e.target.checked
                setCaVerified(next)
                saveDecisionMutation.mutate(next)
              }}
              className="h-3.5 w-3.5 accent-[var(--status-proceed)]"
            />
            <ShieldCheck className="h-4 w-4 text-[var(--status-proceed)]" />
            <span>CA Verified</span>
          </label>

          {savedDecisionId ? (
            <Link to={`/decisions?id=${encodeURIComponent(savedDecisionId)}`}>
              <Button variant="secondary" size="sm">
                <Check className="h-4 w-4 text-[var(--status-proceed)]" />
                Saved · View
              </Button>
            </Link>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => saveDecisionMutation.mutate(caVerified)}
              disabled={saveDecisionMutation.isPending}
            >
              <BookmarkCheck className="h-4 w-4 text-[var(--accent)]" />
              {saveDecisionMutation.isPending ? 'Saving...' : 'Save Decision'}
            </Button>
          )}

          <Button onClick={handleExportPdf}>
            <FileDown className="h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Data Completeness Banner */}
      {displayedResult.data_readiness &&
        displayedResult.data_readiness.warnings.length > 0 && (
          <div
            data-testid="data-readiness-banner"
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--status-reassess-border)] bg-[var(--status-reassess-bg)] px-4 py-3 text-xs text-[var(--text-primary)]"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-reassess)]" />
              <div className="space-y-1">
                <p className="font-heading text-sm font-semibold text-[var(--status-reassess)]">
                  Missing or Older Financial Inputs
                </p>
                <ul className="list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
                  {displayedResult.data_readiness.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
            <Link to="/projects?tab=bank">
              <Button variant="outline" size="sm">
                Update Financial Data
              </Button>
            </Link>
          </div>
        )}

      {/* Active What-if banner */}
      {(activeFixIt || appliedLever) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-primary)]">
            <span className="font-semibold text-[var(--status-proceed)]">Scenario active:</span>
            <span>
              {appliedLever
                ? `${appliedLever.lever.lever} (${appliedLever.lever.required_display})`
                : activeFixIt?.label}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setActiveFixIt(null)
              setAppliedLever(null)
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to original LOA
          </Button>
        </div>
      )}

      {/* Primary Decision Banner */}
      <DecisionBanner
        outcome={displayedResult.outcome}
        headline={displayedResult.headline}
        subheadline={displayedResult.subheadline}
        peakGap={displayedResult.before_after.peak_funding_gap}
        bgHeadroom={displayedResult.bg_headroom}
        bgLimitProvided={displayedResult.bg_limit_provided ?? true}
        ccOdHeadroom={displayedResult.cc_od_headroom}
      />

      {/* How to close the gap panel */}
      {(simQuery.data?.close_gap ?? displayedResult.close_gap) && (
        <CloseGapCard
          closeGap={(simQuery.data?.close_gap ?? displayedResult.close_gap)!}
          activeLeverId={appliedLever?.lever.id}
          applying={applyLeverMutation.isPending}
          onApplyLever={(lever) => applyLeverMutation.mutate(lever)}
        />
      )}

      {/* Reasons */}
      <div className="grid gap-4 lg:grid-cols-3">
        {displayedResult.reasons.slice(0, 3).map((reason, idx) => (
          <ReasonCard key={`${reason.title}-${idx}`} reason={reason} index={idx} />
        ))}
      </div>

      {/* Chart + Sliders / Reverse / Fix-It */}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <CashFlowChart
            data={displayedResult.weekly_series}
            ccOdHeadroom={displayedResult.cc_od_headroom}
          />
          <RuleChecklist rules={displayedResult.rules} />
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Stress Testing</CardTitle>
                <p className="text-xs text-[var(--text-muted)]">
                  Adjust payment delays and site cost overruns.
                </p>
              </div>
              {simQuery.isFetching && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--accent)]">
                  Updating...
                </span>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              <SliderControl
                label="Payment Delay"
                value={scenario.delay_days}
                min={0}
                max={90}
                step={5}
                unit=" days"
                helperText="Client delay beyond normal cycle"
                onChange={(delay_days) => {
                  setActiveFixIt(null)
                  setAppliedLever(null)
                  setSavedDecisionId(null)
                  setScenario((prev) => ({ ...prev, delay_days }))
                }}
              />
              <SliderControl
                label="Cost Overrun"
                value={scenario.cost_overrun_pct}
                min={0}
                max={10}
                step={1}
                unit="%"
                helperText="Project cost escalation"
                onChange={(cost_overrun_pct) => {
                  setActiveFixIt(null)
                  setAppliedLever(null)
                  setSavedDecisionId(null)
                  setScenario((prev) => ({ ...prev, cost_overrun_pct }))
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[var(--accent)]">
                <Gauge className="h-4 w-4" />
                Max Safe Contract Value
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reverseQuery.isLoading ? (
                <p className="text-xs text-[var(--text-muted)]">Calculating...</p>
              ) : reverseQuery.data ? (
                <div>
                  <p className="font-heading text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                    <CurrencyText value={reverseQuery.data.max_safe_contract_value} />
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {reverseQuery.data.message}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">Unavailable</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick Contract Scenarios</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {fixItQuery.isLoading ? (
                <p className="text-xs text-[var(--text-muted)]">Testing scenarios...</p>
              ) : (
                (fixItQuery.data?.suggestions ?? []).map((suggestion) => (
                  <FixItButton
                    key={suggestion.label}
                    suggestion={suggestion}
                    active={activeFixIt?.label === suggestion.label}
                    onClick={() =>
                      setActiveFixIt((prev) =>
                        prev?.label === suggestion.label ? null : suggestion
                      )
                    }
                  />
                ))
              )}
            </CardContent>
          </Card>

          <BeforeAfterCard metrics={displayedResult.before_after} />
        </div>
      </div>

      {/* Expandable Evidence & Technical Assumptions */}
      <details className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--text-primary)]">
          <span>Model Assumptions, Portfolio Inputs &amp; 13-Week Breakdown</span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-5 space-y-5">
          {displayedResult.inputs_used && (
            <InputsUsedPanel inputsUsed={displayedResult.inputs_used} />
          )}
          <AssumptionsPanel
            assumptions={assumptions}
            onChange={setAssumptions}
            onReset={() => {
              setAssumptions(DEFAULT_ASSUMPTIONS)
              setAppliedAssumptions(DEFAULT_ASSUMPTIONS)
              setActiveFixIt(null)
              setAppliedLever(null)
            }}
            onApply={() => {
              setActiveFixIt(null)
              setAppliedLever(null)
              setAppliedAssumptions(assumptions)
            }}
            loading={simQuery.isFetching}
            bgMarginSource={displayedResult.bg_margin_source}
            effectiveBgMarginPct={displayedResult.effective_bg_margin_pct}
          />
          <WeeklyBreakdownTable weeks={displayedResult.weekly_series} />
        </div>
      </details>

      {/* Disclaimer */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-center text-xs text-[var(--text-muted)]">
        {displayedResult.disclaimer || MANDATORY_DISCLAIMER}
      </div>
    </div>
  )
}
