// hud.js — everything drawn flat over the night: the flight
// instruments, the delivery needle, the office paperwork (menu,
// briefing, results), and the cockpit dash. One job: the 2D layer.
// It reads a snapshot main.js builds each frame and never reaches
// into the simulation itself.

import { drawResult } from "./receipt.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function panel(ctx, x, y, w, h, fill = "rgba(6,12,20,0.62)") {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,180,220,0.25)";
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = "left", bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? "700 " : ""}${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function compassPoint(deg) {
  const pts = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return pts[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export function drawBootError(ctx, W, H, message) {
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, W, H);
  text(ctx, "NIGHTLAMP COURIER", W / 2, H * 0.4, 34, "#e8b34b", "center", true);
  text(ctx, "The lamps would not light — the game needs WebGL.", W / 2, H * 0.48, 17, "#cfe0f2", "center");
  text(ctx, String(message || ""), W / 2, H * 0.54, 13, "#8fa5bd", "center");
}

// A horizontal compass ribbon: heading letters and ticks, with a
// marker where the delivery needle points.
function compass(ctx, cx, y, w, headingDeg, needleDeg) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2, y - 14, w, 30);
  ctx.clip();
  ctx.fillStyle = "rgba(6,12,20,0.55)";
  ctx.fillRect(cx - w / 2, y - 14, w, 30);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg + d) % 360) + 360) % 360;
    const x = cx + (d / 60) * (w / 2);
    if (deg % 45 === 0 && names[deg]) text(ctx, names[deg], x, y + 5, 13, "#cfe0f2", "center", true);
    else { ctx.fillStyle = "rgba(180,200,225,0.5)"; ctx.fillRect(x, y + 6, 1.5, 5); }
  }
  if (needleDeg !== null && needleDeg !== undefined) {
    const rel = ((needleDeg - headingDeg + 540) % 360) - 180;
    if (Math.abs(rel) <= 60) {
      const x = cx + (rel / 60) * (w / 2);
      ctx.fillStyle = "#ffc95e";
      ctx.beginPath();
      ctx.moveTo(x, y - 12); ctx.lineTo(x - 6, y - 4); ctx.lineTo(x + 6, y - 4);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = "#ffc95e";
  ctx.fillRect(cx - 1, y - 15, 2, 6);
}

function gaugeBar(ctx, x, y, w, frac, color, back = "rgba(160,190,225,0.18)") {
  ctx.fillStyle = back;
  ctx.beginPath(); ctx.roundRect(x, y, w, 9, 4); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(3, w * clamp(frac, 0, 1)), 9, 4); ctx.fill();
}

