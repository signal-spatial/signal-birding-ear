import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  LISTEN_KEY,
  LISTEN_KEY_FALLBACKS,
  THEME_KEY,
  THEME_KEY_FALLBACKS,
  readStored,
} from "./prefs.ts"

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

describe("readStored", () => {
  it("prefers the current OPI key", () => {
    withStorage(
      {
        [THEME_KEY]: "light",
        "birding-ear-theme": "dark",
        "field-ear-theme": "dark",
      },
      () => {
        assert.equal(readStored(THEME_KEY, THEME_KEY_FALLBACKS), "light")
      },
    )
  })

  it("falls back to birding-ear and field-ear theme keys", () => {
    withStorage({ "birding-ear-theme": "light" }, () => {
      assert.equal(readStored(THEME_KEY, THEME_KEY_FALLBACKS), "light")
    })
    withStorage({ "field-ear-theme": "light" }, () => {
      assert.equal(readStored(THEME_KEY, THEME_KEY_FALLBACKS), "light")
    })
  })

  it("falls back to older listen keys", () => {
    withStorage({ "birding-ear-listen": '{"autoplay":true}' }, () => {
      assert.equal(readStored(LISTEN_KEY, LISTEN_KEY_FALLBACKS), '{"autoplay":true}')
    })
    withStorage({ "field-ear-listen": '{"loop":true}' }, () => {
      assert.equal(readStored(LISTEN_KEY, LISTEN_KEY_FALLBACKS), '{"loop":true}')
    })
  })
})
