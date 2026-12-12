import { formatINRCompact } from '@/lib/format'
import type {
  CloseGapLever,
  DecisionOutcome,
  RuleResult,
  SimulationResult,
} from '@/types/bidsure'

/** One plain-language sentence per outcome — what a contractor needs to hear first. */
export const VERDICT_COPY: Record<DecisionOutcome, { title: string; tone: string }> = {
  PROCEED: { title: 'Safe to take this project', tone: 'proceed' },
  REASSESS: { title: 'Possible, but your bank buffer gets too thin', tone: 'reassess' },
  DEFER: { title: 'Not safe right now — it goes past your bank limits', tone: 'defer' },
  RENEGOTIATE: { title: 'Bank guarantee limit is short — renegotiate the terms', tone: 'renegotiate' },
  INCOMPLETE: { title: 'Add your bank limits to get a decision', tone: 'incomplete' },
}

const fmt = formatINRCompact

/**
 * Explains a single rule in one short sentence, in the words a contractor would use.
 * Returns the passed/failed wording so the same helper serves the checklist and the
 * "problem" line of the recommended fix.
 */
export function explainRule(rule: RuleResult, result: SimulationResult): string {
  const week = result.before_after.lowest_cash_week
  switch (rule.rule_id) {
    case 'bg_capacity':
      if (result.bg_limit_provided === false) return 'BG limit not provided, so guarantee capacity cannot be checked.'
      return rule.passed
        ? `New performance guarantee fits within your BG limit (${fmt(rule.actual_value)} left).`
        : `New performance guarantee exceeds your BG limit by ${fmt(Math.abs(rule.actual_value))}.`
    case 'cc_od_capacity':
      if (result.cc_od_limit_provided === false) return 'CC/OD limit not provided, so cash capacity cannot be checked.'
      return rule.passed
        ? `Lowest point needs ${fmt(rule.actual_value)} of the ${fmt(rule.threshold_value)} CC/OD available.`
        : `Week ${week} needs ${fmt(rule.actual_value)}, but only ${fmt(rule.threshold_value)} of CC/OD is free — short by ${fmt(rule.actual_value - rule.threshold_value)}.`
    case 'cc_od_buffer':
      if (result.cc_od_limit_provided === false) return 'CC/OD limit not provided, so the safety buffer cannot be checked.'
      return rule.passed
        ? `${fmt(rule.actual_value)} of CC/OD stays unused — above the 20% safety buffer (${fmt(rule.threshold_value)}).`
        : `Only ${fmt(Math.max(0, rule.actual_value))} of CC/OD would stay unused — below the 20% safety buffer of ${fmt(rule.threshold_value)}.`
    case 'stress_60d_delay':
      return rule.passed
        ? `Still within limits if the client pays 60 days late (gap ${fmt(rule.actual_value)}).`
        : `If the client pays 60 days late, the gap grows to ${fmt(rule.actual_value)} — above the safe ${fmt(rule.threshold_value)}.`
    default:
      return rule.detail
  }
}

/** Short checklist label for each rule. */
export const RULE_LABEL: Record<string, string> = {
  bg_capacity: 'Bank guarantee limit',
  cc_od_capacity: 'CC/OD capacity',
  cc_od_buffer: '20% safety buffer',
  stress_60d_delay: '60-day late payment',
}

/** Rewrites an engine lever as a single action the contractor can take. */
export function leverAction(lever: CloseGapLever): string {
  const req = lever.required_display
  switch (lever.id) {
    case 'mobilisation_advance_pct':
      return `Ask the client for a ${req} mobilisation advance`
    case 'payment_terms_days':
      return `Negotiate payment within ${req}`
    case 'additional_cc_od_limit':
      return `Get your CC/OD limit raised by ${req.replace(/^\+/, '')}`
    case 'additional_bg_limit':
      return `Get your BG limit raised by ${req.replace(/^\+/, '')}`
    case 'combined_advance_and_terms': {
      const adv = lever.apply_changes?.mobilisation_advance_pct
      const days = lever.apply_changes?.payment_terms_days
      return adv !== undefined && days !== undefined
        ? `Ask for a ${adv}% advance and ${days}-day payment terms`
        : `Ask for ${req}`
    }
    default:
      return `${lever.lever}: ${req}`
  }
}

/** What the lever is today, phrased for the "currently" hint. */
export function leverCurrent(lever: CloseGapLever): string {
  switch (lever.id) {
    case 'mobilisation_advance_pct':
      return `LOA gives ${lever.current_display}`
    case 'payment_terms_days':
      return `LOA says ${lever.current_display}`
    case 'additional_cc_od_limit':
      return `Current CC/OD limit ${lever.current_display}`
    case 'additional_bg_limit':
      return `Current BG limit ${lever.current_display}`
    default:
      return `Currently ${lever.current_display}`
  }
}

/**
 * Preference order for recommending a single fix. Contract-term changes cost nothing
 * to the contractor, so they come before asking the bank for more limits; the combined
 * lever asks the client for two things, so it comes after single-term asks.
 */
const LEVER_PREFERENCE = [
  'mobilisation_advance_pct',
  'payment_terms_days',
  'additional_cc_od_limit',
  'additional_bg_limit',
  'combined_advance_and_terms',
]

export function rankLevers(levers: CloseGapLever[]): CloseGapLever[] {
  const rank = (l: CloseGapLever) => {
    const i = LEVER_PREFERENCE.indexOf(l.id)
    return i === -1 ? LEVER_PREFERENCE.length : i
  }
  return levers
    .filter((l) => l.sufficient && l.resulting_outcome === 'PROCEED')
    .sort((a, b) => rank(a) - rank(b))
}

/** "60-day delay stress: PASS (peak gap ₹1.86 Cr vs ₹1.97 Cr limit)" → plain sentence. */
export function lateRiskSentence(risk: string): string {
  const m = risk.match(/(PASS|FAIL)\s*\((.*)\)/i)
  if (!m) return risk
  return m[1].toUpperCase() === 'PASS'
    ? `Still safe if the client pays 60 days late (${m[2]}).`
    : `Not safe if the client pays 60 days late (${m[2]}).`
}
