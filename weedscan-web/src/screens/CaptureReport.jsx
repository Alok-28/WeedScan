import React, { useEffect, useRef, useState } from 'react'
import { saveScan } from '../api.js'

export default function CaptureReport({ data, onBack }) {
  const canvasRef = useRef(null)

  const [snapUrl, setSnapUrl] = useState(null)
  const [rawUrl,  setRawUrl]  = useState(null)
  const [saved,   setSaved]   = useState(false)
  const [saving,  setSaving]  = useState(false)

  const weedCount = data?.weedCount ?? 0
  const cropCount = data?.cropCount ?? 0
  const ms        = data?.ms        ?? 0
  const avgConf   = data?.avgConf   ?? 0
  const dets      = data?.detections ?? []
  const total     = weedCount + cropCount
  const density   = total ? Math.round(weedCount / total * 100) : 0
  const timestamp = new Date().toLocaleString()

  // Show snapshot
  useEffect(() => {
    if (!data) return

    console.log('CaptureReport data:', {
      hasBlob: !!data.blob,
      hasSnapshotB64: !!data.snapshotB64,
      snapshotB64Length: data.snapshotB64?.length,
      snapshotB64Preview: data.snapshotB64?.substring(0, 30),
    })

    // From history — already have base64
    if (data.snapshotB64) {
      const b64 = data.snapshotB64
      const url = b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`
      console.log('Setting snapUrl from b64, length:', url.length)
      setSnapUrl(url)
      return
    }

    if (!data.blob) {
      console.log('No blob and no snapshotB64 — nothing to show')
      return
    }

    // Fresh capture — show instantly then annotate
    const url = URL.createObjectURL(data.blob)
    setRawUrl(url)
    setSnapUrl(url)

    const img = new Image()
    img.onload = () => {
      const c = canvasRef.current; if (!c) return
      c.width = img.width; c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      dets.forEach(d => {
        const col = d.label === 'weed' ? '#f97316' : '#4ade80'
        ctx.strokeStyle = col
        ctx.lineWidth   = Math.max(2, img.width / 200)
        ctx.strokeRect(d.x1, d.y1, d.x2 - d.x1, d.y2 - d.y1)
        const lbl = `${d.label} ${Math.round(d.confidence * 100)}%`
        ctx.font = `bold ${Math.max(12, img.width / 50)}px sans-serif`
        const tw = ctx.measureText(lbl).width
        ctx.fillStyle = 'rgba(0,0,0,.8)'
        ctx.fillRect(d.x1, d.y1 - 22, tw + 10, 22)
        ctx.fillStyle = col
        ctx.fillText(lbl, d.x1 + 5, d.y1 - 5)
      })
      const annotated = c.toDataURL('image/jpeg', 0.88)
      setSnapUrl(annotated)
      URL.revokeObjectURL(url)
      setRawUrl(null)
    }
    img.src = url
  }, [data])

  // Auto-save once — only after annotation is complete (snapUrl is a data: URL)
  useEffect(() => {
    if (saved || !snapUrl || data?.snapshotB64) return
    // Only save when we have a real base64 data URL, not a blob URL
    if (!snapUrl.startsWith('data:')) return
    setSaved(true)
    const b64 = snapUrl.split(',')[1]
    if (!b64 || b64.length < 1000) return   // sanity check — real image is large
    saveScan({
      weed_count:     weedCount,
      crop_count:     cropCount,
      avg_confidence: avgConf,
      inference_ms:   ms,
      snapshot_b64:   b64,
    })
  }, [snapUrl])

  // PDF
  async function generatePDF() {
    setSaving(true)
    try {
      const win = window.open('', '_blank')
      win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>WeedScan Report</title>
  <style>
    @page { margin: 20mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #fff;
      color: #1a1a1a;
      font-size: 13px;
      line-height: 1.5;
    }

    /* ── Header ── */
    .header {
      background: #0d1a0f;
      border-radius: 12px;
      padding: 20px 24px;
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .header-left h1 {
      font-size: 22px;
      font-weight: 800;
      color: #4ade80;
      letter-spacing: 0.5px;
    }
    .header-left p {
      font-size: 11px;
      color: #9ca3af;
      margin-top: 4px;
    }
    .header-badge {
      background: #1a2e1f;
      border: 1px solid #2d4a35;
      border-radius: 20px;
      padding: 6px 14px;
      font-size: 11px;
      color: #4ade80;
      font-weight: 700;
    }

    /* ── Snapshot ── */
    .snapshot-wrap {
      width: 100%;
      border-radius: 10px;
      overflow: hidden;
      border: 1.5px solid #e5e7eb;
      margin-bottom: 20px;
    }
    .snapshot-wrap img {
      width: 100%;
      display: block;
      max-height: 320px;
      object-fit: cover;
    }

    /* ── Section title ── */
    .section-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #6b7280;
      margin-bottom: 10px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #f3f4f6;
    }

    /* ── Stat grid ── */
    .stat-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 20px;
    }
    .stat-card {
      border: 1.5px solid #e5e7eb;
      border-radius: 10px;
      padding: 12px 14px;
      text-align: center;
    }
    .stat-card .icon { font-size: 18px; margin-bottom: 4px; }
    .stat-card .lbl {
      font-size: 10px;
      color: #9ca3af;
      text-transform: uppercase;
      letter-spacing: .5px;
      margin-bottom: 4px;
    }
    .stat-card .val { font-size: 24px; font-weight: 800; }
    .weed  { border-color: #fed7aa; background: #fff7ed; }
    .weed  .val { color: #f97316; }
    .crop  { border-color: #bbf7d0; background: #f0fdf4; }
    .crop  .val { color: #16a34a; }
    .dens  { border-color: #bfdbfe; background: #eff6ff; }
    .dens  .val { color: #2563eb; }
    .conf  { border-color: #ddd6fe; background: #faf5ff; }
    .conf  .val { color: #7c3aed; }

    /* ── Detail table ── */
    .detail-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    .detail-table tr:nth-child(even) { background: #f9fafb; }
    .detail-table td {
      padding: 9px 14px;
      border-bottom: 1px solid #f3f4f6;
      font-size: 13px;
    }
    .detail-table td:first-child { color: #6b7280; width: 50%; }
    .detail-table td:last-child  { font-weight: 700; text-align: right; }

    /* ── Weed density bar ── */
    .bar-wrap {
      background: #f3f4f6;
      border-radius: 6px;
      height: 10px;
      overflow: hidden;
      margin-top: 4px;
    }
    .bar-fill {
      height: 100%;
      border-radius: 6px;
      background: linear-gradient(90deg, #4ade80, #f97316);
      width: ${density}%;
    }

    /* ── Footer ── */
    .footer {
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1.5px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: #9ca3af;
    }
    .footer strong { color: #4ade80; }
  </style>
</head>
<body>

  <!-- Header -->
  <div class="header">
    <div class="header-left">
      <h1>🌿 WeedScan Report</h1>
      <p>${timestamp} &nbsp;·&nbsp; On-device AI Detection</p>
    </div>
    <div class="header-badge">⚡ Edge Computing</div>
  </div>

  <!-- Snapshot -->
  ${snapUrl ? `
  <div class="snapshot-wrap">
    <img src="${snapUrl}" alt="Scan snapshot"/>
  </div>` : ''}

  <!-- Detection Results -->
  <div class="section-title">Detection Results</div>
  <div class="stat-grid">
    <div class="stat-card weed">
      <div class="icon">🌿</div>
      <div class="lbl">Weeds</div>
      <div class="val">${weedCount}</div>
    </div>
    <div class="stat-card crop">
      <div class="icon">🌱</div>
      <div class="lbl">Crops</div>
      <div class="val">${cropCount}</div>
    </div>
    <div class="stat-card dens">
      <div class="icon">📊</div>
      <div class="lbl">Density</div>
      <div class="val">${density}%</div>
    </div>
    <div class="stat-card conf">
      <div class="icon">🎯</div>
      <div class="lbl">Confidence</div>
      <div class="val">${Math.round(avgConf*100)}%</div>
    </div>
  </div>

  <!-- Weed density bar -->
  <div style="margin-bottom:20px;">
    <div style="display:flex;justify-content:space-between;font-size:12px;color:#6b7280;margin-bottom:4px;">
      <span>Weed Density</span><span>${density}%</span>
    </div>
    <div class="bar-wrap"><div class="bar-fill"></div></div>
  </div>

  <!-- Details -->
  <div class="section-title">Scan Details</div>
  <table class="detail-table">
    <tr><td>Total Detections</td><td>${total}</td></tr>
    <tr><td>Inference Time</td><td>${ms} ms / frame</td></tr>
    <tr><td>Processing</td><td>100% On-device</td></tr>
    <tr><td>Scan Date</td><td>${timestamp}</td></tr>
  </table>

  <!-- Footer -->
  <div class="footer">
    <span>Generated by <strong>WeedScan</strong> &nbsp;·&nbsp; Vision-based Weed Detection</span>
    <span>Edge AI &nbsp;·&nbsp; No cloud required</span>
  </div>

  <script>
    window.onload = function() { setTimeout(function(){ window.print(); }, 500); }
  </script>
</body>
</html>`)
      win.document.close()
    } catch (e) { alert('PDF error: ' + e.message) }
    setSaving(false)
  }

  function handleShare() {
    const text = `🌿 WeedScan Report\n${timestamp}\n\nWeeds: ${weedCount} | Crops: ${cropCount}\nDensity: ${density}% | Confidence: ${Math.round(avgConf*100)}%\nInference: ${ms}ms\n\nGenerated by WeedScan`
    if (navigator.share) navigator.share({ title: 'WeedScan Report', text })
    else navigator.clipboard.writeText(text).then(() => alert('Copied!'))
  }

  function handleSaveImage() {
    if (!snapUrl) return
    const a = document.createElement('a')
    a.href = snapUrl
    a.download = `weedscan_${Date.now()}.jpg`
    a.click()
  }

  return (
    <div style={{ height:'100%', overflowY:'auto', background:'#0d1a0f' }}>

      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', gap:10, padding:'12px 14px',
        background:'#1a2e1f', borderBottom:'1px solid #2d4a35',
        position:'sticky', top:0, zIndex:10 }}>
        <button onClick={onBack}
          style={{ background:'none', border:'none', color:'#fff', fontSize:22, cursor:'pointer' }}>←</button>
        <span style={{ fontWeight:800, fontSize:17, flex:1, color:'#fff' }}>Scan Report</span>
        <span style={{ fontSize:11, color:'#9ca3af' }}>{timestamp}</span>
      </div>

      <canvas ref={canvasRef} style={{ display:'none' }}/>

      {/* Full-width snapshot — no height cap */}
      <div style={{ position:'relative', width:'100%', background:'#000' }}>
        {snapUrl ? (
          <img src={snapUrl}
            style={{ width:'100%', display:'block', objectFit:'contain' }}/>
        ) : (
          <div style={{ height:200, display:'flex', alignItems:'center',
            justifyContent:'center', color:'#6b7280', fontSize:13 }}>⏳ Loading…</div>
        )}
        {rawUrl && snapUrl && (
          <div style={{ position:'absolute', bottom:8, right:8, background:'rgba(0,0,0,.75)',
            color:'#4ade80', fontSize:11, padding:'3px 10px', borderRadius:20 }}>
            ✏️ Drawing boxes…
          </div>
        )}
      </div>

      <div style={{ padding:'14px 14px 90px' }}>

        {/* Stat grid */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:14 }}>
          <BigStat icon="🌿" label="Weeds"      value={weedCount}                     color="#f97316"/>
          <BigStat icon="🌱" label="Crops"       value={cropCount}                     color="#4ade80"/>
          <BigStat icon="📊" label="Density"     value={`${density}%`}                color="#60a5fa"/>
          <BigStat icon="🎯" label="Confidence"  value={`${Math.round(avgConf*100)}%`} color="#a78bfa"/>
        </div>

        {/* Detail rows — removed Model row */}
        <div style={{ background:'#1a2e1f', borderRadius:14, overflow:'hidden',
          border:'1px solid #2d4a35', marginBottom:16 }}>
          {[
            { k:'Inference Time',   v:`${ms} ms/frame` },
            { k:'Total Detections', v:total },
            { k:'Processing',       v:'100% On-device' },
            { k:'Timestamp',        v:timestamp },
          ].map(({ k, v }, i, arr) => (
            <div key={k} style={{ display:'flex', justifyContent:'space-between',
              alignItems:'center', padding:'12px 14px',
              borderBottom: i < arr.length - 1 ? '1px solid #2d4a35' : 'none' }}>
              <span style={{ fontSize:13, color:'#9ca3af' }}>{k}</span>
              <span style={{ fontSize:13, fontWeight:700, color:'#fff',
                textAlign:'right', maxWidth:'55%' }}>{v}</span>
            </div>
          ))}
        </div>

        {/* Buttons */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:10 }}>
          <ActionBtn icon="📄" label={saving ? 'Opening…' : 'Export PDF'}
            onClick={generatePDF} bg="#4ade80" color="#0d1a0f" disabled={saving}/>
          <ActionBtn icon="📤" label="Share"
            onClick={handleShare} bg="transparent" color="#4ade80" border="1.5px solid #4ade80"/>
        </div>
        <ActionBtn icon="💾" label="Save Image"
          onClick={handleSaveImage} bg="#1a2e1f" color="#fff" border="1px solid #2d4a35" full/>
      </div>
    </div>
  )
}

function BigStat({ icon, label, value, color }) {
  return (
    <div style={{ background:'#1a2e1f', borderRadius:14, padding:14,
      border:'1px solid #2d4a35', display:'flex', flexDirection:'column', gap:4 }}>
      <span style={{ fontSize:18 }}>{icon}</span>
      <span style={{ fontSize:11, color:'#9ca3af' }}>{label}</span>
      <span style={{ fontSize:28, fontWeight:800, color }}>{value}</span>
    </div>
  )
}

function ActionBtn({ icon, label, onClick, bg, color, border, disabled, full }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      width: full ? '100%' : undefined,
      padding:'13px 0', borderRadius:12, background:bg, color,
      border: border || 'none', fontSize:14, fontWeight:700,
      cursor: disabled ? 'not-allowed' : 'pointer',
      display:'flex', alignItems:'center', justifyContent:'center', gap:6,
      opacity: disabled ? 0.6 : 1,
    }}>
      <span>{icon}</span>{label}
    </button>
  )
}
