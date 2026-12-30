# Tycoon Atlas — Agent Guide

Full-stack, server-authoritative **3D Isometric multiplayer board game** (Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4, Three.js, Zustand, Drizzle ORM, Neon Postgres, Upstash Redis).

- **GitHub:** `https://github.com/thienhoangrakan-design/tycoon-atlas` (auto-deploys to Vercel on push to `main`)
- **Production:** `https://tycoon-atlas.vercel.app` (Vercel Hobby / 100% Free Tier, project `tycoon-atlas`)

## Windows Environment & Verification

- PowerShell execution policy blocks `.ps1` shims: **always invoke `npm.cmd`, `npx.cmd`, and `gh.cmd`**.
- Verify every code change before pushing:
  ```powershell
  npx.cmd tsc --noEmit
  npx.cmd vitest run
  npm.cmd run build
  ```

## Core Invariants

- **Server-authoritative engine:** Keep `src/engine/` pure TypeScript with an injectable `RngProvider`. Production rooms inject `crypto.randomInt` inside `src/server/room-actor.ts`. Use `ClientGameAction` (distributive `Omit`) for client-dispatched actions.
- **Vercel Fluid Compute & Hobby limits:** Run all route handlers on the default Node.js runtime (omit `runtime = 'edge'`). Realtime sync uses `POST /api/rooms/[code]/action` + SSE `GET /api/rooms/[code]/stream` (recycles cleanly at 240s, under the 300s Hobby limit).
- **Dual-mode persistence:** Keep `getDb()` (`src/db/index.ts`) and Redis (`src/server/store.ts`) lazily initialized with `globalThis` fallback so `next build` and local dev succeed with zero env vars. Schema lives in `src/db/schema.ts` and `drizzle/0001_initial.sql`.
- **3D + 2D board parity:** `src/components/board/Board3DEngine.ts` uses pure `three` (zero R3F peer-dep issues) inside a client component alongside `Board2DFallback.tsx`. Both must support 40-tile (11×11) and 48-tile (13×13, Map 01) layouts.
- **Offline-safe builds:** Keep runtime Google Fonts `<link>` tags in `src/app/layout.tsx` rather than build-time `next/font/google` fetches.

## Context Pointers

Consult the relevant source before modifying a subsystem:

- **19 Maps, Economic Tags, Local Signature Decks:** `src/data/maps/` (`builder.ts` builds both 40-tile and 48-tile boards; Map 19 sets `era: 'ancient'`).
- **Card Mode (20 Tycoons, 24 Global Events):** `src/data/tycoons.ts` and `src/data/global-events.ts` (includes stage gating, tag multipliers, and Ancient-era overrides).
- **Game Rules, State Machine & Smart Bot AI:** `src/engine/rules.ts`, `src/engine/reducer.ts`, `src/engine/bot-ai.ts`, tests in `src/engine/__tests__/`.
- **Per-Room Server, Auth & Realtime API:** `src/server/room-actor.ts`, `src/server/store.ts`, `src/lib/auth.ts`, `src/app/api/`.
- **9-Language i18n (`vi` default):** `src/i18n/` (`vi`, `en-US`, `en-GB`, `fr`, `it`, `es`, `zh`, `ja`, `ko`).
- **UI, 3D Board, Audio & WebRTC Voice:** `src/components/`, `src/store/gameStore.ts`, `src/lib/sound.ts`, `src/lib/voice.ts`.

## Active Improvement Tracks

1. **UI/UX & 3D visual polish:** Elevate lobby, arena chrome, deed cards, lighting/materials, token & building meshes, and animations.
2. **Gameplay & Card Mode balance:** Tune 19 maps, 20 tycoon passives, 24 global events, and Bot AI heuristics (`value_investor`, `monopolist`, `macro_opportunist`).
3. **Production persistence:** Attach Neon Postgres + Upstash Redis via Vercel Marketplace (`vercel integration add neon`, `vercel integration add upstash`) and run `drizzle-kit push`.
