import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Pause, Play, RotateCcw, Shuffle } from "lucide-react"
import { regions, species } from "@/data/catalog"
import type { Region, Species } from "@/data/types"
import { formatClock, shuffle, shuffleDeck } from "@/lib/deck"
import {
  DEVICE_LOCATION_OPTIONS,
  LOCATION_DENIED_MESSAGE,
  LOCATION_NEARBY_MISS_MESSAGE,
  LOCATION_UNAVAILABLE_MESSAGE,
  parseGeoJs,
  regionFromFix,
  isPermissionDenied,
  type Fix,
  type GeoJsResponse,
} from "@/lib/locate"
import { hearAgainIds, knownCount, markLabel, type Marks } from "@/lib/marks"
import {
  cacheDeckMedia,
  deckMediaUrls,
  preloadMedia,
  registerDeckCache,
} from "@/lib/deck-cache"
import {
  marksForRegion,
  missedBirdIds,
  readRegionProgress,
  withRegionMark,
  writeRegionProgress,
  type RegionProgress,
} from "@/lib/progress"
import { APP_NAME, APP_TAGLINE } from "@/lib/brand"
import { readPlace, writePlace } from "@/lib/place"
import {
  LISTEN_KEY,
  LISTEN_KEY_FALLBACKS,
  THEME_KEY,
  THEME_KEY_FALLBACKS,
  readStored,
  writeStored,
} from "@/lib/prefs"
import { InstallPrompt } from "@/components/install-prompt"
import { Waveform } from "@/components/waveform"

type Phase = "deck" | "done"
type Stage = "sound" | "picture" | "name"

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
  const value = readStored(THEME_KEY, THEME_KEY_FALLBACKS)
  return value === "light" ? "light" : "dark"
}

function readListen(): ListenSettings {
  try {
    const raw = readStored(LISTEN_KEY, LISTEN_KEY_FALLBACKS)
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
  writeStored(LISTEN_KEY, JSON.stringify(next))
}

function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className="min-w-0">
      <p
        className={
          compact
            ? "font-display text-lg leading-none font-medium tracking-tight"
            : "font-display text-3xl leading-none font-medium tracking-tight"
        }
      >
        {APP_NAME}
      </p>
      <p className="mt-1 text-xs text-muted">{APP_TAGLINE}</p>
    </div>
  )
}

function applyTheme(next: ThemeName) {
  document.documentElement.dataset.theme = next
  const chrome = getComputedStyle(document.body).backgroundColor
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta && chrome) meta.setAttribute("content", chrome)
  writeStored(THEME_KEY, next)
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
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setFailed(false)
    setPeaks([])
    setLabel("0:00")
    setDuration(0)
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
  }, [url, attempt])

  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((current) => current + 1)
  }, [])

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

  const replay = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = 0
    void audio.play().catch(() => {})
  }, [])

  return { audioRef, playing, peaks, label, duration, toggle, replay, retry, failed }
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
  known,
  onMark,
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
  known: boolean | undefined
  onMark: (known: boolean) => void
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
          <BrandLockup compact />
          <button type="button" onClick={onPlace} className="mt-1 block max-w-full truncate text-left text-sm font-medium">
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
                <div className="flex rounded-full border border-line p-1" role="group" aria-label="Song or call">
                  <button
                    type="button"
                    onClick={() => onKind("song")}
                    aria-pressed={hearing === "song"}
                    className={`min-h-9 rounded-full px-4 text-sm ${hearing === "song" ? "bg-foreground font-medium text-background" : "text-muted"}`}
                  >
                    Song
                  </button>
                  <button
                    type="button"
                    onClick={() => onKind("call")}
                    aria-pressed={hearing === "call"}
                    disabled={!hasCall}
                    className={`min-h-9 rounded-full px-4 text-sm ${hearing === "call" ? "bg-foreground font-medium text-background" : "text-muted"} disabled:text-subtle`}
                  >
                    Call
                  </button>
                </div>
                {hasCall ? null : <p className="text-center text-xs text-muted">No separate call for this bird.</p>}
                {clip.failed ? (
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-center text-xs text-muted">This recording didn’t load. You can still flip.</p>
                    <button
                      type="button"
                      onClick={clip.retry}
                      className="min-h-9 rounded-full border border-line px-4 text-sm font-medium"
                    >
                      Try again
                    </button>
                  </div>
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
        {stage === "name" ? (
          <div className="flex gap-2" role="group" aria-label="Self-check">
            <button
              type="button"
              onClick={() => onMark(true)}
              aria-pressed={known === true}
              className={`min-h-9 rounded-full px-4 text-sm font-medium ${known === true ? "bg-foreground text-background" : "text-muted"}`}
            >
              Knew it
            </button>
            <button
              type="button"
              onClick={() => {
                onMark(false)
                setStage("sound")
                clip.replay()
              }}
              aria-pressed={known === false}
              className={`min-h-9 rounded-full px-4 text-sm font-medium ${known === false ? "bg-foreground text-background" : "text-muted"}`}
            >
              Hear it again
            </button>
          </div>
        ) : null}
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
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <BrandLockup compact />
            <h2 className="mt-3 font-display text-3xl leading-none font-medium">Settings</h2>
          </div>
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
          <InstallPrompt />
        </div>
      </div>
    </div>
  )
}

