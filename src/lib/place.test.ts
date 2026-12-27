import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseSavedPlace } from "./place.ts"

describe("parseSavedPlace", () => {
  it("reads a saved region and a saved here choice", () => {
    assert.deepEqual(parseSavedPlace('{"mode":"here"}'), { mode: "here" })
    assert.deepEqual(parseSavedPlace('{"mode":"region","regionId":"japan"}'), {
      mode: "region",
      regionId: "japan",
    })
  })

  it("ignores missing, broken, and incomplete values", () => {
    assert.equal(parseSavedPlace(null), null)
    assert.equal(parseSavedPlace(""), null)
    assert.equal(parseSavedPlace("{"), null)
    assert.equal(parseSavedPlace('{"mode":"region"}'), null)
    assert.equal(parseSavedPlace('{"mode":"elsewhere","regionId":"japan"}'), null)
  })
})
