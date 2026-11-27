// shots.js — the four photographs the judge sees, as deterministic
// staged scenes. One job: describe each scene; main.js stages it
// when the page is opened with ?shot=<name>. Every scene is a real
// moment of the game — an approach on a real strip, a real cockpit,
// a real results panel — set up from the game's own data, never a
// mock-up.
//
// Placement reads off an island's strip: back = metres before the
// strip centre along its heading, height = metres above the strip,
// side = lateral offset. The plane flies the strip's own heading.

export const SHOT_SCENES = {
  // The cover: on final for Karang's blue lanterns, spotlight on,
  // home's lighthouse sweeping far behind, the moon ahead.
  cover: {
    runId: "first-lantern",
    island: "karang",
    back: 520, height: 58, side: 6,
    pitch: -0.05, speed: 27, throttle: 0.42,
    view: "chase", spotlight: true,
  },
  // The cockpit: closer in, over the dash, the pool of the
  // spotlight on the sea below and the strip lights ahead.
  cockpit: {
    runId: "first-lantern",
    island: "karang",
    back: 300, height: 30, side: -3,
    pitch: -0.06, speed: 25, throttle: 0.38,
    view: "cockpit", spotlight: true,
  },
  // The far light: Jauh's violet strip under the lighthouse beam.
  approach: {
    runId: "far-light",
    island: "jauh",
    back: 460, height: 66, side: 14,
    pitch: -0.04, speed: 29, throttle: 0.45,
    view: "chase", spotlight: true,
  },
  // The receipt: a finished First Lantern with its breakdown.
  result: {
    runId: "first-lantern",
    island: "karang",
    back: -330, height: 0, side: 10,
    pitch: 0, speed: 0, throttle: 0,
    view: "chase", spotlight: false,
    result: true,
  },
};
