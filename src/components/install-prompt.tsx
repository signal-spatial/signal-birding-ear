import { useEffect, useState } from "react"
import { APP_NAME } from "@/lib/brand"
import { readStored, writeStored } from "@/lib/prefs"

const DISMISS_KEY = "opi-install-dismissed"

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

function isStandalone() {
  if (typeof window === "undefined") return false
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  )
}

function isIos() {
  const ua = navigator.userAgent || ""
  const touch = navigator.maxTouchPoints || 0
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent || "")
}

export function InstallPrompt() {
  const [visible, setVisible] = useState(false)
  const [ios, setIos] = useState(false)
  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null)
  const [showSteps, setShowSteps] = useState(false)

  useEffect(() => {
    if (isStandalone() || readStored(DISMISS_KEY, []) === "1") return
    const iosDevice = isIos()
    setIos(iosDevice)
    if (iosDevice || isAndroid()) setVisible(true)
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as InstallPromptEvent)
      if (readStored(DISMISS_KEY, []) !== "1" && !isStandalone()) setVisible(true)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    return () => window.removeEventListener("beforeinstallprompt", onPrompt)
  }, [])

  if (!visible) return null

  const dismiss = () => {
    writeStored(DISMISS_KEY, "1")
    setVisible(false)
  }

  const install = async () => {
    if (deferred) {
      await deferred.prompt()
      const choice = await deferred.userChoice
      if (choice.outcome === "accepted") {
        setVisible(false)
        return
      }
    }
    setShowSteps(true)
  }

  return (
    <div className="mt-3 rounded-2xl border border-line px-3 py-3">
      <p className="text-sm font-medium">Add {APP_NAME} to your Home Screen</p>
      <p className="mt-1 text-xs text-muted">
        {ios
          ? "On iPhone or iPad, add it from the Share menu so it opens like an app."
          : "On Android, install it so the deck can open from your Home Screen."}
      </p>
      {showSteps ? (
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted">
          {ios ? (
            <>
              <li>Tap Share in the browser bar.</li>
              <li>Choose Add to Home Screen.</li>
            </>
          ) : (
            <>
              <li>Open the browser menu.</li>
              <li>Choose Install app or Add to Home screen.</li>
            </>
          )}
        </ol>
      ) : null}
      <div className="mt-2 flex gap-2">
        {ios ? (
          <a
            href="/?install=1&platform=ios"
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-full bg-foreground px-3 text-sm font-medium text-background"
          >
            iPhone steps
          </a>
        ) : (
          <button
            type="button"
            onClick={() => void install()}
            className="min-h-10 flex-1 rounded-full bg-foreground px-3 text-sm font-medium text-background"
          >
            {deferred ? "Install" : "Android steps"}
          </button>
        )}
        <button type="button" onClick={dismiss} className="min-h-10 px-3 text-sm text-muted">
          Not now
        </button>
      </div>
    </div>
  )
}
