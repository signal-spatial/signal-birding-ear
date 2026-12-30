import type { Region } from "../data/types.ts"
import { matchRegion } from "./deck.ts"

export type Fix = {
  lat: number
  lon: number
  source: "device" | "network"
  city?: string
  admin?: string
  countryCode?: string
  accuracyKm?: number
}

export type GeoJsResponse = {
  latitude?: string | number
  longitude?: string | number
  city?: string
  region?: string
  country_code?: string
  accuracy?: string | number
}

/** GeoJS / GeoLite country-level fallback for unknown US IPs. */
export const US_CENTROID = { lat: 37.751, lon: -97.822 }

/** Accuracy radius at or above this is treated as too coarse for a birding region. */
export const COARSE_ACCURACY_KM = 500

export const DEVICE_LOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 20000,
  maximumAge: 0,
}

export const LOCATION_DENIED_MESSAGE = "Location permission was denied. Choose a region."
export const LOCATION_UNAVAILABLE_MESSAGE = "Location is unavailable. Choose a region."
export const LOCATION_NEARBY_MISS_MESSAGE = "Nothing listed nearby."

const ADMIN_REGION_IDS: Record<string, string> = {
  alabama: "southeast",
  alaska: "alaska",
  arizona: "southwest",
  arkansas: "southeast",
  california: "california",
  colorado: "rockies",
  connecticut: "northeast",
  delaware: "northeast",
  "district of columbia": "northeast",
  florida: "florida",
  georgia: "southeast",
  hawaii: "hawaii",
  idaho: "rockies",
  illinois: "midwest",
  indiana: "midwest",
  iowa: "midwest",
  kansas: "plains",
  kentucky: "southeast",
  louisiana: "southeast",
  maine: "northeast",
  maryland: "northeast",
  massachusetts: "northeast",
  michigan: "midwest",
  minnesota: "midwest",
  mississippi: "southeast",
  missouri: "midwest",
  montana: "rockies",
  nebraska: "plains",
  nevada: "southwest",
  "new hampshire": "northeast",
  "new jersey": "northeast",
  "new mexico": "southwest",
  "new york": "northeast",
  "north carolina": "southeast",
  "north dakota": "plains",
  ohio: "midwest",
  oklahoma: "plains",
  oregon: "pnw",
  pennsylvania: "northeast",
  "rhode island": "northeast",
  "south carolina": "southeast",
  "south dakota": "plains",
  tennessee: "southeast",
  texas: "texas",
  utah: "rockies",
  vermont: "northeast",
  washington: "pnw",
  "west virginia": "southeast",
  wisconsin: "midwest",
  wyoming: "rockies",
  alberta: "rockies",
  "british columbia": "pnw",
  manitoba: "plains",
  "new brunswick": "northeast",
  "newfoundland and labrador": "northeast",
  "nova scotia": "northeast",
  ontario: "northeast",
  "prince edward island": "northeast",
  quebec: "northeast",
  saskatchewan: "plains",
  al: "southeast",
  ak: "alaska",
  az: "southwest",
  ar: "southeast",
  ca: "california",
  co: "rockies",
  ct: "northeast",
  de: "northeast",
  dc: "northeast",
  fl: "florida",
  ga: "southeast",
  hi: "hawaii",
  id: "rockies",
  il: "midwest",
  in: "midwest",
  ia: "midwest",
  ks: "plains",
  ky: "southeast",
  la: "southeast",
  me: "northeast",
  md: "northeast",
  ma: "northeast",
  mi: "midwest",
  mn: "midwest",
  ms: "southeast",
  mo: "midwest",
  mt: "rockies",
  ne: "plains",
  nv: "southwest",
  nh: "northeast",
  nj: "northeast",
  nm: "southwest",
  ny: "northeast",
  nc: "southeast",
  nd: "plains",
  oh: "midwest",
  ok: "plains",
  or: "pnw",
  pa: "northeast",
  ri: "northeast",
  sc: "southeast",
  sd: "plains",
  tn: "southeast",
  tx: "texas",
  ut: "rockies",
  vt: "northeast",
  wa: "pnw",
  wv: "southeast",
  wi: "midwest",
  wy: "rockies",
}

function normalizeAdmin(value: string): string {
  return value.trim().toLowerCase().replace(/\./g, "")
}

function nearCentroid(lat: number, lon: number): boolean {
  return Math.abs(lat - US_CENTROID.lat) < 0.02 && Math.abs(lon - US_CENTROID.lon) < 0.02
}

export function parseGeoJs(data: GeoJsResponse): Fix | null {
  const lat = Number(data.latitude)
  const lon = Number(data.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const accuracyKm =
    data.accuracy === undefined || data.accuracy === "" ? undefined : Number(data.accuracy)
  return {
    lat,
    lon,
    source: "network",
    city: data.city || undefined,
    admin: data.region || undefined,
    countryCode: data.country_code || undefined,
    accuracyKm: accuracyKm !== undefined && Number.isFinite(accuracyKm) ? accuracyKm : undefined,
  }
}

export function isCoarseNetworkFix(fix: Fix): boolean {
  if (fix.source !== "network") return false
  if (fix.accuracyKm !== undefined && fix.accuracyKm >= COARSE_ACCURACY_KM) return true
  return nearCentroid(fix.lat, fix.lon)
}

export function regionFromAdmin(
  admin: string | undefined,
  regions: readonly Region[],
): Region | null {
  if (!admin) return null
  const id = ADMIN_REGION_IDS[normalizeAdmin(admin)]
  if (!id) return null
  return regions.find((region) => region.id === id) ?? null
}

export function regionFromFix(fix: Fix, regions: readonly Region[]): Region | null {
  if (fix.source === "device") return matchRegion(fix.lat, fix.lon, regions)
  if (isCoarseNetworkFix(fix)) return regionFromAdmin(fix.admin, regions)
  return matchRegion(fix.lat, fix.lon, regions) ?? regionFromAdmin(fix.admin, regions)
}

export function isPermissionDenied(error: { code?: number } | null | undefined): boolean {
  return error?.code === 1
}
