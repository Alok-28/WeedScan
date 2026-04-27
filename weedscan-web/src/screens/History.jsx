import React, { useState, useEffect } from 'react'
import { getHistory, deleteScan } from '../api.js'

export default function History({ onOpen }) {
  const [scans, setScans] = useState([])
  const [loading, setLoading] = useState(true)

  function load() {
    setLoading(true)
    getHistory().then(s => { setScans(s); setLoading(false) }).catch(()=>{ setScans([]); setLoading(false) })
  }
  useEffect(() => { load() }, [])

  async function handleDelete(e, id) {
    e.stopPropagation()
    if (!confirm('Delete this scan?')) return
    await deleteScan(id); load()
  }

  if (loading) return (
    <div style={{ height:'100%', display:'flex', alignItems:'center', justifyContent:'center', color:'#6b7280' }}>
      Loading…
    </div>
  )

  if (!scans.length) return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', alignItems:'center',
      justifyContent:'center', gap:10, color:'#6b7280', padding:24, textAlign:'center' }}>
      <div style={{ fontSize:52 }}>📋</div>
      <div style={{ fontSize:16, fontWeight:700, color:'#9ca3af' }}>No scans yet</div>
      <div style={{ fontSize:13 }}>Tap 📸 on the Live screen to capture your first scan</div>
    </div>
  )

  return (
    <div style={{ height:'100%', overflowY:'auto', background:'#0d1a0f' }}>
      <div style={{ padding:'12px 12px 80px' }}>

        {/* Summary bar */}
        <div style={{ background:'#1a2e1f', borderRadius:12, padding:'10px 14px',
          display:'flex', gap:16, marginBottom:12, border:'1px solid #2d4a35' }}>
          <div style={{ fontSize:12, color:'#9ca3af' }}>
            <span style={{ fontWeight:700, color:'#fff', fontSize:16 }}>{scans.length}</span> scans
          </div>
          <div style={{ fontSize:12, color:'#9ca3af' }}>
            <span style={{ fontWeight:700, color:'#f97316', fontSize:16 }}>
              {scans.reduce((a,s)=>a+s.weed_count,0)}
            </span> total weeds
          </div>
          <div style={{ fontSize:12, color:'#9ca3af' }}>
            <span style={{ fontWeight:700, color:'#4ade80', fontSize:16 }}>
              {scans.reduce((a,s)=>a+s.crop_count,0)}
            </span> total crops
          </div>
        </div>

        {scans.map(s => (
          <div key={s.id} onClick={() => onOpen(scanToCapture(s))}
            style={{ background:'#1a2e1f', borderRadius:14, padding:12, marginBottom:10,
              display:'flex', gap:12, alignItems:'center', cursor:'pointer',
              border:'1px solid #2d4a35', transition:'border-color .2s' }}>

            {/* Thumbnail */}
            <div style={{ width:72, height:72, borderRadius:10, overflow:'hidden',
              background:'#0d1a0f', flexShrink:0, border:'1px solid #2d4a35' }}>
              {s.snapshot_b64
                ? <img src={`data:image/jpeg;base64,${s.snapshot_b64}`}
                    style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
                : <div style={{ width:'100%', height:'100%', display:'flex',
                    alignItems:'center', justifyContent:'center', fontSize:28 }}>🌿</div>
              }
            </div>

            {/* Info */}
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:700, fontSize:14, color:'#fff' }}>Scan #{s.id}</div>
              <div style={{ fontSize:11, color:'#6b7280', marginTop:2 }}>
                {new Date(s.timestamp).toLocaleString()}
              </div>
              <div style={{ display:'flex', gap:6, marginTop:6, flexWrap:'wrap' }}>
                <Chip label={`🌿 ${s.weed_count} weeds`} color="#f97316" bg="#f9731618"/>
                <Chip label={`🌱 ${s.crop_count} crops`} color="#4ade80" bg="#4ade8018"/>
                <Chip label={`${Math.round(s.avg_confidence*100)}%`} color="#a78bfa" bg="#a78bfa18"/>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display:'flex', flexDirection:'column', gap:8, alignItems:'center' }}>
              <button onClick={e=>handleDelete(e,s.id)}
                style={{ background:'#ef444418', border:'none', color:'#ef4444',
                  width:32, height:32, borderRadius:8, cursor:'pointer', fontSize:14 }}>🗑</button>
              <span style={{ color:'#6b7280', fontSize:16 }}>›</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Chip({ label, color, bg }) {
  return (
    <span style={{ fontSize:11, color, background:bg, padding:'2px 8px',
      borderRadius:20, fontWeight:600, border:`1px solid ${color}33` }}>{label}</span>
  )
}

function scanToCapture(s) {
  return {
    blob:        null,
    detections:  [],
    ms:          s.inference_ms,
    weedCount:   s.weed_count,
    cropCount:   s.crop_count,
    avgConf:     s.avg_confidence,
    snapshotB64: s.snapshot_b64 ?? null,
  }
}
