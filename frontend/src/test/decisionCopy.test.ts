import { describe, expect, it } from 'vitest'
import { niceTicks } from '@/components/CashFlowChart'
import { lateRiskSentence, leverAction, rankLevers } from '@/lib/decisionCopy'
import type { CloseGapLever } from '@/types/bidsure'

const lever = (id: string, over: Partial<CloseGapLever> = {}): CloseGapLever => ({
  id,
  lever: id,
  current_value: 0,
  current_display: '5%',
  required_value: 1,
  required_display: '5.5%',
  resulting_outcome: 'PROCEED',
  sufficient: true,
  status_label: '',
  risks_that_remain: '',
  apply_changes: {},
  ...over,
})

describe('decision copy', () => {
  it('recommends contract-term fixes before asking the bank, and drops insufficient ones', () => {
    const ranked = rankLevers([
      lever('additional_cc_od_limit'),
      lever('additional_bg_limit', { sufficient: false, resulting_outcome: 'REASSESS' }),
      lever('combined_advance_and_terms'),
      lever('payment_terms_days'),
      lever('mobilisation_advance_pct'),
    ])
    expect(ranked.map((l) => l.id)).toEqual([
      'mobilisation_advance_pct',
      'payment_terms_days',
      'additional_cc_od_limit',
      'combined_advance_and_terms',
    ])
  })

  it('phrases levers as plain actions', () => {
    expect(leverAction(lever('mobilisation_advance_pct'))).toBe(
      'Ask the client for a 5.5% mobilisation advance'
    )
    expect(
      leverAction(
        lever('combined_advance_and_terms', {
          apply_changes: { mobilisation_advance_pct: 10, payment_terms_days: 30 },
        })
      )
    ).toBe('Ask for a 10% advance and 30-day payment terms')
  })

  it('turns the engine stress string into a sentence', () => {
    expect(lateRiskSentence('60-day delay stress: PASS (peak gap ₹1.86 Cr vs ₹1.97 Cr limit)')).toBe(
      'Still safe if the client pays 60 days late (peak gap ₹1.86 Cr vs ₹1.97 Cr limit).'
    )
    expect(lateRiskSentence('60-day delay stress: FAIL (peak gap ₹2.2 Cr vs ₹1.97 Cr limit)')).toMatch(
      /^Not safe/
    )
  })

  it('builds round chart ticks that cover the data', () => {
    const ticks = niceTicks(-21_000_000, 24_000_000)
    expect(ticks[0]).toBeLessThanOrEqual(-21_000_000)
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(24_000_000)
    expect(ticks.every((t) => t % 10_000_000 === 0)).toBe(true)
  })
})
