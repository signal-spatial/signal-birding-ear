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

Requires **Node.js 26.15.1** (current LTS) and **npm 11.21.3**, pinned in [`.nvmrc`](.nvmrc), [`package.json`](package.json) `engines` / `packageManager`, the dev container, and CI.

The same install path is [`scripts/setup.sh`](scripts/setup.sh): it checks the Node pin and runs `npm ci`. A version mismatch or install error fails the script.

```bash
git clone https://github.com/signal-spatial/signal-opi.git
cd signal-opi
nvm install   # or otherwise install Node 26.15.1
bash scripts/setup.sh
npm run dev
```

The dev server starts at `http://localhost:8080/`. No environment variables or external API keys are required for local development. Copy [`.env.example`](.env.example) to `.env.local` only when you need to override a setting.

### GitHub Codespaces (including a phone browser)

1. On the phone, open [github.com/signal-spatial/signal-opi](https://github.com/signal-spatial/signal-opi) in the browser and sign in.
2. Tap **Code**, then **Codespaces**, then **Create codespace on main** (or the branch you want).
3. Wait for the container to build and for `scripts/setup.sh` to finish. The first start installs Node 26.15.1 and npm packages.
4. Open the Codespaces terminal and run `npm run dev`.
5. When port **8080** is forwarded, open it from the Ports view. Forwarded ports stay **private** by default, so only your GitHub session can open the preview.

The editor runs in the mobile browser. Use the terminal for git, tests, and the dev server.

### Cursor cloud agents

Cursor reads [`.cursor/environment.json`](.cursor/environment.json). That config builds the same Dockerfile as the dev container, runs `scripts/setup.sh` on install, and starts `npm run dev` on port 8080. Start a cloud agent on this repository after the environment file is on the default branch, or point the agent at a branch that already contains it.

### Windows PC (WSL2 + Dev Container)

Clone the repo onto the WSL2 Linux filesystem (for example `\\wsl$\Ubuntu\home\<you>\signal-opi`) so file watching and permissions stay reliable.

1. Install [WSL2](https://learn.microsoft.com/windows/wsl/install) with Ubuntu, [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) using the WSL2 backend, and [VS Code](https://code.visualstudio.com/) with the **Dev Containers** extension.
2. In the Ubuntu terminal:

```bash
git clone https://github.com/signal-spatial/signal-opi.git
cd signal-opi
code .
```

3. In VS Code, run **Dev Containers: Reopen in Container**. The container installs Node 26.15.1 and runs `scripts/setup.sh`.
4. In the container terminal, run `npm run dev` and open the forwarded port 8080.

### Secrets

This repository is public. Do not commit `.env`, `.env.local`, tokens, database URLs, or auth secrets.

| Where | What belongs there |
| --- | --- |
| Vercel project environment variables | Production and preview `DATABASE_URL`, Better Auth, and any deployer-injected `GROK_*` / `VITE_*` values |
| GitHub Codespaces secrets | Optional personal overrides for a codespace |
| GitHub Actions secrets | Only if a future workflow needs credentials; current CI needs none |
| Cursor cloud agent environment secrets | Optional keys for agents; local preview does not need them |

`.env.example` lists every variable the app and its helper scripts read. Values stay empty on purpose.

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
├── .devcontainer/              # Codespaces and local Dev Container
├── .cursor/environment.json    # Cursor cloud agent environment
├── .github/workflows/ci.yml    # Lint, typecheck, test, and build
├── scripts/setup.sh            # Shared npm ci used by containers and CI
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
