import { useEffect } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { SECTIONS } from '../lib/director'
import { live, useStore } from './useCharacterState'
import { device } from './useDeviceCapabilities'

gsap.registerPlugin(ScrollTrigger)
let lenis: Lenis | null = null

export function goTo(id: (typeof SECTIONS)[number]) {
  const el = document.getElementById(id)
  if (!el) return
  const y = el.offsetTop + 2
  if (lenis) lenis.scrollTo(y, { duration: 2.1, lock: false })
  else scrollTo({ top: y })
}

/** Turns page scroll into one continuous scene number, and fades each panel around it. */
export function useScrollProgress() {
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const els = SECTIONS.map((id) => document.getElementById(id)!)
    const panels = els.map((e) => e.querySelector<HTMLElement>('.panel')!)
    let box: { top: number; height: number }[] = []
    const measure = () => { box = els.map((e) => ({ top: e.offsetTop, height: e.offsetHeight })) }

    const update = () => {
      const vh = innerHeight
      const y = scrollY
      let scene = 0
      box.forEach((b, i) => {
        const hold = Math.max(1, b.height - vh)
        live.local[i] = gsap.utils.clamp(0, 0.9999, (y - b.top) / hold)
        // The last screen of a section is where it hands over to the next one.
        if (i < box.length - 1) scene += gsap.utils.clamp(0, 1, (y - (b.top + hold)) / vh)
      })
      live.scene = scene
      panels.forEach((p, i) => {
        const o = gsap.utils.clamp(0, 1, 1 - Math.abs(scene - i) * 2.3)
        p.style.opacity = o.toFixed(3)
        p.style.visibility = o < 0.02 ? 'hidden' : 'visible'
      })
    }

    if (!device.reducedMotion) {
      lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 })
      lenis.on('scroll', ScrollTrigger.update)
    }
    const raf = (t: number) => lenis?.raf(t * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)
    const st = ScrollTrigger.create({ start: 0, end: 'max', onUpdate: update, onRefresh: () => { measure(); update() } })
    measure()
    update()

    // Lines settle in each time a section takes over.
    const unsub = useStore.subscribe((s, prev) => {
      if (s.explore !== prev.explore) {
        if (s.explore) lenis?.stop()
        else lenis?.start()
        document.documentElement.style.overflow = s.explore ? 'hidden' : ''
      }
      if (s.section === prev.section || device.reducedMotion) return
      gsap.fromTo(
        panels[s.section].querySelectorAll('[data-r]'),
        { y: 26, opacity: 0, filter: 'blur(8px)' },
        { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1.1, stagger: 0.09, ease: 'power3.out', overwrite: true, clearProps: 'filter,transform' },
      )
    })
    return () => {
      unsub()
      st.kill()
      gsap.ticker.remove(raf)
      lenis?.destroy()
      lenis = null
    }
  }, [])
}
