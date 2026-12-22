import type { Region } from "@/data/types"

export function shuffle<T>(items: readonly T[]): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = out[i]
    out[i] = out[j] as T
    out[j] = swap as T
  }
  return out
}

export function shuffleDeck<T>(items: readonly T[], avoidFirst?: T): T[] {
  const out = shuffle(items)
  if (out.length > 1 && avoidFirst !== undefined && out[0] === avoidFirst) {
    const swapIndex = 1 + Math.floor(Math.random() * (out.length - 1))
    const first = out[0] as T
    out[0] = out[swapIndex] as T
    out[swapIndex] = first
  }
  return out
}

export function matchRegion(
  lat: number,
  lon: number,
  regions: readonly Region[],
): Region | null {
  let best: Region | null = null
  for (const region of regions) {
    for (const box of region.boxes) {
      const south = box[0]
      const north = box[1]
      const west = box[2]
      const east = box[3]
      if (
        south === undefined ||
        north === undefined ||
        west === undefined ||
        east === undefined
      ) {
        continue
      }
      if (lat < south || lat > north || lon < west || lon > east) continue
      if (!best || region.priority > best.priority) best = region
    }
  }
  return best
}

export type RoundCard = {
  id: string
  choices: string[]
}

export function buildRound(ids: readonly string[]): RoundCard[] {
  const deck = shuffle(ids)
  return deck.map((id) => {
    const distractors = shuffle(ids.filter((other) => other !== id)).slice(0, 3)
    return { id, choices: shuffle([id, ...distractors]) }
  })
}
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const whole = Math.floor(seconds)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}
