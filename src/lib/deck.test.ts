import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { regions } from "../data/catalog.ts"
import { matchRegion } from "./deck.ts"

describe("matchRegion", () => {
  it("places Northeast cities in the Northeast", () => {
    const cities: Array<[string, number, number]> = [
      ["Boston", 42.3601, -71.0589],
      ["New York", 40.7128, -74.006],
      ["Philadelphia", 39.9526, -75.1652],
      ["Portland ME", 43.6591, -70.2568],
      ["Burlington", 44.4759, -73.2121],
      ["Pittsburgh", 40.4406, -79.9959],
      ["Buffalo", 42.8864, -78.8784],
    ]
    for (const [name, lat, lon] of cities) {
      assert.equal(matchRegion(lat, lon, regions)?.id, "northeast", name)
    }
  })

  it("places Chicago in the Midwest", () => {
    assert.equal(matchRegion(41.8781, -87.6298, regions)?.id, "midwest")
  })

  it("places the GeoJS US centroid in Great Plains when coordinates are trusted", () => {
    assert.equal(matchRegion(37.751, -97.822, regions)?.id, "plains")
  })
})
