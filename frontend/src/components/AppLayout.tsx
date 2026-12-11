import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { InteractiveDotBackdrop } from './InteractiveDotBackdrop'

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { data: alerts } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiClient.getAlerts(),
    staleTime: 15_000,
    retry: 1,
  })

  const alertsCount = alerts?.length ?? 0

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[var(--bg-page)] text-[var(--text-primary)]">
      <InteractiveDotBackdrop />
      <div className="relative z-10 flex h-full w-full overflow-hidden">
        <Sidebar
          alertsCount={alertsCount}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar
            alertsCount={alertsCount}
            onOpenMobileNav={() => setMobileOpen(true)}
          />
          <main className="animate-page-in flex-1 overflow-y-auto px-4 py-6 md:px-8">
            <div className="mx-auto max-w-7xl">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}
