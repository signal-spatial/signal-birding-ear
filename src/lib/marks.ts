export type Marks = Record<string, boolean>

export function knownCount(ids: readonly string[], marks: Marks): number {
  return ids.filter((id) => marks[id] === true).length
}

export function hearAgainIds(ids: readonly string[], marks: Marks): string[] {
  return ids.filter((id) => marks[id] === false)
}

export function markLabel(mark: boolean | undefined): string {
  if (mark === true) return "Knew it"
  if (mark === false) return "Hear again"
  return ""
}
