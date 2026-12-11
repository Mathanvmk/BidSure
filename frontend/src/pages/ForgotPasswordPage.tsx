import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { apiClient } from '@/api/client'
import { InteractiveDotBackdrop } from '@/components/InteractiveDotBackdrop'
import { Button, Input } from '@/components/ui/primitives'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    if (!email.trim()) {
      setError('Enter your registered email address.')
      return
    }
    setSubmitting(true)
    try {
      const res = await apiClient.forgotPassword(email.trim())
      setMessage(res.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 py-12 text-[var(--text-primary)]">
      <InteractiveDotBackdrop />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-sm font-bold text-[var(--accent-fg)]">
            B
          </div>
          <span className="text-base font-semibold tracking-tight">
            Bid<span className="text-[var(--accent)]">Sure</span>
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          Enter your business email to request workspace reset assistance.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-[var(--status-defer-border)] bg-[var(--status-defer-bg)] px-4 py-3 text-sm text-[var(--status-defer)]">
            {error}
          </div>
        )}

        {message ? (
          <div className="mt-5 rounded-xl border border-[var(--status-proceed-border)] bg-[var(--status-proceed-bg)] p-4 text-sm text-[var(--text-primary)]">
            <div className="flex items-center gap-2 font-medium text-[var(--status-proceed)]">
              <CheckCircle2 className="h-4 w-4" />
              Request recorded
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{message}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Business email
              </label>
              <Input
                id="forgot-email"
                type="email"
                placeholder="name@company.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full justify-center">
              {submitting ? 'Submitting...' : 'Request reset'}
            </Button>
          </form>
        )}

        <div className="mt-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
