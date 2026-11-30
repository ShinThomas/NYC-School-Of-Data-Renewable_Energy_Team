import { BarChart3, Building2, Gauge, Map, Menu, SlidersHorizontal, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useState } from 'react'

const links = [
  { to: '/', label: 'Overview', icon: Gauge },
  { to: '/explorer', label: 'Building Explorer', icon: Map },
  { to: '/prioritization', label: 'Prioritization', icon: BarChart3 },
  { to: '/scenarios', label: 'Investment Scenarios', icon: SlidersHorizontal },
]

export default function Sidebar() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="fixed left-4 top-4 z-[1001] rounded-lg border border-[#e3e9e5] bg-white p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
        <Menu size={20} />
      </button>
      {open && <button aria-label="Close navigation overlay" className="fixed inset-0 z-[1000] bg-black/20 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-[1002] flex w-[248px] flex-col border-r border-[#e3e9e5] bg-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[76px] items-center gap-3 border-b border-[#eef2ef] px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#176b4d] text-white"><Building2 size={20} /></div>
          <div>
            <div className="text-sm font-bold leading-tight">NYC Decarbonization</div>
            <div className="text-xs font-semibold text-[#748078]">INTELLIGENCE</div>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-[#eaf4ef] text-[#176b4d]' : 'text-[#5f6962] hover:bg-[#f6f8f6]'}`}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="m-3 rounded-lg border border-[#e3e9e5] bg-[#f8faf8] p-3">
          <div className="text-xs font-semibold text-[#153d32]">Data status</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-[#748078]"><span className="h-2 w-2 rounded-full bg-[#39a978]" /> Consolidated CSV loaded locally</div>
        </div>
      </aside>
    </>
  )
}
