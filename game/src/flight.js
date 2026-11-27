// flight.js — the Courier, a single-prop mail plane, as a flight
// model. One job: step the aeroplane. Unlike a glider it has an
// engine, so the pilot's real currencies are throttle and fuel:
// thrust fights drag and the gravity along the flight path, lift
// holds while the speed does, and the tank empties in proportion
// to how hard the engine works. Pure state in, state out — the
// caller owns terrain and judging.

export const PLANE = {
  stallSpeed: 16,      // m/s — below this the wing gives up
  rotateSpeed: 19,     // m/s — she will fly from here with a pull
  maxThrust: 8.2,      // m/s^2 at full throttle, sea level
  dragK: 0.0021,       // quadratic drag coefficient
  burnIdle: 0.006,     // litres per second, engine ticking over
  burnFull: 0.036,     // extra litres per second at full throttle
  gearHeight: 1.6,     // fuselage origin above the wheels
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createPlane(x, y, z, heading, fuel) {
  return {
    x, y, z, heading,
    pitch: 0, roll: 0,
    speed: 0, verticalSpeed: 0,
    throttle: 0, rpm: 0,
    fuel, stalled: false, onGround: true,
    gear: 1, // undercarriage integrity 0..1 — hard arrivals bend it
    temp: 0.3, hot: false, // engine temperature 0..1.15 — hard work heats her
    gustPhase: 0, // the turbulence clock, so gusts feel rolling, not random
    aileron: 0, elevator: 0, // surface deflections, for the renderer
  };
}

// input: { pitch: -1..1 (pull is -1 by stick convention: ArrowDown /
// S pulls the nose up — main.js maps keys so this reads naturally),
// roll: -1..1, throttleDelta: per-second change }.
export function stepPlane(p, input, dt, groundY) {
  // Throttle and engine spool.
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  const spool = p.throttle - p.rpm;
  p.rpm += spool * Math.min(1, dt * 1.6);
  if (p.fuel <= 0) { p.fuel = 0; p.rpm = Math.max(0, p.rpm - dt * 0.25); }
  p.fuel = Math.max(0, p.fuel - (PLANE.burnIdle + PLANE.burnFull * p.rpm) * dt * (p.rpm > 0.02 ? 1 : 0.25));

  // Engine temperature: hard work heats her, airflow cools her.
  // Sustained full-throttle climbs are how she gets hot; a hot
  // engine fades — it does not seize, it just stops answering in
  // full, so the throttle is a budget twice over.
  const cooling = 0.012 + p.speed * 0.00045;
  p.temp = clamp(p.temp + (p.rpm * 0.030 - cooling) * dt, 0.15, 1.15);
  p.hot = p.temp > 0.92;
  const power = p.temp > 1 ? Math.max(0.55, 1 - (p.temp - 1) * 3) : 1;

  // Surfaces follow the stick.
  p.aileron += ((input.roll || 0) - p.aileron) * Math.min(1, dt * 7);
  p.elevator += ((input.pitch || 0) - p.elevator) * Math.min(1, dt * 7);

  const gearY = groundY + PLANE.gearHeight;
  if (p.onGround) {
    p.roll += (0 - p.roll) * Math.min(1, dt * 5);
    // Rolling: thrust accelerates, drag and rolling resistance bite.
    const acc = p.rpm * PLANE.maxThrust * power - PLANE.dragK * p.speed * p.speed - 0.35;
    p.speed = Math.max(0, p.speed + acc * dt);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += -Math.cos(p.heading) * p.speed * dt;
    p.y = gearY;
    p.verticalSpeed = 0;
    // Steering on the ground is by rudder-through-roll keys, gentle.
    p.heading += (input.roll || 0) * dt * clamp(p.speed / 26, 0, 1) * 0.55;
    // A bent gear pulls: the worse the bend, the stronger she veers
    // while rolling fast, and the pilot steers against it.
    if (p.gear < 0.55 && p.speed > 6) {
      p.gustPhase += dt * 2.2;
      p.heading += Math.sin(p.gustPhase) * (0.55 - p.gear) * dt * clamp(p.speed / 30, 0, 1) * 0.5;
    }
    p.pitch = 0;
    if (p.speed > PLANE.rotateSpeed && (input.pitch || 0) < -0.25) {
      p.onGround = false;
      p.pitch = 0.12;
    }
    p.stalled = false;
    return;
  }

  // Turbulence: rough air works the wings whether the pilot asks
  // or not — a rolling buffet on roll and pitch that the stick has
  // to keep answering.
  const gust = clamp(input.gust || 0, 0, 1);
  p.gustPhase += dt * (5.2 + gust * 3.5);
  const rollKick = Math.sin(p.gustPhase * 1.31) * 0.17 * gust + Math.sin(p.gustPhase * 2.87) * 0.06 * gust;
  const pitchKick = Math.sin(p.gustPhase * 1.93 + 1.2) * 0.05 * gust;

  // Attitude: pitch and roll chase the stick, rate-limited.
  const targetPitch = (input.pitch || 0) * -0.52 + pitchKick;
  p.pitch += clamp(targetPitch - p.pitch, -dt * 0.85, dt * 0.85);
  const targetRoll = (input.roll || 0) * 0.95 + rollKick;
  p.roll += clamp(targetRoll - p.roll, -dt * 1.9, dt * 1.9);

  // Coordinated turn: bank makes the heading, speed makes it honest.
  const turnRate = Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(14, p.speed);
  p.heading += turnRate * dt;

  // Along-path energy: thrust vs drag vs the hill of gravity.
  const acc = p.rpm * PLANE.maxThrust * power
    - PLANE.dragK * p.speed * p.speed
    - Math.sin(p.pitch) * 9.81;
  p.speed = Math.max(0, p.speed + acc * dt);

  // Vertical: the flight path wants sin(pitch) of the speed; below
  // the stall the wing stops arguing and the nose-heavy sink grows.
  p.stalled = p.speed < PLANE.stallSpeed;
  let climb = Math.sin(p.pitch) * p.speed + Math.sin(p.gustPhase * 2.41) * 1.15 * gust;
  if (p.stalled) climb -= (PLANE.stallSpeed - p.speed) * 0.85;
  p.verticalSpeed += (climb - p.verticalSpeed) * Math.min(1, dt * 2.6);

  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z += -Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += p.verticalSpeed * dt;

  // The wind is real air moving: airborne, the whole sky slides
  // sideways under her, so a crosswind leg drifts and the final
  // approach has to be crabbed into it.
  p.x += (input.windX || 0) * dt;
  p.z += (input.windZ || 0) * dt;

  if (p.y <= gearY) {
    p.y = gearY;
    p.onGround = true;
  }
}
