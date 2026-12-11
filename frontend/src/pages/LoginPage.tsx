import React, { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { InteractiveDotBackdrop } from '@/components/InteractiveDotBackdrop'
import { Button, Input } from '@/components/ui/primitives'
import { useAuth } from '@/lib/auth'

export function LoginPage() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to={from === '/login' ? '/' : from} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Enter your email address and password.')
      return
    }
    setSubmitting(true)
    try {
      await login(email.trim(), password, rememberMe)
      navigate(from === '/login' ? '/' : from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <InteractiveDotBackdrop />

      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12">
        <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-6">
          <div className="mx-auto w-full max-w-md space-y-8">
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
                Welcome back.
              </h1>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                Your financial clarity starts here.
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

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Email
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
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

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-subtle)] accent-[var(--accent)]"
                />
                Remember me on this device
              </label>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full justify-center py-2.5"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <p className="text-center text-sm text-[var(--text-muted)]">
              New to BidSure?{' '}
              <Link
                to="/signup"
                className="font-medium text-[var(--accent)] hover:underline"
              >
                Create an account
              </Link>
            </p>
          </div>
        </div>

        <div className="hidden items-center justify-center p-10 lg:col-span-6 lg:flex">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
              Deterministic Financial Engine
            </div>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Know whether you can fund a project before you accept it.
            </h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              AI reads your LOA terms, you verify every clause, and deterministic Python models your 13-week cash flow, CC/OD buffer, and BG headroom.
            </p>

            <div className="mt-8 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>13-Week Peak Funding Gap</span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">Tracked Weekly</span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Bank Guarantee Capacity</span>
                <span className="font-semibold text-[var(--status-proceed)] tabular-nums">Verified Before Bid</span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>60-Day Client Delay Stress</span>
                <span className="font-semibold text-[var(--accent)] tabular-nums">Built In</span>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5" />
              Decision support only. Not a credit score or lender approval.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
