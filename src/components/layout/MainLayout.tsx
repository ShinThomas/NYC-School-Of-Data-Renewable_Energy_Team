import type { ReactNode } from 'react'
import Sidebar from './Sidebar'

export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f6f8f6]">
      <Sidebar />
      <main className="lg:ml-[248px]">
        {children}
      </main>
    </div>
  )
}
