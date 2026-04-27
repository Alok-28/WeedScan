import React, { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { getAnalytics } from '../api.js'

const TABS = [{ label: 'Today', days: 1 }, { label: '7 Days', days: 7 }, { label: '30 Days', days: 30 }]

export default function Analytics() {
  const [tab,  setTab]  = useState(1)
  const [data, setData] = useState(null)

  useEffect(() => {
    getAnalytics(TABS[tab].days).then(setData).catch(() => setData(null))
  }, [tab])

  const insights = data ? buildInsights(data) : []
  const totalScans = data?.chart?.length ?? 0

  return (
    <div style={{ height: '100%', overflowY: 'auto', background: '#0d1a0f' }}>
      <div style={{ padding: '14px 14px 90px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* ── Time filter tabs ── */}
        <div style={{ display: 'flex', background: '#1a2e1f', borderRadius: 14,
          padding: 4, gap: 4, border: '1px solid #2d4a35' }}>
          {TABS.map((t, i) => (
            <button key={i} onClick={() => setTab(i)} style={{
              flex: 1, padding: '9px 0', borderRadius: 10,
              fontSize: 13, fontWeight: 700, border: 'none', cursor: 'pointer',
              background: tab === i ? '#4ade80' : 'transparent',
              color: tab === i ? '#0d1a0f' : '#9ca3af',
              transition: 'all .2s',
            }}>{t.label}</button>
          ))}
        </div>

        {/* ── Stat cards 2×2 ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <StatCard
            icon="🌿" label="Total Weeds"
            value={data?.total_weeds ?? 0}
            color="#f97316" accent="#f97316"
          />
          <StatCard
            icon="🎯" label="Avg Confidence"
            value={data ? `${Math.round(data.avg_confidence * 100)}%` : '0%'}
            color="#4ade80" accent="#4ade80"
          />
          <StatCard
            icon="⚡" label="Avg Inference"
            value={data ? `${data.avg_inference_ms}ms` : '0ms'}
            color="#60a5fa" accent="#60a5fa"
          />
          <StatCard
            icon="📸" label="Total Scans"
            value={data?.chart?.reduce((a, b) => a + (b.weeds + b.crops > 0 ? 1 : 0), 0) ?? 0}
            color="#a78bfa" accent="#a78bfa"
          />
        </div>

        {/* ── Bar chart ── */}
        <div style={{ background: '#1a2e1f', borderRadius: 14, padding: 16,
          border: '1px solid #2d4a35' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 14 }}>
            Weeds vs Crops per Day
          </div>
          {data?.chart?.length ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.chart} margin={{ top: 0, right: 0, left: -24, bottom: 0 }}>
                <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 10 }}
                  tickFormatter={d => d.slice(5)} />
                <YAxis tick={{ fill: '#6b7280', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ background: '#1f3526', border: '1px solid #2d4a35',
                    borderRadius: 8, color: '#fff', fontSize: 12 }}
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: '#9ca3af', paddingTop: 8 }} />
                <Bar dataKey="weeds" fill="#f97316" radius={[4, 4, 0, 0]} name="Weeds" />
                <Bar dataKey="crops"  fill="#4ade80" radius={[4, 4, 0, 0]} name="Crops" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: 200, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <span style={{ fontSize: 48 }}>📊</span>
              <span style={{ fontSize: 13, color: '#6b7280' }}>No data yet — start scanning!</span>
            </div>
          )}
        </div>

        {/* ── Inference speed ── */}
        <div style={{ background: '#1a2e1f', borderRadius: 14, padding: 16,
          border: '1px solid #2d4a35' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 14, color: '#9ca3af' }}>Inference Speed</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#60a5fa' }}>
              {data?.avg_inference_ms ?? 0} ms/frame
            </span>
          </div>
          <div style={{ height: 6, background: '#0d1a0f', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{
              height: '100%', borderRadius: 3,
              background: 'linear-gradient(90deg, #4ade80, #60a5fa)',
              width: `${Math.min((data?.avg_inference_ms || 0) / 200 * 100, 100)}%`,
              transition: 'width .6s ease',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5 }}>
            <span style={{ fontSize: 10, color: '#6b7280' }}>Fast (0ms)</span>
            <span style={{ fontSize: 10, color: '#6b7280' }}>Slow (200ms)</span>
          </div>
        </div>

        {/* ── Insights ── */}
        <div style={{ background: '#1a2e1f', borderRadius: 14, padding: 16,
          border: '1px solid #2d4a35' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 12,
            display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>💡</span> Insights
          </div>
          {insights.length ? insights.map((t, i) => (
            <div key={i} style={{
              fontSize: 13, color: '#d1fae5', marginBottom: 10, lineHeight: 1.6,
              padding: '10px 12px', background: '#0d1a0f', borderRadius: 10,
              borderLeft: '3px solid #4ade80',
            }}>{t}</div>
          )) : (
            <div style={{ fontSize: 13, color: '#6b7280', textAlign: 'center', padding: '8px 0' }}>
              Capture more scans to generate insights
            </div>
          )}
        </div>

      </div>
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color, accent }) {
  return (
    <div style={{ background: '#1a2e1f', borderRadius: 14, padding: '14px 14px 12px',
      border: '1px solid #2d4a35', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 22 }}>{icon}</span>
      <span style={{ fontSize: 11, color: '#9ca3af' }}>{label}</span>
      <span style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1 }}>{value}</span>
      {/* Colored underline accent */}
      <div style={{ height: 3, width: 32, borderRadius: 2, background: accent, marginTop: 2 }} />
    </div>
  )
}

// ── Insights builder ──────────────────────────────────────────────────────────
function buildInsights(data) {
  const out = []
  if (!data.chart?.length) return out

  const peak = data.chart.reduce((a, b) => b.weeds > a.weeds ? b : a, data.chart[0])
  if (peak.weeds > 0)
    out.push(`🌿 Weed density peaked on ${peak.date} with ${peak.weeds} weeds detected.`)

  const avgW = data.chart.reduce((a, b) => a + b.weeds, 0) / data.chart.length
  out.push(`📊 Average ${avgW.toFixed(1)} weeds detected per day in this period.`)

  const conf = Math.round(data.avg_confidence * 100)
  out.push(`🎯 Model confidence averaging ${conf}% — ${conf > 70 ? 'excellent' : conf > 50 ? 'good' : 'needs improvement'}.`)

  if (data.chart.length >= 4) {
    const half  = Math.floor(data.chart.length / 2)
    const first = data.chart.slice(0, half).reduce((a, b) => a + b.weeds, 0) / half
    const last  = data.chart.slice(half).reduce((a, b) => a + b.weeds, 0) / (data.chart.length - half)
    if (last > first * 1.1)      out.push('📈 Weed count is trending upward — consider treatment soon.')
    else if (last < first * 0.9) out.push('📉 Weed count is trending downward — great progress!')
    else                          out.push('➡️ Weed count is stable over this period.')
  }

  return out
}
