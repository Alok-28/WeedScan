import React, { useState, useEffect } from 'react'
import { getHistory, deleteScan } from '../api.js'

export default function ScanReports({ onViewReport }) {
  const [scans,   setScans]   = useState([])
  const [loading, setLoading] = useState(true)
  const [filter,  setFilter]  = useState('all')   // all | weeds | crops
  const [search,  setSearch]  = useState('')

  function load() {
    setLoading(true)
    getHistory()
      .then(s => { setScans(s); setLoading(false) })
      .catch(() => { setScans([]); setLoading(false) })
  }
  useEffect(() => { load() }, [])

  async function handleDelete(id) {
    await deleteScan(id)
    setScans(prev => prev.filter(s => s.id !== id))
  }

  const filtered = scans.filter(s => {
    if (filter === 'weeds' && s.weed_count === 0) return false
    if (filter === 'crops' && s.crop_count === 0) return false
    if (search && !`Scan #${s.id}`.toLowerCase().includes(search.toLowerCase()) &&
        !s.timestamp.includes(search)) return false
    return true
  })

  // Summary stats
  const totalWeeds = scans.reduce((a,s) => a+s.weed_count, 0)
  const totalCrops = scans.reduce((a,s) => a+s.crop_count, 0)
  const avgConf    = scans.length ? Math.round(scans.reduce((a,s)=>a+s.avg_confidence,0)/scans.length*100) : 0
  const avgMs      = scans.length ? Math.round(scans.reduce((a,s)=>a+s.inference_ms,0)/scans.length) : 0

  return (
    <div style={{ height:'100%', overflowY:'auto', background:'#0d1a0f' }}>
      <div style={{ padding:'12px 12px 80px' }}>

        {/* Summary cards */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 }}>
          <MiniCard icon="📸" label="Total Scans"  value={scans.length}  color="#fff"/>
          <MiniCard icon="🌿" label="Total Weeds"  value={totalWeeds}    color="#f97316"/>
          <MiniCard icon="🌱" label="Total Crops"  value={totalCrops}    color="#4ade80"/>
          <MiniCard icon="🎯" label="Avg Confidence" value={`${avgConf}%`} color="#a78bfa"/>
        </div>

        {/* Search */}
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="🔍  Search scans…"
          style={{ width:'100%', padding:'10px 14px', borderRadius:12, border:'1px solid #2d4a35',
            background:'#1a2e1f', color:'#fff', fontSize:13, marginBottom:10, outline:'none' }}
        />

        {/* Filter tabs */}
        <div style={{ display:'flex', gap:6, marginBottom:14 }}>
          {[['all','All'],['weeds','🌿 Weeds'],['crops','🌱 Crops']].map(([v,l]) => (
            <button key={v} onClick={() => setFilter(v)} style={{
              padding:'6px 14px', borderRadius:20, fontSize:12, fontWeight:700,
              border: filter===v ? 'none' : '1px solid #2d4a35',
              background: filter===v ? '#4ade80' : '#1a2e1f',
              color: filter===v ? '#0d1a0f' : '#9ca3af', cursor:'pointer',
            }}>{l}</button>
          ))}
          <span style={{ marginLeft:'auto', fontSize:12, color:'#6b7280', alignSelf:'center' }}>
            {filtered.length} results
          </span>
        </div>

        {/* List */}
        {loading ? (
          <div style={{ textAlign:'center', padding:'40px 0', color:'#6b7280' }}>Loading…</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign:'center', padding:'40px 0', color:'#6b7280' }}>
            <div style={{ fontSize:40, marginBottom:8 }}>📋</div>
            <div>{scans.length === 0 ? 'No scans yet — capture your first scan!' : 'No results match your filter'}</div>
          </div>
        ) : filtered.map(s => (
          <ReportCard key={s.id} scan={s} onView={() => onViewReport(s)} onDelete={() => handleDelete(s.id)}/>
        ))}
      </div>
    </div>
  )
}

