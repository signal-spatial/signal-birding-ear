import { useEffect, useRef, type RefObject } from "react"

type WaveformProps = {
  audioRef: RefObject<HTMLAudioElement | null>
  peaks: number[]
  playing: boolean
}

function cssColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

export function Waveform({ audioRef, peaks, playing }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const peaksRef = useRef(peaks)
  peaksRef.current = peaks

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let frame = 0
    let alive = true

    const draw = () => {
      if (!alive) return
      const parent = canvas.parentElement
      if (!parent) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (w < 2 || h < 2) return
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
      }
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const ink = cssColor("--color-foreground", "#f3f1ec")
      const quiet = cssColor("--color-line", "#34322e")
      const accent = cssColor("--color-accent", "#9aada6")
      const data = peaksRef.current.length
        ? peaksRef.current
        : Array.from({ length: 56 }, (_, i) => 0.18 + Math.abs(Math.sin(i * 0.55)) * 0.12)
      const n = data.length
      const gap = 3
      const barW = Math.max(2, (w - gap * (n - 1)) / n)
      const audio = audioRef.current
      const duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0
      const progress = duration > 0 && audio ? audio.currentTime / duration : 0

      data.forEach((peak, i) => {
        const x = i * (barW + gap)
        const magnitude = Math.max(0.08, Math.min(1, peak))
        const barH = Math.max(3, magnitude * (h * 0.72))
        const y = (h - barH) / 2
        const played = (i + 0.5) / n <= progress
        ctx.fillStyle = played ? ink : quiet
        const radius = Math.min(2, barW / 2)
        ctx.beginPath()
        ctx.roundRect(x, y, barW, barH, radius)
        ctx.fill()
      })

      if (progress > 0 && progress < 1) {
        ctx.fillStyle = accent
        ctx.fillRect(Math.max(0, progress * w - 0.75), 6, 1.5, h - 12)
      }
    }

    const loop = () => {
      draw()
      if (playing) frame = requestAnimationFrame(loop)
    }
    loop()

    const onResize = () => draw()
    window.addEventListener("resize", onResize)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", onResize)
    }
  }, [audioRef, playing])

  return (
    <div className="h-auto max-h-16 min-h-8 w-full flex-1">
      <canvas
        ref={canvasRef}
        className="h-full w-full"
        role="img"
        aria-label="Waveform of this recording"
      />
    </div>
  )
}
