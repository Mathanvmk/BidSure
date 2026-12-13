import {
  AlertItem,
  Assumptions,
  AuthResponse,
  BankFacility,
  BankFacilityInput,
  BankGuarantee,
  BankGuaranteeInput,
  CompanySettings,
  CsvMappingResponse,
  DashboardSummary,
  DecisionRecord,
  FixItResponse,
  OnboardingState,
  Project,
  ProjectInput,
  RABill,
  RABillInput,
  ReverseSimulationResult,
  ScenarioParams,
  SimulationResult,
  TenderDocument,
  TenderField,
} from '@/types/bidsure'
import {
  buildDashboardSummary,
  buildMockFixIts,
  buildMockSimulation,
  DEFAULT_ASSUMPTIONS,
  mockAlerts,
  mockBankFacilities,
  mockBankGuarantees,
  mockCsvMapping,
  mockDecisionRecord,
  mockProjects,
  mockRABills,
  mockReverseResult,
  mockTender,
} from './mockData'

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'
export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api'

// Mutable in-memory mock store used only when VITE_USE_MOCK=true
let memProjects = [...mockProjects]
let memBills = [...mockRABills]
let memFacilities = [...mockBankFacilities]
let memBgs = [...mockBankGuarantees]
let memTender: TenderDocument = structuredClone(mockTender)
let memDecision: DecisionRecord = { ...mockDecisionRecord }
let memSampleLoaded = true

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.status = status
    this.detail = detail
  }
}

const TOKEN_STORAGE_KEY = 'bidsure:session_token'

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string | null, rememberMe = true): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    sessionStorage.removeItem(TOKEN_STORAGE_KEY)
    if (token) {
      if (rememberMe) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token)
      } else {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
      }
    }
  } catch {
    // ignore storage errors
  }
}

let onUnauthorizedCallback: (() => void) | null = null
export function setOnUnauthorized(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  const isFormData = init?.body instanceof FormData
  const token = getAuthToken()
  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {}
  const headers: HeadersInit = isFormData
    ? { ...authHeaders, ...(init?.headers ?? {}) }
    : {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(init?.headers ?? {}),
      }

  const res = await fetch(url, {
    ...init,
    headers,
  })

  if (!res.ok) {
    let detail = `Request failed with status ${res.status}`
    try {
      const errBody = (await res.json()) as { detail?: string; message?: string }
      detail = errBody.detail ?? errBody.message ?? detail
    } catch {
      const text = await res.text().catch(() => '')
      if (text) detail = text
    }
    if (
      res.status === 401 &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/signup')
    ) {
      setAuthToken(null)
      onUnauthorizedCallback?.()
    }
    throw new ApiError(res.status, detail)
  }

  if (res.status === 204) {
    return undefined as T
  }

  return (await res.json()) as T
}

export function getTenderPdfUrl(tenderId: string): string {
  if (USE_MOCK) return ''
  const token = getAuthToken()
  const qs = token ? `?token=${encodeURIComponent(token)}` : ''
  return `${API_BASE_URL}/tender/${encodeURIComponent(tenderId)}/pdf${qs}`
}

export function getReportPdfUrl(tenderId: string): string {
  if (USE_MOCK) return ''
  const token = getAuthToken()
  const qs = token ? `?token=${encodeURIComponent(token)}` : ''
  return `${API_BASE_URL}/report/${encodeURIComponent(tenderId)}/pdf${qs}`
}

