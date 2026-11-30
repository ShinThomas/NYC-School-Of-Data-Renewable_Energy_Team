import type { ReactNode } from 'react'

export default function Header({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="flex min-h-[76px] items-center justify-between border-b border-[#e3e9e5] bg-white px-5 py-4 lg:px-8">
      <div className="pl-10 lg:pl-0">
        <h1 className="text-xl font-bold text-[#202923]">{title}</h1>
        <p className="mt-0.5 text-sm text-[#748078]">{description}</p>
      </div>
      {actions && <div className="hidden items-center gap-2 sm:flex">{actions}</div>}
    </header>
  )
}
