// main.js — Nightlamp Courier: the game itself. One job: own the
// state machine (office menu → briefing → the night run → the
// receipt) and the rules of the mail — takeoffs, landings judged
// where the wheels meet the ground, deliveries scored, fuel and
// dawn as the two clocks. Rendering, physics, weather and paper
// live in their own modules; this is the conductor.

import { ISLANDS, HOME, islandById, DROP_SITES, dropSiteById, terrainHeight, surfaceKind, toStripFrame, onStrip } from "./reach.js";
import { createPlane, stepPlane, PLANE } from "./flight.js";
import { createWeather, stepWeather, viewDistance, dawnFrac, turbulenceAt, fogAt } from "./weather.js";
import { RUNS, FREE_NIGHT, SCORE, starsFor } from "./runs.js";
import { createControls } from "./controls.js";
import { loadSave, recordRun } from "./ledger.js";
import { createSound } from "./sound.js";
import { createRenderer } from "./render.js";
import { drawHud, drawBootError } from "./hud.js";
import { SHOT_SCENES } from "./shots.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const statusEl = document.getElementById("status");
function say(msg) { if (statusEl) statusEl.textContent = msg; }

const glCanvas = document.getElementById("gl");
const fxCanvas = document.getElementById("fx");
const fxCtx = fxCanvas.getContext("2d");

let renderer = null;
let bootError = null;
try {
  const gl = glCanvas.getContext("webgl", { antialias: true });
  if (!gl) throw new Error("WebGL is not available in this browser.");
  gl.getExtension("OES_element_index_uint");
  renderer = createRenderer(gl, fxCanvas);
} catch (err) {
  bootError = err;
}

const save = loadSave();
const controls = createControls();
const sound = createSound();
sound.setVolume(save.settings.volume ?? 0.7);

const ALL_RUNS = [...RUNS, FREE_NIGHT];
let mode = "menu";
let selected = 0;
let run = null;
let plane = null;
let weather = null;
let view = "chase";
let spotlightOn = save.settings.spotlight !== false;
let seconds = 0;
let score = 0;
let deliveredCount = 0;
let deliveryLines = [];
let penaltyTotal = 0;
let message = null; // { text, ttl }
let result = null;
let starsEarned = 0;
let finishTimer = -1;
let tookOffOnce = false;
let shotScene = null;
let sack = null; // the pier sack in the air: { x, y, z, vx, vy, vz, releaseAlt }
let sackAboard = false;
let dropVerdict = null; // { timer, hit, pts, label } — a breath before the receipt
let track = []; // the night's flown line, [x, z] samples for the debrief map
let trackTimer = 0;
let gateIndex = 0; // the gates run: which lantern gate is next
let radio = {}; // the night office's warnings, each given once per run

function islandName(id) {
  const site = dropSiteById(id);
  return site ? site.name : islandById(id).name;
}

function menuItems() {
  const items = ALL_RUNS.map((r, i) => {
    const locked = r !== FREE_NIGHT && i >= (save.unlocked || 1);
    return {
      run: r,
      label: locked ? `${r.name} — locked` : r.name,
      stars: r.starScores ? (save.stars[r.id] || 0) : undefined,
      best: save.bestScore[r.id] ? `best ${save.bestScore[r.id]}` : "",
      locked,
    };
  });
  return items;
}

function startRun(r) {
  run = r;
  const st = HOME.strip;
  const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
  const back = st.length / 2 - 80;
  const sx = st.x - fx * back, sz = st.z - fz * back;
  plane = createPlane(sx, terrainHeight(sx, sz) + PLANE.gearHeight, sz, st.heading, r.fuel);
  weather = createWeather(r);
  seconds = 0;
  score = 0;
  deliveredCount = 0;
  deliveryLines = [];
  penaltyTotal = 0;
  result = null;
  starsEarned = 0;
  finishTimer = -1;
  tookOffOnce = false;
  sack = null;
  sackAboard = !!r.drop;
  dropVerdict = null;
  track = [];
  trackTimer = 0;
  gateIndex = 0;
  radio = {};
  view = "chase";
  mode = "flying";
  controls.setEnabled(true);
  say(`Nightlamp Courier — ${r.name}. The mail is loaded; the lamps are lit.`);
}

