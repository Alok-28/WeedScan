import React, { useRef, useEffect, useState, useCallback } from 'react'
import { getHistory, deleteScan } from '../api.js'

const API = (() => {
  const h = window.location.hostname
  return (h === 'localhost' || h === '127.0.0.1')
    ? 'http://localhost:8000'
    : `http://${h}:8000`
})()

export default function LiveDetection({ onCapture }) {
  const videoRef   = useRef(null)
  const overlayRef = useRef(null)
  const captureRef = useRef(null)
  const streamRef  = useRef(null)
  const activeRef  = useRef(false)
  const fpsRef     = useRef({ count: 0, last: Date.now() })

  const [dets,    setDets]    = useState([])
  const [fps,     setFps]     = useState(0)
  const [ms,      setMs]      = useState(0)
  const [scanY,   setScanY]   = useState(0)
  const [camErr,  setCamErr]  = useState(null)
  const [ready,   setReady]   = useState(false)
  const [sheet,   setSheet]   = useState(false)   // recent scans drawer
  const [scans,   setScans]   = useState([])
  const [deleting, setDeleting] = useState(null)

  // ── Camera ────────────────────────────────────────────────────────────────
  useEffect(() => {
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        })
        streamRef.current = stream
        const v = videoRef.current
        v.srcObject = stream
        v.onloadedmetadata = () => { v.play(); setReady(true) }
      } catch (e) { setCamErr(e.message || 'Camera denied') }
    }
    start()
    return () => { activeRef.current = false; streamRef.current?.getTracks().forEach(t => t.stop()) }
  }, [])

  // ── Inference loop ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready) return
    activeRef.current = true
    async function loop() {
      if (!activeRef.current) return
      const v = videoRef.current, c = captureRef.current
      if (!v || !c || v.readyState < 2 || !v.videoWidth) { setTimeout(loop, 100); return }
      c.width = v.videoWidth; c.height = v.videoHeight
      c.getContext('2d').drawImage(v, 0, 0)
      c.toBlob(async blob => {
        if (!blob || !activeRef.current) return
        try {
          const fd = new FormData(); fd.append('file', blob, 'f.jpg')
          const r = await fetch(`${API}/detect`, { method: 'POST', body: fd })
          const { detections = [], inference_ms = 0 } = await r.json()
          if (!activeRef.current) return
          setDets(detections); setMs(inference_ms)
          const fc = fpsRef.current; fc.count++
          const now = Date.now()
          if (now - fc.last >= 1000) { setFps(fc.count); fc.count = 0; fc.last = now }
        } catch (_) {}
        if (activeRef.current) setTimeout(loop, 60)
      }, 'image/jpeg', 0.6)
    }
    loop()
    return () => { activeRef.current = false }
  }, [ready])

  // ── Draw overlay ──────────────────────────────────────────────────────────
  useEffect(() => {
    const ov = overlayRef.current; if (!ov) return
    const W = ov.offsetWidth  || window.innerWidth
    const H = ov.offsetHeight || (window.innerHeight - 108)
    if (W === 0 || H === 0) return
    ov.width = W; ov.height = H
    const ctx = ov.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    const vw = videoRef.current?.videoWidth || 640
    const vh = videoRef.current?.videoHeight || 480
    const sx = W / vw, sy = H / vh

    dets.forEach(d => {
      const col = d.label === 'weed' ? '#f97316' : '#4ade80'
      const x1 = d.x1*sx, y1 = d.y1*sy, x2 = d.x2*sx, y2 = d.y2*sy
      ctx.strokeStyle = col; ctx.lineWidth = 3
      ctx.strokeRect(x1, y1, x2-x1, y2-y1)
      const lbl = `${d.label} ${Math.round(d.confidence*100)}%`
      ctx.font = 'bold 12px sans-serif'
      const tw = ctx.measureText(lbl).width + 12
      ctx.fillStyle = 'rgba(0,0,0,.82)'; ctx.fillRect(x1, y1-22, tw, 22)
      ctx.fillStyle = col; ctx.fillText(lbl, x1+6, y1-6)
    })

    // Corner brackets
    const m = 24, l = 32; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 3
    ;[[m,m,1,1],[W-m,m,-1,1],[m,H-m,1,-1],[W-m,H-m,-1,-1]].forEach(([x,y,dx,dy]) => {
      ctx.beginPath(); ctx.moveTo(x+dx*l, y); ctx.lineTo(x, y); ctx.lineTo(x, y+dy*l); ctx.stroke()
    })
  }, [dets])

  // ── Scan line ─────────────────────────────────────────────────────────────
  useEffect(() => {
    let y = 0, dir = 1
    const id = setInterval(() => {
      const h = overlayRef.current?.offsetHeight || 400
      y += dir * 3; if (y > h || y < 0) dir *= -1; setScanY(y)
    }, 16)
    return () => clearInterval(id)
  }, [])

  // ── Load recent scans ─────────────────────────────────────────────────────
  const loadScans = useCallback(() => {
    getHistory().then(s => setScans(s.slice(0, 20))).catch(() => setScans([]))
  }, [])

  useEffect(() => { if (sheet) loadScans() }, [sheet])

  async function handleDelete(id) {
    setDeleting(id)
    await deleteScan(id)
    setScans(prev => prev.filter(s => s.id !== id))
    setDeleting(null)
  }

  // ── Capture ───────────────────────────────────────────────────────────────
  function handleCapture() {
    const v = videoRef.current
    const c = captureRef.current
    if (!c || !v) return

    // Grab current frame immediately at full resolution
    c.width  = v.videoWidth  || 640
    c.height = v.videoHeight || 480
    c.getContext('2d').drawImage(v, 0, 0)

    c.toBlob(blob => {
      const weedCount = dets.filter(d => d.label === 'weed').length
      const cropCount = dets.filter(d => d.label === 'crop').length
      const avgConf   = dets.length ? dets.reduce((a,d) => a+d.confidence, 0)/dets.length : 0
      onCapture({ blob, detections: dets, ms, weedCount, cropCount, avgConf })
    }, 'image/jpeg', 0.92)
  }

  const weedCount = dets.filter(d => d.label === 'weed').length
  const cropCount = dets.filter(d => d.label === 'crop').length

  // ── Camera error screen ───────────────────────────────────────────────────
  if (camErr) return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', alignItems:'center',
      justifyContent:'center', gap:12, padding:24, textAlign:'center' }}>
      <div style={{ fontSize:52 }}>📷</div>
      <div style={{ fontSize:17, fontWeight:700, color:'#f97316' }}>Camera Error</div>
      <div style={{ fontSize:13, color:'#9ca3af', lineHeight:1.7 }}>{camErr}</div>
      <div style={{ fontSize:12, color:'#9ca3af', background:'#1a2e1f', padding:14,
        borderRadius:12, lineHeight:2, border:'1px solid #2d4a35', textAlign:'left' }}>
        <b style={{ color:'#4ade80' }}>Fix in Chrome:</b><br/>
        Go to: <code style={{ color:'#60a5fa', fontSize:10 }}>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code><br/>
        Add <b style={{ color:'#4ade80' }}>http://192.168.1.8:5173</b><br/>
        Set <b>Enabled</b> → Relaunch
      </div>
    </div>
  )

  return (
    <div style={{ position:'relative', width:'100%', height:'100%', background:'#000', overflow:'hidden' }}>

      {/* Video */}
      <video ref={videoRef} muted playsInline autoPlay
        style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }}/>
      <canvas ref={captureRef} style={{ display:'none' }}/>

      {/* Overlay */}
      <canvas ref={overlayRef}
        style={{ position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none' }}/>

      {/* Scan line */}
      <div style={{ position:'absolute', left:0, right:0, top:scanY, height:2, pointerEvents:'none',
        background:'linear-gradient(90deg,transparent,#4ade8088,#4ade80,#4ade8088,transparent)' }}/>

      {/* LIVE badge */}
      <LiveBadge />

      {/* History button — top left */}
      <button onClick={() => setSheet(true)} style={{
        position:'absolute', top:10, left:10, background:'rgba(0,0,0,.65)',
        border:'1px solid #2d4a35', borderRadius:20, padding:'5px 12px',
        color:'#fff', fontSize:12, fontWeight:700, cursor:'pointer',
        display:'flex', alignItems:'center', gap:5,
      }}>
        🕒 Recent
      </button>

      {/* Stats strip — sits just above capture button */}
      <div style={{ position:'absolute', bottom:70, left:0, right:0,
        background:'rgba(13,26,15,0.92)', borderTop:'1px solid #2d4a35',
        display:'flex', padding:'6px 0' }}>
        {[
          { label:'Weeds', value:weedCount, color:'#f97316' },
          { label:'Crops', value:cropCount, color:'#4ade80'  },
          { label:'FPS',   value:fps,       color:'#4ade80'  },
          { label:'ms',    value:ms,        color:'#9ca3af'  },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ flex:1, textAlign:'center' }}>
            <div style={{ fontSize:20, fontWeight:800, color }}>{value}</div>
            <div style={{ fontSize:10, color:'#6b7280', marginTop:1 }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Capture button */}
      <button onClick={handleCapture} style={{
        position:'absolute', bottom:12, left:'50%', transform:'translateX(-50%)',
        width:54, height:54, borderRadius:'50%', background:'#4ade80',
        fontSize:22, border:'3px solid #fff', boxShadow:'0 0 20px #4ade8055',
        display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer',
      }}>📸</button>

      {/* ── Recent Scans Bottom Sheet ── */}
      {sheet && (
        <>
          {/* Backdrop */}
          <div onClick={() => setSheet(false)}
            style={{ position:'absolute', inset:0, background:'rgba(0,0,0,.55)', zIndex:20 }}/>

          {/* Sheet */}
          <div style={{ position:'absolute', bottom:0, left:0, right:0, zIndex:30,
            background:'#1a2e1f', borderRadius:'20px 20px 0 0',
            maxHeight:'72%', display:'flex', flexDirection:'column',
            border:'1px solid #2d4a35', borderBottom:'none' }}>

            {/* Sheet header */}
            <div style={{ display:'flex', alignItems:'center', padding:'14px 16px 10px',
              borderBottom:'1px solid #2d4a35' }}>
              <div style={{ width:36, height:4, background:'#2d4a35', borderRadius:2,
                position:'absolute', top:8, left:'50%', transform:'translateX(-50%)' }}/>
              <span style={{ fontWeight:800, fontSize:16, color:'#fff', flex:1 }}>🕒 Recent Scans</span>
              <span style={{ fontSize:12, color:'#6b7280' }}>{scans.length} scans</span>
              <button onClick={() => setSheet(false)}
                style={{ background:'none', border:'none', color:'#9ca3af',
                  fontSize:20, cursor:'pointer', marginLeft:10 }}>✕</button>
            </div>

            {/* Scan list */}
            <div style={{ overflowY:'auto', flex:1, padding:'8px 12px 20px' }}>
              {scans.length === 0 ? (
                <div style={{ textAlign:'center', padding:'30px 0', color:'#6b7280', fontSize:13 }}>
                  No scans yet — tap 📸 to capture
                </div>
              ) : scans.map(s => (
                <ScanRow key={s.id} scan={s} deleting={deleting === s.id}
                  onDelete={() => handleDelete(s.id)}
                  onOpen={() => {
                    setSheet(false)
                    onCapture({
                      blob: null, detections: [],
                      ms:          s.inference_ms,
                      weedCount:   s.weed_count,
                      cropCount:   s.crop_count,
                      avgConf:     s.avg_confidence,
                      snapshotB64: s.snapshot_b64 ?? null,
                    })
                  }}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ── Scan row ──────────────────────────────────────────────────────────────────
function ScanRow({ scan: s, onDelete, deleting, onOpen }) {
  const [confirm, setConfirm] = useState(false)

  return (
    <div style={{ display:'flex', gap:10, alignItems:'center', padding:'10px 4px',
      borderBottom:'1px solid #2d4a35' }}>

      {/* Thumbnail — tap to open report */}
      <div onClick={onOpen} style={{ width:56, height:56, borderRadius:10, overflow:'hidden',
        background:'#0d1a0f', flexShrink:0, border:'1px solid #2d4a35', cursor:'pointer' }}>
        {s.snapshot_b64
          ? <img src={`data:image/jpeg;base64,${s.snapshot_b64}`}
              style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
          : <div style={{ width:'100%', height:'100%', display:'flex',
              alignItems:'center', justifyContent:'center', fontSize:22 }}>🌿</div>
        }
      </div>

      {/* Info — tap to open report */}
      <div onClick={onOpen} style={{ flex:1, minWidth:0, cursor:'pointer' }}>
        <div style={{ fontWeight:700, fontSize:13, color:'#fff' }}>Scan #{s.id}</div>
        <div style={{ fontSize:10, color:'#6b7280', marginTop:1 }}>
          {new Date(s.timestamp).toLocaleString()}
        </div>
        <div style={{ display:'flex', gap:5, marginTop:5 }}>
          <span style={{ fontSize:10, color:'#f97316', background:'#f9731618',
            padding:'1px 7px', borderRadius:20, fontWeight:700 }}>🌿 {s.weed_count}</span>
          <span style={{ fontSize:10, color:'#4ade80', background:'#4ade8018',
            padding:'1px 7px', borderRadius:20, fontWeight:700 }}>🌱 {s.crop_count}</span>
          <span style={{ fontSize:10, color:'#a78bfa', background:'#a78bfa18',
            padding:'1px 7px', borderRadius:20, fontWeight:700 }}>
            {Math.round(s.avg_confidence*100)}%
          </span>
        </div>
      </div>

      {/* Open arrow */}
      <div onClick={onOpen} style={{ color:'#4ade80', fontSize:18, cursor:'pointer', padding:'0 4px' }}>›</div>

      {/* Delete */}
      {!confirm ? (
        <button onClick={() => setConfirm(true)}
          style={{ background:'#ef444418', border:'1px solid #ef444433', color:'#ef4444',
            width:34, height:34, borderRadius:8, cursor:'pointer', fontSize:14,
            display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          🗑
        </button>
      ) : (
        <div style={{ display:'flex', gap:4, flexShrink:0 }}>
          <button onClick={() => { onDelete(); setConfirm(false) }} disabled={deleting}
            style={{ background:'#ef4444', border:'none', color:'#fff',
              padding:'5px 10px', borderRadius:8, fontSize:11, fontWeight:700, cursor:'pointer' }}>
            {deleting ? '…' : 'Yes'}
          </button>
          <button onClick={() => setConfirm(false)}
            style={{ background:'#2d4a35', border:'none', color:'#9ca3af',
              padding:'5px 10px', borderRadius:8, fontSize:11, cursor:'pointer' }}>
            No
          </button>
        </div>
      )}
    </div>
  )
}

// ── Live badge ────────────────────────────────────────────────────────────────
function LiveBadge() {
  const [on, setOn] = useState(true)
  useEffect(() => { const id = setInterval(() => setOn(v => !v), 700); return () => clearInterval(id) }, [])
  return (
    <div style={{ position:'absolute', top:10, right:10, background:'rgba(0,0,0,.7)',
      border:'1px solid #2d4a35', borderRadius:20, padding:'4px 12px',
      display:'flex', alignItems:'center', gap:6, fontSize:12, fontWeight:700, color:'#fff' }}>
      <div style={{ width:8, height:8, borderRadius:'50%',
        background: on ? '#4ade80' : '#1a2e1f', transition:'background .3s' }}/>
      LIVE
    </div>
  )
}