export const apiClient = {
  async health(): Promise<{ status: string }> {
    if (USE_MOCK) return { status: 'ok' }
    return request('/health')
  },

  async signup(payload: {
    full_name: string
    company_name: string
    email: string
    password: string
  }): Promise<AuthResponse> {
    return request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async login(payload: {
    email: string
    password: string
    remember_me?: boolean
  }): Promise<AuthResponse> {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async logout(): Promise<{ logged_out: boolean }> {
    return request('/auth/logout', { method: 'POST' })
  },

  async me(): Promise<AuthResponse> {
    return request('/auth/me')
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  async getOnboarding(): Promise<OnboardingState> {
    return request('/onboarding')
  },

  async updateOnboarding(payload: {
    company_name?: string
    contractor_type?: string
    gstin?: string
    city?: string
    business_details?: Record<string, unknown>
    onboarding_step?: number
    onboarding_completed?: boolean
  }): Promise<OnboardingState> {
    return request('/onboarding', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async getSettings(): Promise<CompanySettings> {
    if (USE_MOCK) {
      return { company_name: localStorage.getItem('bidsure:companyName') || 'My Company' }
    }
    return request('/settings')
  },

  async updateSettings(
    companyNameOrPayload:
      | string
      | {
          company_name: string
          contractor_type?: string
          gstin?: string
          city?: string
        }
  ): Promise<CompanySettings> {
    const payload =
      typeof companyNameOrPayload === 'string'
        ? { company_name: companyNameOrPayload }
        : companyNameOrPayload
    if (USE_MOCK) {
      localStorage.setItem('bidsure:companyName', payload.company_name)
      return payload
    }
    return request('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async resetAllData(): Promise<{ reset: boolean; company_name: string }> {
    if (USE_MOCK) {
      memProjects = []
      memBills = []
      memFacilities = []
      memBgs = []
      memSampleLoaded = false
      return { reset: true, company_name: 'My Company' }
    }
    return request('/data/reset', { method: 'POST' })
  },

  async getDashboard(): Promise<DashboardSummary> {
    if (USE_MOCK) {
      if (!memSampleLoaded && memProjects.length === 0) {
        return {
          contractor_name: localStorage.getItem('bidsure:companyName') || 'My Company',
          cash_in_hand: 0,
          cc_od_limit: 0,
          cc_od_used: 0,
          cc_od_headroom: 0,
          bg_limit: 0,
          bg_used: 0,
          bg_headroom: 0,
          pending_receivables: 0,
          retention_held: 0,
          bg_margin_blocked: 0,
          locked_cash_total: 0,
          projects_count: 0,
          projects: [],
          alert_count: 0,
        }
      }
      return buildDashboardSummary(memProjects)
    }
    return request('/dashboard')
  },

  // Projects CRUD
  async listProjects(): Promise<Project[]> {
    if (USE_MOCK) return memProjects
    return request('/projects')
  },

  async createProject(payload: ProjectInput): Promise<Project> {
    if (USE_MOCK) {
      const created: Project = {
        ...payload,
        id: `proj-${Date.now()}`,
      }
      memProjects = [created, ...memProjects]
      memSampleLoaded = true
      return created
    }
    return request('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async updateProject(id: string, payload: Partial<ProjectInput>): Promise<Project> {
    if (USE_MOCK) {
      memProjects = memProjects.map((p) => (p.id === id ? { ...p, ...payload } : p))
      return memProjects.find((p) => p.id === id)!
    }
    return request(`/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async deleteProject(id: string): Promise<void> {
    if (USE_MOCK) {
      memProjects = memProjects.filter((p) => p.id !== id)
      return
    }
    return request(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // RA Bills CRUD
  async listRABills(): Promise<RABill[]> {
    if (USE_MOCK) return memBills
    return request('/ra-bills')
  },

  async createRABill(payload: RABillInput): Promise<RABill> {
    if (USE_MOCK) {
      const proj = memProjects.find((p) => p.id === payload.project_id)
      const created: RABill = {
        ...payload,
        id: `ra-${Date.now()}`,
        project_name: payload.project_name || proj?.name || payload.project_id,
      }
      memBills = [created, ...memBills]
      return created
    }
    return request('/ra-bills', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async updateRABill(id: string, payload: Partial<RABillInput>): Promise<RABill> {
    if (USE_MOCK) {
      memBills = memBills.map((b) => (b.id === id ? { ...b, ...payload } : b))
      return memBills.find((b) => b.id === id)!
    }
    return request(`/ra-bills/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async deleteRABill(id: string): Promise<void> {
    if (USE_MOCK) {
      memBills = memBills.filter((b) => b.id !== id)
      return
    }
    return request(`/ra-bills/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Bank Facilities CRUD
  async listBankFacilities(): Promise<BankFacility[]> {
    if (USE_MOCK) return memFacilities
    return request('/bank-facilities')
  },

  async createBankFacility(payload: BankFacilityInput): Promise<BankFacility> {
    if (USE_MOCK) {
      const created: BankFacility = {
        ...payload,
        id: `fac-${Date.now()}`,
      }
      memFacilities = [created, ...memFacilities]
      return created
    }
    return request('/bank-facilities', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async updateBankFacility(
    id: string,
    payload: Partial<BankFacilityInput>
  ): Promise<BankFacility> {
    if (USE_MOCK) {
      memFacilities = memFacilities.map((f) => (f.id === id ? { ...f, ...payload } : f))
      return memFacilities.find((f) => f.id === id)!
    }
    return request(`/bank-facilities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async deleteBankFacility(id: string): Promise<void> {
    if (USE_MOCK) {
      memFacilities = memFacilities.filter((f) => f.id !== id)
      return
    }
    return request(`/bank-facilities/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Bank Guarantees CRUD
  async listBankGuarantees(): Promise<BankGuarantee[]> {
    if (USE_MOCK) return memBgs
    return request('/bank-guarantees')
  },

  async createBankGuarantee(payload: BankGuaranteeInput): Promise<BankGuarantee> {
    if (USE_MOCK) {
      const proj = memProjects.find((p) => p.id === payload.project_id)
      const created: BankGuarantee = {
        ...payload,
        id: `bg-${Date.now()}`,
        project_name: payload.project_name || proj?.name || '',
      }
      memBgs = [created, ...memBgs]
      return created
    }
    return request('/bank-guarantees', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async updateBankGuarantee(
    id: string,
    payload: Partial<BankGuaranteeInput>
  ): Promise<BankGuarantee> {
    if (USE_MOCK) {
      memBgs = memBgs.map((g) => (g.id === id ? { ...g, ...payload } : g))
      return memBgs.find((g) => g.id === id)!
    }
    return request(`/bank-guarantees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  async deleteBankGuarantee(id: string): Promise<void> {
    if (USE_MOCK) {
      memBgs = memBgs.filter((g) => g.id !== id)
      return
    }
    return request(`/bank-guarantees/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // CSV / Excel / Table PDF import
  async previewCsvImport(file: File, entityType?: string): Promise<CsvMappingResponse> {
    if (USE_MOCK) {
      return {
        ...mockCsvMapping,
        filename: file.name,
        entity_type: (entityType || 'projects') as CsvMappingResponse['entity_type'],
      }
    }
    const form = new FormData()
    form.append('file', file)
    if (entityType) {
      form.append('entity_type', entityType)
    }
    return request('/import/csv?auto_import=false', {
      method: 'POST',
      body: form,
    })
  },

  async confirmCsvImport(payload: {
    filename: string
    entity_type: string
    column_map: Record<string, string>
  }): Promise<{ imported_count: number; message?: string }> {
    if (USE_MOCK) {
      return { imported_count: 3, message: 'Imported 3 rows' }
    }
    const cleanMapping: Record<string, string | null> = {}
    for (const [k, v] of Object.entries(payload.column_map)) {
      cleanMapping[k] = v ? v : null
    }
    return request('/import/confirm', {
      method: 'POST',
      body: JSON.stringify({
        entity_type: payload.entity_type,
        filename: payload.filename,
        column_mapping: cleanMapping,
      }),
    })
  },

  // Tender PDF upload & verification
  async uploadTenderPdf(file: File): Promise<TenderDocument> {
    if (USE_MOCK) {
      memTender = {
        ...structuredClone(mockTender),
        filename: file.name,
        uploaded_at: new Date().toISOString(),
      }
      return memTender
    }
    const form = new FormData()
    form.append('file', file)
    return request('/tender/upload', {
      method: 'POST',
      body: form,
    })
  },

  async getTender(tenderId: string): Promise<TenderDocument> {
    if (USE_MOCK) return memTender
    return request(`/tender/${encodeURIComponent(tenderId)}`)
  },

  async getLatestTender(): Promise<TenderDocument> {
    if (USE_MOCK) return memTender
    return request('/tender/latest')
  },

  async updateTenderFields(
    tenderId: string,
    fields: TenderField[]
  ): Promise<TenderDocument> {
    if (USE_MOCK) {
      memTender = { ...memTender, fields }
      return memTender
    }
    return request(`/tender/${encodeURIComponent(tenderId)}/fields`, {
      method: 'PUT',
      body: JSON.stringify({ fields }),
    })
  },

  // Simulation engine
  async simulate(payload: {
    tender_id?: string | null
    tender_fields?: TenderField[] | null
    scenario?: ScenarioParams
    assumptions?: Assumptions
    additional_cc_od_limit?: number
    additional_bg_limit?: number
  }): Promise<SimulationResult> {
    if (USE_MOCK) {
      return buildMockSimulation(
        payload.scenario ?? { delay_days: 0, cost_overrun_pct: 0 },
        payload.assumptions ?? DEFAULT_ASSUMPTIONS
      )
    }
    return request('/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async simulateCloseGap(payload: {
    tender_id?: string | null
    tender_fields?: TenderField[] | null
    scenario?: ScenarioParams
    assumptions?: Assumptions
    additional_cc_od_limit?: number
    additional_bg_limit?: number
  }): Promise<import('@/types/bidsure').CloseGapResult> {
    if (USE_MOCK) {
      return { needed: false, baseline_outcome: 'PROCEED', levers: [] }
    }
    return request('/simulate/close-gap', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async simulateReverse(payload: {
    tender_id?: string | null
    tender_fields?: TenderField[] | null
    scenario?: ScenarioParams
    assumptions?: Assumptions
  }): Promise<ReverseSimulationResult> {
    if (USE_MOCK) {
      return mockReverseResult
    }
    return request('/simulate/reverse', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async simulateFixIt(payload: {
    tender_id?: string | null
    tender_fields?: TenderField[] | null
    scenario?: ScenarioParams
    assumptions?: Assumptions
    changes?: Record<string, unknown>
  }): Promise<FixItResponse> {
    if (USE_MOCK) {
      return buildMockFixIts(
        payload.scenario ?? { delay_days: 0, cost_overrun_pct: 0 },
        payload.assumptions ?? DEFAULT_ASSUMPTIONS
      )
    }
    return request('/simulate/fix', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  // Decisions & snapshots
  async listDecisions(params?: { outcome?: string; q?: string }): Promise<DecisionRecord[]> {
    if (USE_MOCK) return [memDecision]
    const qs = new URLSearchParams()
    if (params?.outcome) qs.set('outcome', params.outcome)
    if (params?.q) qs.set('q', params.q)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request(`/decisions${suffix}`)
  },

  async getDecisionById(decisionId: string): Promise<DecisionRecord> {
    if (USE_MOCK) return memDecision
    return request(`/decisions/${encodeURIComponent(decisionId)}`)
  },

  async updateDecision(
    decisionId: string,
    payload: { notes?: string; ca_verified?: boolean }
  ): Promise<DecisionRecord> {
    return request(`/decisions/${encodeURIComponent(decisionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  async deleteDecision(decisionId: string): Promise<{ deleted: boolean; id: string }> {
    return request(`/decisions/${encodeURIComponent(decisionId)}`, {
      method: 'DELETE',
    })
  },

  async getDecision(tenderId: string): Promise<DecisionRecord> {
    if (USE_MOCK) return memDecision
    return request(`/decision/${encodeURIComponent(tenderId)}`)
  },

  async saveDecision(
    tenderId: string,
    payload: {
      tender_id: string
      simulation_result: SimulationResult
      assumptions: Assumptions
      scenario: ScenarioParams
      ca_verified: boolean
      notes?: string
    }
  ): Promise<DecisionRecord> {
    if (USE_MOCK) {
      memDecision = {
        ...memDecision,
        tender_id: tenderId,
        outcome: payload.simulation_result.outcome,
        simulation_result: payload.simulation_result,
        assumptions: payload.assumptions,
        scenario: payload.scenario,
        ca_verified: payload.ca_verified,
        notes: payload.notes ?? '',
        saved_at: new Date().toISOString(),
      }
      return memDecision
    }
    return request(`/decision/${encodeURIComponent(tenderId)}/save`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  // Alerts
  async getAlerts(includeDismissed = false): Promise<AlertItem[]> {
    if (USE_MOCK) return mockAlerts
    return request(`/alerts${includeDismissed ? '?include_dismissed=true' : ''}`)
  },

  async dismissAlert(alertKey: string): Promise<{ dismissed: boolean; alert_key: string }> {
    return request(`/alerts/${encodeURIComponent(alertKey)}/dismiss`, {
      method: 'POST',
    })
  },

  async dismissAllAlerts(): Promise<{ dismissed_count: number }> {
    return request('/alerts/dismiss-all', { method: 'POST' })
  },

  async restoreAlert(alertKey: string): Promise<{ restored: boolean; alert_key: string }> {
    return request(`/alerts/${encodeURIComponent(alertKey)}/restore`, {
      method: 'POST',
    })
  },
}
