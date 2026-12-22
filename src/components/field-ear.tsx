import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Pause, Play, RotateCcw, Shuffle } from "lucide-react"
import { regions, species } from "@/data/catalog"
import type { Region, Species } from "@/data/types"
import { formatClock, matchRegion, shuffle, shuffleDeck } from "@/lib/deck"
import { Waveform } from "@/components/waveform"

type Phase = "deck" | "done"
type Stage = "sound" | "picture" | "name"
type Fix = {
  lat: number
  lon: number
  source: "device" | "network"
  city?: string
  admin?: string
}

const THEME_KEY = "birding-ear-theme"
const LISTEN_KEY = "birding-ear-listen"

type ThemeName = "dark" | "light"
type Rate = 0.75 | 1 | 1.25
type ListenSettings = {
  autoplay: boolean
  loop: boolean
  rate: Rate
  scientific: boolean
}

const defaultListen: ListenSettings = {
  autoplay: false,
  loop: false,
  rate: 1,
  scientific: true,
}

function readTheme(): ThemeName {
  try {
    const value = localStorage.getItem(THEME_KEY) ?? localStorage.getItem("field-ear-theme")
    return value === "light" ? "light" : "dark"
  } catch {
    return "dark"
  }
}

function readListen(): ListenSettings {
  try {
    const raw = localStorage.getItem(LISTEN_KEY)
    if (!raw) return defaultListen
    const parsed = JSON.parse(raw) as Partial<ListenSettings>
    const rate: Rate = parsed.rate === 0.75 || parsed.rate === 1.25 ? parsed.rate : 1
    return {
      autoplay: parsed.autoplay === true,
      loop: parsed.loop === true,
      rate,
      scientific: parsed.scientific !== false,
    }
  } catch {
    return defaultListen
  }
}

function writeListen(next: ListenSettings) {
  try {
    localStorage.setItem(LISTEN_KEY, JSON.stringify(next))
  } catch {
    /* storage may be blocked */
  }
}

function applyTheme(next: ThemeName) {
  document.documentElement.dataset.theme = next
  const chrome = getComputedStyle(document.body).backgroundColor
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta && chrome) meta.setAttribute("content", chrome)
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    /* storage may be blocked */
  }
}

function peaksFrom(buffer: AudioBuffer): number[] {
  const raw = buffer.getChannelData(0)
  const bars = 56
  const block = Math.max(1, Math.floor(raw.length / bars))
  const out: number[] = []
  for (let i = 0; i < bars; i++) {
    let sum = 0
    let count = 0
    const start = i * block
    for (let j = 0; j < block; j += 24) {
      sum += Math.abs(raw[start + j] ?? 0)
      count += 1
    }
    out.push(count ? sum / count : 0)
  }
  const max = Math.max(...out, 0.001)
  return out.map((value) => value / max)
}