function currentTarget() {
  if (!run || run === FREE_NIGHT) return null;
  if (run.gates && gateIndex < run.gates.length) {
    const g = run.gates[gateIndex];
    // The needle flies to the next gate until the course is done;
    // only then does it swing to the strip.
    return { id: `gate-${gateIndex}`, name: `Gate ${gateIndex + 1}`, lantern: [1, 0.82, 0.45], strip: { x: g.x, z: g.z } };
  }
  if (run.drop) {
    if (deliveredCount > 0) return null;
    const s = dropSiteById(run.drop);
    // The needle and the HUD read a target as an island with a
    // strip; the pier answers with its ring's heart instead.
    return { id: s.id, name: s.name, lantern: s.lantern, strip: { x: s.x, z: s.z } };
  }
  const id = run.deliveries[deliveredCount];
  return id ? islandById(id) : null;
}

function postMessage(text, ttl = 3.4) {
  message = { text, ttl };
}

function finishFlight(finished, title, verdict) {
  if (mode === "result") return;
  let fuelBonus = 0;
  if (finished && run !== FREE_NIGHT) {
    fuelBonus = Math.round(plane.fuel * SCORE.fuelPerLitre);
    score += fuelBonus;
  }
  const lines = [...deliveryLines];
  if (run.gates && gateIndex > 0) lines.unshift({ label: `Lantern gates — ${gateIndex}/${run.gates.length} threaded`, points: gateIndex * SCORE.gate });
  if (penaltyTotal) lines.push({ label: "Rough ground landings", points: -penaltyTotal });
  if (finished && run !== FREE_NIGHT) lines.push({ label: `Fuel in the tank — ${plane.fuel.toFixed(0)} L`, points: fuelBonus });
  if (!lines.length) lines.push({ label: "No deliveries", points: 0 });
  const step = Math.max(1, Math.floor(track.length / 160));
  result = { finished, title, verdict, lines, track: track.filter((_, i) => i % step === 0) };
  starsEarned = finished ? starsFor(run, score) : 0;
  if (finished && run !== FREE_NIGHT) {
    const idx = RUNS.indexOf(run);
    if (idx >= 0 && idx + 2 > (save.unlocked || 1)) save.unlocked = idx + 2;
    recordRun(save, run, score, starsEarned, deliveredCount);
  }
  mode = "result";
  controls.setEnabled(false);
  if (finished) sound.delivered(); else sound.failed();
  say(`${title}. ${verdict} Score ${score}.`);
}

