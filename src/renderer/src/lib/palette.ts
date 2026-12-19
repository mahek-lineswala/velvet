// Accent colours for the lyrics, taken from the album cover.
// The cover is shrunk to 40×40 and its pixels grouped into colour buckets;
// the two most "common and colourful" distinct colours win.

export type Palette = [string, string]

export const DEFAULT_PALETTE: Palette = ['hsl(330 85% 65%)', 'hsl(265 85% 66%)']

interface Bucket {
  h: number
  s: number
  l: number
  n: number
}

export async function paletteFromCover(src: string | null): Promise<Palette> {
  if (!src) return DEFAULT_PALETTE
  try {
    const buckets = await bucketsOf(src)
    // Common AND colourful wins (a vivid accent beats a big grey background).
    const byScore = [...buckets].sort((a, b) => score(b) - score(a))
    const first = byScore[0]
    if (!first || first.s < 0.08) return DEFAULT_PALETTE // black-and-white cover
    const second = byScore.find((c) => hueDistance(c.h, first.h) > 35 && c.s > 0.2)
    return [toGlow(first), second ? toGlow(second) : toGlow({ ...first, h: (first.h + 40) % 360 })]
  } catch {
    return DEFAULT_PALETTE
  }
}

async function bucketsOf(src: string): Promise<Bucket[]> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = src
  await img.decode()
  const size = 40
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const acc = new Map<number, { r: number; g: number; b: number; n: number }>()
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4) // 16 levels per channel
    const bk = acc.get(key) ?? { r: 0, g: 0, b: 0, n: 0 }
    bk.r += r
    bk.g += g
    bk.b += b
    bk.n++
    acc.set(key, bk)
  }
  return [...acc.values()].map(({ r, g, b, n }) => {
    const [h, s, l] = rgbToHsl(r / n, g / n, b / n)
    return { h, s, l, n }
  })
}

const score = (b: Bucket): number => b.n * (0.15 + b.s) * (b.l > 0.12 && b.l < 0.92 ? 1 : 0.15)

function toGlow({ h, s, l }: Pick<Bucket, 'h' | 's' | 'l'>): string {
  const sat = Math.round(Math.max(0.55, Math.min(0.95, s)) * 100)
  const light = Math.round(Math.max(0.52, Math.min(0.7, l)) * 100)
  return `hsl(${Math.round(h)} ${sat}% ${light}%)`
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
