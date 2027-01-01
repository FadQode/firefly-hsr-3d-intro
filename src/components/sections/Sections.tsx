import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CHARACTERS, SLOTS } from '../../config/characters'
import { GIRL, STORY, type Beat } from '../../config/story'
import { useStore } from '../../hooks/useCharacterState'
import { goTo } from '../../hooks/useScrollProgress'
import { blip } from '../../lib/audio'
import type { SECTIONS } from '../../lib/director'
import { ScrollIndicator } from '../ui/Chrome'
import { AngleControls, CharacterSwitcher, ClipList, FaceList, GalleryControls, TouchButton } from '../ui/ModelControls'

function Section({ id, screens, className = '', children }: { id: (typeof SECTIONS)[number]; screens: number; className?: string; children: ReactNode }) {
  return <section id={id} style={{ height: `${screens * 100}svh` }}><div className={`panel flex ${className}`}>{children}</div></section>
}

const ease = [0.2, 0.7, 0.2, 1] as const
function BeatText({ beat }: { beat: Beat }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div key={beat.title} initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, filter: 'blur(6px)' }} transition={{ duration: 0.55, ease }}>
        <h2 className="head">{beat.title}</h2>
        <p className="copy mt-5">{beat.text}</p>
      </motion.div>
    </AnimatePresence>
  )
}

export function HeroSection() {
  return (
    <Section id="home" screens={1.7} className="low flex-col justify-end">
      <div className="flex items-end gap-[clamp(.8rem,1.6vw,1.8rem)]">
        <h1 className="her text-[clamp(2.9rem,8vw,8.6rem)]" data-r>FIREFLY</h1>
        <p lang="zh" className="pb-[.5vw] text-[clamp(1.05rem,1.8vw,1.9rem)] leading-none tracking-[.2em] [writing-mode:vertical-rl]" data-r>流萤</p>
      </div>
      <p className="mt-5 max-w-sm text-[clamp(1.05rem,1.5vw,1.35rem)] leading-snug" data-r>A girl who dreams of living beneath the stars.</p>
      <ScrollIndicator />
    </Section>
  )
}

export function FireflySection() {
  const beat = useStore((s) => (s.section === 1 ? s.beat : 0))
  const ready = useStore((s) => s.models.firefly.status === 'ready')
  return (
    <Section id="firefly" screens={4} className="flex-col justify-end md:items-end md:justify-center">
      <div className="w-full md:w-[min(38vw,32rem)]">
        <div className="md:min-h-[17rem]"><BeatText beat={GIRL[beat]} /></div>
        {ready && (
          <div className="low mt-5 md:mt-8" data-r>
            <div className="flex flex-wrap gap-x-5"><TouchButton slot="firefly" /><AngleControls /></div>
            <div className="mt-2 hidden md:block"><ClipList slot="firefly" /><FaceList slot="firefly" /></div>
          </div>
        )}
      </div>
    </Section>
  )
}

export function SAMSection() {
  const active = useStore((s) => s.hotspot)
  const ready = useStore((s) => s.models.sam.status === 'ready')
  const spot = CHARACTERS.sam.hotspots.find((h) => h.id === active)
  return (
    <Section id="sam" screens={2.4} className="flex-col justify-end">
      <h2 className="armor text-[clamp(6rem,21vw,23rem)]" data-r>SAM</h2>
      <p className="mt-3 text-[clamp(1.3rem,2.2vw,2.2rem)] font-semibold leading-tight [font-stretch:82%]" data-r>Molten Knight</p>
      <div className="mt-2 min-h-[5.5rem] max-w-md">
        <AnimatePresence mode="wait">
          <motion.p key={active ?? 'intro'} className="copy" aria-live="polite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            {spot ? <><strong className="text-[var(--ink)]">{spot.label}.</strong> {spot.text}</> : 'An armor forged for destruction.'}
          </motion.p>
        </AnimatePresence>
      </div>
      {ready && (
        <div className="low mt-1 flex flex-wrap gap-x-5" role="group" aria-label="Parts of the armor">
          <TouchButton slot="sam" />
          {CHARACTERS.sam.hotspots.map((h) => (
            <button key={h.id} className="ctl" aria-pressed={active === h.id} onClick={() => { blip(); useStore.getState().set({ hotspot: active === h.id ? null : h.id }) }}>{h.label}</button>
          ))}
        </div>
      )}
    </Section>
  )
}