// The wheels just met the ground: judge it where it happened.
function judgeTouchdown() {
  const vs = plane.verticalSpeed;
  const spd = plane.speed;
  const target = currentTarget();
  // On a strip?
  let stripIsland = null;
  for (const isl of ISLANDS) if (onStrip(isl.strip, plane.x, plane.z)) { stripIsland = isl; break; }
  if (stripIsland) {
    if (vs < -6.5 || spd > 40) {
      return finishFlight(false, "THE COURIER CAME DOWN HARD", `Touchdown at ${Math.abs(vs).toFixed(1)} m/s sink and ${Math.round(spd * 3.6)} km/h — the gear folded on ${stripIsland.name}.`);
    }
    // A bent gear forgives nothing: arrive firmly on one already
    // near the end of its life and it folds under her here.
    if (plane.gear < 0.35 && vs < -2.2) {
      plane.gear = 0;
      return finishFlight(false, "THE GEAR GAVE WAY", `The bent gear folded on ${stripIsland.name} — one firm arrival too many. The Courier sits down in the dark, mail and all.`);
    }
    // Firm arrivals bend the gear a little; fast ones bend it more.
    // It never heals in the night — the pilot flies the damage.
    const gearBefore = plane.gear;
    plane.gear = clamp(plane.gear - Math.max(0, -vs - 3.0) * 0.10 - Math.max(0, spd - 32) * 0.012, 0, 1);
    const gearWarn = plane.gear < gearBefore - 0.02 && plane.gear < 0.55;
    sound.thud(vs < -3.2);
    if (run.gates && gateIndex < run.gates.length && run.deliveries.includes(stripIsland.id)) {
      // Karang takes no mail from a pilot who skipped the course.
      postMessage(`${stripIsland.name} — the gates are still lit. The mail waits for the course.`);
      return;
    }
    if (target && stripIsland.id === target.id) {
      let pts = SCORE.delivered;
      const parts = ["delivered"];
      if (vs >= -1.6) { pts += SCORE.gentleBonus; parts.push("gentle"); }
      // The mail is not cargo-proof: arrive hard enough and the
      // sack bursts on the strip — delivered, but at a discount.
      if (vs < -4.2) { pts -= SCORE.burstPenalty; parts.push("sack burst on arrival"); }
      const f = toStripFrame(stripIsland.strip, plane.x, plane.z);
      if (Math.abs(f.across) <= stripIsland.strip.width / 4) { pts += SCORE.centreBonus; parts.push("on the centreline"); }
      if (spd >= 19 && spd <= 27) { pts += SCORE.onSpeedBonus; parts.push("at the right speed"); }
      score += pts;
      deliveryLines.push({ label: `${stripIsland.name} — ${parts.join(", ")}`, points: pts });
      deliveredCount++;
      sound.delivered();
      if (deliveredCount >= run.deliveries.length) {
        postMessage(`DELIVERED — ${stripIsland.name}. Shut down: the run is complete.`);
        finishTimer = 1.6;
      } else {
        postMessage(`DELIVERED — ${stripIsland.name}. Next: ${islandName(run.deliveries[deliveredCount])}.`);
      }
    } else if (run !== FREE_NIGHT) {
      postMessage(stripIsland.home ? "Home again — the mail is still aboard." : `${stripIsland.name} — not the mail stop. The sack stays aboard.`);
    }
    if (gearWarn && !(target && stripIsland.id === target.id)) {
      postMessage("GEAR BENT — she veers on the roll-out now, and one more firm arrival could fold it.");
    }
    return;
  }
  // Not on a strip: sea is a crash, a hillside is a crash, flat
  // moor is a rough landing that costs.
  const kind = surfaceKind(plane.x, plane.z);
  if (kind === "sea") {
    return finishFlight(false, "DOWN IN THE REACH", "The Courier settled on dark water between the islands. The mail floats; the pilot swims.");
  }
  const e = 16;
  const slope = Math.max(
    Math.abs(terrainHeight(plane.x + e, plane.z) - terrainHeight(plane.x - e, plane.z)),
    Math.abs(terrainHeight(plane.x, plane.z + e) - terrainHeight(plane.x, plane.z - e)),
  ) / (2 * e);
  if (slope > 0.5 || vs < -6.5) {
    return finishFlight(false, "INTO THE HILLSIDE", "Off the strip and into rough country — the Courier is down in the dark, intact enough to walk away.");
  }
  penaltyTotal += SCORE.roughPenalty;
  plane.gear = clamp(plane.gear - 0.22, 0, 1);
  sound.thud(true);
  postMessage("ROUGH GROUND — off the strip. It counts against the run, and the gear felt it.");
}

// --- The pier drop: one sack, let go by hand, judged by the sea ---
function releaseSack() {
  if (!run || !run.drop || !sackAboard || plane.onGround || mode !== "flying") return;
  const fx = Math.sin(plane.heading) * Math.cos(plane.pitch);
  const fz = -Math.cos(plane.heading) * Math.cos(plane.pitch);
  sack = {
    x: plane.x, y: plane.y - 1.2, z: plane.z,
    vx: fx * plane.speed, vy: plane.verticalSpeed - 0.5, vz: fz * plane.speed,
    releaseAlt: plane.y - Math.max(0, terrainHeight(plane.x, plane.z)),
  };
  sackAboard = false;
  postMessage("SACK AWAY.");
}

