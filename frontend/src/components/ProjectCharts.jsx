import { useRef, useState } from 'react'

export const PALETTE = ['#3b82f6', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']

// A ring chart with a legend.
export function Donut({ data, size = 140, thickness = 22, center, sub }) {
    const [rotation, setRotation] = useState(0)
    const [active, setActive] = useState(null)
    const drag = useRef(null)
    const total = data.reduce((t, d) => t + d.value, 0)
    const r = (size - thickness) / 2
    const c = 2 * Math.PI * r
    let offset = 0

    function beginRotate(event) {
        drag.current = { x: event.clientX, rotation }
        event.currentTarget.setPointerCapture?.(event.pointerId)
    }
    function rotate(event) {
        if (!drag.current) return
        const delta = event.clientX - drag.current.x
        setRotation(drag.current.rotation + delta * 0.8)
    }
    function stopRotate() { drag.current = null }

    return (
        <div className="flex items-center gap-4 flex-wrap">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}
                className="shrink-0 cursor-grab active:cursor-grabbing select-none"
                style={{ touchAction: 'none' }} role="img" aria-label="Interactive project analytics doughnut chart"
                onPointerDown={beginRotate} onPointerMove={rotate} onPointerUp={stopRotate}
                onPointerCancel={stopRotate} onLostPointerCapture={stopRotate}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-soft)" strokeWidth={thickness} />
                <g transform={`rotate(${rotation} ${size / 2} ${size / 2})`}>
                    {total > 0 && data.map((d, i) => {
                        const len = (d.value / total) * c
                        const el = (
                            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color || PALETTE[i % PALETTE.length]}
                                strokeWidth={active === i ? thickness + 7 : thickness}
                                strokeOpacity={active === null || active === i ? 1 : 0.28}
                                strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
                                transform={`rotate(-90 ${size / 2} ${size / 2})`}>
                                <title>{`${d.label}: ${d.value} (${total ? Math.round(d.value / total * 100) : 0}%)`}</title>
                            </circle>
                        )
                        offset += len
                        return el
                    })}
                </g>
                <text x="50%" y={sub ? '47%' : '52%'} textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor">{center ?? total}</text>
                {sub && <text x="50%" y="63%" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.6">{sub}</text>}
            </svg>
            <div className="min-w-0">
                <ul className="text-sm space-y-1">
                    {data.map((d, i) => (
                        <li key={i}>
                            <button type="button" onClick={() => setActive(active === i ? null : i)}
                                aria-pressed={active === i}
                                className="flex items-center gap-2 text-left rounded px-1 py-0.5 hover:bg-black/5 dark:hover:bg-white/5">
                                <span className="w-3 h-3 rounded-sm inline-block shrink-0" style={{ backgroundColor: d.color || PALETTE[i % PALETTE.length], opacity: active === null || active === i ? 1 : 0.35 }} />
                                <span>{d.label}</span><b className="ml-1">{d.value} · {total ? Math.round(d.value / total * 100) : 0}%</b>
                            </button>
                        </li>
                    ))}
                </ul>
                <div className="flex flex-wrap gap-3 mt-2 text-xs">
                    <span className="theme-text-muted">Drag chart to rotate · Select a legend item to highlight</span>
                    <button type="button" className="underline font-semibold" onClick={() => { setRotation(0); setActive(null) }}>Reset view</button>
                </div>
            </div>
        </div>
    )
}

// Horizontal bars, one per row.
export function HBars({ data, max, suffix = '' }) {
    const top = max || Math.max(1, ...data.map((d) => d.value))
    return (
        <div className="space-y-2">
            {data.map((d, i) => (
                <div key={i} title={`${d.label}: ${d.value}${suffix}`} className="flex items-center gap-3 text-sm">
                    <span className="w-40 shrink-0 truncate">{d.label}</span>
                    <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-soft)' }}>
                        <div className="h-full rounded-full" style={{ width: `${(d.value / top) * 100}%`, backgroundColor: d.color || PALETTE[i % PALETTE.length] }} />
                    </div>
                    <span className="w-14 text-right font-semibold">{d.value}{suffix}</span>
                </div>
            ))}
        </div>
    )
}

// Vertical bars.
export function Columns({ data, height = 120 }) {
    const top = Math.max(1, ...data.map((d) => d.value))
    return (
        <div className="flex items-end gap-4" style={{ height: height + 34 }}>
            {data.map((d, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                    <span className="text-xs font-semibold mb-1">{d.value}</span>
                    <div className="w-full max-w-[44px] rounded-t-md" style={{ height: `${(d.value / top) * height}px`, minHeight: d.value > 0 ? 4 : 0, backgroundColor: d.color || PALETTE[i % PALETTE.length] }} />
                    <span className="text-[10px] theme-text-muted mt-1 text-center leading-tight">{d.label}</span>
                </div>
            ))}
        </div>
    )
}

// A single progress ring with a number in the middle.
export function Ring({ value, total, label, size = 120 }) {
    const thickness = 12
    const r = (size - thickness) / 2
    const c = 2 * Math.PI * r
    const share = total > 0 ? value / total : 0
    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-soft)" strokeWidth={thickness} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={thickness} strokeLinecap="round"
                    strokeDasharray={`${share * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            <text x="50%" y="48%" textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor">{value}/{total}</text>
            <text x="50%" y="64%" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.6">{label}</text>
        </svg>
    )
}

// Interactive monthly supervision trend. Hover each point to inspect its exact value.
export function TrendLine({ data = [], series = [{ key: 'meetings', label: 'Meetings', color: '#3b82f6' }] }) {
    if (!data.length) return <p className="text-sm theme-text-muted">No meeting trend is available for this session yet.</p>
    const width = Math.max(420, data.length * 76), height = 210, pad = { left: 34, right: 18, top: 16, bottom: 38 }
    const max = Math.max(1, ...data.flatMap(d => series.map(s => Number(d[s.key] || 0))))
    const x = i => pad.left + i * ((width - pad.left - pad.right) / Math.max(1, data.length - 1))
    const y = v => height - pad.bottom - (Number(v || 0) / max) * (height - pad.top - pad.bottom)
    return <div className="w-full overflow-x-auto">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly supervision meeting trend">
            {[0, .25, .5, .75, 1].map(t => <g key={t}><line x1={pad.left} x2={width-pad.right} y1={y(max*t)} y2={y(max*t)} stroke="currentColor" opacity=".12" /><text x={pad.left-7} y={y(max*t)+4} textAnchor="end" fontSize="10" fill="currentColor" opacity=".65">{Math.round(max*t)}</text></g>)}
            {series.map(s => <g key={s.key}>
                <polyline fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={data.map((d,i)=>`${x(i)},${y(d[s.key])}`).join(' ')} />
                {data.map((d,i)=><circle key={i} cx={x(i)} cy={y(d[s.key])} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2"><title>{`${d.month} · ${s.label}: ${d[s.key]}`}</title></circle>)}
            </g>)}
            {data.map((d,i)=><text key={i} x={x(i)} y={height-12} textAnchor="middle" fontSize="10" fill="currentColor" opacity=".7">{d.month}</text>)}
        </svg>
        <div className="flex flex-wrap gap-4 text-xs mt-2">{series.map(s=><span key={s.key} className="inline-flex items-center gap-2"><i className="w-3 h-3 rounded-full" style={{background:s.color}} />{s.label}</span>)}</div>
    </div>
}
