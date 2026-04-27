import React, { useState } from 'react'
import LiveDetection  from './screens/LiveDetection.jsx'
import Analytics      from './screens/Analytics.jsx'
import CaptureReport  from './screens/CaptureReport.jsx'
import ScanReports    from './screens/ScanReports.jsx'

const NAV = [
  { id: 'live',    label: 'Live',    icon: '📷' },
  { id: 'reports', label: 'Reports', icon: '📋' },
  { id: 'analytics',label:'Analytics',icon:'📊' },
]

export default function App() {
  const [screen,  setScreen]  = useState('live')
  const [capture, setCapture] = useState(null)

  function openCapture(data) { setCapture(data); setScreen('capture') }

  // When viewing a report from ScanReports, convert DB row → capture format
  function openReportFromHistory(scan) {
    setCapture({
      blob: null,
      detections: [],
      ms:        scan.inference_ms,
      weedCount: scan.weed_count,
      cropCount: scan.crop_count,
      avgConf:   scan.avg_confidence,
      snapshotB64: scan.snapshot_b64,
    })
    setScreen('capture')
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', width:'100%',
      height:'100vh', maxHeight:'100svh',
      background:'#0d1a0f', overflow:'hidden',
      fontFamily:'-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif' }}>

      {/* Top bar */}
      <div style={{ flexShrink:0, height:50, background:'#1a2e1f',
        borderBottom:'1px solid #2d4a35', display:'flex', alignItems:'center', padding:'0 14px', gap:8 }}>
        <span style={{ fontSize:22 }}>🌿</span>
        <span style={{ flex:1, fontSize:18, fontWeight:800, color:'#4ade80', letterSpacing:.5 }}>WeedScan</span>
        <span style={{ fontSize:11, color:'#9ca3af', background:'#0d1a0f',
          padding:'3px 10px', borderRadius:20, border:'1px solid #2d4a35' }}>⚡ On-device</span>
      </div>

      {/* Body */}
      <div style={{ flex:1, overflow:'hidden', position:'relative', minHeight:0 }}>
        {screen === 'live'     && <LiveDetection onCapture={openCapture}/>}
        {screen === 'reports'  && <ScanReports   onViewReport={openReportFromHistory}/>}
        {screen === 'analytics'&& <Analytics/>}
        {screen === 'capture'  && <CaptureReport data={capture} onBack={() => setScreen('live')}/>}
      </div>

      {/* Bottom nav */}
      {screen !== 'capture' && (
        <div style={{ flexShrink:0, height:58, background:'#1a2e1f',
          borderTop:'1px solid #2d4a35', display:'flex' }}>
          {NAV.map(({ id, label, icon }) => {
            const active = screen === id
            return (
              <button key={id} onClick={() => setScreen(id)} style={{
                flex:1, background:'none', border:'none',
                borderTop: active ? '2px solid #4ade80' : '2px solid transparent',
                display:'flex', flexDirection:'column', alignItems:'center',
                justifyContent:'center', gap:2, cursor:'pointer',
                color: active ? '#4ade80' : '#6b7280', transition:'color .2s',
              }}>
                <span style={{ fontSize:20 }}>{icon}</span>
                <span style={{ fontSize:10, fontWeight:600 }}>{label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