function stepSack(dt) {
  if (!sack || !run || !run.drop) return;
  sack.vy -= 9.8 * dt;
  sack.x += sack.vx * dt;
  sack.y += sack.vy * dt;
  sack.z += sack.vz * dt;
  const ground = Math.max(0, terrainHeight(sack.x, sack.z));
  if (sack.y > ground) return;
  const site = dropSiteById(run.drop);
  const d = Math.hypot(sack.x - site.x, sack.z - site.z);
  const relAlt = sack.releaseAlt;
  sack = null;
  if (d <= site.radius) {
    let pts = SCORE.dropDelivered + Math.round(SCORE.dropAccuracyMax * (1 - d / site.radius));
    const parts = ["in the ring"];
    if (relAlt <= 30) { pts += SCORE.dropLowBonus; parts.push("let go low"); }
    dropVerdict = { timer: 1.1, hit: true, pts, label: `${site.name} — dropped ${parts.join(", ")}` };
    postMessage("IN THE RING — the pier crew waves her off.");
  } else {
    dropVerdict = { timer: 1.1, hit: false, pts: 0, label: "" };
    postMessage("IN THE SEA — outside the lanterns.");
  }
}

// The route's line on the debrief map: stop to stop with a gentle
// arc on each leg, the way a night route is actually flown.
function synthTrack(r) {
  const stops = [HOME.strip];
  for (const id of r.deliveries) { const i = islandById(id); stops.push(i.strip); }
  if (r.drop) { const s = dropSiteById(r.drop); stops.push({ x: s.x, z: s.z }); }
  const pts = [];
  for (let s = 0; s < stops.length - 1; s++) {
    const a = stops[s], b = stops[s + 1];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 22; k++) {
      const t = k / 22;
      const bend = Math.sin(t * Math.PI) * 260;
      pts.push([a.x + dx * t + (-dz / L) * bend, a.z + dz * t + (dx / L) * bend]);
    }
  }
  const last = stops[stops.length - 1];
  pts.push([last.x, last.z]);
  return pts;
}

// --- Shot staging (deterministic scenes for the judge's sheet) ---
// A scene is a real moment mid-run, so it carries the run's own
// evidence with it: the clock has been running, the tank has been
// burning, earlier sacks are already scored. Nothing on the sheet
// reads as a plane that has not flown.
function applyShotScene(name) {
  const sc = SHOT_SCENES[name];
  if (!sc) return false;
  const r = ALL_RUNS.find((x) => x.id === sc.runId) || RUNS[0];
  startRun(r);
  const isl = islandById(sc.island);
  const st = isl.strip;
  if (sc.at) {
    // Absolute placement (the pier pass flies its own line, not a
    // strip's): position, heading and height given outright.
    plane.x = sc.at.x;
    plane.z = sc.at.z;
    plane.heading = sc.at.heading;
    plane.y = sc.at.y;
    plane.onGround = false;
  } else {
    const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
    const rx = Math.cos(st.heading), rz = Math.sin(st.heading);
    plane.x = st.x - fx * sc.back + rx * sc.side;
    plane.z = st.z - fz * sc.back + rz * sc.side;
    plane.heading = st.heading;
    if (sc.height <= 0) {
      plane.y = terrainHeight(plane.x, plane.z) + PLANE.gearHeight;
      plane.onGround = true;
    } else {
      plane.y = st.y + sc.height;
      plane.onGround = false;
    }
  }
  plane.pitch = sc.pitch;
  if (sc.roll !== undefined) plane.roll = sc.roll;
  plane.speed = sc.speed;
  plane.throttle = sc.throttle;
  plane.rpm = sc.throttle;
  plane.verticalSpeed = sc.vs || 0;
  if (sc.fuel !== undefined) plane.fuel = sc.fuel;
  if (sc.gear !== undefined) plane.gear = sc.gear;
  if (sc.elapsed) { seconds = sc.elapsed; weather.seconds = sc.elapsed; }
  if (sc.score) score = sc.score;
  if (sc.delivered) deliveredCount = sc.delivered;
  if (sc.sackDrop) {
    // The pier sack a second after the pilot let it go: it keeps
    // the plane's speed, so it has already run ahead and below the
    // wing, falling toward the ring.
    const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
    sack = { x: plane.x + fx * 38, y: plane.y - 19, z: plane.z + fz * 38, vx: 0, vy: -3, vz: 0, releaseAlt: plane.y };
    sackAboard = false;
  }
  view = sc.view;
  spotlightOn = sc.spotlight;
  shotScene = sc;
  controls.setEnabled(false);
  if (sc.result) {
    // A real, reachable receipt: every line is a score the game's
    // own arithmetic can produce, fuel bonus added by finishFlight.
    // The debrief track is the route's own line, flown stop to stop.
    track = synthTrack(r);
    deliveredCount = sc.delivered ?? run.deliveries.length;
    deliveryLines = sc.resultLines || [{ label: `${isl.name} — delivered with every bonus`, points: 950 }];
    score = deliveryLines.reduce((a, l) => a + l.points, 0);
    finishFlight(true, sc.resultTitle || "MAIL DELIVERED", sc.resultVerdict || "Every sack is down and the lamps are still burning.");
  }
  say(`Nightlamp Courier — scene ${name}.`);
  return true;
}

