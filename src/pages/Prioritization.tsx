import { useMemo, useState } from 'react'
import { Download, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import Header from '../components/layout/Header'
import type { Building } from '../types/building'
import { formatCurrency, formatNumber, formatScore, getBuildingAddress } from '../utils/calculations'

export default function Prioritization({ buildings }: { buildings: Building[] }) {
  const [search,setSearch]=useState(''); const [borough,setBorough]=useState(''); const [priority,setPriority]=useState('');
  const [min,setMin]=useState(''); const [max,setMax]=useState(''); const [page,setPage]=useState(1); const [selected,setSelected]=useState<string[]>([]);
  const boroughs=[...new Set(buildings.map(b=>b.borough).filter((v):v is string=>!!v))].sort();
  const filtered=useMemo(()=>buildings.filter(b=>{
    const hay=`${getBuildingAddress(b)} ${b.bin||''} ${b.bbl||''}`.toLowerCase()
    return (!search||hay.includes(search.toLowerCase()))&&(!borough||b.borough===borough)&&(!priority||b.priority===priority)&&(!min||(b.score!==null&&b.score>=Number(min)))&&(!max||(b.score!==null&&b.score<=Number(max)))
  }).sort((a,b)=>(b.score??-1)-(a.score??-1)),[buildings,search,borough,priority,min,max])
  const ranked=useMemo(()=>filtered.map((building,index)=>({building,rank:index+1})),[filtered])
  const pageSize=25; const pages=Math.max(1,Math.ceil(ranked.length/pageSize)); const rows=ranked.slice((page-1)*pageSize,page*pageSize)
  const toggle=(id:string)=>setSelected(s=>s.includes(id)?s.filter(v=>v!==id):s.length<3?[...s,id]:s)
  const exportCsv=()=>{const header=['Rank','Address','Property ID','BIN','BBL','Borough','Building Type','Score','Estimated Investment','Emissions Savings (tCO₂e/yr)','Priority']; const body=ranked.map(({building:b,rank})=>[rank,getBuildingAddress(b),b.propertyId,b.bin||'',b.bbl||'',b.borough||'',b.buildingType||'',b.score?.toFixed(2)??'',b.netCost??'',b.emissionsSaved??'',b.priority||'']); const csv=[header,...body].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const a=document.createElement('a');a.href=url;a.download='decarbonization-priorities.csv';a.click();URL.revokeObjectURL(url)}
  const compared=selected.map(id=>buildings.find(b=>b.id===id)).filter((b):b is Building=>!!b)

  return (
    <>
      <Header title="Prioritization" description="Rank buildings using the existing final decarbonization score" actions={<button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border border-[#dfe6e1] bg-white px-3 py-2 text-sm font-semibold"><Download size={15}/>Export CSV</button>} />
      <div className="space-y-5 p-5 lg:p-8">
        <div className="card grid gap-3 p-4 md:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          <label className="relative"><Search className="absolute left-3 top-2.5 text-[#748078]" size={15}/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Address, BIN, or BBL" className="w-full rounded-lg border border-[#dfe6e1] py-2 pl-9 pr-3 text-sm"/></label>
          <select value={borough} onChange={e=>{setBorough(e.target.value);setPage(1)}} className="rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All boroughs</option>{boroughs.map(v=><option key={v}>{v}</option>)}</select>
          <select value={priority} onChange={e=>{setPriority(e.target.value);setPage(1)}} className="rounded-lg border border-[#dfe6e1] bg-white p-2 text-sm"><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select>
          <input type="number" value={min} onChange={e=>{setMin(e.target.value);setPage(1)}} placeholder="Min score" className="rounded-lg border border-[#dfe6e1] p-2 text-sm"/>
          <input type="number" value={max} onChange={e=>{setMax(e.target.value);setPage(1)}} placeholder="Max score" className="rounded-lg border border-[#dfe6e1] p-2 text-sm"/>
        </div>
        {compared.length>0&&<div className="card p-4"><div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Building comparison</h2><button onClick={()=>setSelected([])} className="text-xs font-semibold text-[#748078]">Clear</button></div><div className="grid gap-3 md:grid-cols-3">{compared.map(b=><div key={b.id} className="relative rounded-lg bg-[#f8faf8] p-3"><button onClick={()=>toggle(b.id)} className="absolute right-2 top-2 text-[#748078]" aria-label="Remove"><X size={14}/></button><div className="pr-5 text-sm font-semibold">{getBuildingAddress(b)}</div><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span className="text-[#748078]">Score</span><b>{formatScore(b.score)}</b><span className="text-[#748078]">Investment</span><b>{formatCurrency(b.netCost)}</b><span className="text-[#748078]">Savings</span><b>{b.emissionsSaved===null?'N/A':`${formatNumber(b.emissionsSaved,1)} tCO₂e/yr`}</b></div></div>)}</div></div>}
        <div className="card overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-[#e3e9e5] bg-[#fafbfa] text-xs text-[#748078]"><tr><th className="p-3">Compare</th><th className="p-3">Rank</th><th className="p-3">Address</th><th className="p-3">BIN</th><th className="p-3">Borough</th><th className="p-3">Type</th><th className="p-3">Score</th><th className="p-3">Investment</th><th className="p-3">Savings (tCO₂e/yr)</th><th className="p-3">Priority</th></tr></thead><tbody className="divide-y divide-[#eef2ef]">{rows.map(({building:b,rank})=><tr key={`${b.id}-${rank}`} className="hover:bg-[#fafbfa]"><td className="p-3"><input type="checkbox" checked={selected.includes(b.id)} disabled={!selected.includes(b.id)&&selected.length>=3} onChange={()=>toggle(b.id)} aria-label={`Compare ${getBuildingAddress(b)}`}/></td><td className="p-3 font-semibold">{rank}</td><td className="max-w-[220px] p-3"><Link to={`/buildings/${encodeURIComponent(b.id)}`} className="block truncate font-semibold text-[#176b4d]">{getBuildingAddress(b)}</Link></td><td className="p-3">{b.bin||'—'}</td><td className="p-3">{b.borough||'—'}</td><td className="max-w-[150px] truncate p-3">{b.buildingType||'—'}</td><td className="p-3 font-bold">{formatScore(b.score)}</td><td className="p-3">{formatCurrency(b.netCost)}</td><td className="p-3">{b.emissionsSaved===null?'—':`${formatNumber(b.emissionsSaved,1)} tCO₂e/yr`}</td><td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-bold priority-${b.priority?.toLowerCase()}`}>{b.priority||'—'}</span></td></tr>)}</tbody></table></div>
          <div className="flex items-center justify-between border-t border-[#e3e9e5] px-4 py-3 text-xs"><span>Showing {filtered.length===0?0:(page-1)*pageSize+1}–{Math.min(page*pageSize,filtered.length)} of {filtered.length.toLocaleString()} results</span><div className="flex gap-2"><button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="rounded-md border border-[#dfe6e1] px-3 py-1.5 disabled:opacity-40">Previous</button><span className="px-2 py-1.5">Page {page} of {pages}</span><button disabled={page===pages} onClick={()=>setPage(p=>p+1)} className="rounded-md border border-[#dfe6e1] px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
        </div>
      </div>
    </>
  )
}
