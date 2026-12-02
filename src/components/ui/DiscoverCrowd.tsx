import { useEffect, useRef } from 'react'
import { PEEP_COUNT, placePeep } from './peep-movement'

interface DiscoverCrowdProps {
  celebrations: number
  paused: boolean
}

export function DiscoverCrowd({ celebrations, paused }: DiscoverCrowdProps) {
  const layerRef = useRef<HTMLDivElement>(null)
  const handled = useRef(celebrations)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    for (let index = 0; index < PEEP_COUNT; index++) {
      const el = document.createElement('div')
      const pe = document.createElement('div')
      const img = document.createElement('img')
      pe.className = 'pe'
      img.alt = ''
      img.decoding = 'async'
      img.draggable = false
      pe.append(img)
      el.append(pe)
      const person = placePeep({ el, pe, img, hovered: false }, true, layer.clientWidth, Math.random)
      el.style.left = `${Math.max(3, Math.min(97, person.x))}%`
      layer.append(el)
    }
    return () => layer.replaceChildren()
  }, [])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer || paused || handled.current >= celebrations) return

    const pending = celebrations - handled.current
    handled.current = celebrations
    const waiting = Array.from(layer.querySelectorAll<HTMLElement>('.pw:not(.is-leaving)'))
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    for (let index = 0; index < pending && waiting.length > 0; index++) {
      const pick = Math.floor(Math.random() * waiting.length)
      const [person] = waiting.splice(pick, 1)
      if (reducedMotion) {
        person.remove()
        continue
      }

      person.classList.add('is-leaving')
      const body = person.querySelector<HTMLElement>('.pe')!
      const laugh = document.createElement('span')
      laugh.className = 'gb-peep-laugh'
      laugh.textContent = 'Ha!'
      body.append(laugh)

      const direction = Math.random() < 0.5 ? -1 : 1
      const drift = direction * 92
      const fall = layer.clientHeight + 100
      const animation = body.animate([
        { offset: 0, transform: 'translate(-50%, -50%) rotate(0deg)' },
        { offset: 0.12, transform: 'translate(-50%, calc(-50% - 7px)) rotate(-5deg)' },
        { offset: 0.24, transform: 'translate(-50%, -50%) rotate(5deg)' },
        { offset: 0.38, transform: 'translate(-50%, calc(-50% - 9px)) rotate(-3deg)' },
        { offset: 0.57, transform: `translate(calc(-50% + ${drift / 2}px), calc(-50% - 36px)) rotate(${direction * 30}deg)`, easing: 'cubic-bezier(0.3, 0, 0.8, 0.45)' },
        { offset: 1, transform: `translate(calc(-50% + ${drift}px), calc(-50% + ${fall}px)) rotate(${direction * 86}deg)` },
      ], { duration: 1250, fill: 'forwards' })
      animation.playbackRate = 0.3
      void animation.finished.then(() => person.remove(), () => person.remove())
    }
  }, [celebrations, paused])

  return <div className="gb-discover-crowd" ref={layerRef} aria-hidden="true" />
}
