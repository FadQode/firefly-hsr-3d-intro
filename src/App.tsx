import { Component, type ReactNode } from 'react'
import { ExperienceCanvas } from './components/experience/ExperienceCanvas'
import { ClosingSection, DualitySection, FireflySection, GallerySection, HeroSection, SAMSection, StorySection } from './components/sections/Sections'
import { Hud, LoadingScreen, Navigation } from './components/ui/Chrome'
import { ExploreBar } from './components/ui/ModelControls'
import { DropZone } from './components/ui/ModelPicker'
import { GIRL, STORY } from './config/story'
import { device } from './hooks/useDeviceCapabilities'
import { useScrollProgress } from './hooks/useScrollProgress'

/** The words still work without a GPU. */
function TextOnly({ reason }: { reason: string }) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="her text-6xl">FIREFLY</h1>
      <p className="mt-6 border-l-2 border-current pl-4">{reason}</p>
      {[...GIRL, ...STORY].map((b) => (
        <section key={b.title} className="mt-10"><h2 className="text-2xl">{b.title}</h2><p className="mt-2">{b.text}</p></section>
      ))}
    </div>
  )
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <TextOnly reason="The 3D scene stopped unexpectedly. Reload the page to try again." />
      : this.props.children
  }
}

function Experience() {
  useScrollProgress()
  return (
    <>
      <ExperienceCanvas />
      <div className="scrim" />
      <Hud />
      <Navigation />
      <main>
        <HeroSection />
        <FireflySection />
        <SAMSection />
        <DualitySection />
        <StorySection />
        <GallerySection />
        <ClosingSection />
      </main>
      <ExploreBar />
      <DropZone />
      <LoadingScreen />
    </>
  )
}

export default function App() {
  if (!device.webgl) return <TextOnly reason="This page needs WebGL 2, which this browser has turned off or does not support. Turn on hardware acceleration, or open it in another browser." />
  return <Guard><Experience /></Guard>
}