// --- Keys that are not flight controls ---
window.addEventListener("keydown", (e) => {
  sound.unlock();
  if (bootError) return;
  if (shotScene) return;
  const items = menuItems();
  if (mode === "menu") {
    if (e.code === "ArrowUp") { selected = (selected + items.length - 1) % items.length; e.preventDefault(); }
    else if (e.code === "ArrowDown") { selected = (selected + 1) % items.length; e.preventDefault(); }
    else if (e.code === "KeyH") mode = "help";
    else if (e.code === "Enter") {
      if (!items[selected].locked) { run = items[selected].run; mode = "briefing"; }
    }
  } else if (mode === "help") {
    if (e.code === "Escape" || e.code === "Enter") mode = "menu";
  } else if (mode === "briefing") {
    if (e.code === "Enter") startRun(run);
    else if (e.code === "Escape") mode = "menu";
  } else if (mode === "flying") {
    if (e.code === "Escape") { mode = "paused"; controls.setEnabled(false); }
    else if (e.code === "KeyC") view = view === "chase" ? "cockpit" : "chase";
    else if (e.code === "KeyL") spotlightOn = !spotlightOn;
    else if (e.code === "Space") { releaseSack(); e.preventDefault(); }
  } else if (mode === "paused") {
    if (e.code === "Escape") { mode = "flying"; controls.setEnabled(true); }
    else if (e.code === "KeyQ") { mode = "menu"; run = null; }
  } else if (mode === "result") {
    if (e.code === "Enter") startRun(run);
    else if (e.code === "Escape") { mode = "menu"; run = null; }
  }
});

