/* Open Peeps (CC0). Shared by the requester demo and Discover backdrop. */
const assetBase = 'https://wbarljqnwyapytycfglm.supabase.co/storage/v1/object/public/canvas_assets/c5b084d7-d978-4942-8775-19c92226e9c1'
const peepAssets = [
  '381d6479-f5b5-49ca-82f3-474c87c62996', '9df39fca-20db-4273-bf7e-488d04a13321',
  '3c8ee64a-67b3-4a2c-84d5-c665c725e7c5', '3ccafa92-f479-4885-a6fb-0af92993b7f6',
  '735686b6-9bd5-4ab1-9fe6-59c50b5e2eb0', '3f775475-8920-4f55-b7c1-16bf192a0b1f',
  'b56ceaf5-7fb3-40a2-bb1a-d41c547c71ca', '4bd0452d-b321-4488-b57a-0c52dc73ceb1',
  '5d3553c5-a46f-4238-bcb5-02ff60b0f907', '6669baf9-e6d8-476b-abd4-e3d52517aee8',
  '2a2fffcb-9e4e-4610-a2ec-c2c334e29001', '742a5c0b-c77f-4ab3-96eb-dbca387f5ff8',
  'da0b3073-d6fd-46d2-a1f6-747fbfedf2b1', 'd9738cd5-9685-47c4-9eab-e004c4d83776',
  '706557e0-8408-4b07-bcab-2968cf4c493e', '45a054f3-181d-4746-983d-12be5078e2f0',
  '38ab3806-883c-4868-9198-a1db96941d06', '6a165ed6-e6e5-4695-9aff-bd2cd51c4b1e',
  'c5d7e55b-3899-4297-8632-a5f6a186ac05', '25b3470e-e046-42f5-9b36-591d37e72d28',
].map(id => `${assetBase}/${id}.svg`)

export const PEEP_COUNT = 42

export interface PeepWalker {
  el: HTMLElement
  pe: HTMLElement
  img: HTMLImageElement
  t: number
  depth: number
  w: number
  h: number
  dir: number
  speed: number
  x: number
  v: number
  state: string
  reached: boolean
  hovered: boolean
  ph: number
  f: number
  bob: number
  px: number
}

export function placePeep<T extends Pick<PeepWalker, 'el' | 'pe' | 'img' | 'hovered'>>(
  peep: T, anywhere: boolean, width: number, random: () => number, scale?: number,
): T & PeepWalker {
  const responsiveScale = scale ?? (width < 520 ? 0.28 : width < 820 ? 0.56 : 1)
  const t = 31 + random() * 54
  const depth = (t - 31) / 54
  const w = (146 + (t - 31.8) * 2.62) * responsiveScale
  const h = w * 1.35
  const dir = random() < 0.5 ? 1 : -1
  const speed = 108 / (12 + random() * 26)
  const x = anywhere ? -4 + random() * 108 : dir > 0 ? -10 : 110
  const ph = random() * 6.283
  peep.el.className = 'pw'
  peep.el.style.cssText = `top:${t.toFixed(2)}%;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;z-index:${t | 0}`
  peep.img.src = peepAssets[(random() * peepAssets.length) | 0]
  peep.img.style.filter = `blur(${Math.max(0, (74 - t) * 0.045).toFixed(2)}px) contrast(${(0.36 + 0.3 * depth).toFixed(2)}) brightness(${(1 / (0.68 + 0.15 * depth)).toFixed(2)})`
  peep.img.style.transform = `scaleX(${dir})`
  return Object.assign(peep, { t, depth, w, h, dir, speed, x, v: 1, state: 'walk', reached: false, ph, f: 1.5 + speed * 0.22, bob: 0, px: (x / 100) * width })
}

export function stepPeep(p: PeepWalker, now: number, dt: number, width: number, parallax: number, random: () => number, draw = true, scale?: number) {
  const targetSpeed = p.hovered ? 0.04 : p.state === 'walk' ? 1 : p.state === 'locked' ? 0.45 : 0
  p.v += (targetSpeed - p.v) * Math.min(1, dt * 5)
  p.x += p.dir * p.speed * p.v * dt
  if ((p.x > 111 || p.x < -11) && p.state === 'walk') placePeep(p, false, width, random, scale)
  const stride = Math.sin(now * Math.PI * p.f + p.ph)
  p.bob = -Math.abs(stride) * (1.5 + 2.5 * p.depth) * p.v
  p.px = (p.x / 100) * width - parallax * p.depth * width * 0.02
  if (draw) p.pe.style.transform = `translate3d(${(p.px - p.w / 2).toFixed(1)}px,${(-p.h / 2 + p.bob).toFixed(1)}px,0) rotate(${(stride * 0.7 * p.v).toFixed(2)}deg)`
}