export function DualitySection() {
  return (
    <Section id="duality" screens={2.4} className="flex-col items-center justify-between text-center">
      <h2 className="head max-w-[16em] !text-[clamp(1.6rem,3vw,2.9rem)]" data-r>Two identities. One soul. A wish to live.</h2>
      <div className="low" data-r><CharacterSwitcher /></div>
    </Section>
  )
}

export function StorySection() {
  const beat = useStore((s) => (s.section === 4 ? s.beat : s.section > 4 ? STORY.length - 1 : 0))
  const jump = (i: number) => {
    const el = document.getElementById('story')!
    blip()
    scrollTo({ top: el.offsetTop + ((el.offsetHeight - innerHeight) * (i + 0.5)) / STORY.length })
  }
  return (
    <Section id="story" screens={7} className="flex-col justify-end md:justify-center">
      <div className="md:min-h-[19rem] md:w-[min(42vw,36rem)]"><BeatText beat={STORY[beat]} /></div>
      <ol className="mt-6 flex w-full max-w-xl items-center md:mt-10" aria-label="Story timeline">
        {STORY.map((s, i) => (
          <li key={s.title} className="flex grow items-center last:grow-0">
            <button onClick={() => jump(i)} aria-label={s.title} aria-current={i === beat ? 'step' : undefined} className="group grid size-8 shrink-0 place-items-center">
              <span className={`rounded-full bg-current transition-all duration-500 ${i === beat ? 'size-3.5' : i < beat ? 'size-2' : 'size-2 opacity-35 group-hover:opacity-80'}`} />
            </button>
            {i < STORY.length - 1 && <span className="h-px grow origin-left bg-current transition-opacity duration-500" style={{ opacity: i < beat ? 0.8 : 0.25 }} />}
          </li>
        ))}
      </ol>
    </Section>
  )
}

export function GallerySection() {
  return (
    <Section id="gallery" screens={2.4} className="flex-col justify-between">
      <p className="copy hidden md:block" data-r>Drag to turn. Hold Ctrl and scroll to zoom. Stroke her hair to pat her, or click SAM to salute.</p>
      <p className="copy md:hidden" data-r>Swipe sideways to turn. Pinch to zoom. Rub her head, or tap SAM.</p>
      <div className="low" data-r><GalleryControls /></div>
    </Section>
  )
}

function Credits() {
  const models = useStore((s) => s.models)
  const ready = SLOTS.filter((s) => models[s].status === 'ready')
  // Characters that share a credit share a line.
  const groups = ready.filter((s, i) => !models[s].credit || ready.findIndex((o) => models[o].credit === models[s].credit) === i)
  return (
    <>
      {groups.map((s) => {
        const c = models[s].credit
        const who = c ? ready.filter((o) => models[o].credit === c) : [s]
        const text = c ? [c.title && `“${c.title}”`, c.author && `by ${c.author}`, c.license].filter(Boolean).join(', ') : 'supplied by the visitor, no credit embedded in the file'
        const href = c?.source && /^https?:/.test(c.source) ? c.source : undefined
        const link = (t: string) => href ? <a className="underline underline-offset-4" href={href} target="_blank" rel="noreferrer noopener">{t}</a> : t
        return (
          <p key={s}>
            {who.map((o) => CHARACTERS[o].name).join(' and ')} 3D model{who.length > 1 && 's'}: {c?.sharedBy ? text : link(text)}.
            {c?.sharedBy && <> Files shared by {link(c.sharedBy)}.</>}
            {c?.changes && <> {c.changes}.</>}
          </p>
        )
      })}
    </>
  )
}

export function ClosingSection() {
  return (
    <Section id="closing" screens={2} className="flex-col justify-end md:justify-between">
      <div className="md:mt-[14vh] md:max-w-[46vw]">
        <p className="text-[clamp(1.15rem,2vw,1.9rem)] leading-snug text-[var(--soft)]" data-r>Even if I was created to be a weapon...</p>
        <p className="her mt-4 text-[clamp(2.4rem,6vw,6.2rem)]" data-r>I still want to live.</p>
        <button className="ctl mt-6" data-r onClick={() => goTo('home')}>Return to the meadow</button>
      </div>
      <footer className="low mt-6 max-w-2xl text-sm leading-relaxed text-[var(--soft)]">
        <p>An unofficial Honkai: Star Rail fan project. Firefly and SAM belong to HoYoverse.</p>
        <Credits />
        <p>Environments, effects and sound were made for this site. Set in Archivo.</p>
      </footer>
    </Section>
  )
}