function DoneScreen({
  regionName,
  deck,
  marks,
  onSettings,
  onReplay,
  onHearAgain,
  onShuffle,
  onRegion,
}: {
  regionName: string
  deck: Species[]
  marks: Marks
  onSettings: () => void
  onReplay: (index: number) => void
  onHearAgain: () => void
  onShuffle: () => void
  onRegion: () => void
}) {
  const ids = deck.map((item) => item.id)
  const known = knownCount(ids, marks)
  const again = hearAgainIds(ids, marks)
  const marked = known + again.length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <header className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <BrandLockup compact />
          <p className="mt-2 text-xs text-muted">{regionName}</p>
          <h2 className="mt-1 font-display text-3xl leading-none font-medium tracking-tight">Done</h2>
          <p className="mt-2 text-sm text-muted">
            {marked === 0 ? `${deck.length} birds.` : `${known} of ${deck.length} known.`}
            {again.length > 0 ? ` ${again.length} to hear again.` : ""}
          </p>
        </div>
        <button type="button" onClick={onSettings} className="min-h-9 shrink-0 text-sm text-muted">
          Settings
        </button>
      </header>
      <p className="shrink-0 text-sm text-muted">Tap a bird to hear it again.</p>
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {deck.map((item, itemIndex) => (
          <li key={item.id} className="border-t border-line">
            <button
              type="button"
              onClick={() => onReplay(itemIndex)}
              aria-label={`Hear ${item.common} again`}
              className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
            >
              <span className="text-sm">{item.common}</span>
              <span className="text-xs text-muted">{markLabel(marks[item.id])}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex shrink-0 flex-col gap-2">
        {again.length > 0 ? (
          <button
            type="button"
            onClick={onHearAgain}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-foreground text-sm font-medium text-background"
          >
            Hear these again
          </button>
        ) : null}
        <button
          type="button"
          onClick={onShuffle}
          className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-medium ${
            again.length > 0 ? "text-foreground" : "bg-foreground text-background"
          }`}
        >
          <RotateCcw size={16} />
          Shuffle
        </button>
        <button type="button" onClick={onRegion} className="min-h-11 w-full text-sm font-medium">
          Another region
        </button>
      </div>
    </div>
  )
}

export function FieldEar() {
  const [phase, setPhase] = useState<Phase>("deck")
  const [fix, setFix] = useState<Fix | null>(null)
  const [networkDone, setNetworkDone] = useState(false)
  const [locating, setLocating] = useState(false)
  const [overrideId, setOverrideId] = useState<string | null>(null)
  const [placed, setPlaced] = useState(false)
  const [miss, setMiss] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [restoringHere, setRestoringHere] = useState(false)
  const introRef = useRef<HTMLDivElement>(null)
  const [picking, setPicking] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeName>("dark")
  const [listen, setListen] = useState<ListenSettings>(defaultListen)
  const [order, setOrder] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [kind, setKind] = useState<"song" | "call">("song")
  const [playToken, setPlayToken] = useState(0)
  const [shuffleCount, setShuffleCount] = useState(0)
  const [marks, setMarks] = useState<Marks>({})
  const [progress, setProgress] = useState<RegionProgress>({})
  const [reviewOffer, setReviewOffer] = useState(false)

  const matched = useMemo(() => (fix ? regionFromFix(fix, regions) : null), [fix])
  const region = useMemo(() => {
    if (overrideId) return regions.find((item) => item.id === overrideId) ?? null
    return matched
  }, [matched, overrideId])

  const networkFix = useRef<Promise<Fix | null> | null>(null)
  const locateWatchdog = useRef<number | null>(null)

  const lookupNetwork = () => {
    if (!networkFix.current) {
      networkFix.current = fetch("https://get.geojs.io/v1/ip/geo.json", {
        signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(6000) : undefined,
      })
        .then(async (response) => {
          if (!response.ok) return null
          return parseGeoJs((await response.json()) as GeoJsResponse)
        })
        .catch(() => null)
    }
    return networkFix.current
  }

  useEffect(() => {
    let cancelled = false
    void lookupNetwork().then((next) => {
      if (cancelled) return
      if (next) setFix((current) => current ?? next)
      setNetworkDone(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useLayoutEffect(() => {
    const saved = readPlace()
    if (saved?.mode === "region" && regions.some((item) => item.id === saved.regionId)) {
      setOverrideId(saved.regionId)
      setPlaced(true)
      delete document.documentElement.dataset.resume
    } else if (saved?.mode === "here") {
      setRestoringHere(true)
    } else {
      delete document.documentElement.dataset.resume
    }
    setReady(true)
  }, [])

  useEffect(() => {
    const saved = readTheme()
    setTheme(saved)
    applyTheme(saved)
    setListen(readListen())
    setProgress(readRegionProgress())
    void registerDeckCache()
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
    setMarks({})
    setReviewOffer(missedBirdIds(ids, marksForRegion(readRegionProgress(), region.id)).length > 0)
  }, [region])

  const deck = order.map((id) => species[id]).filter((bird): bird is Species => Boolean(bird))
  const bird = deck[index]
  const nextBird = deck[index + 1]
  const savedMisses = region
    ? missedBirdIds(
        region.birds.filter((id) => species[id]),
        marksForRegion(progress, region.id),
      )
    : []

  useEffect(() => {
    if (!region || deck.length === 0) return
    const birds = order.map((id) => species[id]).filter((item): item is Species => Boolean(item))
    const urls = deckMediaUrls(birds)
    preloadMedia(urls)
    void cacheDeckMedia(urls)
  }, [region, order, deck.length])

  useEffect(() => {
    if (!nextBird) return
    preloadMedia(deckMediaUrls([nextBird]))
  }, [nextBird])

  useEffect(() => {
    if (!ready || !restoringHere || placed) return
    if (matched) {
      setOverrideId(null)
      setPlaced(true)
      setMiss(null)
      setRestoringHere(false)
      writePlace({ mode: "here" })
      delete document.documentElement.dataset.resume
      return
    }
    if (!networkDone) return
    setRestoringHere(false)
    setMiss(fix ? LOCATION_NEARBY_MISS_MESSAGE : LOCATION_UNAVAILABLE_MESSAGE)
    delete document.documentElement.dataset.resume
  }, [ready, restoringHere, matched, placed, networkDone, fix])

  useEffect(() => {
    if (!ready || placed || picking || settingsOpen) return
    const root = introRef.current
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !root) return
      const nodes = [...root.querySelectorAll<HTMLElement>("button:not(:disabled)")]
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [ready, placed, picking, settingsOpen])

  const clearLocateWatchdog = () => {
    if (locateWatchdog.current !== null) {
      window.clearTimeout(locateWatchdog.current)
      locateWatchdog.current = null
    }
  }

  const failLocate = (message: string) => {
    clearLocateWatchdog()
    setLocating(false)
    setPlaced(false)
    setRestoringHere(false)
    delete document.documentElement.dataset.resume
    setMiss(message)
  }

  const placeHere = (next: Fix | null) => {
    clearLocateWatchdog()
    setLocating(false)
    if (next) setFix(next)
    const hit = next ? regionFromFix(next, regions) : null
    if (hit) {
      setOverrideId(null)
      setPlaced(true)
      setPhase("deck")
      setMiss(null)
      writePlace({ mode: "here" })
      delete document.documentElement.dataset.resume
      return
    }
    setPlaced(false)
    setRestoringHere(false)
    delete document.documentElement.dataset.resume
    setMiss(next ? LOCATION_NEARBY_MISS_MESSAGE : LOCATION_UNAVAILABLE_MESSAGE)
  }

  const fallbackToNetwork = () => {
    void lookupNetwork().then((next) => {
      if (next && regionFromFix(next, regions)) {
        placeHere(next)
        return
      }
      failLocate(LOCATION_UNAVAILABLE_MESSAGE)
    })
  }

  const chooseHere = () => {
    const geo = navigator.geolocation
    let settled = false
    const settle = (run: () => void) => {
      if (settled) return
      settled = true
      clearLocateWatchdog()
      run()
    }

    // iOS Safari only shows the permission prompt when getCurrentPosition runs
    // synchronously inside the tap handler, before any await or Permissions query.
    if (geo) {
      geo.getCurrentPosition(
        (position) => {
          settle(() => {
            placeHere({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              source: "device",
            })
          })
        },
        (error) => {
          settle(() => {
            if (isPermissionDenied(error)) {
              failLocate(LOCATION_DENIED_MESSAGE)
              return
            }
            fallbackToNetwork()
          })
        },
        DEVICE_LOCATION_OPTIONS,
      )
    }

    setMiss(null)
    setRestoringHere(false)
    setLocating(true)

    if (!geo) {
      fallbackToNetwork()
      return
    }

    locateWatchdog.current = window.setTimeout(() => {
      settle(() => fallbackToNetwork())
    }, 45000)
  }

  const finishDeck = () => {
    setPhase("done")
  }

  const rebuild = (enterDeck: boolean, ids = region?.birds.filter((id) => species[id]) ?? []) => {
    if (!region || ids.length === 0) return
    setOrder(shuffleDeck(ids, bird?.id))
    setIndex(0)
    setMarks({})
    setShuffleCount((count) => count + 1)
    if (enterDeck) setPhase("deck")
  }

  const reviewAgain = () => {
    const ids = hearAgainIds(order, marks)
    if (ids.length === 0) return
    setReviewOffer(false)
    rebuild(true, ids)
  }

  const reviewSaved = () => {
    if (savedMisses.length === 0) return
    setReviewOffer(false)
    rebuild(true, savedMisses)
  }

  const markBird = (birdId: string, known: boolean) => {
    setMarks((current) => ({ ...current, [birdId]: known }))
    if (!region) return
    setProgress((current) => {
      const next = withRegionMark(current, region.id, birdId, known)
      writeRegionProgress(next)
      return next
    })
  }

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        {placed && phase === "deck" && reviewOffer && savedMisses.length > 0 ? (
          <div className="mb-2 flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2">
            <p className="text-sm">
              {savedMisses.length === 1
                ? "1 bird to hear again from last time."
                : `${savedMisses.length} birds to hear again from last time.`}
            </p>
            <button
              type="button"
              onClick={reviewSaved}
              className="min-h-9 shrink-0 rounded-full bg-foreground px-3 text-sm font-medium text-background"
            >
              Review
            </button>
          </div>
        ) : null}

        {placed && phase === "deck" && bird && region ? (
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
            known={marks[bird.id]}
            onMark={(next) => {
              markBird(bird.id, next)
            }}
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

        {placed && phase === "done" && region ? (
          <DoneScreen
            regionName={region.name}
            deck={deck}
            marks={marks}
            onSettings={() => setSettingsOpen(true)}
            onReplay={(itemIndex) => {
              setIndex(itemIndex)
              setPhase("deck")
            }}
            onHearAgain={reviewAgain}
            onShuffle={() => rebuild(true)}
            onRegion={() => setPicking(true)}
          />
        ) : null}
      </div>

      {!placed ? (
        <div
          ref={introRef}
          data-intro=""
          className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-background px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
            <div className="flex min-h-0 min-w-0 flex-1 items-end justify-center pb-4">
              <img
                src="/sketch-flicker.jpg"
                alt="Ink sketch of a Northern Flicker"
                className="h-auto max-h-full w-auto max-w-full min-h-0 min-w-0 rounded-2xl object-contain"
              />
            </div>
            <div className="shrink-0">
              <BrandLockup />
              <h1 className="mt-3 font-display text-3xl leading-tight font-medium tracking-tight">
                Where are you listening?
              </h1>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={chooseHere}
                  disabled={locating}
                  className="min-h-12 w-full rounded-full bg-foreground text-sm font-medium text-background disabled:opacity-60"
                >
                  {locating ? "Finding your location" : "This location"}
                </button>
                <p className="min-h-4 text-center text-sm text-foreground">{miss ?? "\u00a0"}</p>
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
                <InstallPrompt />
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
            chooseHere()
          }}
          onPick={(id) => {
            setOverrideId(id)
            setMiss(null)
            setRestoringHere(false)
            setPicking(false)
            setPlaced(true)
            setPhase("deck")
            writePlace({ mode: "region", regionId: id })
            delete document.documentElement.dataset.resume
          }}
        />
      ) : null}
    </main>
  )
}
