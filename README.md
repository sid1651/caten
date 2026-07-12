# Settlers 3D

A production-quality 3D multiplayer strategy board game inspired by CATAN, for **3- and 4-player online rooms**. Cinematic React Three Fiber island, realtime Socket.IO multiplayer, and a fully server-authoritative rules engine.

## Quick start

```bash
npm install
npm run dev        # server on :4000 + client on :5173
```

Open http://localhost:5173, create a room, and share the 6-character code. Extra tabs in the same browser can join as different players (identity is per-tab).

MongoDB is optional: set `MONGODB_URI` (see `server/.env.example`) to persist users, rooms, game snapshots and match history. Without it, everything runs in memory.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run server + client concurrently |
| `npm test` | Game-engine unit tests + 3-client Socket.IO integration tests (54 tests) |
| `npm run typecheck` | Strict TypeScript across all three packages |
| `npm run build` | Typecheck server + production client build |

## Architecture

```
shared/   @catan/shared — types, constants, Zod schemas, socket event contract,
          deterministic hex/vertex/edge board graph (19 tiles, 54 vertices, 72 edges)
server/   Express + Socket.IO + JWT guest auth + Mongoose (optional)
          └── game-engine/  pure, I/O-free reducers: board generation, setup snake
              draft, dice & distribution, building, trading (player/counter/bank/
              ports), robber, development cards, longest road, largest army, victory
client/   Vite + React + TS + Tailwind + React Three Fiber + drei + Framer Motion
          + Zustand + Socket.IO client
```

### Server-authoritative design

Clients only send intentions (`settlement:place { vertexId }`); the server validates turn, phase, resources, placement legality and broadcasts redacted per-player views — opponents only ever see your card *count*. Dice are rolled server-side. A per-room action queue serializes mutations, so racing clicks or simultaneous trade accepts cannot duplicate cards.

### Board identity

Tiles/vertices/edges have deterministic ids (`tile_q0_r0`, `v12`, `edge_v12_v13`) derived in `shared`, so the client renders from exactly the graph the server validates against.

## Game rules implemented

Full base-game loop: snake-order setup with starting resources, dice production, robber on 7 (discard half over 7 cards, move, steal), building costs & placement rules (distance rule, road connectivity, opponent blocking), player trades with counter-offers and expiry, bank 4:1 plus 3:1/2:1 harbors, development cards (knight, road building, year of plenty, monopoly, hidden VPs, no same-turn play, one per turn), longest road (graph trail with break detection), largest army, and victory at 10 VP on your own turn with a cinematic finish.