// ── Report card ───────────────────────────────────────────────────────────────
function ReportCard({ scan: s, onView, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const [confirm,  setConfirm]  = useState(false)
  const total   = s.weed_count + s.crop_count
  const density = total ? Math.round(s.weed_count/total*100) : 0

  return (
    <div style={{ background:'#1a2e1f', borderRadius:14, marginBottom:10,
      border:'1px solid #2d4a35', overflow:'hidden' }}>

      {/* Main row */}
      <div style={{ display:'flex', gap:10, padding:12, alignItems:'center' }}>

        {/* Thumbnail */}
        <div style={{ width:64, height:64, borderRadius:10, overflow:'hidden',
          background:'#0d1a0f', flexShrink:0, border:'1px solid #2d4a35' }}>
          {s.snapshot_b64
            ? <img src={`data:image/jpeg;base64,${s.snapshot_b64}`}
                style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
            : <div style={{ width:'100%', height:'100%', display:'flex',
                alignItems:'center', justifyContent:'center', fontSize:24 }}>🌿</div>
          }
        </div>

        {/* Info */}
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <span style={{ fontWeight:800, fontSize:14, color:'#fff' }}>Scan #{s.id}</span>
            {s.weed_count > 0 && (
              <span style={{ fontSize:10, background:'#f9731622', color:'#f97316',
                padding:'1px 7px', borderRadius:20, fontWeight:700 }}>⚠️ Weeds</span>
            )}
          </div>
          <div style={{ fontSize:11, color:'#6b7280', marginTop:2 }}>
            {new Date(s.timestamp).toLocaleString()}
          </div>
          <div style={{ display:'flex', gap:5, marginTop:5, flexWrap:'wrap' }}>
            <Chip label={`🌿 ${s.weed_count}`} color="#f97316" bg="#f9731618"/>
            <Chip label={`🌱 ${s.crop_count}`} color="#4ade80" bg="#4ade8018"/>
            <Chip label={`${density}% density`} color="#60a5fa" bg="#60a5fa18"/>
            <Chip label={`${s.inference_ms}ms`} color="#9ca3af" bg="#9ca3af18"/>
          </div>
        </div>

        {/* Expand toggle */}
        <button onClick={() => setExpanded(v=>!v)}
          style={{ background:'none', border:'none', color:'#9ca3af',
            fontSize:18, cursor:'pointer', padding:'4px 6px' }}>
          {expanded ? '▲' : '▼'}
        </button>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop:'1px solid #2d4a35', padding:12 }}>

          {/* Full snapshot */}
          {s.snapshot_b64 && (
            <img src={`data:image/jpeg;base64,${s.snapshot_b64}`}
              style={{ width:'100%', borderRadius:10, marginBottom:12, border:'1px solid #2d4a35' }}/>
          )}

          {/* Stats grid */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
            {[
              { label:'Weeds',       value:s.weed_count,                    color:'#f97316' },
              { label:'Crops',       value:s.crop_count,                    color:'#4ade80' },
              { label:'Weed Density',value:`${density}%`,                   color:'#60a5fa' },
              { label:'Confidence',  value:`${Math.round(s.avg_confidence*100)}%`, color:'#a78bfa' },
              { label:'Inference',   value:`${s.inference_ms}ms`,           color:'#9ca3af' },
              { label:'Total Dets',  value:total,                           color:'#fff'    },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ background:'#0d1a0f', borderRadius:10, padding:'8px 10px',
                border:'1px solid #2d4a35' }}>
                <div style={{ fontSize:10, color:'#6b7280' }}>{label}</div>
                <div style={{ fontSize:18, fontWeight:800, color, marginTop:2 }}>{value}</div>
              </div>
            ))}
          </div>

          {/* Action buttons */}
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={() => onView({
              blob: null, detections: [],
              ms:        s.inference_ms,
              weedCount: s.weed_count,
              cropCount: s.crop_count,
              avgConf:   s.avg_confidence,
              snapshotB64: s.snapshot_b64 ?? null,
            })} style={{
              flex:1, padding:'10px 0', borderRadius:10, background:'#4ade80',
              color:'#0d1a0f', fontWeight:700, fontSize:13, border:'none', cursor:'pointer',
            }}>📄 View Full Report</button>

            {!confirm ? (
              <button onClick={() => setConfirm(true)} style={{
                padding:'10px 14px', borderRadius:10, background:'#ef444418',
                color:'#ef4444', fontWeight:700, fontSize:13,
                border:'1px solid #ef444433', cursor:'pointer',
              }}>🗑 Delete</button>
            ) : (
              <div style={{ display:'flex', gap:6 }}>
                <button onClick={() => { onDelete(); setConfirm(false) }} style={{
                  padding:'10px 12px', borderRadius:10, background:'#ef4444',
                  color:'#fff', fontWeight:700, fontSize:13, border:'none', cursor:'pointer',
                }}>Confirm</button>
                <button onClick={() => setConfirm(false)} style={{
                  padding:'10px 12px', borderRadius:10, background:'#2d4a35',
                  color:'#9ca3af', fontSize:13, border:'none', cursor:'pointer',
                }}>Cancel</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function MiniCard({ icon, label, value, color }) {
  return (
    <div style={{ background:'#1a2e1f', borderRadius:12, padding:'10px 12px',
      border:'1px solid #2d4a35' }}>
      <div style={{ fontSize:16 }}>{icon}</div>
      <div style={{ fontSize:10, color:'#6b7280', marginTop:2 }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:800, color, marginTop:2 }}>{value}</div>
    </div>
  )
}

function Chip({ label, color, bg }) {
  return (
    <span style={{ fontSize:10, color, background:bg, padding:'2px 7px',
      borderRadius:20, fontWeight:700, border:`1px solid ${color}33` }}>{label}</span>
  )
}
