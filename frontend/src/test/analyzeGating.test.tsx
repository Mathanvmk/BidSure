import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast'
import { VerificationWorkspace } from '@/pages/NewProjectPage'
import { TenderDocument } from '@/types/bidsure'
import { apiClient } from '@/api/client'

function buildSampleTender(): TenderDocument {
  return {
    id: 'tender-test-1',
    filename: 'LOA_New_Project_20Cr.pdf',
    title: 'Test ₹20 Cr LOA',
    client_name: 'PWD',
    uploaded_at: '2026-12-11T10:00:00Z',
    pdf_url: '/api/tender/tender-test-1/pdf',
    page_count: 1,
    extraction_source: 'gemini',
    extraction_warning: '',
    is_scanned: false,
    manual_entry_required: false,
    pages: [
      {
        page: 1,
        text: 'Accepted Contract Value: Rs. 20,00,00,000. Duration: 24 months. PBG: 10%. Retention: 5%. Payment within 60 days.',
      },
    ],
    fields: [
      {
        field_name: 'contract_value',
        label: 'Contract Value (INR)',
        value: 200000000,
        unit: 'INR',
        clause_label: 'Contract Value',
        source_quote: 'Rs. 20,00,00,000',
        page: 1,
        status: 'auto_verified',
        verified: true,
        kind: 'fact',
        match_score: 99,
        required: true,
      },
      {
        field_name: 'duration_months',
        label: 'Duration (Months)',
        value: 24,
        unit: 'months',
        clause_label: 'Completion Period',
        source_quote: '24 months',
        page: 1,
        status: 'auto_verified',
        verified: true,
        kind: 'fact',
        match_score: 98,
        required: true,
      },
      {
        field_name: 'pbg_pct',
        label: 'Performance Bank Guarantee (%)',
        value: 10,
        unit: '%',
        clause_label: 'PBG',
        source_quote: 'PBG: 10%',
        page: 1,
        status: 'auto_verified',
        verified: true,
        kind: 'fact',
        match_score: 96,
        required: true,
      },
      {
        field_name: 'retention_pct',
        label: 'Retention Money (%)',
        value: 5,
        unit: '%',
        clause_label: 'Retention',
        source_quote: 'Retention: 5%',
        page: 1,
        status: 'auto_verified',
        verified: true,
        kind: 'fact',
        match_score: 95,
        required: true,
      },
      {
        field_name: 'payment_terms_days',
        label: 'Payment Terms (Days)',
        value: 60,
        unit: 'days',
        clause_label: 'Payment Terms',
        source_quote: '60 days',
        page: 1,
        status: 'needs_review',
        verified: false,
        kind: 'fact',
        match_score: 85,
        required: true,
      },
      {
        field_name: 'mobilisation_advance_pct',
        label: 'Mobilisation Advance (%)',
        value: null,
        unit: '%',
        clause_label: 'Mobilisation Advance',
        source_quote: '',
        page: 1,
        status: 'needs_review',
        verified: false,
        kind: 'estimate',
        match_score: 0,
        required: false,
      },
    ],
  }
}

function renderWorkspace(tender: TenderDocument, onAnalyzed = vi.fn()) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <VerificationWorkspace
          initialTender={tender}
          onUploadDifferent={vi.fn()}
          onAnalyzed={onAnalyzed}
        />
      </ToastProvider>
    </QueryClientProvider>
  )
}

describe('NewProjectPage Analyze button gating and verification UX', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('disables Analyze with 4/5 key fields verified, enables at 5/5, and disables again after editing a key field', async () => {
    const tender = buildSampleTender()
    const onAnalyzed = vi.fn()
    const updateSpy = vi
      .spyOn(apiClient, 'updateTenderFields')
      .mockResolvedValue(tender)

    renderWorkspace(tender, onAnalyzed)

    const analyzeBtn = screen.getByRole('button', { name: /analyze/i })
    expect(analyzeBtn).toBeDisabled()
    expect(screen.getByTestId('key-progress-chip')).toHaveTextContent(
      '4 of 5 key fields verified'
    )
    expect(screen.getByTestId('analyze-gating-checklist')).toHaveTextContent(
      'Payment Terms (Days): not verified'
    )

    // Empty optional field renders "" instead of 0
    const mobInput = screen.getByLabelText('Mobilisation Advance (%)') as HTMLInputElement
    expect(mobInput.value).toBe('')

    // "Verify all auto-matched fields" does NOT tick needs_review payment_terms_days
    const verifyAutoBtn = screen.getByRole('button', {
      name: /verify all auto-matched fields/i,
    })
    fireEvent.click(verifyAutoBtn)
    expect(analyzeBtn).toBeDisabled()

    // Tick the 5th key field
    const paymentCheckbox = screen.getByLabelText('Verify Payment Terms (Days)')
    fireEvent.click(paymentCheckbox)

    expect(screen.getByTestId('key-progress-chip')).toHaveTextContent(
      '5 of 5 key fields verified'
    )
    expect(analyzeBtn).toBeEnabled()

    // Editing any key field clears its verification and re-disables Analyze
    const contractInput = screen.getByLabelText('Contract Value (INR)')
    fireEvent.change(contractInput, { target: { value: '210000000' } })

    expect(analyzeBtn).toBeDisabled()
    expect(screen.getByTestId('key-progress-chip')).toHaveTextContent(
      '4 of 5 key fields verified'
    )
    expect(screen.getByTestId('field-row-contract_value')).toHaveTextContent(
      'Edited, needs verify'
    )
    expect(screen.getByTestId('field-row-contract_value')).toHaveTextContent('Estimate')

    // Re-tick contract_value and click Analyze
    const contractCheckbox = screen.getByLabelText('Verify Contract Value (INR)')
    fireEvent.click(contractCheckbox)
    expect(analyzeBtn).toBeEnabled()

    fireEvent.click(analyzeBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1)
      expect(onAnalyzed).toHaveBeenCalledWith('tender-test-1')
    })

    // Unverified optional mobilisation_advance_pct is sent as null, and edited status is mapped to valid server status
    const sentFields = updateSpy.mock.calls[0][1]
    const sentMob = sentFields.find((f) => f.field_name === 'mobilisation_advance_pct')
    expect(sentMob?.value).toBeNull()
    expect(sentMob?.status).toBe('needs_review')
    const sentContract = sentFields.find((f) => f.field_name === 'contract_value')
    expect(sentContract?.status).toBe('auto_verified')
    expect(sentContract?.verified).toBe(true)
  })

  it('displays extraction warning banner when extraction_warning is present', () => {
    const scannedTender: TenderDocument = {
      ...buildSampleTender(),
      extraction_warning: 'Scanned PDF with no extractable text — please enter values manually.',
      is_scanned: true,
      manual_entry_required: true,
    }
    renderWorkspace(scannedTender)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Scanned PDF Detected — Manual Entry Required'
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Scanned PDF with no extractable text — please enter values manually.'
    )
  })
})
