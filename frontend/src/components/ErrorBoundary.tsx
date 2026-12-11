import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from './ui/primitives'

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
          <div className="max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-defer-bg)] text-[var(--status-defer)]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {this.state.message}
            </p>
            <Button
              className="mt-5"
              onClick={() => {
                this.setState({ hasError: false, message: '' })
                window.location.href = '/'
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Reload BidSure
            </Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
