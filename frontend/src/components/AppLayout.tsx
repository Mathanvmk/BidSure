import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: alerts } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiClient.getAlerts(),
    staleTime: 15_000,
    retry: 1,
  })

  const alertsCount = alerts?.length ?? 0

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0B1026] text-[#E8ECFF]">
      <Sidebar alertsCount={alertsCount} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar alertsCount={alertsCount} />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  )
}
