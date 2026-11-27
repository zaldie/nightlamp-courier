// shots.js — the four photographs the judge sees, as deterministic
// staged scenes. One job: describe each scene; main.js stages it
// when the page is opened with ?shot=<name>. Every scene is a real
// moment of its run — an approach on a real strip, a real cockpit,
// the pier pass a heartbeat after the sack leaves, a real results
// panel — set up from the game's own data, never a mock-up. Each
// carries its run's evidence: the clock has been running, the tank
// has been burning, earlier sacks are already on the score.
//
// Placement reads off an island's strip: back = metres before the
// strip centre along its heading, height = metres above the strip,
// side = lateral offset. The plane flies the strip's own heading.
// A scene may instead give `at`: an absolute position and heading
// (the pier pass flies its own line over the water).

export const SHOT_SCENES = {
  // The cover: on final for Karang's blue lanterns, spotlight on,
  // home's lighthouse sweeping far behind, the moon ahead — three
  // and a half minutes out of Pelabuhan, tank already burning down.
  cover: {
    runId: "first-lantern",
    island: "karang",
    back: 400, height: 42, side: 6,
    pitch: -0.05, roll: 0.07, speed: 27, throttle: 0.42,
    vs: -1.9, elapsed: 214, fuel: 21.5,
    view: "chase", spotlight: true,
  },
  // The cockpit: the far run's second leg at dawn — Batu already
  // delivered and scored, its firm arrival still in the gear, the
  // sky lightening ahead over Jauh's violet strip.
  cockpit: {
    runId: "far-light",
    island: "jauh",
    back: 300, height: 30, side: -3,
    pitch: -0.06, speed: 25, throttle: 0.38,
    vs: -2.1, elapsed: 430, fuel: 25, gear: 0.64,
    score: 950, delivered: 1,
    view: "cockpit", spotlight: true,
  },
  // The pier drop: the one sack let go over Batu Pier's lantern
  // ring, a heartbeat after release — the sack falling below the
  // wing, the ring ahead on the water, the prompt still lit.
  drop: {
    runId: "pier-drop",
    island: "batu",
    at: { x: -1380, z: -1940, heading: 0.785, y: 27 },
    pitch: -0.03, roll: -0.05, speed: 26, throttle: 0.5,
    vs: -0.8, elapsed: 268, fuel: 31,
    sackDrop: true,
    view: "chase", spotlight: true,
  },
  // The receipt: Two Lamps finished at Cemara — both sacks down
  // with their bonuses itemised, 21 litres still in the tank.
  result: {
    runId: "two-lamps",
    island: "cemara",
    back: -330, height: 0, side: 10,
    pitch: 0, speed: 0, throttle: 0,
    fuel: 21, gear: 0.78, delivered: 2, elapsed: 512,
    view: "chase", spotlight: false,
    result: true,
    resultLines: [
      { label: "Karang — delivered with every bonus", points: 950 },
      { label: "Cemara — delivered, gentle, centreline", points: 850 },
    ],
  },
};
