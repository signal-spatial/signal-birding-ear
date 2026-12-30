# OPI

**Ornithological Playback Identification**

**signal_spatial** · Live at **[opi.signalspatial.com](https://opi.signalspatial.com)**

> Regional bird song and call listening flashcards. Plays the birds around you in a fresh shuffled order each visit.

## Features

- **173 species across 35 regions** spanning North America, South America, Europe, Africa, Asia, Oceania, and the Pacific. Regional decks include more of the birds people actually hear in that place.
- **Song & call playback** with an interactive waveform, `0.75×` / `1×` / `1.25×` speed control, autoplay, repeat, and separate call recordings for 105 species.
- **Three-stage flashcards:** listen to the audio first, reveal the bird photo (fitted cleanly inside the card frame across mobile and desktop screens), then reveal the common name, optional scientific name, and listening note. After the name, mark **Knew it** or **Hear it again**.
- **Done screen:** see which birds you knew, replay any bird, hear the ones to review, shuffle, or pick another region.
- **Saved progress:** marks are kept for each region. On return, review the birds marked to hear again.
- **Weak signal:** the current deck’s songs, calls, and photos are cached, and a failed recording can be retried. The next song is preloaded.
- **Install prompts:** iPhone and Android each get Home Screen instructions.
- **Song and call:** Song and Call are separate controls. If a bird has no separate call, Call stays unavailable and the card says so.
- **Mid-deck shuffle:** shuffle the active region's deck at any time without repeating the current bird on the next card.
- **Location-aware region matching:** detects your region via browser geolocation (with IP fallback) or lets you pick any region manually.
- **Keyboard shortcuts:** `Space` play/pause, `Enter` advance reveal (`Sound` → `Picture` → `Name`), `←` / `→` previous/next card.
- **Dark & light themes** and **Add to Home Screen (PWA)** support (`/?install=1&platform=ios`), with an in-app prompt for iPhone and Android.

## Getting Started

Requires **Node.js 22+**.

```bash
git clone https://github.com/signal-spatial/signal-opi.git
cd signal-opi
npm install
npm run dev
```

The dev server starts at `http://localhost:8080/`. No environment variables or external API keys are required for local development.

### Useful Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite / TanStack Start dev server on port `8080` |
| `npm run typecheck` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm run format` | Format files with Prettier |
| `npm run build` | Build production client, SSR, and Vercel Nitro output |
| `npm run preview` | Preview the production build locally |

## Project Structure

```text
├── public/                     # Static assets (intro flicker sketch, favicon, PWA icons)
├── server/                     # Nitro middleware (PWA manifest and install route)
├── src/
│   ├── components/
│   │   ├── field-ear.tsx       # Main flashcard experience, region picker, and settings sheet
│   │   └── waveform.tsx        # Canvas audio waveform visualizer
│   ├── data/
│   │   ├── catalog.ts          # 173 species entries and 35 regional decks
│   │   └── types.ts            # Species and Region type definitions
│   ├── lib/
│   │   └── deck.ts             # Region matching, shuffling, and clock formatting helpers
│   ├── routes/                 # TanStack Router root and index routes
│   └── styles.css              # Tailwind CSS theme tokens and 3D card flip styles
├── vercel.json                 # Vercel install configuration
└── vite.config.ts              # Vite, Tailwind, TanStack Start, and Nitro (Vercel) config
```

## Deployment

This app builds with Nitro's `vercel` preset (`vite.config.ts`) and deploys automatically to Vercel from `main`, served at **[opi.signalspatial.com](https://opi.signalspatial.com)** via Cloudflare DNS.

## Media Sources & Attribution

All bird photographs and audio recordings referenced in `src/data/catalog.ts` are third-party media hosted on **Wikimedia Commons** (`thumb.wikimedia.org` and `upload.wikimedia.org`, including recordings originally contributed to Xeno-canto and archived on Wikimedia Commons).

- Each entry in `src/data/catalog.ts` preserves its author credit (`imageCredit`, `audioCredit`, `callCredit`), source URL (`imagePage`, `audioPage`, `callPage`), and license (`imageLicense`, `audioLicense`, `callLicense` — primarily Creative Commons `CC BY` / `CC BY-SA`, plus Public Domain, `CC0`, `KOGL Type 1`, `FAL`, and `GFDL 1.2`).
- Attribution links to the source Wikimedia Commons pages are displayed on every card once the species name is revealed.
- Third-party photographs and recordings remain subject to their respective licenses and are **not** covered by this repository's MIT code license.

## License

Application source code is licensed under the [MIT License](LICENSE). Third-party bird media remains under each creator's respective license as listed in `src/data/catalog.ts`.

## Point of Contact

- **Project Owner:** Colin T. Stiles | [colin@signalspatial.com](mailto:colin@signalspatial.com)
