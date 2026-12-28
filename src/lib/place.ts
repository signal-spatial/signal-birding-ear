export const PLACE_KEY = "birding-ear-place"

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
    return parseSavedPlace(localStorage.getItem(PLACE_KEY))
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
