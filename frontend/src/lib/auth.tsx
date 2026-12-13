import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  apiClient,
  getAuthToken,
  setAuthToken,
  setOnUnauthorized,
} from '@/api/client'
import { Loader } from '@/components/Loader'
import { AuthUser, ContractorProfile } from '@/types/bidsure'

interface AuthContextValue {
  user: AuthUser | null
  contractor: ContractorProfile | null
  loading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>
  signup: (
    fullName: string,
    companyName: string,
    email: string,
    password: string
  ) => Promise<void>
  logout: () => Promise<void>
  refreshAuth: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [contractor, setContractor] = useState<ContractorProfile | null>(null)
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAuthToken()))

  const clearSessionState = useCallback(() => {
    setAuthToken(null)
    try {
      localStorage.removeItem('bidsure:lastTenderId')
    } catch {
      // ignore storage errors
    }
    setUser(null)
    setContractor(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    setOnUnauthorized(clearSessionState)
    return () => setOnUnauthorized(null)
  }, [clearSessionState])

  const refreshAuth = useCallback(async () => {
    const token = getAuthToken()
    if (!token) {
      setUser(null)
      setContractor(null)
      setLoading(false)
      return
    }
    try {
      const data = await apiClient.me()
      setUser(data.user)
      setContractor(data.contractor)
    } catch {
      clearSessionState()
    } finally {
      setLoading(false)
    }
  }, [clearSessionState])

  useEffect(() => {
    void refreshAuth()
  }, [refreshAuth])

  const login = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      const res = await apiClient.login({
        email,
        password,
        remember_me: rememberMe,
      })
      if (res.access_token) {
        setAuthToken(res.access_token, rememberMe)
      }
      queryClient.clear()
      setUser(res.user)
      setContractor(res.contractor)
    },
    [queryClient]
  )

  const signup = useCallback(
    async (
      fullName: string,
      companyName: string,
      email: string,
      password: string
    ) => {
      const res = await apiClient.signup({
        full_name: fullName,
        company_name: companyName,
        email,
        password,
      })
      if (res.access_token) {
        setAuthToken(res.access_token, true)
      }
      queryClient.clear()
      setUser(res.user)
      setContractor(res.contractor)
    },
    [queryClient]
  )

  const logout = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await apiClient.logout()
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearSessionState()
    }
  }, [clearSessionState])

  return (
    <AuthContext.Provider
      value={{
        user,
        contractor,
        loading,
        isAuthenticated: Boolean(user),
        login,
        signup,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)]">
        <Loader label="Checking session..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}
