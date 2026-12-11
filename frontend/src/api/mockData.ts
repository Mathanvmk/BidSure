import {
  AlertItem,
  Assumptions,
  BankFacility,
  BankGuarantee,
  CsvMappingResponse,
  DashboardSummary,
  DecisionOutcome,
  DecisionRecord,
  FixItResponse,
  Project,
  RABill,
  ReverseSimulationResult,
  ScenarioParams,
  SimulationResult,
  TenderDocument,
} from '@/types/bidsure'

export const MANDATORY_DISCLAIMER =
  'Decision support only. Not a credit score, lender approval or guaranteed bid recommendation.'

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  client_payment_lag_days: 15,
  overdue_collection_days: 21,
  retention_release_months: 12,
  monthly_cost_pct: 5.0,
  bg_margin_pct: 20.0,
  bg_commission_pct: 1.5,
  min_cash_buffer_pct: 5.0,
  kinds: {
    client_payment_lag_days: 'estimate',
    overdue_collection_days: 'estimate',
    retention_release_months: 'fact',
    monthly_cost_pct: 'estimate',
    bg_margin_pct: 'estimate',
    bg_commission_pct: 'fact',
    min_cash_buffer_pct: 'estimate',
  },
}

export const mockProjects: Project[] = [
  {
    id: 'proj-1',
    name: 'NH-48 Highway Widening (Pkg III)',
    client_name: 'National Highways Authority of India (NHAI)',
    contract_value: 35000000,
    total_cost: 30200000,
    monthly_burn: 0,
    retention_pct: 5.0,
    retention_held: 1800000,
    vendor_dues: 1000000,
    start_date: '2026-06-14',
    end_date: '2027-06-09',
    status: 'Ongoing',
  },
  {
    id: 'proj-2',
    name: 'Jaipur Municipal Ring Road',
    client_name: 'Jaipur Development Authority (JDA)',
    contract_value: 25000000,
    total_cost: 21500000,
    monthly_burn: 0,
    retention_pct: 5.0,
    retention_held: 1200000,
    vendor_dues: 600000,
    start_date: '2026-07-24',
    end_date: '2027-05-20',
    status: 'Ongoing',
  },
  {
    id: 'proj-3',
    name: 'Bhiwadi Industrial Logistics Park',
    client_name: 'RIICO Rajasthan',
    contract_value: 20000000,
    total_cost: 17400000,
    monthly_burn: 0,
    retention_pct: 5.0,
    retention_held: 1000000,
    vendor_dues: 400000,
    start_date: '2026-09-12',
    end_date: '2027-07-09',
    status: 'Ongoing',
  },
  {
    id: 'proj-4',
    name: 'Alwar District Hospital Annex',
    client_name: 'Rajasthan PWD',
    contract_value: 95000000,
    total_cost: 82200000,
    monthly_burn: 0,
    retention_pct: 5.0,
    retention_held: 3800000,
    vendor_dues: 0,
    start_date: '2024-10-22',
    end_date: '2025-10-27',
    status: 'Completed',
  },
  {
    id: 'proj-5',
    name: 'Kota Smart City Drainage Phase I',
    client_name: 'Kota Smart City Ltd',
    contract_value: 72000000,
    total_cost: 63400000,
    monthly_burn: 0,
    retention_pct: 5.0,
    retention_held: 0,
    vendor_dues: 0,
    start_date: '2024-06-04',
    end_date: '2025-05-30',
    status: 'Completed',
  },
]

