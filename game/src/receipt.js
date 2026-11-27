// receipt.js — the end of a run, on paper: the itemised score
// ledger and the debrief map of the night's flown line. One job:
// the results panel. It reads the same snapshot hud.js reads and
// draws nothing else.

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

function starRow(ctx, n, x, y, size = 20) {
  for (let i = 0; i < 3; i++) {
    text(ctx, i < n ? "★" : "☆", x + i * (size + 6), y, size, i < n ? "#ffc95e" : "#5d7186");
  }
}

export function drawResult(ctx, W, H, snap) {
  ctx.fillStyle = "rgba(3,6,12,0.55)";
  ctx.fillRect(0, 0, W, H);
  const r = snap.result;
  const bw = 680, bh = 410;
  const bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
  panel(ctx, bx, by, bw, bh, "rgba(6,12,20,0.88)");
  text(ctx, r.title, bx + bw / 2, by + 54, 25, r.finished ? "#ffc95e" : "#ff9d7a", "center", true);
  if (r.finished && snap.run.starScores) {
    const stars = snap.starsEarned || 0;
    starRow(ctx, stars, bx + bw / 2 - 42, by + 92, 26);
  }
  text(ctx, r.verdict, bx + bw / 2, by + 128, 15, "#cfe0f2", "center");
  // The ledger on the left, the night's line on the right.
  const mapW = 190;
  const linesRight = bx + bw - mapW - 36;
  let y = by + 172;
  for (const line of r.lines) {
    text(ctx, line.label, bx + 44, y, 15, "#eef4fb");
    text(ctx, `${line.points > 0 ? "+" : ""}${line.points}`, linesRight, y, 15.5, line.points >= 0 ? "#a8e6b0" : "#ff9d7a", "right", true);
    y += 30;
  }
  ctx.strokeStyle = "rgba(150,180,220,0.3)";
  ctx.beginPath(); ctx.moveTo(bx + 44, y - 12); ctx.lineTo(linesRight, y - 12); ctx.stroke();
  text(ctx, "Score", bx + 44, y + 16, 18, "#eef4fb", "left", true);
  text(ctx, `${snap.score}`, linesRight, y + 16, 20, "#ffc95e", "right", true);
  if (snap.resultMap) drawDebriefMap(ctx, bx + bw - mapW - 14, by + 156, mapW, 190, snap.resultMap);
  text(ctx, "Enter — fly it again   ·   Esc — back to the office", bx + bw / 2, by + bh - 22, 14, "#8fa5bd", "center");
}

// The debrief map: the Reach in miniature — every island a dot of
// its lantern colour, the night's flown line in gold, a ring where
// each sack went down. North up, the whole 15 km across.
function drawDebriefMap(ctx, mx, my, mw, mh, map) {
  ctx.fillStyle = "rgba(10,18,30,0.8)";
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 8); ctx.fill();
  ctx.strokeStyle = "rgba(150,180,220,0.25)";
  ctx.stroke();
  const px = (x) => mx + ((x + 7600) / 15200) * mw;
  const pz = (z) => my + ((z + 7600) / 15200) * mh;
  if (map.path && map.path.length > 1) {
    ctx.strokeStyle = "#ffc95e";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    map.path.forEach(([x, z], i) => { if (i === 0) ctx.moveTo(px(x), pz(z)); else ctx.lineTo(px(x), pz(z)); });
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  for (const isl of map.islands) {
    const css = `rgb(${Math.round(isl.color[0] * 255)},${Math.round(isl.color[1] * 255)},${Math.round(isl.color[2] * 255)})`;
    ctx.fillStyle = css;
    ctx.beginPath(); ctx.arc(px(isl.x), pz(isl.z), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "#eef4fb";
  ctx.lineWidth = 1.6;
  for (const m of map.marks) {
    ctx.beginPath(); ctx.arc(px(m.x), pz(m.z), 6.5, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 1;
  text(ctx, "THE NIGHT'S LINE", mx + mw / 2, my + mh - 8, 10.5, "#8fa5bd", "center", true);
}
