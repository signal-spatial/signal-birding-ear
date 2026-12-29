export const THEME_KEY = "opi-theme"
export const THEME_KEY_FALLBACKS = ["birding-ear-theme", "field-ear-theme"] as const

export const LISTEN_KEY = "opi-listen"
export const LISTEN_KEY_FALLBACKS = ["birding-ear-listen", "field-ear-listen"] as const

export function readStored(primary: string, fallbacks: readonly string[]): string | null {
  try {
    const current = localStorage.getItem(primary)
    if (current != null && current !== "") return current
    for (const key of fallbacks) {
      const value = localStorage.getItem(key)
      if (value != null && value !== "") return value
    }
    return null
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage may be blocked */
  }
}