export const mockRABills: RABill[] = [
  {
    id: 'ra-1',
    project_id: 'proj-1',
    project_name: 'NH-48 Highway Widening (Pkg III)',
    bill_number: 'RA-11',
    amount: 6000000,
    retention_pct: 5.0,
    raised_date: '2026-12-01',
    due_date: '2026-12-16',
    paid_date: null,
    status: 'Pending',
  },
  {
    id: 'ra-2',
    project_id: 'proj-2',
    project_name: 'Jaipur Municipal Ring Road',
    bill_number: 'RA-08',
    amount: 4500000,
    retention_pct: 5.0,
    raised_date: '2026-12-06',
    due_date: '2026-12-21',
    paid_date: null,
    status: 'Pending',
  },
  {
    id: 'ra-3',
    project_id: 'proj-3',
    project_name: 'Bhiwadi Industrial Logistics Park',
    bill_number: 'RA-04',
    amount: 3500000,
    retention_pct: 5.0,
    raised_date: '2026-12-10',
    due_date: '2026-12-25',
    paid_date: null,
    status: 'Pending',
  },
  {
    id: 'ra-4',
    project_id: 'proj-2',
    project_name: 'Jaipur Municipal Ring Road',
    bill_number: 'RA-05',
    amount: 4200000,
    retention_pct: 5.0,
    raised_date: '2026-10-04',
    due_date: '2026-11-03',
    paid_date: null,
    status: 'Overdue',
  },
]

export const mockBankFacilities: BankFacility[] = [
  {
    id: 'fac-1',
    bank_name: 'State Bank of India (SBI)',
    facility_type: 'CC/OD',
    limit_amount: 35000000,
    used_amount: 30500000,
    cash_in_hand: 16500000,
    interest_rate_pct: 10.25,
  },
  {
    id: 'fac-2',
    bank_name: 'HDFC Bank',
    facility_type: 'CC/OD',
    limit_amount: 20000000,
    used_amount: 6500000,
    cash_in_hand: 5000000,
    interest_rate_pct: 10.75,
  },
  {
    id: 'fac-3',
    bank_name: 'State Bank of India (SBI)',
    facility_type: 'BG',
    limit_amount: 50000000,
    used_amount: 26000000,
    cash_in_hand: 0,
    interest_rate_pct: 1.5,
  },
]

export const mockBankGuarantees: BankGuarantee[] = [
  {
    id: 'bg-1',
    project_id: 'proj-1',
    project_name: 'NH-48 Highway Widening (Pkg III)',
    bg_number: 'BG-SBI-2024-118',
    bank_name: 'State Bank of India (SBI)',
    amount: 11000000,
    margin_pct: 20.0,
    margin_amount: 2200000,
    issue_date: '2025-12-29',
    expiry_date: '2026-12-29',
    status: 'Active',
  },
  {
    id: 'bg-2',
    project_id: 'proj-2',
    project_name: 'Jaipur Municipal Ring Road',
    bg_number: 'BG-SBI-2024-245',
    bank_name: 'State Bank of India (SBI)',
    amount: 8500000,
    margin_pct: 20.0,
    margin_amount: 1700000,
    issue_date: '2026-05-05',
    expiry_date: '2027-05-05',
    status: 'Active',
  },
  {
    id: 'bg-3',
    project_id: 'proj-3',
    project_name: 'Bhiwadi Industrial Logistics Park',
    bg_number: 'BG-SBI-2025-032',
    bank_name: 'State Bank of India (SBI)',
    amount: 6500000,
    margin_pct: 20.0,
    margin_amount: 1300000,
    issue_date: '2026-09-02',
    expiry_date: '2027-09-02',
    status: 'Active',
  },
]

export function buildDashboardSummary(projects: Project[]): DashboardSummary {
  return {
    contractor_name: 'My Company',
    cash_in_hand: 21500000,
    cc_od_limit: 55000000,
    cc_od_used: 37000000,
    cc_od_headroom: 18000000,
    bg_limit: 50000000,
    bg_used: 26000000,
    bg_headroom: 24000000,
    pending_receivables: 17290000,
    retention_held: 7800000,
    bg_margin_blocked: 5200000,
    locked_cash_total: 13000000,
    projects_count: projects.length,
    projects: projects.map((p) => {
      const profit = p.contract_value - p.total_cost
      const profit_pct =
        p.contract_value > 0
          ? Number(((profit / p.contract_value) * 100).toFixed(1))
          : 0
      return {
        id: p.id,
        name: p.name,
        client_name: p.client_name,
        status: p.status,
        contract_value: p.contract_value,
        total_cost: p.total_cost,
        profit,
        profit_pct,
      }
    }),
    alert_count: 3,
  }
}

