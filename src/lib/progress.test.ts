import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  MARKS_KEY,
  MARKS_KEY_FALLBACKS,
  missedBirdIds,
  parseRegionProgress,
  readRegionProgress,
  withRegionMark,
  writeRegionProgress,
} from "./progress.ts"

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

describe("region progress", () => {
  it("keeps only boolean marks", () => {
    const parsed = parseRegionProgress(
      JSON.stringify({
        texas: { robin: false, jay: true, crow: "nope" },
        bad: ["robin"],
      }),
    )
    assert.deepEqual(parsed, { texas: { robin: false, jay: true } })
  })

  it("reads the current key and the older names", () => {
    withStorage({ "field-ear-marks": JSON.stringify({ alaska: { raven: false } }) }, () => {
      assert.deepEqual(readRegionProgress(), { alaska: { raven: false } })
    })
    withStorage(
      {
        [MARKS_KEY]: JSON.stringify({ texas: { jay: true } }),
        [MARKS_KEY_FALLBACKS[0]]: JSON.stringify({ texas: { jay: false } }),
      },
      () => {
        assert.deepEqual(readRegionProgress(), { texas: { jay: true } })
      },
    )
  })

  it("writes a mark for one region without dropping the others", () => {
    const next = withRegionMark({ alaska: { raven: true } }, "texas", "jay", false)
    assert.deepEqual(next, { alaska: { raven: true }, texas: { jay: false } })
    withStorage({}, () => {
      writeRegionProgress(next)
      assert.deepEqual(readRegionProgress(), next)
    })
  })

  it("lists birds marked to hear again", () => {
    assert.deepEqual(missedBirdIds(["robin", "jay", "crow"], { robin: true, jay: false }), ["jay"])
  })
})
