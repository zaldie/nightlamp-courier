// runs.js — tonight's mail: the delivery runs and the scoring.
// One job: what has to be flown, in what order, with how much fuel,
// and what a delivery is worth. A run is a list of islands to land
// on, in order, starting and ending wherever the last landing
// leaves you — the final delivery is the flight's end (land there
// and stop). Stars are score bands, set per run.

export const SCORE = {
  delivered: 400,        // the sack is down, any landing that counts
  gentleBonus: 250,      // sink softer than -1.6 m/s at the touch
  centreBonus: 200,      // within a quarter of the strip's width
  onSpeedBonus: 100,     // touching between 19 and 27 m/s
  fuelPerLitre: 12,      // every litre still in the tank at the end
  roughPenalty: 220,     // off the strip but on the island, rolling
  burstPenalty: 150,     // the sack itself bursts on a hard arrival
  dropDelivered: 400,    // the pier sack lands inside the lantern ring
  dropAccuracyMax: 300,  // scaled by how close to the ring's heart it splashes
  dropLowBonus: 150,     // let go below 30 m — low and brave
  gate: 120,             // each lantern gate threaded on the gates run
};

export const RUNS = [
  {
    id: "first-lantern",
    name: "1 · First Lantern",
    brief: "One sack for Karang, the blue lamps across the water. Take off north, follow the needle, land on the light.",
    deliveries: ["karang"],
    fuel: 30,
    wind: [1.5, 0.5],
    fogBanks: [],
    dawnSeconds: 0,
    starScores: [500, 800, 1100],
  },
  {
    id: "two-lamps",
    name: "2 · Two Lamps",
    brief: "Karang's blue, then Cemara's green, one tank. A fog bank sleeps between them — climb over it or feel your way around.",
    deliveries: ["karang", "cemara"],
    fuel: 38,
    wind: [3.2, -1.2],
    fogBanks: [{ x: 200, z: -300, radius: 1500, density: 0.9 }],
    dawnSeconds: 0,
    starScores: [1100, 1600, 2100],
  },
  {
    id: "far-light",
    name: "3 · The Far Light",
    brief: "Batu's rose, then Jauh's violet at the edge of the Reach — the short strip, a crosswind, and dawn coming. Two sacks, no waste.",
    deliveries: ["batu", "jauh"],
    fuel: 44,
    wind: [5.5, 2.8],
    fogBanks: [{ x: 1200, z: -2100, radius: 1300, density: 0.85 }],
    dawnSeconds: 720,
    starScores: [1200, 1800, 2400],
  },
  {
    id: "pier-drop",
    name: "4 · The Pier Drop",
    brief: "Batu's pier has no strip — a ring of rose lanterns on the water. One sack, let go from a low pass over the ring: Space releases it, and the sea judges where it falls.",
    deliveries: [],
    drop: "batu-pier",
    fuel: 40,
    wind: [4.5, -2.0],
    fogBanks: [],
    dawnSeconds: 0,
    starScores: [650, 900, 1100],
  },
  {
    id: "milk-run",
    name: "5 · The Long Way Home",
    brief: "The full round: Karang's blue, Batu's rose, then home to Pelabuhan's amber — three sacks, one tank, and the last leg is the longest. What the tank says, goes.",
    deliveries: ["karang", "batu", "pelabuhan"],
    fuel: 52,
    wind: [3.8, 1.6],
    fogBanks: [{ x: -600, z: -1400, radius: 1400, density: 0.8 }],
    dawnSeconds: 0,
    starScores: [1600, 2300, 2900],
  },
  {
    id: "blackout",
    name: "6 · Blackout",
    brief: "Cemara's lanterns have failed — the strip is dark but for its two end markers. One sack, landed by spotlight, moonlight and nerve on an unlit strip.",
    deliveries: ["cemara"],
    darkStrip: "cemara",
    fuel: 36,
    wind: [2.6, -0.8],
    fogBanks: [],
    dawnSeconds: 0,
    starScores: [500, 800, 1100],
  },
  {
    id: "lantern-gates",
    name: "7 · The Lantern Gates",
    brief: "Race night: six lantern gates slalom across the water to Karang, each threaded at its own height, then land to close the run. Karang takes no mail from a pilot who skips the course.",
    deliveries: ["karang"],
    gates: [
      { x: -400, z: 2050, alt: 90 },
      { x: -900, z: 1500, alt: 70 },
      { x: -1500, z: 1250, alt: 110 },
      { x: -2000, z: 800, alt: 65 },
      { x: -2350, z: 500, alt: 95 },
      { x: -2580, z: 330, alt: 55 },
    ],
    fuel: 36,
    wind: [3.0, 1.0],
    fogBanks: [],
    dawnSeconds: 0,
    starScores: [1100, 1500, 1850],
  },
];

export const FREE_NIGHT = {
  id: "free-night",
  name: "Free Night",
  brief: "No sacks, no clock. The Reach is lit and the tank is full — fly where the lamps take you.",
  deliveries: [],
  fuel: 60,
  wind: [2.0, 1.0],
  fogBanks: [],
  dawnSeconds: 0,
  starScores: null,
};

export function starsFor(run, score) {
  if (!run.starScores) return 0;
  let s = 0;
  for (const band of run.starScores) if (score >= band) s++;
  return s;
}
