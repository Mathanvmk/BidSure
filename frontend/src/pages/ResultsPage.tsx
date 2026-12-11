import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  FileDown,
  BookmarkCheck,
  ShieldCheck,
  Gauge,
  RotateCcw,
  AlertCircle,
} from 'lucide-react'
import { apiClient, getReportPdfUrl, USE_MOCK } from '@/api/client'
import { DEFAULT_ASSUMPTIONS, MANDATORY_DISCLAIMER } from '@/api/mockData'
import {
  Assumptions,
  FixItSuggestion,
  ScenarioParams,
  SimulationResult,
} from '@/types/bidsure'
import { CurrencyText } from '@/components/CurrencyText'
import { DecisionBanner } from '@/components/DecisionBanner'
import { ReasonCard } from '@/components/ReasonCard'
import { RuleChecklist } from '@/components/RuleChecklist'
import { BeforeAfterCard } from '@/components/BeforeAfterCard'
import { CashFlowChart } from '@/components/CashFlowChart'
import { SliderControl } from '@/components/SliderControl'
import { FixItButton } from '@/components/FixItButton'
import { AssumptionsPanel } from '@/components/AssumptionsPanel'
import { Loader } from '@/components/Loader'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/primitives'

export function ResultsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()

  const tenderId =
    searchParams.get('tenderId') ??
    localStorage.getItem('bidsure:lastTenderId') ??
    (USE_MOCK ? 'tender-1' : null)

  const [scenario, setScenario] = useState<ScenarioParams>({
    delay_days: 0,
    cost_overrun_pct: 0,
  })
  const [assumptions, setAssumptions] = useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [appliedAssumptions, setAppliedAssumptions] =
    useState<Assumptions>(DEFAULT_ASSUMPTIONS)
  const [activeFixIt, setActiveFixIt] = useState<FixItSuggestion | null>(null)
  const [caVerified, setCaVerified] = useState(false)

  const decisionQuery = useQuery({
    queryKey: ['decision', tenderId],
    queryFn: () => apiClient.getDecision(tenderId!),
    enabled: Boolean(tenderId),
    retry: false,
  })

  useEffect(() => {
    if (decisionQuery.data) {
      setCaVerified(decisionQuery.data.ca_verified)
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

  const fixItQuery = useQuery({
    queryKey: ['simulate-fix', tenderId, scenario, appliedAssumptions],
    queryFn: () =>
      apiClient.simulateFixIt({
        tender_id: tenderId,
        scenario,
        assumptions: appliedAssumptions,
      }),
    enabled: Boolean(tenderId),
    retry: 1,
  })

  const displayedResult: SimulationResult | undefined =
    activeFixIt?.result ?? simQuery.data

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
    onSuccess: (saved) => {
      setCaVerified(saved.ca_verified)
      toast({
        type: 'success',
        title: saved.ca_verified
          ? 'Decision saved & marked verified by CA'
          : 'Decision saved',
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

  if (!tenderId) {
    return (
      <EmptyState
        title="No tender selected for simulation"
        description="Upload a Tender or LOA PDF on the New Project page and verify its key fields to view the 13-week cash-flow decision report."
        action={
          <Button onClick={() => navigate('/new-project')}>
            Upload &amp; Verify Tender
          </Button>
        }
      />
    )
  }

  if (simQuery.isLoading && !displayedResult) {
    return (
      <Loader
        label="Running 13-week cash-flow & guarantee simulation..."
        sublabel="Testing CC/OD headroom, BG limits, and 60-day payment delay stress"
      />
    )
  }

  if (simQuery.isError && !displayedResult) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-[#F87171]" />}
        title="No tender ready for simulation"
        description={
          simQuery.error instanceof Error
            ? simQuery.error.message
            : 'Upload and verify a tender LOA first to inspect the simulation results.'
        }
        action={
          <Button onClick={() => navigate('/new-project')}>
            Upload &amp; Verify Tender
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
        title: 'PDF export available with live backend',
        description: 'Connect FastAPI server to download the ReportLab Decision PDF.',
      })
      return
    }
    const url = getReportPdfUrl(tenderId)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-6">
      {/* Top Actions Bar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-[#E8ECFF]">
            Bid Decision &amp; Cash-Flow Stress Report
          </h1>
          <p className="mt-1 text-sm text-[#9AA6D1]">
            Deterministic 13-week liquidity simulation with live what-if levers and CA sign-off
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#26305A] bg-[#121A3A] px-3 py-2 text-xs font-medium text-[#E8ECFF] hover:border-[#34D399]/60">
            <input
              type="checkbox"
              checked={caVerified}
              onChange={(e) => {
                const next = e.target.checked
                setCaVerified(next)
                saveDecisionMutation.mutate(next)
              }}
              className="h-3.5 w-3.5 accent-[#34D399]"
            />
            <ShieldCheck className="h-4 w-4 text-[#34D399]" />
            <span>Mark verified by CA</span>
          </label>

          <Button
            variant="secondary"
            onClick={() => saveDecisionMutation.mutate(caVerified)}
            disabled={saveDecisionMutation.isPending}
          >
            <BookmarkCheck className="h-4 w-4 text-[#22D3EE]" />
            {saveDecisionMutation.isPending ? 'Saving...' : 'Save Decision'}
          </Button>

          <Button onClick={handleExportPdf}>
            <FileDown className="h-4 w-4" />
            Export PDF Report
          </Button>
        </div>
      </div>

      {/* Active Fix-it banner */}
      {activeFixIt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#34D399]/45 bg-[#34D399]/10 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[#E8ECFF]">
            <span className="font-semibold text-[#34D399]">What-if applied:</span>
            <span>{activeFixIt.label}</span>
            {activeFixIt.flipped && (
              <span className="rounded bg-[#34D399]/20 px-2 py-0.5 text-xs font-semibold text-[#34D399]">
                Decision flipped to {activeFixIt.new_outcome}
              </span>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setActiveFixIt(null)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Revert to original LOA terms
          </Button>
        </div>
      )}

      {/* Decision Banner */}
      <DecisionBanner
        outcome={displayedResult.outcome}
        peakGap={displayedResult.before_after.peak_funding_gap}
        bgHeadroom={displayedResult.bg_headroom}
        ccOdHeadroom={displayedResult.cc_od_headroom}
      />

      {/* 3-4 ReasonCards with why? popover */}
      <div className="space-y-3">
        <h2 className="font-heading text-base font-semibold text-[#E8ECFF]">
          Key Drivers Behind This Decision
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {displayedResult.reasons.map((reason, idx) => (
            <ReasonCard key={`${reason.title}-${idx}`} reason={reason} index={idx} />
          ))}
        </div>
      </div>

      {/* 13-week Cash Flow Chart + Live Sliders / Max Safe Value / Fix-It Buttons */}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <CashFlowChart
            data={displayedResult.weekly_series}
            ccOdHeadroom={displayedResult.cc_od_headroom}
          />
          <RuleChecklist rules={displayedResult.rules} />
        </div>

        <div className="space-y-5">
          {/* Live What-If Sliders */}
          <Card>
            <CardHeader>
              <CardTitle>Live Stress &amp; What-If Sliders</CardTitle>
              <p className="text-xs text-[#9AA6D1]">
                Drag sliders to stress-test payment delays and site cost overruns in real time
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <SliderControl
                label="Payment Delay"
                value={scenario.delay_days}
                min={0}
                max={90}
                step={5}
                unit=" days"
                helperText="Client RA delay"
                onChange={(delay_days) => {
                  setActiveFixIt(null)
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
                helperText="Material/labour escalation"
                onChange={(cost_overrun_pct) => {
                  setActiveFixIt(null)
                  setScenario((prev) => ({ ...prev, cost_overrun_pct }))
                }}
              />
            </CardContent>
          </Card>

          {/* Max Safe Contract Value (Reverse Mode) */}
          <Card className="border-[#22D3EE]/35">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[#22D3EE]">
                <Gauge className="h-4 w-4" />
                Max Safe Contract Value (Reverse Mode)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reverseQuery.isLoading ? (
                <p className="text-xs text-[#9AA6D1]">Computing safe threshold...</p>
              ) : reverseQuery.data ? (
                <div>
                  <p className="font-heading text-2xl font-bold text-[#E8ECFF] tabular-nums">
                    <CurrencyText value={reverseQuery.data.max_safe_contract_value} />
                  </p>
                  <p className="mt-1 text-xs text-[#9AA6D1]">
                    {reverseQuery.data.message}
                  </p>
                  <p className="mt-2 text-[11px] text-[#22D3EE]">
                    Limiting check: {reverseQuery.data.limiting_rule}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#9AA6D1]">Unavailable</p>
              )}
            </CardContent>
          </Card>

          {/* Fix-It Buttons */}
          <Card>
            <CardHeader>
              <CardTitle>Fix-It Options (Contract Renegotiation)</CardTitle>
              <p className="text-xs text-[#9AA6D1]">
                Simulate contract tweaks to flip REASSESS / DEFER to PROCEED
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {fixItQuery.isLoading ? (
                <p className="text-xs text-[#9AA6D1]">Testing contract levers...</p>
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

          {/* Before / After Card */}
          <BeforeAfterCard metrics={displayedResult.before_after} />
        </div>
      </div>

      {/* Editable Assumptions Panel */}
      <AssumptionsPanel
        assumptions={assumptions}
        onChange={setAssumptions}
        onReset={() => {
          setAssumptions(DEFAULT_ASSUMPTIONS)
          setAppliedAssumptions(DEFAULT_ASSUMPTIONS)
          setActiveFixIt(null)
        }}
        onApply={() => {
          setActiveFixIt(null)
          setAppliedAssumptions(assumptions)
        }}
        loading={simQuery.isFetching}
      />

      {/* Mandatory Disclaimer */}
      <div className="rounded-xl border border-[#26305A] bg-[#0B1026] px-4 py-3 text-center text-xs text-[#9AA6D1]">
        {displayedResult.disclaimer || MANDATORY_DISCLAIMER}
      </div>
    </div>
  )
}