function useClip(url: string, rate: number, loop: boolean, autoplay: boolean, playToken: number) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const prefs = useRef({ rate, loop, autoplay })
  prefs.current = { rate, loop, autoplay }
  const tokenRef = useRef(playToken)
  const playBecauseSwitch = useRef(false)
  if (tokenRef.current !== playToken) {
    tokenRef.current = playToken
    playBecauseSwitch.current = true
  }
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [peaks, setPeaks] = useState<number[]>([])
  const [label, setLabel] = useState("0:00")
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    setFailed(false)
    const audio = new Audio()
    audio.crossOrigin = "anonymous"
    audio.preload = "auto"
    audio.loop = prefs.current.loop
    audio.playbackRate = prefs.current.rate
    audio.src = url
    audioRef.current = audio
    let cancelled = false
    let audioContext: AudioContext | null = null
    try {
      audioContext = new AudioContext()
    } catch {
      audioContext = null
    }

    const sync = () => {
      setLabel(formatClock(audio.currentTime))
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    }
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    audio.addEventListener("play", onPlay)
    audio.addEventListener("pause", onPause)
    audio.addEventListener("ended", onPause)
    audio.addEventListener("timeupdate", sync)
    audio.addEventListener("loadedmetadata", sync)
    audio.addEventListener("error", () => {
      if (!cancelled) setFailed(true)
    })

    if (audioContext) {
      const context = audioContext
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error("audio")
          return response.arrayBuffer()
        })
        .then((bytes) => context.decodeAudioData(bytes))
        .then((buffer) => {
          if (!cancelled) setPeaks(peaksFrom(buffer))
        })
        .catch(() => {})
    }

    if (prefs.current.autoplay || playBecauseSwitch.current) {
      playBecauseSwitch.current = false
      void audio.play().catch(() => {})
    }

    return () => {
      cancelled = true
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
      audioRef.current = null
      if (audioContext) void audioContext.close()
    }
  }, [url])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.loop = loop
    audio.playbackRate = rate
  }, [loop, rate])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) {
      audio.pause()
      return
    }
    if (audio.ended) audio.currentTime = 0
    void audio.play().catch(() => {})
  }, [])

  return { audioRef, playing, peaks, label, duration, toggle, failed }
}