export const mockDashboardSummary: DashboardSummary = buildDashboardSummary(mockProjects)

export const mockTender: TenderDocument = {
  id: 'tender-1',
  filename: 'sharma_constructions_loa_20cr.pdf',
  title: 'NH-21 Four-Laning Corridor (Package IV) - ₹20 Cr LOA',
  client_name: 'Rajasthan State Road Development & Construction Corporation Ltd.',
  uploaded_at: '2026-12-11T09:15:00Z',
  pdf_url: '/api/tender/tender-1/pdf',
  page_count: 3,
  extraction_source: 'cached_fallback',
  extraction_warning: '',
  is_scanned: false,
  manual_entry_required: false,
  pages: [
    {
      page: 1,
      text: `LETTER OF ACCEPTANCE (LOA)\nTo: M/s Sharma Constructions, Jaipur\nSubject: NH-21 Four-Laning Corridor (Package IV)\n\nAccepted Contract Value: The total accepted contract price is Rs. 20,00,00,000 (Rupees Twenty Crore Only).\nCompletion Period: 18 months from the date of commencement.\nStipulated Start Date: 2027-01-01.\nEarnest Money Deposit (EMD): INR 25,00,000.`,
    },
    {
      page: 2,
      text: `SPECIAL CONDITIONS OF CONTRACT\n\nPerformance Security (PBG): 10% of the Accepted Contract Value.\nRetention Money: 5% deducted from each Running Account Bill.\nPayment Terms: Verified RA bills settled within 60 days from certification.`,
    },
    {
      page: 3,
      text: `ADVANCE & DEFECT LIABILITY\n\nMobilisation Advance: 0% applicable under this LOA.\nDefect Liability Period: 12 months from completion.`,
    },
  ],
  fields: [
    {
      field_name: 'contract_value',
      label: 'Contract Value (INR)',
      value: 200000000,
      display_value: '₹20,00,00,000 (₹20.00 Cr)',
      unit: 'INR',
      clause_label: 'Accepted Contract Value',
      source_quote:
        'Accepted Contract Value: The total accepted contract price is Rs. 20,00,00,000',
      page: 1,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 98.4,
      required: true,
    },
    {
      field_name: 'duration_months',
      label: 'Duration (Months)',
      value: 18,
      display_value: '18 months',
      unit: 'months',
      clause_label: 'Completion Period',
      source_quote: '18 months',
      page: 1,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 96.2,
      required: true,
    },
    {
      field_name: 'start_date',
      label: 'Start Date',
      value: '2027-01-01',
      display_value: '2027-01-01',
      unit: 'date',
      clause_label: 'Stipulated Start Date',
      source_quote: 'Stipulated Start Date: 2027-01-01.',
      page: 1,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 97.0,
      required: false,
    },
    {
      field_name: 'emd_amount',
      label: 'EMD Amount (INR)',
      value: 2500000,
      display_value: '₹25,00,000',
      unit: 'INR',
      clause_label: 'Earnest Money Deposit',
      source_quote: 'Earnest Money Deposit (EMD): INR 25,00,000.',
      page: 1,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 95.5,
      required: false,
    },
    {
      field_name: 'pbg_pct',
      label: 'Performance Bank Guarantee (%)',
      value: 10,
      display_value: '10%',
      unit: '%',
      clause_label: 'Performance Security (PBG)',
      source_quote: 'Performance Security (PBG): 10% of the Accepted Contract Value.',
      page: 2,
      status: 'needs_review',
      verified: false,
      kind: 'fact',
      match_score: 84.0,
      required: true,
      alternative_value: 5,
      alternative_display: '5%',
    },
    {
      field_name: 'retention_pct',
      label: 'Retention Money (%)',
      value: 5,
      display_value: '5%',
      unit: '%',
      clause_label: 'Retention Money',
      source_quote: 'Retention Money: 5% deducted from each Running Account Bill.',
      page: 2,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 94.8,
      required: true,
    },
    {
      field_name: 'payment_terms_days',
      label: 'Payment Terms (Days)',
      value: 60,
      display_value: '60 days',
      unit: 'days',
      clause_label: 'Payment Terms',
      source_quote: 'Verified RA bills settled within 60 days from certification.',
      page: 2,
      status: 'needs_review',
      verified: false,
      kind: 'fact',
      match_score: 86.5,
      required: true,
    },
    {
      field_name: 'mobilisation_advance_pct',
      label: 'Mobilisation Advance (%)',
      value: null,
      display_value: '',
      unit: '%',
      clause_label: 'Mobilisation Advance',
      source_quote: '',
      page: 3,
      status: 'needs_review',
      verified: false,
      kind: 'estimate',
      match_score: 0.0,
      required: false,
    },
    {
      field_name: 'defect_liability_months',
      label: 'Defect Liability Period (Months)',
      value: 12,
      display_value: '12 months',
      unit: 'months',
      clause_label: 'Defect Liability Period',
      source_quote: 'Defect Liability Period: 12 months from completion.',
      page: 3,
      status: 'auto_verified',
      verified: true,
      kind: 'fact',
      match_score: 96.0,
      required: false,
    },
  ],
}

