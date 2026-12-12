import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { IS_DEMO } from '@/api/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppLayout } from '@/components/AppLayout'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ToastProvider } from '@/components/Toast'
import { AuthProvider, ProtectedRoute } from '@/lib/auth'
import { AlertsPage } from '@/pages/AlertsPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { LoginPage } from '@/pages/LoginPage'
import { NewProjectPage } from '@/pages/NewProjectPage'
import { OnboardingPage } from '@/pages/OnboardingPage'
import { ProjectsDataPage } from '@/pages/ProjectsDataPage'
import { ResultsPage } from '@/pages/ResultsPage'
import { SavedDecisionsPage } from '@/pages/SavedDecisionsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { SignupPage } from '@/pages/SignupPage'

// The hosted demo lives at a fixed URL, so it keeps routes in memory instead of the address bar.
const Router = IS_DEMO ? MemoryRouter : BrowserRouter

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
})

function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <Router>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                <Route
                  path="/onboarding"
                  element={
                    <ProtectedLayout>
                      <OnboardingPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/"
                  element={
                    <ProtectedLayout>
                      <DashboardPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/projects"
                  element={
                    <ProtectedLayout>
                      <ProjectsDataPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/new-project"
                  element={
                    <ProtectedLayout>
                      <NewProjectPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/results"
                  element={
                    <ProtectedLayout>
                      <ResultsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/decisions"
                  element={
                    <ProtectedLayout>
                      <SavedDecisionsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/alerts"
                  element={
                    <ProtectedLayout>
                      <AlertsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedLayout>
                      <SettingsPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Router>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
