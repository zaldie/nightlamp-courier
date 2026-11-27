// reach.js — the Lantern Reach: five dark islands in a night sea,
// each with one lantern-lit strip. One job: the geography — the
// heightfield, the islands and their strips, and the answers every
// other module needs (how high is the ground here, whose strip is
// this, what kind of surface). Pure functions, no state.
//
// North is -Z, east is +X, heights in metres. The sea sits at y=0.

export const WORLD_HALF = 7200;
export const SEA_Y = 0;

// A strip: centre, heading (radians, 0 = north), size, and the flat
// height the terrain is pressed to underneath it. Lantern colour is
// the island's signature — no two strips burn the same.
export const ISLANDS = [
  {
    id: "pelabuhan", name: "Pelabuhan", home: true,
    x: 0, z: 2500,
    strip: { x: 0, z: 2500, heading: 0, length: 720, width: 44, y: 26 },
    lantern: [1.0, 0.72, 0.3], // warm amber — home
    bumps: [[0, 2500, 1500, 120], [-700, 1900, 800, 170], [800, 3100, 900, 150], [200, 1600, 700, 90]],
  },
  {
    id: "karang", name: "Karang", home: false,
    x: -2700, z: 300,
    strip: { x: -2700, z: 300, heading: 0.5, length: 560, width: 38, y: 20 },
    lantern: [0.45, 0.85, 1.0], // ice blue
    bumps: [[-2700, 300, 950, 95], [-3200, -200, 600, 130], [-2100, 800, 550, 80]],
  },
  {
    id: "cemara", name: "Cemara", home: false,
    x: 2400, z: -700,
    strip: { x: 2400, z: -700, heading: -0.4, length: 600, width: 40, y: 24 },
    lantern: [0.55, 1.0, 0.6], // green
    bumps: [[2400, -700, 1050, 110], [3000, -1300, 650, 150], [1700, -100, 600, 85]],
  },
  {
    id: "batu", name: "Batu", home: false,
    x: -1300, z: -3000,
    strip: { x: -1300, z: -3000, heading: 1.1, length: 470, width: 34, y: 30 },
    lantern: [1.0, 0.45, 0.75], // rose
    bumps: [[-1300, -3000, 800, 105], [-800, -3500, 520, 140], [-1900, -2600, 500, 90]],
  },
  {
    id: "jauh", name: "Jauh", home: false,
    x: 3500, z: -3400,
    strip: { x: 3500, z: -3400, heading: 0.2, length: 420, width: 32, y: 22 },
    lantern: [0.8, 0.6, 1.0], // violet — the far light
    bumps: [[3500, -3400, 720, 90], [4000, -3900, 480, 120], [3000, -2900, 450, 75]],
  },
];

export const HOME = ISLANDS[0];

// The one address in the Reach with no strip: Batu's pier, a ring
// of rose lanterns floating on the water south of the island. Mail
// for the pier is not landed — it is let go from a low pass and
// judged where it splashes.
export const DROP_SITES = [
  {
    id: "batu-pier", name: "Batu Pier", island: "batu",
    x: -1300, z: -2020, radius: 55,
    lantern: [1.0, 0.45, 0.75], // rose, like its island
  },
];

export function dropSiteById(id) {
  return DROP_SITES.find((s) => s.id === id) || null;
}

export function islandById(id) {
  return ISLANDS.find((i) => i.id === id) || HOME;
}

// Deterministic hash noise, the same dice everywhere it is rolled.
export function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, z, cell) {
  const ix = Math.floor(x / cell), iz = Math.floor(z / cell);
  const fx = x / cell - ix, fz = z / cell - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz; // 0..1
}

// Raw land height before strips are pressed in: island bumps over a
// drowned floor, with a broad swell so coasts are not perfect cones.
export function landHeight(x, z) {
  let h = -9;
  for (const isl of ISLANDS) {
    for (const [bx, bz, r, peak] of isl.bumps) {
      const d2 = (x - bx) * (x - bx) + (z - bz) * (z - bz);
      const t = Math.max(0, 1 - d2 / (r * r));
      h += peak * t * t;
    }
  }
  if (h > 0) h += (smoothNoise(x, z, 700) - 0.5) * 14 + (smoothNoise(x, z, 190) - 0.5) * 5;
  return h;
}

// A point in a strip's own frame: along (metres from the centre
// along the heading) and across. Written out longhand because the
// rotation is the one place a sign error would hide: forward along
// the strip is (sin h, -cos h), right is (cos h, sin h) — the same
// convention as the flight model's heading.
export function toStripFrame(strip, x, z) {
  const dx = x - strip.x, dz = z - strip.z;
  const fx = Math.sin(strip.heading), fz = -Math.cos(strip.heading);
  const rx = Math.cos(strip.heading), rz = Math.sin(strip.heading);
  return { along: dx * fx + dz * fz, across: dx * rx + dz * rz };
}

export function onStrip(strip, x, z, pad = 0) {
  const f = toStripFrame(strip, x, z);
  return Math.abs(f.along) <= strip.length / 2 + pad && Math.abs(f.across) <= strip.width / 2 + pad;
}

// The ground the plane meets: land pressed flat under every strip,
// so a strip is a table even where its island wants to slope.
export function terrainHeight(x, z) {
  let h = landHeight(x, z);
  for (const isl of ISLANDS) {
    const st = isl.strip;
    const f = toStripFrame(st, x, z);
    const dxOut = Math.max(0, Math.abs(f.across) - st.width / 2 - 30);
    const dzOut = Math.max(0, Math.abs(f.along) - st.length / 2 - 60);
    const d = Math.hypot(dxOut, dzOut);
    const blend = d >= 190 ? 0 : 1 - (d / 190) * (d / 190) * (3 - 2 * (d / 190));
    if (blend > 0) h = h + (st.y - h) * blend;
  }
  return h;
}

export function surfaceKind(x, z) {
  const h = terrainHeight(x, z);
  if (h <= 1.2) return "sea";
  for (const isl of ISLANDS) if (onStrip(isl.strip, x, z)) return "strip";
  // Steep ground reads as bare rock; the rest is dark moor.
  const e = 18;
  const slope = Math.max(
    Math.abs(terrainHeight(x + e, z) - terrainHeight(x - e, z)),
    Math.abs(terrainHeight(x, z + e) - terrainHeight(x, z - e)),
  ) / (2 * e);
  if (slope > 0.55) return "rock";
  return h > 120 ? "snow" : "moor";
}