export function buildMockSimulation(
  scenario: ScenarioParams = { delay_days: 0, cost_overrun_pct: 0 },
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
  overrides: { pbg_pct?: number; payment_terms_days?: number; mobilisation_advance_pct?: number } = {}
): SimulationResult {
  const pbgPct = overrides.pbg_pct ?? 10
  const paymentTerms = overrides.payment_terms_days ?? 60
  const mobAdvPct = overrides.mobilisation_advance_pct ?? 0

  const contractValue = 200000000
  const newPbgAmount = (contractValue * pbgPct) / 100
  const bgLimit = 50000000
  const bgUsedBefore = 26000000
  const bgHeadroom = bgLimit - bgUsedBefore - newPbgAmount
  const ccOdLimit = 55000000
  const ccOdUsedBefore = 37000000
  const ccOdHeadroom = ccOdLimit - ccOdUsedBefore // ₹1.80 Cr

  const delayImpact = scenario.delay_days * 140000
  const overrunImpact = (scenario.cost_overrun_pct / 100) * 30000000
  const mobAdvBoost = (mobAdvPct / 100) * contractValue * 0.6
  const termsBoost = paymentTerms <= 30 ? 9000000 : 0
  const pbgMarginRelief =
    ((10 - pbgPct) / 100) * contractValue * (assumptions.bg_margin_pct / 100)

  const isFixed = pbgPct <= 5 || paymentTerms <= 30 || mobAdvPct >= 10
  const peakGapBase = Math.max(
    0,
    16000000 + delayImpact + overrunImpact - mobAdvBoost - termsBoost - pbgMarginRelief
  )

  let outcome: DecisionOutcome = 'REASSESS'
  if (bgHeadroom < 0) {
    outcome = 'RENEGOTIATE'
  } else if (peakGapBase > ccOdHeadroom) {
    outcome = 'DEFER'
  } else if (!isFixed || scenario.delay_days >= 30 || scenario.cost_overrun_pct >= 6) {
    outcome = 'REASSESS'
  } else {
    outcome = 'PROCEED'
  }

  let prevClosing = 11000000
  const weeks = Array.from({ length: 13 }, (_, idx) => {
    const w = idx + 1
    const baseline = 11000000 - Math.sin((w / 13) * Math.PI) * 4500000 + (w > 8 ? 5000000 : 0)
    const dipFactor = Math.sin((Math.min(w, 10) / 10) * Math.PI)
    const closing = Math.round(
      11000000 -
        dipFactor * (peakGapBase + 11000000) +
        (w >= 10 ? 11000000 : 0) +
        (mobAdvPct > 0 && w >= 2 ? mobAdvBoost * 0.45 : 0)
    )
    const opening = prevClosing
    prevClosing = closing

    const raByProj: Record<string, number> =
      w === 2
        ? { 'NH-48 Highway Widening (Pkg III)': 5700000 }
        : w === 3
          ? { 'Jaipur Municipal Ring Road': 4275000, 'Bhiwadi Industrial Logistics Park': 3325000 }
          : {}
    const raTotal = Object.values(raByProj).reduce((a, b) => a + b, 0)
    const costsByProj: Record<string, number> = {
      'NH-48 Highway Widening (Pkg III)': 1350000,
      'Jaipur Municipal Ring Road': 950000,
      'Bhiwadi Industrial Logistics Park': 750000,
    }
    const costsTotal = Object.values(costsByProj).reduce((a, b) => a + b, 0)
    const vendorDues = w === 1 ? 2000000 : 0
    const retReleased = 0
    const netDelta = closing - opening
    const baseNet = raTotal + retReleased - costsTotal - vendorDues
    const newDiff = netDelta - baseNet
    const newIn = newDiff > 0 ? newDiff : 0
    const newOut = newDiff < 0 ? -newDiff : 0

    return {
      week: w,
      label: `W${w}`,
      baseline_cash: Math.round(baseline),
      with_project_cash: closing,
      cc_od_limit_line: -ccOdHeadroom,
      opening_cash: opening,
      ra_receipts_total: raTotal,
      ra_receipts_by_project: raByProj,
      retention_released: retReleased,
      project_costs_total: costsTotal,
      project_costs_by_project: costsByProj,
      vendor_dues: vendorDues,
      new_project_inflows: newIn,
      new_project_outflows: newOut,
      closing_cash: closing,
    }
  })

  const lowestAfter = Math.min(...weeks.map((w) => w.with_project_cash))
  const lowestBefore = Math.min(...weeks.map((w) => w.baseline_cash))
  const lowestWeek = weeks.find((w) => w.with_project_cash === lowestAfter)?.week ?? 8
  const remainingBuffer = ccOdHeadroom - peakGapBase
  const stressGap = isFixed ? 11500000 : 19200000 + delayImpact

  return {
    outcome,
    rules: [
      {
        rule_id: 'bg_headroom',
        name: 'Bank Guarantee Headroom Check',
        passed: bgHeadroom >= 0,
        actual_value: bgHeadroom,
        threshold_value: 0,
        unit: 'INR',
        detail: `BG Limit ₹5.00 Cr − Active BGs ₹2.60 Cr − New PBG (${pbgPct}%) = remaining BG headroom.`,
      },
      {
        rule_id: 'cc_od_headroom',
        name: '13-Week Peak Funding Gap vs CC/OD Headroom',
        passed: peakGapBase <= ccOdHeadroom,
        actual_value: peakGapBase,
        threshold_value: ccOdHeadroom,
        unit: 'INR',
        detail: `Peak cumulative deficit at Week ${lowestWeek} compared against unused ₹1.80 Cr CC/OD limit.`,
      },
      {
        rule_id: 'cc_od_buffer',
        name: '20% Minimum CC/OD Buffer Cushion',
        passed: remainingBuffer >= 0.2 * ccOdHeadroom,
        actual_value: remainingBuffer,
        threshold_value: 0.2 * ccOdHeadroom,
        unit: 'INR',
        detail: 'Ensures at least 20% unused CC/OD headroom remains after absorbing peak deficit.',
      },
      {
        rule_id: 'stress_60d',
        name: '60-Day Client Payment Delay Stress Test',
        passed: isFixed && scenario.delay_days < 30 && scenario.cost_overrun_pct < 6,
        actual_value: stressGap,
        threshold_value: ccOdHeadroom,
        unit: 'INR',
        detail: 'Simulates 60-day payment slippage on client RA bills alongside ongoing burn.',
      },
    ],
    weekly_series: weeks,
    before_after: {
      lowest_cash_point: lowestAfter,
      baseline_lowest_cash_point: lowestBefore,
      lowest_cash_week: lowestWeek,
      bg_used_before: bgUsedBefore,
      bg_used_after: bgUsedBefore + newPbgAmount,
      cc_od_used_before: ccOdUsedBefore,
      cc_od_used_after: Math.min(ccOdLimit, ccOdUsedBefore + Math.round(peakGapBase)),
      peak_funding_gap_before: 0,
      peak_funding_gap: Math.round(peakGapBase),
    },
    reasons: [
      {
        title: '60-day payment terms create an early ₹1.60 Cr working-capital trough',
        summary:
          'With 0% mobilisation advance and 60-day RA settlement, Sharma Constructions funds ~8 weeks of site burn upfront.',
        inputs: {
          'Payment Terms': `${paymentTerms} days`,
          'Mobilisation Advance':
            mobAdvPct > 0 ? `${mobAdvPct}%` : 'Not provided (0% assumed)',
          'Monthly Cost %': `${assumptions.monthly_cost_pct}%`,
        },
        source_refs: ['LOA p.2: "settled within 60 days"', 'Estimate: monthly_cost_pct'],
      },
      {
        title: '10% PBG ties up ₹2.00 Cr of ₹2.40 Cr BG limit and ₹40 L margin',
        summary:
          'Leaves narrow BG headroom and blocks 20% FD margin upfront in Week 1.',
        inputs: {
          'New PBG': `₹${(newPbgAmount / 1e7).toFixed(2)} Cr`,
          'BG Margin Blocked': `₹${((newPbgAmount * (assumptions.bg_margin_pct / 100)) / 1e5).toFixed(1)} L`,
          'BG Headroom Left': `₹${(bgHeadroom / 1e5).toFixed(1)} L`,
        },
        source_refs: ['LOA p.2: "Performance Security (PBG): 10%"', 'Fact: SBI BG facility'],
      },
      {
        title: '60-day client delay stress test breaches comfortable CC/OD cushion',
        summary:
          'Remaining CC/OD buffer drops below the 20% safety threshold if receivables slip.',
        inputs: {
          'CC/OD Headroom': '₹1.80 Cr',
          'Overdue RA-05': '₹42.0 L',
        },
        source_refs: ['Fact: RA Bills Register'],
      },
    ],
    disclaimer: MANDATORY_DISCLAIMER,
    bg_headroom: bgHeadroom,
    cc_od_headroom: ccOdHeadroom,
    remaining_cc_od_buffer: remainingBuffer,
    stress_peak_funding_gap: stressGap,
    stress_passed: isFixed && scenario.delay_days < 30 && scenario.cost_overrun_pct < 6,
    inputs_used: {
      ongoing_projects_count: 3,
      total_projects_count: 5,
      ongoing_project_names: [
        'NH-48 Highway Widening (Pkg III)',
        'Jaipur Municipal Ring Road',
        'Bhiwadi Industrial Logistics Park',
      ],
      ra_bills_included_count: 3,
      total_ra_bills_count: 4,
      ra_bills_included_total: 13300000,
      included_ra_bill_numbers: ['RA-11', 'RA-08', 'RA-04'],
      bgs_included_count: 3,
      total_bgs_count: 3,
      bgs_included_total: 26000000,
      included_bg_numbers: ['BG-SBI-2024-118', 'BG-SBI-2024-245', 'BG-SBI-2025-032'],
      opening_cash: 11000000,
      cc_od_limit: ccOdLimit,
      cc_od_used: ccOdUsedBefore,
      cc_od_headroom: ccOdHeadroom,
      bg_limit: bgLimit,
      bg_used: bgUsedBefore,
    },
  }
}

