/**
 * Offline demo backend. Only loaded when the app is built with VITE_DEMO=true.
 *
 * It answers the app's API calls from `demo-data.json`, a file of responses recorded
 * from the real FastAPI backend and deterministic engine (see scripts/record_demo.py).
 * Simulations are looked up by scenario (payment delay, cost overrun) and by the
 * contract change being tested, so every graph and verdict shown is a real engine result.
 */

type Json = any // eslint-disable-line @typescript-eslint/no-explicit-any

interface DemoData {
  tender_id: string
  auth: Json
  tender: Json
  base: { mob: number; pt: number }
  sims: Record<string, Json>
  reverse: Record<string, Json>
  [path: string]: Json
}

const fmt = (n: unknown) => `${Number(n)}`
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

function nearest(options: number[], v: number) {
  return options.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))
}

export async function installDemoServer(apiBase: string, dataUrl: string) {
  const realFetch = window.fetch.bind(window)
  const res = await realFetch(dataUrl)
  const data = (await res.json()) as DemoData

  const tender = clone(data.tender)
  const alerts: Json[] = clone(data['/alerts'])
  const dismissed: Json[] = []
  const decisions: Json[] = []
  let settings = clone(data['/settings'])
  const lists: Record<string, Json[]> = {
    '/projects': clone(data['/projects']),
    '/ra-bills': clone(data['/ra-bills']),
    '/bank-facilities': clone(data['/bank-facilities']),
    '/bank-guarantees': clone(data['/bank-guarantees']),
  }
  const delays = [0, 30, 60, 90]

  const simKey = (body: Json) => {
    const d = nearest(delays, Number(body?.scenario?.delay_days ?? 0))
    const c = Math.min(10, Math.max(0, Math.round(Number(body?.scenario?.cost_overrun_pct ?? 0))))
    let mob = data.base.mob
    let pt = data.base.pt
    for (const f of body?.tender_fields ?? []) {
      if (f.field_name === 'mobilisation_advance_pct') mob = Number(f.value)
      if (f.field_name === 'payment_terms_days') pt = Number(f.value)
    }
    const cc = Math.round(Number(body?.additional_cc_od_limit ?? 0))
    const bg = Math.round(Number(body?.additional_bg_limit ?? 0))
    return {
      full: [d, c, mob, pt, cc, bg].map(fmt).join('|'),
      plain: [d, c, data.base.mob, data.base.pt, 0, 0].map(fmt).join('|'),
      rev: `${d}|${c}`,
    }
  }

  const ok = (body: Json, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  const fail = (status: number, detail: string) => ok({ detail }, status)

  const readBody = async (init?: RequestInit): Promise<Json> => {
    if (!init?.body || init.body instanceof FormData) return null
    try {
      return JSON.parse(String(init.body))
    } catch {
      return null
    }
  }

  async function handle(path: string, query: string, method: string, init?: RequestInit) {
    const body = await readBody(init)
    const id = decodeURIComponent(path.split('/')[2] ?? '')

    // ---- auth & profile
    if (path === '/auth/login' || path === '/auth/signup')
      return ok({ ...data.auth, access_token: 'demo-token', token_type: 'bearer' })
    if (path === '/auth/logout') return ok({ ok: true })
    if (path === '/auth/me') return ok(data['/auth/me'])
    if (path === '/auth/forgot-password')
      return ok({ message: 'In this demo no email is sent.' })
    if (path === '/onboarding') return ok(data['/onboarding'])
    if (path === '/health') return ok(data['/health'])
    if (path === '/settings') {
      if (method === 'PUT') settings = { ...settings, ...body }
      return ok(settings)
    }
    if (path === '/dashboard') return ok(data['/dashboard'])
    if (path === '/data/reset' || path.startsWith('/import'))
      return fail(400, 'Importing and resetting data are turned off in this demo.')

    // ---- portfolio CRUD (kept in memory for this visit)
    const listKey = Object.keys(lists).find((k) => path === k || path.startsWith(`${k}/`))
    if (listKey) {
      const list = lists[listKey]
      if (path === listKey && method === 'GET') return ok(list)
      if (path === listKey && method === 'POST') {
        const row = { ...body, id: `demo-${Date.now()}` }
        list.push(row)
        return ok(row, 201)
      }
      const idx = list.findIndex((r) => r.id === id)
      if (method === 'GET') return idx >= 0 ? ok(list[idx]) : fail(404, 'Not found')
      if (method === 'PUT' && idx >= 0) {
        list[idx] = { ...list[idx], ...body }
        return ok(list[idx])
      }
      if (method === 'DELETE' && idx >= 0) {
        list.splice(idx, 1)
        return ok({ deleted: true, id })
      }
      return fail(404, 'Not found')
    }

    // ---- alerts
    if (path === '/alerts')
      return ok(query.includes('include_dismissed') ? [...alerts, ...dismissed] : alerts)
    if (path === '/alerts/dismiss-all') {
      dismissed.push(...alerts.splice(0).map((a) => ({ ...a, dismissed: true })))
      return ok({ dismissed: dismissed.length })
    }
    if (path.startsWith('/alerts/')) {
      const key = decodeURIComponent(path.slice('/alerts/'.length).replace(/\/(dismiss|restore)$/, ''))
      if (path.endsWith('/dismiss')) {
        const i = alerts.findIndex((a) => a.id === key || a.alert_key === key || a.key === key)
        if (i >= 0) dismissed.push({ ...alerts.splice(i, 1)[0], dismissed: true })
      } else {
        const i = dismissed.findIndex((a) => a.id === key || a.alert_key === key || a.key === key)
        if (i >= 0) alerts.push({ ...dismissed.splice(i, 1)[0], dismissed: false })
      }
      return ok({ ok: true })
    }

    // ---- tenders
    if (path === '/tender/upload') return ok(tender, 201)
    if (path.startsWith('/tender/') && path.endsWith('/fields')) {
      if (Array.isArray(body?.fields)) tender.fields = body.fields
      return ok(tender)
    }
    if (path.startsWith('/tender/')) return ok({ ...tender, id: id || tender.id })

    // ---- simulations (recorded engine results)
    if (path === '/simulate' || path === '/simulate/close-gap') {
      const k = simKey(body)
      const sim = data.sims[k.full] ?? data.sims[k.plain]
      if (!sim) return fail(404, 'This scenario was not recorded for the demo.')
      return ok(path === '/simulate' ? sim : sim.close_gap)
    }
    if (path === '/simulate/reverse') return ok(data.reverse[simKey(body).rev])
    if (path === '/simulate/fix') return ok({ baseline_outcome: 'REASSESS', suggestions: [] })

    // ---- decisions
    if (path.startsWith('/decision/') && path.endsWith('/save')) {
      const sim = body.simulation_result
      const rec = {
        id: decisions.find((d) => d.tender_id === body.tender_id)?.id ?? `dec-${Date.now()}`,
        tender_id: body.tender_id,
        tender_title: tender.title,
        contract_value: tender.fields.find((f: Json) => f.field_name === 'contract_value')?.value,
        outcome: sim.outcome,
        headline: sim.headline,
        saved_at: new Date().toISOString(),
        company_name: settings.company_name,
        ca_verified: Boolean(body.ca_verified),
        notes: body.notes ?? '',
        peak_funding_gap: sim.before_after?.peak_funding_gap ?? 0,
        cc_od_headroom: sim.cc_od_headroom,
        bg_headroom: sim.bg_headroom,
        simulation_result: sim,
        assumptions: body.assumptions,
        scenario: body.scenario,
      }
      const i = decisions.findIndex((d) => d.id === rec.id)
      if (i >= 0) decisions[i] = rec
      else decisions.unshift(rec)
      return ok(rec)
    }
    if (path.startsWith('/decision/')) {
      const rec = decisions.find((d) => d.tender_id === id)
      return rec ? ok(rec) : fail(404, 'No saved decision found for this tender')
    }
    if (path === '/decisions') {
      const params = new URLSearchParams(query)
      const q = (params.get('q') ?? '').toLowerCase()
      const outcome = params.get('outcome')
      return ok(
        decisions.filter(
          (d) =>
            (!outcome || d.outcome === outcome) &&
            (!q || `${d.tender_title} ${d.notes}`.toLowerCase().includes(q))
        )
      )
    }
    if (path.startsWith('/decisions/')) {
      const i = decisions.findIndex((d) => d.id === id)
      if (i < 0) return fail(404, 'Decision not found')
      if (method === 'DELETE') {
        decisions.splice(i, 1)
        return ok({ deleted: true, id })
      }
      if (method === 'PATCH') decisions[i] = { ...decisions[i], ...body }
      return ok(decisions[i])
    }

    return fail(404, `Not available in demo: ${method} ${path}`)
  }

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const marker = url.indexOf(apiBase)
    if (marker === -1) return realFetch(input, init)
    const rest = url.slice(marker + apiBase.length)
    const [path, query = ''] = rest.split('?')
    // small delay so loading states read naturally
    await new Promise((r) => setTimeout(r, 120))
    return handle(path, query, (init?.method ?? 'GET').toUpperCase(), init)
  }

  try {
    localStorage.setItem('bidsure:session_token', 'demo-token')
    localStorage.setItem('bidsure:lastTenderId', data.tender_id)
  } catch {
    /* storage may be unavailable */
  }
  return data
}
