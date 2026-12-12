import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Download,
  FileCheck2,
  Play,
  Search,
  Trash2,
} from 'lucide-react'
import { apiClient, getReportPdfUrl, IS_DEMO } from '@/api/client'
import { CurrencyText } from '@/components/CurrencyText'
import { EmptyState } from '@/components/EmptyState'
import { Loader } from '@/components/Loader'
import { StatusBadge } from '@/components/StatusBadge'
import { useToast } from '@/components/Toast'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Input,
  Select,
} from '@/components/ui/primitives'
import { formatDateIN } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DecisionRecord } from '@/types/bidsure'

export function SavedDecisionsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [search, setSearch] = useState('')
  const [outcomeFilter, setOutcomeFilter] = useState('ALL')
  const [selected, setSelected] = useState<DecisionRecord | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<DecisionRecord | null>(null)

  const decisionsQuery = useQuery({
    queryKey: ['decisions', outcomeFilter, search],
    queryFn: () =>
      apiClient.listDecisions({
        outcome: outcomeFilter === 'ALL' ? undefined : outcomeFilter,
        q: search.trim() || undefined,
      }),
  })

  const requestedId = searchParams.get('id')
  useEffect(() => {
    if (!decisionsQuery.data) return
    // Open the requested decision, or the most recent one so the detail pane is never blank.
    const match = requestedId
      ? decisionsQuery.data.find((d) => d.id === requestedId)
      : selected
        ? undefined
        : decisionsQuery.data[0]
    if (match) {
      setSelected(match)
      setNoteDraft(match.notes || '')
    }
  }, [requestedId, decisionsQuery.data])

  const updateNoteMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      apiClient.updateDecision(id, { notes }),
    onSuccess: async (updated) => {
      setSelected(updated)
      await queryClient.invalidateQueries({ queryKey: ['decisions'] })
      toast({ type: 'success', title: 'Notes saved' })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Failed to update note', description: err.message })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteDecision(id),
    onSuccess: async (_, deletedId) => {
      setDeleteTarget(null)
      if (selected?.id === deletedId) {
        setSelected(null)
        setSearchParams({})
      }
      await queryClient.invalidateQueries({ queryKey: ['decisions'] })
      toast({ type: 'info', title: 'Saved decision deleted' })
    },
    onError: (err: Error) => {
      toast({ type: 'error', title: 'Delete failed', description: err.message })
    },
  })

  if (decisionsQuery.isLoading) {
    return <Loader label="Loading saved decisions..." />
  }

  if (decisionsQuery.isError) {
    return (
      <EmptyState
        title="Unable to load saved decisions"
        description={
          decisionsQuery.error instanceof Error ? decisionsQuery.error.message : 'Backend error'
        }
        action={<Button onClick={() => decisionsQuery.refetch()}>Retry</Button>}
      />
    )
  }

  const list = decisionsQuery.data ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Decisions
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Point-in-time evaluation snapshots and CA review records.
          </p>
        </div>

        <Button onClick={() => navigate('/new-project')}>New Evaluation</Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            placeholder="Search tender or notes..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-48">
          <Select
            aria-label="Filter by outcome"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
          >
            <option value="ALL">All outcomes</option>
            <option value="PROCEED">Proceed</option>
            <option value="REASSESS">Reassess</option>
            <option value="DEFER">Defer</option>
            <option value="RENEGOTIATE">Renegotiate</option>
            <option value="INCOMPLETE">Incomplete</option>
          </Select>
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-6 w-6 text-[var(--accent)]" />}
          title="No saved decisions found"
          description="Save a simulation result on the Results page to archive an immutable snapshot here."
          action={
            <Button variant="secondary" onClick={() => navigate('/new-project')}>
              Evaluate New Project
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* List */}
          <div className="space-y-2.5 lg:col-span-5">
            {list.map((d) => {
              const active = selected?.id === d.id
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelected(d)
                    setNoteDraft(d.notes || '')
                    setSearchParams({ id: d.id })
                  }}
                  className={cn(
                    'w-full rounded-xl border p-4 text-left transition-all',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-sm text-[var(--text-primary)] line-clamp-1">
                      {d.tender_title || 'Tender Evaluation'}
                    </p>
                    <StatusBadge status={d.outcome} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>{formatDateIN(d.saved_at.slice(0, 10))}</span>
                    <span className="tabular-nums font-medium text-[var(--text-secondary)]">
                      {d.contract_value ? <CurrencyText value={d.contract_value} /> : '—'}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>
                      Gap:{' '}
                      <strong className="text-[var(--text-primary)]">
                        <CurrencyText value={d.simulation_result.before_after.peak_funding_gap} />
                      </strong>
                    </span>
                    <span>
                      CC/OD:{' '}
                      <strong className="text-[var(--text-primary)]">
                        <CurrencyText value={d.simulation_result.cc_od_headroom} />
                      </strong>
                    </span>
                    <span>
                      BG:{' '}
                      <strong className="text-[var(--text-primary)]">
                        <CurrencyText value={d.simulation_result.bg_headroom} />
                      </strong>
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Detail snapshot */}
          <div className="lg:col-span-7">
            {selected ? (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium text-[var(--accent)]">
                      Snapshot as of {formatDateIN(selected.saved_at.slice(0, 10))}
                    </span>
                    <CardTitle className="mt-1 text-xl">
                      {selected.tender_title || 'Tender Evaluation'}
                    </CardTitle>
                    {selected.company_name && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Contractor: {selected.company_name}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={selected.outcome} />
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {selected.simulation_result.headline || selected.outcome}
                    </p>
                    {selected.simulation_result.subheadline && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {selected.simulation_result.subheadline}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                      <p className="text-[11px] text-[var(--text-muted)]">Peak Gap</p>
                      <p className="mt-1 font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        <CurrencyText value={selected.simulation_result.before_after.peak_funding_gap} />
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                      <p className="text-[11px] text-[var(--text-muted)]">CC/OD Headroom</p>
                      <p className="mt-1 font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        <CurrencyText value={selected.simulation_result.cc_od_headroom} />
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] p-3">
                      <p className="text-[11px] text-[var(--text-muted)]">BG Headroom</p>
                      <p className="mt-1 font-heading text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        <CurrencyText value={selected.simulation_result.bg_headroom} />
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="snapshot-notes"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Review notes
                    </label>
                    <textarea
                      id="snapshot-notes"
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add internal review or CA notes..."
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <div className="mt-2 flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={updateNoteMutation.isPending}
                        onClick={() =>
                          updateNoteMutation.mutate({ id: selected.id, notes: noteDraft })
                        }
                      >
                        Save Note
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          navigate(`/results?tenderId=${encodeURIComponent(selected.tender_id)}`)
                        }
                      >
                        <Play className="h-3.5 w-3.5" />
                        Re-run with current data
                      </Button>
                      {!IS_DEMO && (
                        <a
                          href={getReportPdfUrl(selected.tender_id)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button variant="outline" size="sm">
                            <Download className="h-3.5 w-3.5" />
                            Export PDF
                          </Button>
                        </a>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(selected)}
                      className="text-[var(--status-defer)] hover:bg-[var(--status-defer-bg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-sm text-[var(--text-muted)]">
                  Select a saved decision to inspect its full snapshot.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete saved decision?"
        description="This removes the archived decision snapshot permanently."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete Snapshot
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)]">
          Snapshot: <strong>{deleteTarget?.tender_title}</strong>
        </p>
      </Dialog>
    </div>
  )
}