export const mockReverseResult: ReverseSimulationResult = {
  max_safe_contract_value: 142500000,
  limiting_rule: '60-Day Client Payment Delay Stress Test',
  message:
    'At current 10% PBG and 60-day payment terms, contracts up to ₹14.25 Cr clear PROCEED.',
}

export function buildMockFixIts(
  scenario: ScenarioParams,
  assumptions: Assumptions
): FixItResponse {
  const base = buildMockSimulation(scenario, assumptions)
  const pbgFix = buildMockSimulation(scenario, assumptions, { pbg_pct: 5 })
  const termsFix = buildMockSimulation(scenario, assumptions, { payment_terms_days: 30 })
  const mobFix = buildMockSimulation(scenario, assumptions, { mobilisation_advance_pct: 10 })

  return {
    baseline_outcome: base.outcome,
    suggestions: [
      {
        label: 'Try 5% PBG instead of 10%',
        changes: { pbg_pct: 5 },
        new_outcome: pbgFix.outcome,
        flipped: pbgFix.outcome !== base.outcome,
        result: pbgFix,
      },
      {
        label: 'Try 30-day payment terms',
        changes: { payment_terms_days: 30 },
        new_outcome: termsFix.outcome,
        flipped: termsFix.outcome !== base.outcome,
        result: termsFix,
      },
      {
        label: 'Try 10% mobilisation advance',
        changes: { mobilisation_advance_pct: 10 },
        new_outcome: mobFix.outcome,
        flipped: mobFix.outcome !== base.outcome,
        result: mobFix,
      },
    ],
  }
}

