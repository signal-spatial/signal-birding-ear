export const PLACE_KEY = "opi-place"
export const PLACE_KEY_FALLBACKS = ["birding-ear-place", "field-ear-place"] as const

export type SavedPlace =
  | { mode: "here" }
  | { mode: "region"; regionId: string }

export function parseSavedPlace(raw: string | null): SavedPlace | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<SavedPlace> & { regionId?: unknown }
    if (parsed.mode === "here") return { mode: "here" }
    if (parsed.mode === "region" && typeof parsed.regionId === "string" && parsed.regionId) {
      return { mode: "region", regionId: parsed.regionId }
    }
    return null
  } catch {
    return null
  }
}

export function readPlace(): SavedPlace | null {
  try {
    for (const key of [PLACE_KEY, ...PLACE_KEY_FALLBACKS]) {
      const parsed = parseSavedPlace(localStorage.getItem(key))
      if (parsed) return parsed
    }
    return null
  } catch {
    return null
  }
}

export function writePlace(place: SavedPlace) {
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify(place))
  } catch {
    /* storage may be blocked */
  }
}
