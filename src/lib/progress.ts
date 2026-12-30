import { readStored, writeStored } from "./prefs.ts"
import type { Marks } from "./marks.ts"

export const MARKS_KEY = "opi-marks"
export const MARKS_KEY_FALLBACKS = ["birding-ear-marks", "field-ear-marks"] as const

export type RegionProgress = Record<string, Marks>

export function parseRegionProgress(raw: string | null): RegionProgress {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
    const next: RegionProgress = {}
    for (const [regionId, marks] of Object.entries(parsed as Record<string, unknown>)) {
      if (!regionId || !marks || typeof marks !== "object" || Array.isArray(marks)) continue
      const cleaned: Marks = {}
      for (const [birdId, value] of Object.entries(marks as Record<string, unknown>)) {
        if (typeof value === "boolean") cleaned[birdId] = value
      }
      if (Object.keys(cleaned).length > 0) next[regionId] = cleaned
    }
    return next
  } catch {
    return {}
  }
}

export function readRegionProgress(): RegionProgress {
  return parseRegionProgress(readStored(MARKS_KEY, MARKS_KEY_FALLBACKS))
}

export function writeRegionProgress(progress: RegionProgress) {
  writeStored(MARKS_KEY, JSON.stringify(progress))
}

export function marksForRegion(progress: RegionProgress, regionId: string): Marks {
  return progress[regionId] ?? {}
}

export function withRegionMark(
  progress: RegionProgress,
  regionId: string,
  birdId: string,
  known: boolean,
): RegionProgress {
  return {
    ...progress,
    [regionId]: {
      ...(progress[regionId] ?? {}),
      [birdId]: known,
    },
  }
}

export function missedBirdIds(birdIds: readonly string[], marks: Marks): string[] {
  return birdIds.filter((id) => marks[id] === false)
}