export const mockAlerts: AlertItem[] = [
  {
    id: 'alert-ra-4',
    category: 'unpaid_ra_bill',
    severity: 'critical',
    title: 'RA Bill Unpaid 60+ Days',
    description: 'Jaipur Municipal Ring Road (RA-05) has been unpaid for 68 days.',
    entity_type: 'ra_bills',
    entity_id: 'ra-4',
    metric_value: 68,
    threshold_value: 60,
    due_or_expiry_date: '2026-11-03',
  },
  {
    id: 'alert-bg-1',
    category: 'bg_expiry',
    severity: 'warning',
    title: 'Bank Guarantee Expiring < 30 Days',
    description: 'BG-SBI-2024-118 expires in 18 days — renew or discharge to release margin.',
    entity_type: 'bank_guarantees',
    entity_id: 'bg-1',
    metric_value: 18,
    threshold_value: 30,
    due_or_expiry_date: '2026-12-29',
  },
  {
    id: 'alert-ret-1',
    category: 'retention_overdue',
    severity: 'warning',
    title: 'Completed Project Retention Pending Release',
    description: 'Alwar District Hospital Annex holds ₹38.00 L retention past completion.',
    entity_type: 'project',
    entity_id: 'proj-4',
    metric_value: 3800000,
  },
]