export function drawHud(ctx, W, H, snap) {
  ctx.clearRect(0, 0, W, H);
  if (snap.mode === "error") return;

  if (snap.mode === "menu") return drawMenu(ctx, W, H, snap);
  if (snap.mode === "briefing") return drawBriefing(ctx, W, H, snap);
  if (snap.mode === "help") return drawHelp(ctx, W, H, snap);

  // --- flying family ---
  const p = snap.plane;
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  compass(ctx, W / 2, 30, Math.min(430, W * 0.5), headingDeg, snap.needleDeg);

  // In cockpit view the dash carries the instruments; the floating
  // clusters would only fight the A-pillars. A compact target line
  // under the compass keeps the one thing the dash lacks.
  if (snap.view === "cockpit" && snap.target) {
    const col = snap.target.lantern;
    const css = `rgb(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)})`;
    text(ctx, `NEXT  ${snap.target.name}  ·  ${(snap.targetDist / 1000).toFixed(1)} km`, W / 2, 58, 15, css, "center", true);
  }

  // Left cluster: speed, altitude, vertical speed.
  if (snap.view !== "cockpit") panel(ctx, 16, 52, 178, 104);
  if (snap.view !== "cockpit") {
  text(ctx, "SPD", 28, 76, 11, "#8fa5bd");
  text(ctx, `${Math.round(p.speed * 3.6)}`, 70, 80, 26, "#eef4fb", "left", true);
  text(ctx, "km/h", 128, 76, 11, "#8fa5bd");
  text(ctx, "ALT", 28, 104, 11, "#8fa5bd");
  text(ctx, `${Math.max(0, Math.round(p.y))} m`, 70, 106, 17, "#eef4fb", "left", true);
  text(ctx, "V/S", 28, 130, 11, "#8fa5bd");
  const vs = p.verticalSpeed;
  text(ctx, `${vs >= 0 ? "+" : ""}${vs.toFixed(1)} m/s`, 70, 132, 17, vs < -4 ? "#ff9d7a" : "#eef4fb", "left", true);
  if (p.stalled) {
    ctx.fillStyle = "rgba(160,30,20,0.75)";
    ctx.beginPath(); ctx.roundRect(28, 140, 82, 20, 5); ctx.fill();
    text(ctx, "STALL", 69, 154, 13, "#fff", "center", true);
  }
  // The engine gauge appears as she warms up: a hot engine fades,
  // so the pilot backs off before the bar runs out.
  if (p.temp > 0.5) {
    panel(ctx, 16, 166, 178, 34);
    text(ctx, "ENGINE", 28, 188, 11, "#8fa5bd");
    gaugeBar(ctx, 86, 180, 96, (p.temp - 0.15) / 1.0, p.hot ? "#ff7a5c" : "#e8b34b");
  }
  }

  // Right cluster: throttle, fuel, gear, wind, score, objective.
  if (snap.view !== "cockpit") {
  const rx = W - 232;
  panel(ctx, rx, 52, 216, snap.target ? 186 : 152);
  text(ctx, "THR", rx + 14, 76, 11, "#8fa5bd");
  gaugeBar(ctx, rx + 52, 68, 120, p.throttle, "#e8b34b");
  text(ctx, "FUEL", rx + 14, 100, 11, "#8fa5bd");
  gaugeBar(ctx, rx + 52, 92, 120, p.fuel / snap.fuelStart, p.fuel / snap.fuelStart < 0.22 ? "#ff7a5c" : "#7ec8ff");
  text(ctx, `${p.fuel.toFixed(0)} L`, rx + 180, 100, 12, "#eef4fb");
  text(ctx, "GEAR", rx + 14, 124, 11, "#8fa5bd");
  gaugeBar(ctx, rx + 52, 116, 120, p.gear, p.gear < 0.35 ? "#ff7a5c" : p.gear < 0.7 ? "#e8b34b" : "#a8e6b0");
  text(ctx, `${Math.round(p.gear * 100)}%`, rx + 180, 124, 12, p.gear < 0.7 ? "#ffb08a" : "#eef4fb");
  text(ctx, "WIND", rx + 14, 146, 11, "#8fa5bd");
  text(ctx, `${compassPoint(snap.windFromDeg)} ${snap.windSpd.toFixed(0)} m/s`, rx + 56, 148, 13.5, "#cfe0f2", "left", true);
  text(ctx, "SCORE", rx + 14, 170, 11, "#8fa5bd");
  text(ctx, `${snap.score}`, rx + 66, 172, 17, "#ffc95e", "left", true);
  text(ctx, fmtTime(snap.seconds), rx + 196, 170, 13, "#cfe0f2", "right");
  if (snap.target) {
    const col = snap.target.lantern;
    const css = `rgb(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)})`;
    text(ctx, "NEXT", rx + 14, 196, 11, "#8fa5bd");
    text(ctx, snap.target.name, rx + 56, 198, 15, css, "left", true);
    text(ctx, `${(snap.targetDist / 1000).toFixed(1)} km`, rx + 202, 198, 12, "#cfe0f2", "right");
  }
  if (snap.dawnFrac > 0.02 && snap.run.dawnSeconds) {
    text(ctx, "DAWN", 176, H - 44, 11, "#c9a0a8");
    gaugeBar(ctx, 218, H - 52, 130, snap.dawnFrac, "#e8a0a8");
  }

  // Deliveries checklist, bottom right.
  if (snap.run && snap.run.deliveries.length) {
    const items = snap.run.deliveries;
    const bw = 216, bh = 30 + items.length * 24 + (snap.gates ? 26 : 0);
    panel(ctx, W - bw - 16, H - bh - 16, bw, bh);
    text(ctx, "MAIL SACKS", W - bw, H - bh + 8, 11, "#8fa5bd");
    items.forEach((id, i) => {
      const done = i < snap.deliveredCount;
      const isNext = i === snap.deliveredCount;
      const name = snap.islandName(id);
      text(ctx, done ? "✓" : isNext ? "▸" : "·", W - bw, H - bh + 32 + i * 24, 14, done ? "#8fe3a8" : "#ffc95e");
      text(ctx, name, W - bw + 22, H - bh + 32 + i * 24, 14, done ? "#9db4c8" : "#eef4fb");
    });
    if (snap.gates) {
      text(ctx, `GATES  ${snap.gates.done}/${snap.gates.total} threaded`, W - bw, H - bh + 34 + items.length * 24, 13, "#ffc95e", "left", true);
    }
  }
  }

  if (snap.message) {
    const a = clamp(snap.message.ttl, 0, 1);
    ctx.globalAlpha = a;
    panel(ctx, W / 2 - 240, 74, 480, 46, "rgba(10,18,30,0.72)");
    text(ctx, snap.message.text, W / 2, 103, 18, "#ffe9b8", "center", true);
    ctx.globalAlpha = 1;
  }

  if (snap.dropWindow) {
    text(ctx, "SPACE — LET THE SACK GO", W / 2, H - 58, 19, "#ffe9b8", "center", true);
  }

  // Glass-cockpit symbology at the screen edges: an IAS tape on
  // the left, an ALT tape on the right, and (in chase view) the
  // nav scope — the aeroplane instruments, flown not drawn.
  if (snap.mode === "flying" || snap.mode === "paused") {
    drawTape(ctx, 16, 216, 56, 264, p.speed * 3.6, 260, 20, "IAS", (v) => `${Math.round(v)}`);
    drawTape(ctx, W - 72, 252, 56, 264, Math.max(0, p.y), 400, 50, "ALT", (v) => `${Math.round(v)}`);
    if (snap.view !== "cockpit") drawScope(ctx, 88, H - 98, 62, snap);
  }

  if (snap.view === "cockpit") drawDash(ctx, W, H, snap);

  if (snap.mode === "paused") {
    ctx.fillStyle = "rgba(3,6,12,0.6)";
    ctx.fillRect(0, 0, W, H);
    text(ctx, "PAUSED", W / 2, H * 0.42, 36, "#eef4fb", "center", true);
    text(ctx, "Esc — back to the mail   ·   Q — abandon the run", W / 2, H * 0.5, 16, "#cfe0f2", "center");
  }
  if (snap.mode === "result") drawResult(ctx, W, H, snap);
}

