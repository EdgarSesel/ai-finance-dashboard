import React, { useRef, useState } from 'react'

export default function Sparkline({ data = [], width = 140, height = 36 }) {
  if (!data || data.length === 0) return null
  const normalized = data.map(d => (typeof d === 'number' ? { date: null, estimate: Number(d) } : { date: d.date || null, estimate: Number(d.estimate || 0) }))
  const vals = normalized.map(d => d.estimate)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const range = max - min || 1

  const ref = useRef(null)
  const [hover, setHover] = useState(null)

  const points = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * width
    const y = height - ((v - min) / range) * height
    return { x, y }
  })

  const ptsAttr = points.map(p => `${p.x},${p.y}`).join(' ')

  // trend: compare last vs first
  const trend = vals[vals.length - 1] - vals[0]
  const stroke = trend >= 0 ? '#2e7d32' : '#c62828' // green / red
  const fill = trend >= 0 ? 'rgba(46,125,50,0.12)' : 'rgba(198,40,40,0.12)'

  const handleMove = (e) => {
    const r = ref.current
    if (!r) return
    const rect = r.getBoundingClientRect()
    const x = e.clientX - rect.left
    // find nearest point index
    let nearest = 0
    let bestDist = Infinity
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(points[i].x - x)
      if (d < bestDist) { bestDist = d; nearest = i }
    }
    // position tooltip relative to the container (not fixed)
    setHover({ idx: nearest, x: points[nearest].x, y: points[nearest].y, data: normalized[nearest] })
  }

  const formatDate = (iso) => {
    if (!iso) return ''
    try {
      const d = new Date(iso)
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    } catch (e) {
      return iso
    }
  }

  return (
    <div style={{ position: 'relative', width, height }}>
      <svg ref={ref} width={width} height={height} viewBox={`0 0 ${width} ${height}`} onMouseMove={handleMove} onMouseLeave={() => setHover(null)}>
        {/* shaded area */}
        <polygon points={`${ptsAttr} ${width},${height} 0,${height}`} fill={fill} />
        <polyline fill="none" stroke={stroke} strokeWidth="2" points={ptsAttr} />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === (hover && hover.idx) ? 3.5 : 0} fill={stroke} />
        ))}
      </svg>
      {hover && hover.data && (
        <div style={{ position: 'absolute', left: hover.x + 8, top: Math.max(0, hover.y - 28), background: '#fff', padding: '6px 8px', borderRadius: 4, boxShadow: '0 1px 6px rgba(0,0,0,0.15)', pointerEvents: 'none', zIndex: 20000, transform: 'translateX(0)' }}>
          <div style={{ fontSize: 12, color: '#444' }}>{formatDate(hover.data.date)}</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: stroke }}>${hover.data.estimate.toFixed(2)}</div>
        </div>
      )}
      {/* small legend */}
      <div style={{ position: 'absolute', right: 0, bottom: -18, fontSize: 11, color: '#666', display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ display: 'inline-block', width: 10, height: 10, background: stroke, borderRadius: 2 }} />
        <span>{trend >= 0 ? 'Projected increase' : 'Projected decrease'}</span>
      </div>
    </div>
  )
}