export const mockCsvMapping: CsvMappingResponse = {
  entity_type: 'projects',
  filename: 'projects_import.csv',
  row_count: 3,
  imported_count: 0,
  requires_confirmation: true,
  available_target_fields: [
    'name',
    'client_name',
    'contract_value',
    'total_cost',
    'retention_held',
    'start_date',
    'status',
  ],
  mappings: [
    {
      source_column: 'Project Title',
      target_field: 'name',
      confidence: 94.5,
      needs_confirmation: false,
      sample_values: ['NH-48 Highway Widening', 'Jaipur Municipal Ring Road'],
    },
    {
      source_column: 'Authority',
      target_field: 'client_name',
      confidence: 68.0,
      needs_confirmation: true,
      sample_values: ['NHAI', 'JDA'],
    },
    {
      source_column: 'Contract Value INR',
      target_field: 'contract_value',
      confidence: 96.2,
      needs_confirmation: false,
      sample_values: ['35000000', '25000000'],
    },
  ],
  preview_rows: [],
}

export const mockDecisionRecord: DecisionRecord = {
  id: 'dec-1',
  tender_id: 'tender-1',
  tender_title: mockTender.title,
  outcome: 'REASSESS',
  ca_verified: false,
  notes: '',
  saved_at: '2026-12-11T09:30:00Z',
  simulation_result: buildMockSimulation(),
  assumptions: DEFAULT_ASSUMPTIONS,
  scenario: { delay_days: 0, cost_overrun_pct: 0 },
}