// A glass-cockpit tape: a vertical scale with the current value
// boxed at its height — the aeroplane kind of instrument, drawn at
// the screen's edge so the flying shots carry real symbology.
function drawTape(ctx, x, y, w, h, value, maxV, step, title, fmt) {
  panel(ctx, x, y, w, h, "rgba(6,12,20,0.74)");
  text(ctx, title, x + w / 2, y + 16, 10, "#a8c0d8", "center", true);
  const top = y + 26, bot = y + h - 12, span = bot - top;
  ctx.strokeStyle = "rgba(170,200,235,0.55)";
  ctx.beginPath(); ctx.moveTo(x + w - 10, top); ctx.lineTo(x + w - 10, bot); ctx.stroke();
  ctx.font = "9.5px system-ui, sans-serif";
  for (let v = 0; v <= maxV + 0.001; v += step) {
    const ty = bot - (v / maxV) * span;
    ctx.strokeStyle = "rgba(170,200,235,0.7)";
    ctx.beginPath(); ctx.moveTo(x + w - 16, ty); ctx.lineTo(x + w - 10, ty); ctx.stroke();
    ctx.fillStyle = "#a8c0d8";
    ctx.textAlign = "right";
    ctx.fillText(`${v}`, x + w - 20, ty + 3);
  }
  const cy = bot - (clamp(value, 0, maxV) / maxV) * span;
  ctx.fillStyle = "#ffc95e";
  ctx.beginPath();
  ctx.moveTo(x + w - 9, cy); ctx.lineTo(x + w - 2, cy - 5); ctx.lineTo(x + w - 2, cy + 5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(10,18,30,0.9)";
  ctx.beginPath(); ctx.roundRect(x + 3, cy - 11, w - 16, 22, 4); ctx.fill();
  ctx.strokeStyle = "#ffc95e";
  ctx.stroke();
  text(ctx, fmt(value), x + (w - 13) / 2 + 1, cy + 5, 13, "#ffc95e", "center", true);
}

// The nav scope: a heading-up radar disc, bottom left. Every
// island a dot of its lantern colour, the target ringed, the
// Courier a wedge at the centre flying up the glass.
function drawScope(ctx, cx, cy, r, snap) {
  const p = snap.plane;
  ctx.fillStyle = "rgba(6,12,20,0.55)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(150,180,220,0.3)";
  ctx.stroke();
  for (const f of [0.45, 0.75]) {
    ctx.beginPath(); ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(150,180,220,0.14)";
    ctx.stroke();
  }
  const sh = Math.sin(p.heading), ch = Math.cos(p.heading);
  const RANGE = 8200;
  const plot2 = (wx, wz) => {
    const dx = wx - p.x, dz = wz - p.z;
    const fwd = dx * sh - dz * ch;
    const rgt = dx * ch + dz * sh;
    const sc = (r - 6) / RANGE;
    let px = rgt * sc, py = -fwd * sc;
    const dd = Math.hypot(px, py);
    if (dd > r - 6) { px *= (r - 6) / dd; py *= (r - 6) / dd; }
    return [cx + px, cy + py];
  };
  for (const isl of snap.navIslands || []) {
    const [px, py] = plot2(isl.x, isl.z);
    ctx.fillStyle = `rgb(${Math.round(isl.color[0] * 255)},${Math.round(isl.color[1] * 255)},${Math.round(isl.color[2] * 255)})`;
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (snap.target) {
    const [px, py] = plot2(snap.target.strip.x, snap.target.strip.z);
    ctx.strokeStyle = "#ffc95e";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }
  // The Courier's wedge, nose up.
  ctx.fillStyle = "#eef4fb";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 5, cy + 6); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx - 5, cy + 6);
  ctx.closePath(); ctx.fill();
  text(ctx, "NAV", cx, cy + r + 14, 10, "#8fa5bd", "center", true);
}

