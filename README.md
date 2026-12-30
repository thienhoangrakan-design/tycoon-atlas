# Tycoon Atlas — Global 3D Property Board Game

Full-stack, server-authoritative **3D Isometric multiplayer board game** built with **Next.js 16 (App Router)**, **Three.js**, **TypeScript**, **Tailwind CSS v4**, **Zustand**, **Drizzle ORM (Neon Postgres)**, and **Upstash Redis**.

## Highlights
- **19 Curated Maps** (`src/data/maps/`):
  - Map 01 **Global Powers** — **48-tile Grand Board** (10 color groups, 13×13 perimeter).
  - Maps 02–19 — **40-tile Standard Boards** (8 color groups, 11×11 perimeter) including *Vietnam*, *United Kingdom* (Belfast), *Japan*, *Greater China*, *South & Central Asia* (Bangladesh & Kyrgyzstan), *Oceania* (Samoa), and *Ancient World* (full ancient-era Global Event terminology).
- **Card Mode (Realistic Mode)**:
  - **20 Historical Tycoons** across 4 archetypes (*Builders*, *Financiers*, *Trade & Infrastructure*, *Crisis Tacticians*).
  - **24 Global Events** with stage gating (`early` / `mid` / `late`), Economic Tag multipliers (`#oil`, `#finance`, `#tourism`, `#industry`, `#agriculture`, `#seaport`, `#semiconductor`, `#minerals`), and Ancient World overrides.
  - **Local Signature Decks** (6–7 unique cards per map).
- **Complete House Rules & Core Engine** (`src/engine/`):
  - Starting Cash, per-phase Turn Timers, Vacation Cash pot, Live Auction on skipped land (+ countdown extension & min increment), Even Build/Sell, 32 Houses / 12 Hotels supply limit, Rent in Jail toggle, Bank bankruptcy policy (`auction` vs `return`), x2 GO bonus, Speed Mode (random starting tiles & round/time limits), Trade & Counter-Offer with spam limit, Mortgaged Transfer (10% fee vs immediate unmortgage), Debt Resolution phase, Jail rules, and AFK auto-action.
- **Smart Economic Bot AI** (`src/engine/bot-ai.ts`): 3 archetypes (`value_investor`, `monopolist`, `macro_opportunist`).
- **Per-Room Server Authority** (`src/server/room-actor.ts`): Isolated async command lock, `crypto.randomInt` RNG, SSE realtime streaming (`/api/rooms/[code]/stream`), reconnect tokens, vote-kick, chat/emotes, and WebRTC mesh voice chat signaling.
- **9 Languages** (`src/i18n/`): Tiếng Việt (primary), English (US & UK), Français, Italiano, Español, 中文, 日本語, 한국어.

## Local Development
```bash
npm install
npm test
npm run dev
```

## Optional Persistent Storage (100% Free Tier on Vercel)
Without env vars, Tycoon Atlas runs cleanly with its built-in in-memory fallback. For persistent accounts, ELO leaderboard, and multi-instance room sync on Vercel:
```bash
vercel integration add neon
vercel integration add upstash
vercel env pull .env.local --yes
npx drizzle-kit push
```
The SQL migration is also included at `drizzle/0001_initial.sql`.