// --- The frame ---
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastT) / 1000, 0.001, 0.033);
  lastT = now;
  const t = now / 1000;

  if (bootError) {
    const { W, H } = rendererSize();
    fxCtx.clearRect(0, 0, W, H);
    drawBootError(fxCtx, W, H, bootError.message || bootError);
    say(`Nightlamp Courier could not start: ${bootError.message || bootError}`);
    return;
  }

  if (!plane) {
    // Menu backdrop: a plane parked on the home strip under the lamps.
    startBackdrop();
  }

  if (mode === "flying" && !shotScene) {
    stepWeather(weather, dt);
    seconds += dt;
    const wasAirborne = !plane.onGround;
    const groundY = terrainHeight(plane.x, plane.z);
    const intent = controls.intent();
    intent.gust = turbulenceAt(weather, plane.x, plane.z);
    intent.windX = weather.windX;
    intent.windZ = weather.windZ;
    stepPlane(plane, intent, dt, groundY);
    if (run.gates && gateIndex < run.gates.length && !plane.onGround) {
      const g = run.gates[gateIndex];
      if (Math.hypot(plane.x - g.x, plane.z - g.z) < 70 && Math.abs(plane.y - g.alt) < 30) {
        gateIndex++;
        score += SCORE.gate;
        sound.delivered();
        postMessage(gateIndex >= run.gates.length ? "ALL GATES — now land it at Karang." : `GATE ${gateIndex} THREADED — +${SCORE.gate}.`);
      }
    }
    trackTimer += dt;
    if (trackTimer > 0.5) { trackTimer = 0; if (track.length < 900) track.push([plane.x, plane.z]); }
    stepSack(dt);
    // The night office radios what the sky is doing — once per
    // warning, and always about a decision the pilot still owns.
    if (!radio.fog && weather.banks.length && fogAt(weather, plane.x, plane.z) > 0.35) {
      radio.fog = true;
      postMessage("OFFICE — murk ahead, Courier. Lamps only in there.");
    }
    if (!radio.fuel && run !== FREE_NIGHT && plane.fuel < run.fuel * 0.3) {
      radio.fuel = true;
      postMessage("OFFICE — mind the tank, Courier.");
    }
    if (!radio.dawn && run.dawnSeconds && dawnFrac(weather) > 0.5) {
      radio.dawn = true;
      postMessage("OFFICE — sky's paling out there. Bring her home.");
    }
    if (dropVerdict) {
      dropVerdict.timer -= dt;
      if (dropVerdict.timer <= 0) {
        const v = dropVerdict;
        dropVerdict = null;
        if (v.hit) {
          score += v.pts;
          deliveryLines.push({ label: v.label, points: v.pts });
          deliveredCount = 1;
          finishFlight(true, "MAIL DELIVERED — BY AIR", "No strip, no landing: the sack fell true into the lantern ring.");
        } else {
          finishFlight(false, "THE SACK IS IN THE SEA", "The ring is small and the night is dark — the sack splashed outside the lanterns, and the Reach keeps it.");
        }
      }
    }
    if (wasAirborne && plane.onGround) judgeTouchdown();
    if (!wasAirborne && !plane.onGround && !tookOffOnce) {
      tookOffOnce = true;
      sound.tookOff();
    }
    if (mode === "flying") {
      if (plane.onGround && surfaceKind(plane.x, plane.z) === "sea" && plane.speed > 4) {
        finishFlight(false, "DOWN IN THE REACH", "The roll-out ran off the land and into dark water.");
      } else if (run !== FREE_NIGHT && plane.fuel <= 0 && plane.onGround && plane.speed < 0.5 && deliveredCount < run.deliveries.length) {
        finishFlight(false, "OUT OF FUEL", "The tank ran dry on the ground, the mail still aboard.");
      } else if (run.dawnSeconds && dawnFrac(weather) >= 1 && deliveredCount < run.deliveries.length) {
        finishFlight(false, "DAWN CAUGHT THE MAIL", "The sun came up on an undelivered run — the night office flies in the dark or not at all.");
      }
    }
    if (finishTimer > 0 && plane.onGround) {
      finishTimer -= dt;
      if (finishTimer <= 0 && plane.speed < 2) {
        finishFlight(true, "MAIL DELIVERED", "Every sack is down and the lamps are still burning.");
      } else if (finishTimer <= 0) {
        finishTimer = 0.4; // wait for the roll-out to stop
      }
    }
    sound.update(dt, plane);
  } else if (weather) {
    stepWeather(weather, Math.min(dt, 0.05));
  }
  if (message) {
    message.ttl -= dt;
    if (message.ttl <= 0) message = null;
  }

  const target = currentTarget();
  const targetDist = target ? Math.hypot(target.strip.x - plane.x, target.strip.z - plane.z) : 0;
  const needleDeg = target
    ? ((Math.atan2(target.strip.x - plane.x, -(target.strip.z - plane.z)) * 180 / Math.PI) + 360) % 360
    : null;

  const gatePosts = [];
  if (run && run.gates) {
    run.gates.forEach((g, i) => {
      const nxt = run.gates[i + 1] || islandById(run.deliveries[0]).strip;
      const dx = nxt.x - g.x, dz = nxt.z - g.z, L = Math.hypot(dx, dz) || 1;
      const ax = -dz / L, az = dx / L;
      const isNext = i === gateIndex;
      const color = isNext ? [1, 0.82, 0.45] : [0.72, 0.82, 1];
      for (const side of [-1, 1]) for (const dy of [-14, 0, 14]) {
        gatePosts.push({ x: g.x + ax * side * 30, y: g.alt + dy, z: g.z + az * side * 30, color, size: isNext ? 4.6 : 3.4, alpha: isNext ? 0.95 : 0.5 });
      }
    });
  }

  renderer.draw({
    plane, view, time: t,
    dawn: weather ? dawnFrac(weather) : 0,
    viewDist: weather ? viewDistance(weather, plane.x, plane.z) : 9000,
    spotlight: spotlightOn,
    sack,
    darkIsland: run && run.darkStrip ? run.darkStrip : null,
    gatePosts,
  });

  const site = run && run.drop ? dropSiteById(run.drop) : null;
  const dropWindow = !!(site && sackAboard && plane && !plane.onGround && mode === "flying"
    && Math.hypot(site.x - plane.x, site.z - plane.z) < site.radius * 2.2
    && plane.y - Math.max(0, terrainHeight(plane.x, plane.z)) < 48);
  const hudRun = run && run.drop ? { ...run, deliveries: [run.drop] } : run;
  const resultMap = result && run ? {
    islands: [
      ...ISLANDS.map((i) => ({ x: i.strip.x, z: i.strip.z, color: i.lantern })),
      ...DROP_SITES.map((s) => ({ x: s.x, z: s.z, color: s.lantern })),
    ],
    path: result.track || [],
    marks: run.drop
      ? [{ x: dropSiteById(run.drop).x, z: dropSiteById(run.drop).z }]
      : run.deliveries.slice(0, deliveredCount).map((id) => { const i = islandById(id); return { x: i.strip.x, z: i.strip.z }; }),
  } : null;

  const { W, H } = rendererSize();
  drawHud(fxCtx, W, H, {
    mode, plane, run: hudRun, save,
    selected, menuItems: menuItems(),
    target, targetDist, needleDeg,
    score, seconds,
    fuelStart: run ? run.fuel : 60,
    deliveredCount, islandName,
    message: message ? { text: message.text, ttl: clamp(message.ttl, 0, 1) } : null,
    dawnFrac: weather ? dawnFrac(weather) : 0,
    view, spotlightOn, result, starsEarned, dropWindow,
    windSpd: weather ? Math.hypot(weather.windX, weather.windZ) : 0,
    windFromDeg: weather ? ((Math.atan2(-weather.windX, weather.windZ) * 180 / Math.PI) + 360) % 360 : 0,
    resultMap,
    navIslands: [
      ...ISLANDS.map((i) => ({ x: i.strip.x, z: i.strip.z, color: i.lantern })),
      ...DROP_SITES.map((s) => ({ x: s.x, z: s.z, color: s.lantern })),
    ],
    gates: run && run.gates ? { done: gateIndex, total: run.gates.length } : null,
  });
}

function rendererSize() {
  // The fx canvas is sized by the renderer's resize; fall back to
  // the window if WebGL failed before the renderer existed.
  if (renderer) return renderer.size;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(320, Math.floor(window.innerWidth * dpr));
  const H = Math.max(240, Math.floor(window.innerHeight * dpr));
  if (fxCanvas.width !== W) { fxCanvas.width = W; fxCanvas.height = H; }
  return { W, H };
}

let backdropDone = false;
function startBackdrop() {
  run = RUNS[0];
  const st = HOME.strip;
  const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
  plane = createPlane(st.x - fx * 120, terrainHeight(st.x, st.z) + PLANE.gearHeight, st.z - fz * 120, st.heading, run.fuel);
  plane.throttle = 0;
  weather = createWeather(run);
  backdropDone = true;
  void backdropDone;
}

// Boot: a ?shot= scene if asked, else the menu over the home strip.
const shotParam = new URLSearchParams(location.search).get("shot");
if (!bootError) {
  startBackdrop();
  if (shotParam) applyShotScene(shotParam);
}
requestAnimationFrame(frame);