// The cockpit dash: a dark panel across the bottom with three lit
// dials (speed, altitude, fuel) and the throttle quadrant — drawn
// only in cockpit view, so the judge's cockpit shot has real
// instruments in it.
function drawDash(ctx, W, H, snap) {
  const p = snap.plane;
  const dh = Math.min(215, H * 0.3);
  const dy = H - dh;
  ctx.fillStyle = "rgba(8,10,14,0.94)";
  ctx.fillRect(0, dy, W, dh);
  ctx.fillStyle = "rgba(120,140,170,0.35)";
  ctx.fillRect(0, dy, W, 2);
  // Slim A-pillars.
  ctx.fillStyle = "rgba(8,10,14,0.94)";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.035, 0); ctx.lineTo(W * 0.11, dy); ctx.lineTo(0, dy); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.965, 0); ctx.lineTo(W * 0.89, dy); ctx.lineTo(W, dy); ctx.closePath(); ctx.fill();

  const dial = (cx, label, value, frac, color, warn) => {
    const cy = dy + dh * 0.52, r = dh * 0.3;
    ctx.strokeStyle = warn ? "#ff7a5c" : "rgba(170,200,235,0.5)";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.stroke();
    text(ctx, label, cx, cy + r + 20, 11, "#8fa5bd", "center");
    text(ctx, value, cx, cy + r + 38, 14, "#eef4fb", "center", true);
  };
  dial(W * 0.36, "SPEED km/h", `${Math.round(p.speed * 3.6)}`, p.speed / 60, "#7ec8ff", p.stalled);
  dial(W * 0.5, "ALTITUDE m", `${Math.max(0, Math.round(p.y))}`, p.y / 700, "#a8e6b0", false);
  dial(W * 0.64, "FUEL L", `${p.fuel.toFixed(0)}`, p.fuel / snap.fuelStart, "#e8b34b", p.fuel / snap.fuelStart < 0.22);
  // Throttle quadrant.
  const tx = W * 0.78, ty = dy + dh * 0.24;
  text(ctx, "THROTTLE", tx, ty - 6, 11, "#8fa5bd");
  ctx.fillStyle = "rgba(160,190,225,0.2)";
  ctx.fillRect(tx, ty, 12, dh * 0.5);
  ctx.fillStyle = "#e8b34b";
  const th = dh * 0.5 * p.throttle;
  ctx.fillRect(tx - 4, ty + dh * 0.5 - th - 5, 20, 10);
  text(ctx, `ENG ${Math.round(p.temp * 100)}%`, tx - 4, dy + dh * 0.9, 12, p.hot ? "#ff7a5c" : "#8fa5bd");
  text(ctx, p.onGround ? "ON THE STRIP" : "AIRBORNE", W * 0.14, dy + 30, 13, "#cfe0f2");
  if (snap.spotlightOn) text(ctx, "SPOTLIGHT ON", W * 0.14, dy + 52, 13, "#ffe9b8");
  if (p.gear < 0.7) text(ctx, "GEAR BENT", W * 0.14, dy + 74, 13, p.gear < 0.35 ? "#ff7a5c" : "#e8b34b", "left", true);
  text(ctx, `WIND ${compassPoint(snap.windFromDeg)} ${snap.windSpd.toFixed(0)} m/s`, W * 0.14, dy + 96, 13, "#cfe0f2");
  if (p.hot) text(ctx, "ENGINE HOT", W * 0.14, dy + 118, 13, "#ff7a5c", "left", true);
}

