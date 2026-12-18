# Meridian

![A round in progress in Meridian: the street-level view, with the guess map pinned open and a pin dropped in Western Australia](docs/media/gameplay.jpg)

Meridian is a real-time multiplayer geography game for the browser. Each round puts you at a street-level view somewhere on Earth. You read the road markings, the plants, the light and the signs, then drop a pin on the map, and the closer you land the more points you score. You can play solo, take the daily challenge, or open a room and race friends through the same locations while the scoreboard updates on every guess. Rounds use real street photography from Mapillary or Google Street View, or Expedition, a procedural landscape built from each location's coordinates that needs no account or key.

## Features

- **Six modes.** Classic: five rounds, every setting adjustable. Daily: the same five locations for every player, once a day, with a leaderboard. Streak: name the country and keep going until you miss. Party: a shared room with a live scoreboard. Duel: two players, and the worse guess loses health equal to the score gap, with damage rising in later rounds. Royale: every kilometre of error comes out of a 15,000 km budget, and the last player with budget left wins.
- **Rooms by code.** A six-character code opens a room for up to 24 players, with room chat and settings the host controls. A player whose connection drops keeps their seat, score and health for a minute.
- **Maps.** The whole world, six continents, five curated sets (City Limits, The North, Between the Tropics, Keep Left, Island Life) and 20 single countries, drawn from 100 countries.
- **Movement rules.** Free movement, or the usual restrictions: no moving, no moving or panning, or fully frozen.
- **Three imagery sources.** Google Street View, Mapillary and Expedition. API keys can be pasted into the setup screen and stay in the browser, so there's no config file to write and no restart.
- **Personal record.** A stats screen keeps your games played, best and average scores and perfect 5,000-point rounds in local storage.

## Stack

- **Language and tooling:** TypeScript throughout, in a pnpm workspace monorepo.
- **Client:** React 19, Vite 6, React Router 7 and Zustand. Three.js draws the panorama. Leaflet draws the guess map over OpenStreetMap tiles, with a d3-geo vector map as the offline fallback.
- **Server:** Node, Fastify 5 and @fastify/websocket.
- **Shared:** Zod schemas for the wire protocol, plus the scoring and geometry code. Tested with Vitest.
- **Hosting:** Vercel for the web app. `render.yaml` deploys the game server to Render.
- **Credits:** map data and map tiles © OpenStreetMap contributors, served by the OpenStreetMap Foundation's tile server. Street imagery comes from Mapillary or Google Street View.

## How it's built

```
packages/shared   Scoring, spherical geometry, world data, seeded randomness and the
                  wire protocol. Plain TypeScript with no framework code, covered by tests.
apps/server       Fastify and a WebSocket gateway. Owns rooms, rounds, timers, scores
                  and the daily leaderboard.
apps/web          The React client: panorama renderer, guess map, game and room screens.
```

- **One scoring function.** Solo games and the multiplayer server import the same `scoreGuess` from `packages/shared`, so they can never disagree. The curve is `5000 · e^(-10·d / diagonal)`. Distances use the haversine formula, and because the score scales by the map's own diagonal, a Japan-only game and a world game share one scale without tuning each map.
- **The server is the authority.** Clients send intents such as join, guess, chat and start, and the `Room` class decides what happened, runs the round timers and applies duel damage or royale attrition. A modified client can't award itself points. The gateway only handles transport: per-socket rate limiting, ping-based liveness checks and routing to rooms.
- **Validated snapshot protocol.** Every message in both directions is parsed against the Zod schemas in `packages/shared/src/protocol/messages.ts`. After each change the room broadcasts its full public state, plus small events for the client to animate. A client that reconnects takes the latest snapshot, with no stream of changes to replay.
- **Seeded locations.** The daily challenge and room rounds come from a string-seeded random generator. Every player gets the same locations, and no location list is stored anywhere.
- **Imagery behind one interface.** Street View, Mapillary and Expedition each implement the same provider interface. If a key is missing, the game falls back to Expedition, so it is playable before anything is configured. Every source is drawn as an equirectangular texture on a Three.js sphere.
- **Raster tiles for the guess map.** The panorama already holds a WebGL context, and a second heavy one can make the browser drop the first. The map uses Leaflet with OpenStreetMap raster tiles, which don't need the GPU. A CSS filter mutes the tiles to match the game's palette. If the tile server can't be reached, the game switches to an offline vector map drawn with d3-geo.
- **Split deployment.** The web app is a static build with a single-page rewrite (`apps/web/vercel.json`). The server holds open sockets and keeps rooms in memory, so it runs as a long-lived process on a separate host. `VITE_SERVER_URL` points the client at it.

## Run locally

You need Node 20 or later and pnpm 10.

```bash
pnpm install
pnpm build    # compiles the shared package, which the server imports
pnpm dev      # web app on http://localhost:5173, game server on :8787
```

Open http://localhost:5173 and pick a mode to play.

The game works in Expedition mode with no keys. For real street photography, copy `.env.example` to `.env.local` and add a Mapillary token or a Google Maps key, or paste one into the setup screen.

`pnpm test` runs the shared package's tests, and `pnpm typecheck` checks every package.

## Licence

Copyright © 2026 Redjon Mezani. All rights reserved. The source is published so it can be read and evaluated. See [LICENSE](LICENSE).
