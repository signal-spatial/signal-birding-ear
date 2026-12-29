import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { PLACE_KEY, parseSavedPlace, readPlace } from "./place.ts"

function withStorage(entries: Record<string, string>, run: () => void) {
  const store = new Map(Object.entries(entries))
  const previous = globalThis.localStorage
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, value)
      },
    },
  })
  try {
    run()
  } finally {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: previous,
    })
  }
}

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

describe("readPlace", () => {
  it("prefers the current OPI key", () => {
    withStorage(
      {
        [PLACE_KEY]: '{"mode":"region","regionId":"japan"}',
        "birding-ear-place": '{"mode":"here"}',
      },
      () => {
        assert.deepEqual(readPlace(), { mode: "region", regionId: "japan" })
      },
    )
  })

  it("falls back to birding-ear and field-ear place keys", () => {
    withStorage({ "birding-ear-place": '{"mode":"here"}' }, () => {
      assert.deepEqual(readPlace(), { mode: "here" })
    })
    withStorage({ "field-ear-place": '{"mode":"region","regionId":"japan"}' }, () => {
      assert.deepEqual(readPlace(), { mode: "region", regionId: "japan" })
    })
  })
})
