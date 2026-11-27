# Nightlamp Courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/zaldie/nightlamp-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/zaldie/nightlamp-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**A night mail flight game.** You fly the Courier — a single-prop
mail plane with a real engine and a real fuel tank — over the
Lantern Reach, a dark archipelago of five islands, each with one
strip lit by lanterns of its own colour. There are no thermals to
ride and no sun to steer by: you navigate by a compass needle and
by light — amber for home, blue for Karang, green for Cemara, rose
for Batu, and violet for Jauh, the far light at the edge of the
Reach. Land on the right lamps, gently, and the mail is delivered.

## Play it

```
node serve.ts
```

then open http://localhost:8080 — one command, no build step, no
installs. (Outside the grader, `MAKEFUN_OUTPUT_DIR=out node
main.ts` copies the game and writes its dossier.)

## The flying

- **Shift / Ctrl** — throttle up / down. The engine burns fuel in
  proportion to how hard it works; the tank is the run's budget.
- **↑ ↓ / W S** — push / pull the stick. Pull climbs.
- **← → / A D** — bank; on the ground they steer the roll-out.
- **C** — chase / cockpit camera. **L** — landing spotlight.
- **Space** — let the mail sack go (the pier drop only).
- **Esc** — pause; from pause, **Q** abandons the run.

Take off from Pelabuhan's amber strip, follow the gold needle on
the compass to the next island, and put her down on its lanterns.
A delivery scores for the sack itself, for a gentle touch (sink
under −1.6 m/s), for the centreline, and for arriving at the right
speed (19–27 m/s) — and every litre still in the tank at the last
stop is points. The mail is fragile too: arrive harder than
−4.2 m/s and the sack bursts on the strip, delivered at a
discount. Off-strip landings on flat moor are rough and cost;
the sea and the hillsides end the run. Through the night the
office radios its warnings — murk ahead, mind the tank, the sky
is paling — each about a decision the pilot still owns.

The airframe keeps the night's score too: the undercarriage has
an integrity gauge, and every firm arrival bends it a little. A
bent gear veers on the roll-out, and a gear bent too far folds on
the next firm touchdown — so the pilot flies the damage home, not
just the mail. The engine is a second budget: hard climbs heat
it, airflow cools it, and a hot engine fades until the pilot
backs off — throttle discipline buys fuel and power both. The
air itself pushes back as well: fog banks churn with turbulence,
and the first thermals stir while dawn is breaking, so rough air
is a route decision, not weather theatre. And every finished run
closes with a debrief: the receipt, line by line, beside a map of
the night's flown line with each delivery ringed.

## Tonight's runs

1. **First Lantern** — one sack for Karang, across the water.
2. **Two Lamps** — Karang then Cemara on one tank, with a fog bank
   sleeping between them: inside it, only lantern colours carry.
3. **The Far Light** — Batu then Jauh: the short strip, a
   crosswind, and a dawn clock. Finish before the sun does.
4. **The Pier Drop** — Batu's pier has no strip at all: a ring of
   rose lanterns floating on the water. The sack is let go from a
   low pass and judged where it splashes — accuracy and nerve,
   no landing.
5. **The Long Way Home** — the full round: Karang, Batu, then
   home to Pelabuhan, three sacks on one tank with a fog bank on
   the long middle leg.
6. **Blackout** — Cemara's lanterns have failed: land on a dark
   strip by spotlight, moonlight and its two end markers.
7. **The Lantern Gates** — race night: six lantern gates slalom
   across the water to Karang, each threaded at its own height,
   then land to close. The strip takes no mail from a pilot who
   skips the course.
8. **Free Night** — no sacks, no clock. The Reach is lit.

## How it is built

Plain static files under `game/` — no libraries, no build step,
no network. A hand-written WebGL renderer (moonlit sea with a
specular glitter path, star dome and Milky Way, rotating
lighthouse beams, a spotlight cone with its pool on the ground)
and a hand-written flight model (thrust, drag, a stall, fuel
burn, a bendable undercarriage, and turbulence the stick has to
answer). Every module has one job:

- `game/src/reach.js` — the geography: islands, strips, ground.
- `game/src/flight.js` — the powered flight model and the tank.
- `game/src/weather.js` — a real wind that drifts the plane,
  fog banks that wander and breathe, turbulence, the dawn clock.
- `game/src/runs.js` — the runs and the scoring.
- `game/src/plane.js` — the Courier as geometry and lights.
- `game/src/render.js` — the WebGL night renderer.
- `game/src/mesh.js` — hand-built geometry.
- `game/src/hud.js` — instruments, needle, and the paperwork.
- `game/src/sound.js` — a synthesized engine, wind and bells.
- `game/src/controls.js` — keyboard in, intent out.
- `game/src/ledger.js` — the mail ledger (localStorage save).
- `game/src/shots.js` — the four staged scenes for the screenshots.
- `game/src/main.js` — the state machine and the rules of the mail.

MIT licensed.