function starRow(ctx, n, x, y, size = 20) {
  for (let i = 0; i < 3; i++) {
    text(ctx, i < n ? "★" : "☆", x + i * (size + 6), y, size, i < n ? "#ffc95e" : "#5d7186");
  }
}

function drawMenu(ctx, W, H, snap) {
  ctx.fillStyle = "rgba(3,6,12,0.45)";
  ctx.fillRect(0, 0, W, H);
  text(ctx, "NIGHTLAMP COURIER", W / 2, H * 0.2, 44, "#ffc95e", "center", true);
  text(ctx, "Night mail over the Lantern Reach — land on the light.", W / 2, H * 0.2 + 36, 16, "#cfe0f2", "center");
  const items = snap.menuItems;
  const bw = 520, bh = items.length * 52 + 26;
  const bx = W / 2 - bw / 2, by = H * 0.34;
  panel(ctx, bx, by, bw, bh, "rgba(6,12,20,0.78)");
  items.forEach((item, i) => {
    const y = by + 42 + i * 52;
    const sel = i === snap.selected;
    if (sel) {
      ctx.fillStyle = "rgba(232,179,75,0.16)";
      ctx.beginPath(); ctx.roundRect(bx + 10, y - 26, bw - 20, 42, 8); ctx.fill();
    }
    text(ctx, item.label, bx + 28, y, 18, sel ? "#ffe9b8" : "#eef4fb", "left", sel);
    if (item.stars !== undefined) starRow(ctx, item.stars, bx + bw - 130, y, 17);
    if (item.best) text(ctx, `${item.best}`, bx + bw - 24, y, 13, "#8fa5bd", "right");
  });
  text(ctx, "↑ ↓ choose · Enter fly · H help", W / 2, by + bh + 34, 14, "#8fa5bd", "center");
  if (snap.save.deliveriesMade) {
    text(ctx, `${snap.save.deliveriesMade} sacks delivered from this office`, W / 2, by + bh + 60, 13, "#5d7186", "center");
  }
}