function Flashcard({
  bird,
  index,
  total,
  place,
  onPlace,
  onSettings,
  autoplay,
  loop,
  rate,
  scientific,
  kind,
  onKind,
  playToken,
  onNext,
  onPrev,
  onShuffle,
}: {
  bird: Species
  index: number
  total: number
  place: string
  onPlace: () => void
  onSettings: () => void
  autoplay: boolean
  loop: boolean
  rate: number
  scientific: boolean
  kind: "song" | "call"
  onKind: (kind: "song" | "call") => void
  playToken: number
  onNext: () => void
  onPrev: () => void
  onShuffle: () => void
}) {
  const [stage, setStage] = useState<Stage>("sound")
  const hasCall = Boolean(bird.callUrl && bird.callUrl !== bird.audioUrl)
  const hearing = kind === "call" && hasCall ? "call" : "song"
  const clipUrl = hearing === "call" ? bird.callUrl! : bird.audioUrl
  const clipCredit = hearing === "call" ? bird.callCredit || bird.audioCredit : bird.audioCredit
  const clipPage = hearing === "call" ? bird.callPage || bird.audioPage : bird.audioPage
  const clip = useClip(clipUrl, rate, loop, autoplay, playToken)
  const flipped = stage !== "sound"
  const last = index === total - 1

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest("button, a, input, textarea, select")) return
      if (event.code === "Space") {
        event.preventDefault()
        clip.toggle()
      } else if (event.key === "Enter") {
        event.preventDefault()
        setStage((current) => (current === "sound" ? "picture" : current === "picture" ? "name" : current))
      } else if (event.key === "ArrowRight") {
        onNext()
      } else if (event.key === "ArrowLeft" && index > 0) {
        onPrev()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [clip.toggle, index, onNext, onPrev, stage])

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-2">
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted">Birding Ear</p>
          <button type="button" onClick={onPlace} className="mt-0.5 block max-w-full truncate text-left text-sm font-medium">
            {place}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <p className="text-sm tabular-nums text-muted">
            {index + 1}
            <span className="text-subtle"> / {total}</span>
          </p>
          <button type="button" onClick={onSettings} className="min-h-9 text-sm text-muted">
            Settings
          </button>
        </div>
      </header>

      <div className="ear-scene">
        <div className="ear-card" data-flipped={flipped ? "true" : "false"}>
          <div className="ear-face ear-face-front" inert={flipped} aria-hidden={flipped}>
            <div className="ear-face-inner flex flex-col px-4 py-3">
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
                <Waveform audioRef={clip.audioRef} peaks={clip.peaks} playing={clip.playing} />
                <button
                  type="button"
                  onClick={clip.toggle}
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-foreground text-background"
                  aria-label={clip.playing ? "Pause" : hearing === "call" ? "Play the call" : "Play the song"}
                  aria-pressed={clip.playing}
                >
                  {clip.playing ? <Pause size={20} /> : <Play size={20} className="translate-x-0.5" />}
                </button>
                <p className="tabular-nums text-xs text-muted">
                  {clip.label}
                  {clip.duration > 0 ? ` / ${formatClock(clip.duration)}` : ""}
                </p>
                <div className="flex gap-4" role="group" aria-label="Song or call">
                  <button
                    type="button"
                    onClick={() => onKind("song")}
                    aria-pressed={hearing === "song"}
                    className={`min-h-9 text-sm ${hearing === "song" ? "font-medium" : "text-muted"}`}
                  >
                    Song
                  </button>
                  <button
                    type="button"
                    onClick={() => onKind("call")}
                    aria-pressed={hearing === "call"}
                    disabled={!hasCall}
                    className={`min-h-9 text-sm ${hearing === "call" ? "font-medium" : "text-muted"} disabled:opacity-30`}
                  >
                    Call
                  </button>
                </div>
                {clip.failed ? (
                  <p className="text-center text-xs text-muted">This recording didn’t load. You can still flip.</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setStage("picture")}
                className="min-h-10 w-full shrink-0 rounded-full bg-foreground text-sm font-medium text-background"
              >
                Show the bird
              </button>
            </div>
          </div>

          <div className="ear-face ear-face-back" inert={!flipped} aria-hidden={!flipped}>
            <div className="ear-face-inner flex flex-col px-4 py-3">
              <div className="flex shrink-0 items-center justify-between">
                <button type="button" onClick={() => setStage("sound")} className="min-h-9 text-sm font-medium">
                  Sound
                </button>
                <button
                  type="button"
                  onClick={clip.toggle}
                  className="grid h-9 w-9 place-items-center rounded-full bg-foreground text-background"
                  aria-label={clip.playing ? "Pause" : "Play"}
                >
                  {clip.playing ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
                </button>
              </div>

              <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden py-2">
                <img
                  src={bird.imageUrl}
                  alt={stage === "name" ? bird.common : ""}
                  className="ear-photo h-auto max-h-full w-auto max-w-full min-h-0 min-w-0 rounded-xl object-contain"
                />
              </div>

              {stage === "picture" ? (
                <button
                  type="button"
                  onClick={() => setStage("name")}
                  className="min-h-10 w-full shrink-0 rounded-full bg-foreground text-sm font-medium text-background"
                >
                  Name
                </button>
              ) : null}

              {stage === "name" ? (
                <div className="ear-name-sheet shrink-0 pt-1">
                  <h2 className="font-display text-3xl leading-none font-medium tracking-tight">{bird.common}</h2>
                  {scientific ? (
                    <p className="mt-1 font-display text-sm text-muted italic">{bird.scientific}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        {stage === "name" ? <p className="text-sm text-muted">{bird.note}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onPrev}
            disabled={index === 0}
            className="min-h-10 text-sm text-muted disabled:opacity-30"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={onShuffle}
            disabled={total <= 1}
            className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted disabled:opacity-30"
          >
            <Shuffle size={15} aria-hidden="true" />
            Shuffle
          </button>
          <button
            type="button"
            onClick={onNext}
            className="min-h-10 rounded-full bg-foreground px-5 text-sm font-medium text-background"
          >
            {last ? "Finish" : "Next"}
          </button>
        </div>
        {stage === "name" ? (
          <p className="truncate text-[11px] text-subtle">
            <a href={bird.imagePage} target="_blank" rel="noreferrer">
              {bird.imageCredit}
            </a>
            {" · "}
            <a href={clipPage} target="_blank" rel="noreferrer">
              {clipCredit}
            </a>
          </p>
        ) : null}
      </div>
      <p className="sr-only" role="status">
        {stage === "name" ? bird.common : "Name hidden"}
      </p>
    </div>
  )
}

function PlacePicker({
  currentId,
  onPick,
  onHere,
  onClose,
}: {
  currentId: string | null
  onPick: (id: string) => void
  onHere: () => void
  onClose: () => void
}) {
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = regions.filter((region) => {
      if (!q) return true
      return region.name.toLowerCase().includes(q) || region.continent.toLowerCase().includes(q)
    })
    const map = new Map<string, Region[]>()
    for (const region of filtered) {
      const list = map.get(region.continent) ?? []
      list.push(region)
      map.set(region.continent, list)
    }
    return [...map.entries()]
  }, [query])

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a place"
      onClick={onClose}
    >
      <div
        className="flex h-[min(36rem,88dvh)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-background px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl leading-none font-medium">Region</h2>
          <button type="button" onClick={onClose} className="min-h-9 text-sm text-muted">
            Close
          </button>
        </div>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          aria-label="Search places"
          className="mt-4 h-11 w-full border-b border-line bg-transparent text-base text-foreground outline-none placeholder:text-subtle"
        />
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          <button type="button" onClick={onHere} className="flex min-h-11 w-full items-center text-left text-sm font-medium">
            This location
          </button>
          {grouped.length === 0 ? (
            <p className="px-2 py-6 text-sm text-muted">No place matches.</p>
          ) : (
            grouped.map(([continent, list]) => (
              <section key={continent} className="mt-4">
                <h3 className="text-xs text-subtle">{continent}</h3>
                <ul>
                  {list.map((region) => {
                    const selected = region.id === currentId
                    return (
                      <li key={region.id}>
                        <button
                          type="button"
                          onClick={() => onPick(region.id)}
                          className="flex min-h-11 w-full items-center justify-between text-left text-sm"
                          aria-pressed={selected}
                        >
                          <span className={selected ? "font-medium" : ""}>{region.name}</span>
                          <span className="text-subtle">{region.birds.length}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function SettingsSheet({
  theme,
  listen,
  onTheme,
  onListen,
  onClose,
}: {
  theme: ThemeName
  listen: ListenSettings
  onTheme: (next: ThemeName) => void
  onListen: (patch: Partial<ListenSettings>) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const choice = (on: boolean) => `min-h-11 text-sm ${on ? "font-medium" : "text-muted"}`

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-background px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl leading-none font-medium">Settings</h2>
          <button type="button" onClick={onClose} className="min-h-9 text-sm text-muted">
            Close
          </button>
        </div>
        <div className="mt-4 min-h-0 overflow-y-auto">
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line">
            <span className="text-sm">Theme</span>
            <div className="flex gap-4">
              <button type="button" onClick={() => onTheme("dark")} aria-pressed={theme === "dark"} className={choice(theme === "dark")}>
                Dark
              </button>
              <button type="button" onClick={() => onTheme("light")} aria-pressed={theme === "light"} className={choice(theme === "light")}>
                Light
              </button>
            </div>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line">
            <span className="text-sm">Autoplay</span>
            <button
              type="button"
              onClick={() => onListen({ autoplay: !listen.autoplay })}
              aria-pressed={listen.autoplay}
              className={choice(listen.autoplay)}
            >
              {listen.autoplay ? "On" : "Off"}
            </button>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line">
            <span className="text-sm">Repeat song</span>
            <button
              type="button"
              onClick={() => onListen({ loop: !listen.loop })}
              aria-pressed={listen.loop}
              className={choice(listen.loop)}
            >
              {listen.loop ? "On" : "Off"}
            </button>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line">
            <span className="text-sm">Speed</span>
            <div className="flex gap-4">
              {([0.75, 1, 1.25] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onListen({ rate })}
                  aria-pressed={listen.rate === rate}
                  className={choice(listen.rate === rate)}
                >
                  {rate === 1 ? "1×" : `${rate}×`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-line">
            <span className="text-sm">Scientific name</span>
            <button
              type="button"
              onClick={() => onListen({ scientific: !listen.scientific })}
              aria-pressed={listen.scientific}
              className={choice(listen.scientific)}
            >
              {listen.scientific ? "On" : "Off"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function FieldEar() {
  const [phase, setPhase] = useState<Phase>("deck")
  const [fix, setFix] = useState<Fix | null>(null)
  const [locating, setLocating] = useState(true)
  const [overrideId, setOverrideId] = useState<string | null>("southeast")
  const [placed, setPlaced] = useState(false)
  const [wantHere, setWantHere] = useState(false)
  const [miss, setMiss] = useState(false)
  const [picking, setPicking] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeName>("dark")
  const [listen, setListen] = useState<ListenSettings>(defaultListen)
  const [order, setOrder] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [kind, setKind] = useState<"song" | "call">("song")
  const [playToken, setPlayToken] = useState(0)
  const [shuffleCount, setShuffleCount] = useState(0)

  const matched = useMemo(() => (fix ? matchRegion(fix.lat, fix.lon, regions) : null), [fix])
  const region = useMemo(() => {
    if (overrideId) return regions.find((item) => item.id === overrideId) ?? null
    return matched ?? regions.find((item) => item.id === "southeast") ?? null
  }, [matched, overrideId])

  useEffect(() => {
    let cancelled = false
    let deviceWon = false

    const networkPromise: Promise<Fix | null> = fetch("https://get.geojs.io/v1/ip/geo.json", {
      signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(6000) : undefined,
    })
      .then(async (response) => {
        if (!response.ok) return null
        const data = (await response.json()) as {
          latitude?: string
          longitude?: string
          city?: string
          region?: string
        }
        const lat = Number(data.latitude)
        const lon = Number(data.longitude)
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
        return {
          lat,
          lon,
          source: "network" as const,
          city: data.city || undefined,
          admin: data.region || undefined,
        }
      })
      .catch(() => null)

    const apply = (next: Fix) => {
      if (cancelled) return
      setFix(next)
      setLocating(false)
    }

    const watchdog = window.setTimeout(() => {
      if (cancelled || deviceWon) return
      void networkPromise.then((next) => {
        if (deviceWon || cancelled) return
        if (next) apply(next)
        else setLocating(false)
      })
    }, 8000)

    void networkPromise.then((next) => {
      if (cancelled || deviceWon) return
      if (next) apply(next)
      else if (!navigator.geolocation) setLocating(false)
    })

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          deviceWon = true
          window.clearTimeout(watchdog)
          apply({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            source: "device",
          })
        },
        () => {
          window.clearTimeout(watchdog)
          void networkPromise.then((next) => {
            if (next) apply(next)
            else if (!cancelled) setLocating(false)
          })
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
      )
    }

    return () => {
      cancelled = true
      window.clearTimeout(watchdog)
    }
  }, [])

  useEffect(() => {
    const saved = readTheme()
    setTheme(saved)
    applyTheme(saved)
    setListen(readListen())
  }, [])

  const chooseTheme = (next: ThemeName) => {
    setTheme(next)
    applyTheme(next)
  }

  const updateListen = (patch: Partial<ListenSettings>) => {
    setListen((current) => {
      const next = { ...current, ...patch }
      writeListen(next)
      return next
    })
  }

  useEffect(() => {
    if (!region) {
      setOrder([])
      return
    }
    const ids = region.birds.filter((id) => species[id])
    setOrder(shuffle(ids))
    setIndex(0)
  }, [region])

  const deck = order.map((id) => species[id]).filter((bird): bird is Species => Boolean(bird))
  const bird = deck[index]

  useEffect(() => {
    if (!wantHere || !matched) return
    if (index !== 0) return
    setOverrideId(null)
  }, [wantHere, matched, index])

  const useHere = () => {
    setMiss(false)
    setWantHere(true)
    if (matched) setOverrideId(null)
    setPlaced(true)
  }

  const finishDeck = () => {
    setPhase("done")
  }

  const rebuild = (enterDeck: boolean) => {
    if (!region) return
    const ids = region.birds.filter((id) => species[id])
    setOrder(shuffleDeck(ids, bird?.id))
    setIndex(0)
    setShuffleCount((count) => count + 1)
    if (enterDeck) setPhase("deck")
  }

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className={`mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col ${placed ? "" : "pointer-events-none"}`}>
        {phase === "deck" && bird && region ? (
          <Flashcard
            key={`${shuffleCount}-${bird.id}-${index}`}
            bird={bird}
            index={index}
            total={deck.length}
            place={region.name}
            onPlace={() => setPicking(true)}
            onSettings={() => setSettingsOpen(true)}
            autoplay={listen.autoplay}
            loop={listen.loop}
            rate={listen.rate}
            scientific={listen.scientific}
            kind={kind}
            playToken={playToken}
            onKind={(next) => {
              setKind((current) => {
                if (current !== next) setPlayToken((token) => token + 1)
                return next
              })
            }}
            onPrev={() => setIndex((current) => Math.max(0, current - 1))}
            onShuffle={() => rebuild(true)}
            onNext={() => {
              if (index + 1 >= deck.length) finishDeck()
              else setIndex((current) => current + 1)
            }}
          />
        ) : null}

        {phase === "done" && region ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="shrink-0">
              <p className="text-xs text-muted">Birding Ear · {region.name}</p>
              <h2 className="mt-1 font-display text-3xl leading-none font-medium tracking-tight">Done</h2>
              <p className="mt-2 text-sm text-muted">{deck.length} birds.</p>
              <button type="button" onClick={() => setSettingsOpen(true)} className="mt-3 min-h-9 text-sm text-muted">
                Settings
              </button>
            </div>
            <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {deck.map((item, itemIndex) => (
                <li key={item.id} className="border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setIndex(itemIndex)
                      setPhase("deck")
                    }}
                    className="flex min-h-11 w-full items-center text-left text-sm"
                  >
                    {item.common}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => rebuild(true)}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-medium text-background"
            >
              <RotateCcw size={16} />
              Shuffle
            </button>
          </div>
        ) : null}
      </div>

      {!placed ? (
        <div className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-background/80 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]">
          <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
            <div className="flex min-h-0 min-w-0 flex-1 items-end justify-center pb-4">
              <img
                src="/sketch-flicker.jpg"
                alt="Ink sketch of a Northern Flicker"
                className="h-auto max-h-full w-auto max-w-full min-h-0 min-w-0 rounded-2xl object-contain"
              />
            </div>
            <div className="shrink-0">
              <p className="text-xs text-muted">Birding Ear</p>
              <h1 className="mt-1 font-display text-3xl leading-tight font-medium tracking-tight">
                Where are you listening?
              </h1>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={useHere}
                  className="min-h-12 w-full rounded-full bg-foreground text-sm font-medium text-background"
                >
                  {fix?.city ? `This location · ${fix.city}` : "This location"}
                </button>
                {miss ? <p className="text-center text-xs text-muted">Nothing listed nearby.</p> : null}
                <button
                  type="button"
                  onClick={() => setPicking(true)}
                  className="min-h-12 w-full rounded-full text-sm font-medium text-foreground"
                >
                  Another region
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="min-h-11 text-sm text-muted"
                >
                  Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {settingsOpen ? (
        <SettingsSheet
          theme={theme}
          listen={listen}
          onTheme={chooseTheme}
          onListen={updateListen}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {picking ? (
        <PlacePicker
          currentId={region?.id ?? null}
          onClose={() => setPicking(false)}
          onHere={() => {
            setPicking(false)
            useHere()
          }}
          onPick={(id) => {
            setOverrideId(id)
            setMiss(false)
            setWantHere(false)
            setPicking(false)
            setPlaced(true)
            setPhase("deck")
          }}
        />
      ) : null}
    </main>
  )
}
