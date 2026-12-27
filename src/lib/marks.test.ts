import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { hearAgainIds, knownCount, markLabel } from "./marks.ts"

describe("deck marks", () => {
  it("counts known birds and lists the ones to hear again", () => {
    const marks = { robin: true, jay: false, crow: true }
    assert.equal(knownCount(["robin", "jay", "crow", "wren"], marks), 2)
    assert.deepEqual(hearAgainIds(["robin", "jay", "crow", "wren"], marks), ["jay"])
  })

  it("labels a mark for the done list", () => {
    assert.equal(markLabel(true), "Knew it")
    assert.equal(markLabel(false), "Hear again")
    assert.equal(markLabel(undefined), "")
  })
})