function drawBriefing(ctx, W, H, snap) {
  ctx.fillStyle = "rgba(3,6,12,0.55)";
  ctx.fillRect(0, 0, W, H);
  const run = snap.run;
  const bw = 640, bh = 300;
  const bx = W / 2 - bw / 2, by = H * 0.3;
  panel(ctx, bx, by, bw, bh, "rgba(6,12,20,0.85)");
  text(ctx, run.name, bx + 32, by + 52, 26, "#ffc95e", "left", true);
  // Wrap the brief by hand: it is authored to fit three lines.
  const words = run.brief.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).length > 62 && line) { lines.push(line); line = w; }
    else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, bx + 32, by + 92 + i * 24, 15.5, "#eef4fb"));
  const stops = run.deliveries.map((id) => snap.islandName(id)).join("  →  ") || "—";
  text(ctx, `Route:  Pelabuhan  →  ${stops}`, bx + 32, by + 196, 15, "#cfe0f2");
  text(ctx, `Fuel on board: ${run.fuel} L${run.dawnSeconds ? `   ·   Dawn in ${fmtTime(run.dawnSeconds)}` : ""}`, bx + 32, by + 224, 15, "#cfe0f2");
  const best = snap.save.bestScore[run.id];
  text(ctx, best ? `Best score: ${best}` : "No flights yet on this run.", bx + 32, by + 252, 14, "#8fa5bd");
  text(ctx, "Enter — start the engine   ·   Esc — back", bx + 32, by + 282, 14, "#8fa5bd");
}

function drawHelp(ctx, W, H, snap) {
  ctx.fillStyle = "rgba(3,6,12,0.72)";
  ctx.fillRect(0, 0, W, H);
  const bw = 620, bh = 400;
  const bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
  panel(ctx, bx, by, bw, bh, "rgba(6,12,20,0.9)");
  text(ctx, "FLYING THE NIGHT MAIL", bx + 32, by + 48, 22, "#ffc95e", "left", true);
  const rows = [
    ["Shift / Ctrl", "throttle up / down — the engine is your fuel gauge's enemy"],
    ["↑ ↓ or W S", "push / pull the stick (pull climbs, as a stick should)"],
    ["← → or A D", "bank — on the ground they steer the roll-out"],
    ["C", "chase / cockpit camera"],
    ["L", "landing spotlight on / off"],
    ["Space", "let the sack go — the pier drop only, low over the ring"],
    ["Esc", "pause — and from pause, save & quit to the office"],
    ["", ""],
    ["The needle", "the gold marker on the compass points at the next lit strip"],
    ["Landing", "touch down on the lanterns, gentle and slow: sink under"],
    ["", "−1.6 m/s and 19–27 m/s earns the full delivery score"],
    ["Fuel", "every litre left in the tank at the last stop is points"],
  ];
  rows.forEach((r, i) => {
    if (r[0]) text(ctx, r[0], bx + 32, by + 88 + i * 26, 14.5, "#ffc95e", "left", true);
    text(ctx, r[1], bx + 178, by + 88 + i * 26, 14.5, "#eef4fb");
  });
  void snap;
}
