// Auto-detect: if running on PC use localhost, if on phone use PC's WiFi IP
const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
const BASE = isLocal ? 'http://localhost:8000' : `http://192.168.1.8:8000`

export async function detect(blob) {
  const fd = new FormData()
  fd.append('file', blob, 'frame.jpg')
  const r = await fetch(`${BASE}/detect`, { method: 'POST', body: fd })
  return r.json()
}

export async function saveScan(payload) {
  const r = await fetch(`${BASE}/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return r.json()
}

export async function getHistory() {
  const r = await fetch(`${BASE}/history`)
  return r.json()
}

export async function getAnalytics(days = 7) {
  const r = await fetch(`${BASE}/analytics?days=${days}`)
  return r.json()
}

export async function deleteScan(id) {
  await fetch(`${BASE}/history/${id}`, { method: 'DELETE' })
}
