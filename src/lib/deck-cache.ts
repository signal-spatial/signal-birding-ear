import type { Species } from "@/data/types"

export function deckMediaUrls(birds: readonly Species[]): string[] {
  const urls = new Set<string>()
  for (const bird of birds) {
    urls.add(bird.audioUrl)
    if (bird.callUrl) urls.add(bird.callUrl)
    urls.add(bird.imageUrl)
  }
  return [...urls]
}

export function preloadMedia(urls: readonly string[]) {
  for (const url of urls) {
    if (/\.(mp3|ogg|oga|wav|m4a)(\?|$)/i.test(url) || url.includes("upload.wikimedia.org")) {
      const audio = new Audio()
      audio.preload = "auto"
      audio.src = url
      continue
    }
    const image = new Image()
    image.src = url
  }
}

export async function registerDeckCache() {
  if (!import.meta.env.PROD) return null
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null
  try {
    return await navigator.serviceWorker.register("/sw.js")
  } catch {
    return null
  }
}

export async function cacheDeckMedia(urls: readonly string[]) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return
  try {
    const registration = await navigator.serviceWorker.ready
    registration.active?.postMessage({ type: "CACHE_DECK", urls: [...urls] })
  } catch {
    /* offline cache is optional */
  }
}
