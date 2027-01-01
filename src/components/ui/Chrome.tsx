import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { live, useStore } from '../../hooks/useCharacterState'
import { goTo } from '../../hooks/useScrollProgress'
import type { SECTIONS } from '../../lib/director'
import { blip, toggleSound } from '../../lib/audio'

const LINKS: { id: (typeof SECTIONS)[number]; label: string; at: number[] }[] = [
  { id: 'home', label: 'Home', at: [0] },
  { id: 'firefly', label: 'Firefly', at: [1] },
  { id: 'sam', label: 'SAM', at: [2, 3] },
  { id: 'story', label: 'Story', at: [4] },
  { id: 'gallery', label: 'Gallery', at: [5] },
]

export function Navigation() {
  const section = useStore((s) => s.section)
  const muted = useStore((s) => s.muted)
  const explore = useStore((s) => s.explore)
  if (explore) return null
  return (
    <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-4 px-[clamp(1.25rem,5vw,5.5rem)] pt-4 md:pt-6">
      <nav aria-label="Sections" className="flex gap-4 sm:gap-7">
        {LINKS.map((l) => (
          <button key={l.id} className="ctl" aria-current={l.at.includes(section)} onClick={() => { blip(); goTo(l.id) }}>{l.label}</button>
        ))}
      </nav>
      <button className="ctl shrink-0" aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => void toggleSound()}>
        <svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M1 5.5h3L8.5 2v12L4 10.5H1z" />
          {muted ? <path d="M12.5 5.5l5 5m0-5l-5 5" /> : <path d="M12 5a4.5 4.5 0 010 6M14.7 2.8a8 8 0 010 10.4" />}
        </svg>
      </button>
    </header>
  )
}

/** Brackets and a bearing scale that close in as the armor arrives. */
export function Hud() {
  const el = useRef<HTMLDivElement>(null)
  const scale = useRef<SVGGElement>(null)
  useEffect(() => {
    let id = 0
    const loop = () => {
      const k = Math.max(0, (live.mix - 0.5) * 2)
      if (el.current) {
        el.current.style.opacity = (k * 0.75).toFixed(3)
        el.current.style.transform = `scale(${(1.06 - k * 0.06).toFixed(4)})`
      }
      scale.current?.setAttribute('transform', `translate(${(-(live.yaw + live.pointer.x * 0.2) * 60).toFixed(1)} 0)`)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])
  return (
    <div ref={el} className="hud" aria-hidden style={{ opacity: 0 }}>
      <i /><i /><i /><i />
      <svg className="absolute bottom-0 left-1/2 hidden w-64 -translate-x-1/2 md:block" viewBox="-128 0 256 12" stroke="currentColor">
        <g ref={scale}>{Array.from({ length: 81 }, (_, i) => <line key={i} x1={(i - 40) * 8} x2={(i - 40) * 8} y1={i % 5 ? 8 : 3} y2="12" strokeWidth=".7" />)}</g>
      </svg>
    </div>
  )
}

export function LoadingScreen() {
  const { status, progress } = useStore((s) => s.models.firefly)
  const booted = useStore((s) => s.booted)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const start = performance.now()
    const t = setInterval(() => { if (live.frames > 4 && performance.now() - start > 1100) { setReady(true); clearInterval(t) } }, 60)
    return () => clearInterval(t)
  }, [])
  const waiting = status === 'loading' || !ready
  useEffect(() => { if (!waiting) useStore.getState().set({ booted: true }) }, [waiting])
  const p = waiting ? Math.max(0.08, progress) : 1
  return (
    <AnimatePresence>
      {!booted && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-[#0d352f] text-[#f1f7ec]" exit={{ opacity: 0 }} transition={{ duration: 1.3, ease: 'easeInOut' }}>
          <div role="progressbar" aria-label="Loading" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100} className="relative size-40">
            <div className="absolute inset-0 m-auto size-3 rounded-full bg-[#ffe27a]" style={{ boxShadow: `0 0 ${20 + p * 60}px ${4 + p * 22}px rgb(255 214 96 / ${0.3 + p * 0.45})`, transition: 'box-shadow .5s' }} />
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" stroke="currentColor">
              <circle cx="50" cy="50" r="46" strokeOpacity=".18" strokeWidth=".6" />
              <motion.circle cx="50" cy="50" r="46" strokeWidth="1" animate={{ pathLength: p }} initial={{ pathLength: 0 }} transition={{ duration: 0.6 }} />
            </svg>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ScrollIndicator() {
  return (
    <button onClick={() => goTo('firefly')} aria-label="Scroll to meet Firefly" className="absolute bottom-[clamp(1.5rem,5vh,3.5rem)] right-[clamp(1.25rem,5vw,5.5rem)] hidden h-20 w-6 md:block">
      <span className="absolute left-1/2 top-0 h-full w-px bg-current opacity-30" />
      <motion.span className="absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-[#ffe27a] shadow-[0_0_14px_4px_rgb(255_214_96/.9)]" animate={{ top: ['0%', '90%'], opacity: [0, 1, 0] }} transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} />
    </button>
  )
}
