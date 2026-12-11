import React, { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { InteractiveDotBackdrop } from '@/components/InteractiveDotBackdrop'
import { Button, Input } from '@/components/ui/primitives'
import { useAuth } from '@/lib/auth'

export function SignupPage() {
  const { signup, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!fullName.trim()) {
      setError('Full name is required.')
      return
    }
    if (!companyName.trim()) {
      setError('Company name is required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid business email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await signup(fullName.trim(), companyName.trim(), email.trim(), password)
      navigate('/onboarding', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <InteractiveDotBackdrop />

      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12">
        <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:col-span-6">
          <div className="mx-auto w-full max-w-md space-y-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-sm font-bold text-[var(--accent-fg)] shadow-sm">
                B
              </div>
              <span className="text-lg font-semibold tracking-tight">
                Bid<span className="text-[var(--accent)]">Sure</span>
              </span>
            </div>

            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Create your BidSure account.
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Set up your contractor workspace in under 2 minutes.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--status-defer-border)] bg-[var(--status-defer-bg)] px-4 py-3 text-sm text-[var(--status-defer)]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="signup-name"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Full name
                </label>
                <Input
                  id="signup-name"
                  placeholder="Rajesh Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signup-company"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Company name
                </label>
                <Input
                  id="signup-company"
                  placeholder="Apex Civil Contractors Pvt Ltd"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Business email
                </label>
                <Input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  placeholder="rajesh@apexcontractors.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-confirm"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Confirm password
                </label>
                <Input
                  id="signup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full justify-center py-2.5"
              >
                {submitting ? 'Creating account...' : 'Create account'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <p className="text-center text-sm text-[var(--text-muted)]">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-medium text-[var(--accent)] hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>

        <div className="hidden items-center justify-center p-10 lg:col-span-6 lg:flex">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              Built for contractors
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Start clean — even with zero historical data.
            </h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Import spreadsheets, upload tender PDFs, or enter your bank facilities manually. Missing limits are always flagged honestly.
            </p>

            <ul className="mt-6 space-y-3 text-sm text-[var(--text-secondary)]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-proceed)]" />
                <span>Separate tracking for available cash vs locked margin money</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-proceed)]" />
                <span>Human-in-the-loop verification for every extracted tender term</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-proceed)]" />
                <span>Instant PDF briefings for your bank, CA, or partners</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
