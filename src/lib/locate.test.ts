import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { regions } from "../data/catalog.ts"
import {
  LOCATION_DENIED_MESSAGE,
  LOCATION_UNAVAILABLE_MESSAGE,
  US_CENTROID,
  isCoarseNetworkFix,
  isPermissionDenied,
  parseGeoJs,
  regionFromAdmin,
  regionFromFix,
} from "./locate.ts"

describe("parseGeoJs", () => {
  it("reads string coordinates from GeoJS", () => {
    const fix = parseGeoJs({
      latitude: "42.3601",
      longitude: "-71.0589",
      city: "Boston",
      region: "Massachusetts",
      country_code: "US",
      accuracy: 20,
    })
    assert.deepEqual(fix, {
      lat: 42.3601,
      lon: -71.0589,
      source: "network",
      city: "Boston",
      admin: "Massachusetts",
      countryCode: "US",
      accuracyKm: 20,
    })
  })

  it("rejects a response without coordinates", () => {
    assert.equal(parseGeoJs({ city: "Boston" }), null)
  })
})

describe("regionFromFix", () => {
  it("maps Northeast device and IP coordinates to Northeast", () => {
    assert.equal(
      regionFromFix({ lat: 42.3601, lon: -71.0589, source: "device" }, regions)?.id,
      "northeast",
    )
    assert.equal(
      regionFromFix(
        {
          lat: 40.7128,
          lon: -74.006,
          source: "network",
          city: "New York",
          admin: "New York",
          accuracyKm: 20,
        },
        regions,
      )?.id,
      "northeast",
    )
    assert.equal(
      regionFromFix(
        {
          lat: 42.3601,
          lon: -71.0589,
          source: "network",
          admin: "Massachusetts",
          accuracyKm: 25,
        },
        regions,
      )?.id,
      "northeast",
    )
  })

  it("maps a Chicago IP to Midwest", () => {
    assert.equal(
      regionFromFix(
        {
          lat: 41.8781,
          lon: -87.6298,
          source: "network",
          city: "Chicago",
          admin: "Illinois",
          accuracyKm: 20,
        },
        regions,
      )?.id,
      "midwest",
    )
  })

  it("does not treat the GeoJS US centroid as Great Plains or Midwest", () => {
    const coarse = parseGeoJs({
      latitude: String(US_CENTROID.lat),
      longitude: String(US_CENTROID.lon),
      country_code: "US",
      accuracy: 1000,
    })
    assert.ok(coarse)
    assert.equal(isCoarseNetworkFix(coarse), true)
    assert.equal(regionFromFix(coarse, regions), null)
  })

  it("uses the IP state when coordinates are only a country-level centroid", () => {
    const coarse = parseGeoJs({
      latitude: String(US_CENTROID.lat),
      longitude: String(US_CENTROID.lon),
      region: "Massachusetts",
      country_code: "US",
      accuracy: 1000,
    })
    assert.ok(coarse)
    assert.equal(regionFromFix(coarse, regions)?.id, "northeast")
  })

  it("keeps a precise Northeast IP in the Northeast even if the label is missing", () => {
    assert.equal(
      regionFromFix(
        { lat: 39.0469, lon: -77.4903, source: "network", accuracyKm: 20 },
        regions,
      )?.id,
      "northeast",
    )
  })
})

describe("regionFromAdmin", () => {
  it("maps Northeast state names and abbreviations", () => {
    assert.equal(regionFromAdmin("Massachusetts", regions)?.id, "northeast")
    assert.equal(regionFromAdmin("NY", regions)?.id, "northeast")
    assert.equal(regionFromAdmin("Illinois", regions)?.id, "midwest")
  })
})

describe("location errors", () => {
  it("recognizes a permission denial", () => {
    assert.equal(isPermissionDenied({ code: 1 }), true)
    assert.equal(isPermissionDenied({ code: 2 }), false)
    assert.equal(isPermissionDenied({ code: 3 }), false)
  })

  it("keeps denial and unavailable copy distinct", () => {
    assert.match(LOCATION_DENIED_MESSAGE, /denied/i)
    assert.match(LOCATION_DENIED_MESSAGE, /Choose a region/)
    assert.match(LOCATION_UNAVAILABLE_MESSAGE, /unavailable/i)
    assert.match(LOCATION_UNAVAILABLE_MESSAGE, /Choose a region/)
  })
})
