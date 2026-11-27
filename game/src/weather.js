// weather.js — the night's air: a steady wind, wandering fog banks,
// and the clock that runs toward dawn. One job: everything about
// the sky that is not the aeroplane. Fog banks are soft cylinders
// of murk; inside one, the world fades to a few hundred metres and
// only the lantern colours still carry.

export function createWeather(run) {
  const banks = (run.fogBanks || []).map((b) => ({ ...b, baseRadius: b.radius, drift: Math.random() * Math.PI * 2 }));
  return {
    windX: run.wind ? run.wind[0] : 0,
    windZ: run.wind ? run.wind[1] : 0,
    banks,
    seconds: 0,
    dawnSeconds: run.dawnSeconds || 0, // 0 = the night never ends (free flight)
  };
}

export function stepWeather(w, dt) {
  w.seconds += dt;
  for (const b of w.banks) {
    b.x += Math.sin(b.drift) * dt * 2.2;
    b.z += Math.cos(b.drift) * dt * 2.2;
    // Banks breathe as they wander: the murk thickens and thins
    // over minutes, so a route that was closed can open — and the
    // reverse.
    b.radius = b.baseRadius * (1 + 0.13 * Math.sin(w.seconds * 0.045 + b.drift * 3));
  }
}

// Fog density at a point: 0 in clear air, up to ~1 in a bank's heart.
export function fogAt(w, x, z) {
  let f = 0;
  for (const b of w.banks) {
    const d = Math.hypot(x - b.x, z - b.z);
    if (d < b.radius) {
      const t = 1 - d / b.radius;
      f = Math.max(f, t * t * b.density);
    }
  }
  return f;
}

// How far the pilot can see, in metres: clear night air carries
// lantern light a long way; a fog bank closes it right down.
export function viewDistance(w, x, z) {
  const f = fogAt(w, x, z);
  return 9000 - f * 8400;
}

// How rough the air is at a point, 0..1. Fog banks churn — the
// murk is never still — and while dawn is breaking the first
// thermals of the day stir over the water. Calm night air is 0;
// the heart of a bank at dawn is a rough ride that works the
// airframe and the pilot's arms.
export function turbulenceAt(w, x, z) {
  let t = fogAt(w, x, z) * 0.85;
  const dawn = dawnFrac(w);
  if (dawn > 0.03 && dawn < 0.97) t += 0.3;
  return Math.min(1, t);
}

// 0 = deep night, 1 = dawn breaking. Only runs with a dawn clock
// ever leave 0.
export function dawnFrac(w) {
  if (!w.dawnSeconds) return 0;
  return Math.min(1, w.seconds / w.dawnSeconds);
}
