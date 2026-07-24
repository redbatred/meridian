# Meridian

A geography guessing game. You are dropped somewhere on Earth with nothing but
the view: read the road surface, the plants, the light and the writing on the
signs, then put a pin on the map. The closer you land, the more it is worth.

Built as a full monorepo with real street level photography, a real map, and
live multiplayer.

## Playing

```bash
pnpm install
pnpm dev
```

Then open http://localhost:5173.

That is the whole setup. The game runs immediately with no account and no API
key, using **Expedition**: a world generated from each location's coordinates,
where latitude sets the light and the vegetation and the road and terrain are
built to match. It is a real game of reading a landscape.

For photographs of the actual planet, connect an imagery provider on the setup
screen. Keys are pasted into the app and kept in your browser; no dotfile and no
restart required.

| Provider | Cost | Coverage |
| --- | --- | --- |
| **Mapillary** | Free, no payment card | Real 360 street photography. Strong in Europe and in cities, thinner on rural roads. |
| **Google Street View** | Free monthly credit, but billing must be enabled | The best coverage and proper road to road movement. |
| **Expedition** | Nothing at all | Generated from coordinates. Works offline. |

## Modes

| Mode | |
| --- | --- |
| **Classic** | Five rounds, every setting under your control. |
| **Daily** | The same five locations for everyone, every day. One attempt. |
| **Streak** | Name the country and keep going. Miss once and the run ends. |
| **Party** | A room, a six character code, and a live scoreboard. |
| **Duel** | Two players. The worse guess loses health equal to the gap between you. |
| **Royale** | A full room, lowest scores eliminated each round. |

Maps range from the whole planet down to single countries, plus curated sets
(*Keep Left*, *Between the Tropics*, *The North*, *Island Life*). Movement can be
restricted the usual ways: no moving, no panning, no zooming.

## How it is put together

```
packages/shared    Domain logic: scoring, spherical geometry, the world data,
                   the multiplayer protocol. Pure, framework free, tested.
apps/server        Fastify + WebSocket. Owns rooms, rounds, timers and scores.
apps/web           React 19 + Vite. The game itself.
```

A few decisions worth knowing about:

- **Scoring lives in `packages/shared` and nowhere else.** The solo game and the
  multiplayer server compute a score with the same function, so they can never
  disagree. Distances use the haversine formula, which stays precise at the
  street scale that decides a round.
- **The score curve is `5000 · e^(-10·d/diagonal)`.** Scaling by the map's own
  diagonal is what lets a Japan-only game and a whole-world game share one
  scale without per-map tuning.
- **The server is the authority in multiplayer.** Clients propose actions; the
  room decides what happened. A modified client cannot award itself points.
- **Imagery providers sit behind one interface.** Street View, Mapillary and the
  generated world are interchangeable, which is why the game is playable before
  anything is configured.
- **The guess map is raster tiles on Leaflet, not vector tiles on WebGL.** The
  panorama already holds a WebGL context, and asking the browser for a second
  heavy one makes it drop the first. The map never needed the GPU.

Deterministic seeding drives the daily challenge and party rooms: the same seed
produces the same five locations for everyone, with no location list stored
anywhere.

## Commands

```bash
pnpm dev          # web + server together
pnpm build        # typecheck and build everything
pnpm test         # domain tests
pnpm typecheck    # every package
```

## Deploying

The two apps have genuinely different hosting needs, and this is the one thing
worth getting right up front.

**`apps/web` is a static site.** It builds to plain files and goes anywhere:
Vercel, Netlify, Cloudflare Pages, GitHub Pages. The `vercel.json` in this
repository already configures it, so on Vercel leave **Root Directory set to the
repository root** and it will build the web app and nothing else. Pointing the
root directory at `apps/server` instead makes Vercel try to build the game
server, which is not what you want and will not work.

Single player is complete on a static host: Classic, Daily and Streak all run
entirely in the browser.

**`apps/server` is a long-lived process, not a serverless function.** It holds
open WebSocket connections and keeps room state in memory between messages.
Serverless platforms, Vercel included, cannot host that. Multiplayer needs a
host that runs a persistent process, such as Railway, Render or Fly.io:

```bash
pnpm --filter @meridian/server build
pnpm --filter @meridian/server start   # honours PORT
```

Then point the web app at it by setting an environment variable at build time:

```
VITE_SERVER_URL=https://your-server-host.example.com
```

Without it the client assumes the server shares its origin, which is true in a
single-host deployment and false on a static host, where multiplayer will simply
fail to connect. Set `CORS_ORIGIN` on the server to the web app's URL.

## Attribution

Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
styled by [CARTO](https://carto.com/attributions). Street level imagery from
[Mapillary](https://www.mapillary.com/) or Google Street View, depending on what
you connect.
