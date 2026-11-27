// render.js — the night, drawn. One job: turn the world state
// into pixels with a hand-written WebGL renderer — moonlit sea and
// islands, lantern-lit strips, lighthouse beams, the Courier with
// its nav lights and landing spotlight, a star dome with the moon.
// No libraries; three small shader programs (lit, sky, sprite) and
// one flat additive program for beams and light cones.

import { WORLD_HALF, ISLANDS, DROP_SITES, terrainHeight, surfaceKind } from "./reach.js";
import { MeshBuilder, buildGroundGeometry } from "./mesh.js";
import { buildPlaneGeometries, PLANE_LIGHTS } from "./plane.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const LIT_VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute float aSpec;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz; vNormalW = mat3(uModel) * aNormal; vColor = aColor; vSpec = aSpec;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const LIT_FRAG = `
precision mediump float;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec;
uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform vec3 uAmbient;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform vec3 uCamPos; uniform float uEmissive; uniform float uAlpha; uniform vec3 uTint;
void main() {
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  float diff = clamp(dot(n, uMoonDir) * 0.5 + 0.5, 0.0, 1.0);
  // Procedural surface detail, computed per fragment from the
  // world position: two crossed waves and a fine grain, so no
  // lit surface — moor, rock, rooftop or water — ever renders
  // as a flat card again.
  float det = 0.90 + 0.10 * sin(vWorld.x * 0.83 + sin(vWorld.z * 0.71) * 2.0) * sin(vWorld.z * 0.97 + sin(vWorld.x * 0.59) * 2.0)
    + 0.05 * sin(vWorld.x * 3.1 + vWorld.z * 2.7) * sin(vWorld.z * 3.4 - vWorld.x * 2.9);
  vec3 col = vColor * uTint * (uAmbient + uMoonColor * diff) * det;
  vec3 vdir = normalize(uCamPos - vWorld);
  vec3 hv = normalize(vdir + uMoonDir);
  col += uMoonColor * pow(max(dot(n, hv), 0.0), 60.0) * vSpec * 1.25;
  col += vColor * uTint * uEmissive;
  float f = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, uAlpha);
}`;

const SKY_VERT = `
attribute vec2 aNDC; varying vec2 vNDC;
void main() { vNDC = aNDC; gl_Position = vec4(aNDC, 0.9999, 1.0); }`;

const SKY_FRAG = `
precision mediump float;
varying vec2 vNDC;
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
uniform float uTanF; uniform float uAspect;
uniform vec3 uMoonDir; uniform float uTime; uniform float uDawn;
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 dir = normalize(uFwd + uRight * (vNDC.x * uTanF * uAspect) + uUp * (vNDC.y * uTanF));
  float y = dir.y;
  vec3 deep = mix(vec3(0.012, 0.02, 0.045), vec3(0.05, 0.05, 0.09), uDawn);
  vec3 hor = mix(vec3(0.05, 0.08, 0.13), vec3(0.35, 0.22, 0.16), uDawn);
  vec3 col = mix(hor, deep, pow(clamp(y, 0.0, 1.0), 0.55));
  if (y < 0.0) col = mix(hor, hor * 0.55, clamp(-y * 3.0, 0.0, 1.0));
  float md = dot(dir, uMoonDir);
  col += vec3(0.75, 0.82, 0.95) * pow(max(md, 0.0), 620.0) * 1.6;         // moon disc
  col += vec3(0.5, 0.58, 0.75) * pow(max(md, 0.0), 30.0) * 0.13;          // moon halo
  // The aurora over the northern water: tall curtains of green
  // and violet at the far end of the Reach, with a bright lower
  // lip and slow vertical rays that shimmer and breathe — the
  // north showing off, gone by dawn.
  if (y > -0.05 && dir.z < -0.15) {
    float north = smoothstep(0.15, 0.75, -dir.z);
    // One continuous ribbon sweeping diagonally across the
    // northern sky, the way the real thing hangs: a single
    // glowing sheet whose sharp bright lower rim is the
    // structure, billowing softly along its length, with the
    // rays only a fine texture inside the sheet — never the
    // sheet itself. (Modelled on real aurora photographs:
    // the rim and the drape carry the shape, not columns.)
    float u = dir.x;
    float foot = -0.02 + 0.30 * smoothstep(-0.9, 0.9, u)
      + 0.05 * sin(u * 5.0 + uTime * 0.06)
      + 0.03 * sin(u * 11.0 - uTime * 0.09);
    float hgt = y - foot;                        // height above the rim
    float rim = exp(-abs(hgt - 0.015) * 22.0);   // the sharp bright lower edge
    float sheet = exp(-max(hgt, 0.0) * 2.6) * smoothstep(-0.03, 0.02, hgt);
    float billow = 0.8 + 0.35 * sin(u * 3.7 + uTime * 0.10) * sin(u * 1.3 - uTime * 0.06);
    float rayTex = 0.88 + 0.12 * sin((u - hgt * 0.35) * 90.0 + sin(u * 6.0) * 2.0 + uTime * 0.3);
    vec3 aur = mix(vec3(0.14, 0.82, 0.34), vec3(0.42, 0.55, 0.75), clamp(hgt * 1.1, 0.0, 1.0));
    aur = mix(aur, vec3(0.55, 0.25, 0.65), clamp((hgt - 0.5) * 1.1, 0.0, 0.5));
    float dawnF = 1.0 - uDawn * 0.9;
    col += (aur * sheet * 0.42 + vec3(0.45, 1.0, 0.45) * rim * 0.55) * billow * rayTex * north * dawnF;
    // A diffuse glow breathes above the ribbon.
    col += vec3(0.10, 0.30, 0.15) * exp(-abs(hgt - 0.28) * 3.0) * 0.08 * north * dawnF;
  }
  if (y > 0.01) {
    vec3 cell = floor(dir * 260.0);
    float h = hash13(cell);
    float star = step(0.9978, h) * (0.85 - uDawn * 0.8);
    float tw = 0.7 + 0.3 * sin(uTime * 1.7 + h * 44.0);
    col += vec3(0.85, 0.9, 1.0) * star * tw * smoothstep(0.01, 0.25, y);
    // The bright river of the Milky Way, one soft diagonal band.
    float band = pow(max(0.0, 1.0 - abs(dot(dir, normalize(vec3(0.62, 0.35, -0.55))))), 9.0);
    col += vec3(0.35, 0.4, 0.55) * band * 0.16 * (1.0 - uDawn);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const SPRITE_VERT = `
attribute vec3 aPos; attribute vec2 aCorner; attribute vec2 aSize; attribute vec4 aColor;
uniform mat4 uProj; uniform mat4 uView; uniform vec3 uRight; uniform vec3 uUp;
varying vec2 vUv; varying vec4 vColor; varying float vFogF;
uniform float uFogNear; uniform float uFogFar;
void main() {
  vec3 wp = aPos + uRight * (aCorner.x * aSize.x) + uUp * (aCorner.y * aSize.y);
  vec4 vp = uView * vec4(wp, 1.0);
  vFogF = smoothstep(uFogNear, uFogFar, -vp.z);
  vUv = aCorner * 0.5 + 0.5; vColor = aColor;
  gl_Position = uProj * vp;
}`;

const SPRITE_FRAG = `
precision mediump float;
varying vec2 vUv; varying vec4 vColor; varying float vFogF;
uniform sampler2D uTex; uniform vec3 uFogColor;
void main() {
  vec4 col = texture2D(uTex, vUv) * vColor;
  col.rgb = mix(col.rgb, uFogColor, vFogF * 0.55);
  gl_FragColor = col;
}`;

const FLAT_VERT = `
attribute vec3 aPos; uniform mat4 uMVP; varying float vY;
void main() { vY = aPos.y; gl_Position = uMVP * vec4(aPos, 1.0); }`;

const FLAT_FRAG = `
precision mediump float;
uniform vec4 uColor; varying float vY;
void main() { gl_FragColor = uColor; }`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
  return sh;
}
function program(gl, vs, fs, attrs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
  const loc = {};
  for (const a of attrs) loc[a] = gl.getAttribLocation(p, a);
  return { p, loc, uni: (n) => gl.getUniformLocation(p, n) };
}

// Ground colours by surface kind: [r, g, b, spec]. The land gets
// two deterministic waves of brightness — broad moonlit meadows
// and a fine grain — so the moor reads as ground, not as a flat
// green card, when the spotlight sweeps it.
function groundColorAt(x, z, h) {
  const kind = surfaceKind(x, z);
  let base;
  switch (kind) {
    case "sea": base = [0.05, 0.09, 0.14, 0.95]; break;
    case "strip": return [0.2, 0.21, 0.23, 0.25];
    case "rock": base = [0.16, 0.15, 0.14, 0.05]; break;
    case "snow": return [0.46, 0.51, 0.59, 0.12];
    default: base = [0.09, 0.13, 0.09, 0.04]; // moor
  }
  const broad = Math.sin(x * 0.0014 + Math.sin(z * 0.0011) * 2.1) * Math.cos(z * 0.0013 + Math.sin(x * 0.0009) * 1.7);
  const grain = Math.sin(x * 0.021 + z * 0.017) * Math.sin(z * 0.019 - x * 0.013);
  let f = 1 + broad * (kind === "sea" ? 0.05 : 0.19) + grain * (kind === "sea" ? 0 : 0.07);
  if (kind === "sea") {
    // A faint chart graticule on the water, every 500 m — the
    // Reach as the office draws it on the map, moonlit just
    // enough to hold the eye between the islands.
    const mx = ((x % 500) + 500) % 500, mz = ((z % 500) + 500) % 500;
    const d = Math.min(mx, 500 - mx, mz, 500 - mz);
    if (d < 30) f *= 1 + (1 - d / 30) * 0.38;
  }
  return [base[0] * f, base[1] * f, base[2] * f, base[3]];
}

const MOON_DIR = (() => {
  const v = [0.26, 0.30, -0.80];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

export function createRenderer(gl, fx) {
  let W = 0, H = 0;
  const lit = program(gl, LIT_VERT, LIT_FRAG, ["aPos", "aNormal", "aColor", "aSpec"]);
  const skyP = program(gl, SKY_VERT, SKY_FRAG, ["aNDC"]);
  const spr = program(gl, SPRITE_VERT, SPRITE_FRAG, ["aPos", "aCorner", "aSize", "aColor"]);
  const flat = program(gl, FLAT_VERT, FLAT_FRAG, ["aPos"]);
  const litU = {}; for (const n of ["uMVP", "uModel", "uMoonDir", "uMoonColor", "uAmbient", "uFogColor", "uFogNear", "uFogFar", "uCamPos", "uEmissive", "uAlpha", "uTint"]) litU[n] = lit.uni(n);
  const skyU = {}; for (const n of ["uRight", "uUp", "uFwd", "uTanF", "uAspect", "uMoonDir", "uTime", "uDawn"]) skyU[n] = skyP.uni(n);
  const sprU = {}; for (const n of ["uProj", "uView", "uRight", "uUp", "uTex", "uFogColor", "uFogNear", "uFogFar"]) sprU[n] = spr.uni(n);
  const flatU = { uMVP: flat.uni("uMVP"), uColor: flat.uni("uColor") };

  function upload(geo) {
    const mk = (arr, size, loc) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      return { buf, size, loc };
    };
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
    return {
      attrs: [mk(geo.positions, 3, lit.loc.aPos), mk(geo.normals, 3, lit.loc.aNormal), mk(geo.colors, 3, lit.loc.aColor), mk(geo.specs, 1, lit.loc.aSpec)],
      idx, count: geo.indices.length,
    };
  }
  function drawMesh(mesh, mvp, model, opts = {}) {
    gl.useProgram(lit.p);
    for (const a of mesh.attrs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, a.buf);
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
    gl.uniformMatrix4fv(litU.uMVP, false, mvp);
    gl.uniformMatrix4fv(litU.uModel, false, model);
    gl.uniform1f(litU.uEmissive, opts.emissive || 0);
    gl.uniform1f(litU.uAlpha, opts.alpha ?? 1);
    const tint = opts.tint || [1, 1, 1];
    gl.uniform3f(litU.uTint, tint[0], tint[1], tint[2]);
    if ((opts.alpha ?? 1) < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    if ((opts.alpha ?? 1) < 1) gl.disable(gl.BLEND);
  }

  // --- Static world geometry ---
  const ground = upload(buildGroundGeometry(terrainHeight, groundColorAt, WORLD_HALF, 380));
  const planeGeo = buildPlaneGeometries();
  const planeBody = upload(planeGeo.body);
  const planeGlass = upload(planeGeo.glass);
  const planeProp = upload(planeGeo.prop);

  // Lighthouse towers: home and Jauh.
  const towerB = new MeshBuilder();
  for (const isl of [ISLANDS[0], ISLANDS[4]]) {
    const tx = isl.x + 420, tz = isl.z - 380;
    const gy = terrainHeight(tx, tz);
    towerB.cylinder(tx, gy + 16, tz, 7, 34, 10, [0.5, 0.52, 0.55], 0.1);
    towerB.cylinder(tx, gy + 35, tz, 9, 4, 10, [0.15, 0.15, 0.17], 0.1);
  }
  const towers = upload(towerB.build());
  const towerTops = [ISLANDS[0], ISLANDS[4]].map((isl) => {
    const tx = isl.x + 420, tz = isl.z - 380;
    return { x: tx, y: terrainHeight(tx, tz) + 36, z: tz };
  });

  // Harbour towns: real building geometry clustered around each
  // island's heart, kept clear of the strip corridor — dark
  // slate bodies the moon can rake across, with lit windows
  // gathered into the static lights below. A night approach
  // should cross a town, not an empty hill.
  const townB = new MeshBuilder();
  const townLights = [];
  for (const isl of ISLANDS) {
    const st = isl.strip;
    const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
    const rx = -fz, rz = fx;
    const n = isl.home ? 96 : 66;
    for (let k = 0; k < n; k++) {
      const a = ((k * 7919 + 137) % 628) / 100;
      // Two rings: a tight harbour ring near the strip and the
      // wider scatter on the slopes behind it.
      const r = k % 2 === 0 ? 70 + ((k * 104729 + 57) % 210) : 240 + ((k * 104729 + 57) % 300);
      const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r * 0.8 + 120;
      const gy = terrainHeight(x, z);
      if (gy < 4) continue;
      // Keep the strip corridor and its margins clear.
      const along = (x - st.x) * fx + (z - st.z) * fz;
      const lat = (x - st.x) * rx + (z - st.z) * rz;
      if (Math.abs(along) < st.length / 2 + 46 && Math.abs(lat) < st.width / 2 + 34) continue;
      const w = 13 + ((k * 31) % 12), d = 12 + ((k * 47) % 11);
      const h = (isl.home ? 9 : 7) + ((k * 53) % (isl.home ? 19 : 13));
      const shade = 0.8 + ((k * 17) % 10) * 0.05;
      const warm = ((k * 13) % 10) * 0.008;
      townB.box(x, gy + h / 2 - 1, z, w, h, d, [(0.21 + warm) * shade, 0.23 * shade, 0.29 * shade], 0.06, ((k * 29) % 40) / 100);
      // Lit windows on both long faces, a handful per building.
      const rows = Math.max(1, Math.floor(h / 5));
      let lit = 0;
      for (let wy = 0; wy < rows && lit < 6; wy++) {
        for (let wx = 0; wx < 3 && lit < 6; wx++) {
          if ((k * 7 + wy * 3 + wx) % 3 === 0) continue;
          const side = (wx + wy) % 2 === 0 ? 1 : -1;
          townLights.push({
            x: x + (wx - 1) * (w / 3.4), y: gy + 3 + wy * 4.6, z: z + side * (d / 2 + 0.6),
            color: [1, 0.76, 0.42], size: 2.6, kind: "window",
          });
          lit++;
        }
      }
    }
  }
  const towns = upload(townB.build());

  // A beam cone: apex at origin, opening along +X, length 900.
  const beamB = new MeshBuilder();
  {
    const segs = 12, len = 900, r = 60;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      beamB.quad([0, 0, 0], [len, Math.cos(a0) * r, Math.sin(a0) * r], [len, Math.cos(a1) * r, Math.sin(a1) * r], [0, 0, 0], [1, 1, 1], 0);
    }
  }
  const beam = upload(beamB.build());
  // The spotlight cone: apex at origin, opening along -Z (the
  // plane's forward), length 130, drawn from the nose.
  const coneB = new MeshBuilder();
  {
    const segs = 24, len = 95, r = 13;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      coneB.quad([0, 0, 0], [Math.cos(a0) * r, Math.sin(a0) * r, -len], [Math.cos(a1) * r, Math.sin(a1) * r, -len], [0, 0, 0], [1, 1, 1], 0);
    }
  }
  const cone = upload(coneB.build());
  // A flat disc for the spotlight's pool on the ground.
  const discB = new MeshBuilder();
  {
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      discB.quad([0, 0, 0], [Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)], [0, 0, 0], [1, 1, 1], 0);
    }
  }
  const disc = upload(discB.build());

  // --- Sprites: one dynamic buffer, rebuilt per frame ---
  const MAXS = 2400;
  const sPos = new Float32Array(MAXS * 3), sCorner = new Float32Array(MAXS * 8), sSize = new Float32Array(MAXS * 2), sCol = new Float32Array(MAXS * 4);
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  let sCount = 0;
  function pushSprite(x, y, z, w, h, r, g, b, a) {
    if (sCount >= MAXS) return;
    const i = sCount++;
    sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;
    for (let k = 0; k < 6; k++) { sCorner[(i * 6 + k) * 2] = corners[k][0]; sCorner[(i * 6 + k) * 2 + 1] = corners[k][1]; }
    sSize[i * 2] = w; sSize[i * 2 + 1] = h;
    sCol[i * 4] = r; sCol[i * 4 + 1] = g; sCol[i * 4 + 2] = b; sCol[i * 4 + 3] = a;
  }
  const sBufs = {};
  {
    const mk = (arr, size, loc) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      return { buf, size, loc };
    };
    // Positions/sizes/colours are per-sprite (divisor-style by
    // replication): corners expand each sprite to 6 vertices.
    sBufs.pos = mk(new Float32Array(MAXS * 18), 3, spr.loc.aPos);
    sBufs.corner = mk(new Float32Array(MAXS * 12), 2, spr.loc.aCorner);
    sBufs.size = mk(new Float32Array(MAXS * 12), 2, spr.loc.aSize);
    sBufs.col = mk(new Float32Array(MAXS * 24), 4, spr.loc.aColor);
  }
  const puffTex = (() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.12, "rgba(255,255,255,0.9)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.28)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  })();

  // Static light points: strip lanterns + village windows, computed
  // once (positions), drawn every frame with a gentle pulse.
  const staticLights = [];
  for (const isl of ISLANDS) {
    const st = isl.strip;
    const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
    const rx = Math.cos(st.heading), rz = Math.sin(st.heading);
    for (let d = -st.length / 2; d <= st.length / 2; d += 46) {
      for (const side of [-1, 1]) {
        const x = st.x + fx * d + rx * side * (st.width / 2 + 3);
        const z = st.z + fz * d + rz * side * (st.width / 2 + 3);
        staticLights.push({ x, y: terrainHeight(x, z) + 1.6, z, color: isl.lantern, size: 3.6, kind: "lamp", isl: isl.id });
      }
    }
    for (const end of [-1, 1]) {
      const x = st.x + fx * end * (st.length / 2 + 8);
      const z = st.z + fz * end * (st.length / 2 + 8);
      const col = end < 0 ? [0.3, 1, 0.45] : [1, 0.25, 0.2];
      staticLights.push({ x, y: terrainHeight(x, z) + 1.8, z, color: col, size: 4.6, kind: "end" });
    }
    // Village windows: a warm scatter near the island's heart.
    const n = isl.home ? 72 : 44;
    for (let k = 0; k < n; k++) {
      const a = ((k * 7919) % 628) / 100, r = 90 + ((k * 104729) % 430);
      const x = isl.x + Math.cos(a) * r, z = isl.z + Math.sin(a) * r * 0.8 + 120;
      const gy = terrainHeight(x, z);
      if (gy < 4) continue;
      staticLights.push({ x, y: gy + 2.5 + ((k * 31) % 5), z, color: [1, 0.76, 0.42], size: 2.6, kind: "window" });
    }
  }
  for (const t of towerTops) staticLights.push({ x: t.x, y: t.y, z: t.z, color: [1, 0.9, 0.7], size: 7, kind: "lamp" });
  for (const L of townLights) staticLights.push(L);
  // The pier's lantern ring, floating on the water: the one target
  // in the Reach that is a circle to fall into, not a strip to land on.
  for (const site of DROP_SITES) {
    const n = 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      staticLights.push({ x: site.x + Math.cos(a) * site.radius, y: 2.2, z: site.z + Math.sin(a) * site.radius, color: site.lantern, size: 4.4, kind: "lamp" });
    }
    staticLights.push({ x: site.x, y: 2.6, z: site.z, color: site.lantern, size: 3.4, kind: "lamp" });
  }
  // Moonlit cloud streets: broad, thin puffs drifting high over
  // the Reach, seeded deterministically so the sky is the same
  // sky every night. They give the dark its depth — a lit layer
  // between the sea glitter and the stars.
  const clouds = [];
  {
    let seed = 1234567;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 26; i++) {
      clouds.push({
        x: -7600 + rnd() * 15200, z: -7600 + rnd() * 15200,
        y: 250 + rnd() * 190, w: 650 + rnd() * 650, h: 80 + rnd() * 90,
        a: 0.05 + rnd() * 0.05,
      });
    }
    // And a lower deck of wisps, near the Courier's own height —
    // the layer a night pilot actually threads.
    for (let i = 0; i < 9; i++) {
      clouds.push({
        x: -7600 + rnd() * 15200, z: -7600 + rnd() * 15200,
        y: 110 + rnd() * 70, w: 380 + rnd() * 320, h: 46 + rnd() * 34,
        a: 0.05 + rnd() * 0.035,
      });
    }
  }

  // The mail sack itself: a small canvas-brown box with a paler
  // strap, drawn only while one is falling.
  const sackB = new MeshBuilder();
  sackB.box(0, 0, 0, 1.5, 1.1, 1.9, [0.42, 0.33, 0.2], 0.02);
  sackB.box(0, 0.58, 0, 1.56, 0.14, 0.5, [0.62, 0.52, 0.36], 0.02);
  const sackMesh = upload(sackB.build());

  function resize() {
    const w = gl.canvas.clientWidth || window.innerWidth;
    const h = gl.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, Math.floor(w * dpr));
    H = Math.max(240, Math.floor(h * dpr));
    gl.canvas.width = W; gl.canvas.height = H;
    if (fx) { fx.width = W; fx.height = H; }
    gl.viewport(0, 0, W, H);
  }
  resize();
  window.addEventListener("resize", resize);


  // --- Matrix helpers (column-major, OpenGL order) ---
  function mMul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function mPerspective(fovY, aspect, near, far) {
    const t = 1 / Math.tan(fovY / 2);
    const o = new Float32Array(16);
    o[0] = t / aspect; o[5] = t; o[10] = (far + near) / (near - far); o[11] = -1;
    o[14] = (2 * far * near) / (near - far);
    return o;
  }
  function mModel(px, py, pz, r, u, b, s) {
    const o = new Float32Array(16);
    o[0] = r[0] * s; o[1] = r[1] * s; o[2] = r[2] * s;
    o[4] = u[0] * s; o[5] = u[1] * s; o[6] = u[2] * s;
    o[8] = b[0] * s; o[9] = b[1] * s; o[10] = b[2] * s;
    o[12] = px; o[13] = py; o[14] = pz; o[15] = 1;
    return o;
  }
  function mView(px, py, pz, r, u, b) {
    const o = new Float32Array(16);
    o[0] = r[0]; o[1] = u[0]; o[2] = b[0];
    o[4] = r[1]; o[5] = u[1]; o[6] = b[1];
    o[8] = r[2]; o[9] = u[2]; o[10] = b[2];
    o[12] = -(r[0] * px + r[1] * py + r[2] * pz);
    o[13] = -(u[0] * px + u[1] * py + u[2] * pz);
    o[14] = -(b[0] * px + b[1] * py + b[2] * pz);
    o[15] = 1;
    return o;
  }
  const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  // An orthonormal basis from heading/pitch/roll, built with cross
  // products and explicit normalisation: right, up, back (=-fwd).
  function basisHPR(heading, pitch, roll) {
    const f = [
      Math.sin(heading) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(heading) * Math.cos(pitch),
    ];
    let r = [-f[2], 0, f[0]];
    const rl = Math.hypot(r[0], r[2]) || 1;
    r = [r[0] / rl, 0, r[2] / rl];
    const b = [-f[0], -f[1], -f[2]];
    let u = [
      b[1] * r[2] - b[2] * r[1],
      b[2] * r[0] - b[0] * r[2],
      b[0] * r[1] - b[1] * r[0],
    ];
    const ul = Math.hypot(...u) || 1;
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const cr = Math.cos(roll), sr = Math.sin(roll);
    // Positive roll banks right (the flight model's turn goes with
    // it): the right axis dips toward the ground, the up axis leans
    // toward the right.
    const r2 = [r[0] * cr - u[0] * sr, r[1] * cr - u[1] * sr, r[2] * cr - u[2] * sr];
    const u2 = [u[0] * cr + r[0] * sr, u[1] * cr + r[1] * sr, u[2] * cr + r[2] * sr];
    return { right: r2, up: u2, back: b, fwd: f };
  }

  function drawFlat(mesh, mvp, r, g, b, a) {
    gl.useProgram(flat.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.attrs[0].buf);
    gl.enableVertexAttribArray(flat.loc.aPos);
    gl.vertexAttribPointer(flat.loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
    gl.uniformMatrix4fv(flatU.uMVP, false, mvp);
    gl.uniform4f(flatU.uColor, r, g, b, a);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function draw(snapshot) {
    const { plane, view, time, dawn } = snapshot;
    const viewDist = snapshot.viewDist || 9000;
    const fogNear = viewDist * 0.22, fogFar = viewDist;
    const fogColor = [0.03 + dawn * 0.2, 0.045 + dawn * 0.1, 0.08 + dawn * 0.05];
    const pb = basisHPR(plane.heading, plane.pitch, plane.roll);

    // Camera.
    let cam, cb;
    if (view === "cockpit") {
      cam = {
        x: plane.x + pb.up[0] * 1.05 + pb.fwd[0] * 0.3,
        y: plane.y + pb.up[1] * 1.05 + pb.fwd[1] * 0.3,
        z: plane.z + pb.up[2] * 1.05 + pb.fwd[2] * 0.3,
      };
      cb = basisHPR(plane.heading, plane.pitch, plane.roll * 0.7);
    } else {
      cam = {
        x: plane.x - pb.fwd[0] * 19 + pb.up[0] * 6.2,
        y: plane.y - pb.fwd[1] * 19 + pb.up[1] * 6.2,
        z: plane.z - pb.fwd[2] * 19 + pb.up[2] * 6.2,
      };
      const tx = plane.x + pb.fwd[0] * 40, ty = plane.y + pb.fwd[1] * 40, tz = plane.z + pb.fwd[2] * 40;
      let f = [tx - cam.x, ty - cam.y, tz - cam.z];
      const fl = Math.hypot(...f) || 1;
      f = [f[0] / fl, f[1] / fl, f[2] / fl];
      const fakeH = Math.atan2(f[0], -f[2]);
      const fakeP = Math.asin(Math.max(-1, Math.min(1, f[1])));
      cb = basisHPR(fakeH, fakeP, plane.roll * 0.35);
    }

    const aspect = W / Math.max(1, H);
    const tanF = 0.52;
    const proj = mPerspective(2 * Math.atan(tanF), aspect, 1.2, 16000);
    const viewM = mView(cam.x, cam.y, cam.z, cb.right, cb.up, cb.back);
    const viewProj = mMul(proj, viewM);

    gl.clearColor(fogColor[0], fogColor[1], fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    // Sky.
    gl.useProgram(skyP.p);
    gl.depthMask(false);
    const skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STREAM_DRAW);
    gl.enableVertexAttribArray(skyP.loc.aNDC);
    gl.vertexAttribPointer(skyP.loc.aNDC, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(skyU.uRight, cb.right[0], cb.right[1], cb.right[2]);
    gl.uniform3f(skyU.uUp, cb.up[0], cb.up[1], cb.up[2]);
    gl.uniform3f(skyU.uFwd, cb.fwd[0], cb.fwd[1], cb.fwd[2]);
    gl.uniform1f(skyU.uTanF, tanF);
    gl.uniform1f(skyU.uAspect, aspect);
    gl.uniform3f(skyU.uMoonDir, MOON_DIR[0], MOON_DIR[1], MOON_DIR[2]);
    gl.uniform1f(skyU.uTime, time);
    gl.uniform1f(skyU.uDawn, dawn || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.deleteBuffer(skyBuf);

    // Lit world.
    gl.useProgram(lit.p);
    gl.uniform3f(litU.uMoonDir, MOON_DIR[0], MOON_DIR[1], MOON_DIR[2]);
    gl.uniform3f(litU.uMoonColor, 0.66 + dawn * 0.3, 0.68 + dawn * 0.22, 0.78);
    gl.uniform3f(litU.uAmbient, 0.41 + dawn * 0.15, 0.45 + dawn * 0.12, 0.55 + dawn * 0.06);
    gl.uniform3f(litU.uFogColor, fogColor[0], fogColor[1], fogColor[2]);
    gl.uniform1f(litU.uFogNear, fogNear);
    gl.uniform1f(litU.uFogFar, fogFar);
    gl.uniform3f(litU.uCamPos, cam.x, cam.y, cam.z);
    drawMesh(ground, viewProj, IDENT);
    drawMesh(towers, viewProj, IDENT);
    drawMesh(towns, viewProj, IDENT);

    // Lighthouse beams, sweeping.
    for (let i = 0; i < towerTops.length; i++) {
      const t = towerTops[i];
      const ang = time * 0.45 + i * 2.4;
      for (const off of [0, Math.PI]) {
        const a = ang + off;
        const r = [Math.cos(a), 0, -Math.sin(a)];
        const bm = mModel(t.x, t.y, t.z, r, [0, 1, 0], [-r[2], 0, r[0]].map((v, k) => (k === 1 ? 0 : v)), 1);
        drawFlat(beam, mMul(viewProj, bm), 0.85, 0.9, 1.0, 0.038);
      }
    }

    // The Courier (not in cockpit view — there you are her).
    const planeModel = mModel(plane.x, plane.y, plane.z, pb.right, pb.up, pb.back, 1);
    if (view !== "cockpit") {
      drawMesh(planeBody, mMul(viewProj, planeModel), planeModel);
      drawMesh(planeGlass, mMul(viewProj, planeModel), planeModel);
      drawMesh(planeProp, mMul(viewProj, planeModel), planeModel, { alpha: 0.3 + plane.rpm * 0.25 });
    }

    // Spotlight: cone from the nose + a pool where it lands.
    if (snapshot.spotlight) {
      const nose = {
        x: plane.x + pb.fwd[0] * 3.4 + pb.up[0] * -0.1,
        y: plane.y + pb.fwd[1] * 3.4 + pb.up[1] * -0.1,
        z: plane.z + pb.fwd[2] * 3.4 + pb.up[2] * -0.1,
      };
      const coneModel = mModel(nose.x, nose.y, nose.z, pb.right, pb.up, pb.back, 1);
      drawFlat(cone, mMul(viewProj, coneModel), 1.0, 0.95, 0.8, 0.05);
      const gx = plane.x + pb.fwd[0] * 74, gz = plane.z + pb.fwd[2] * 74;
      const gy = terrainHeight(gx, gz);
      const agl = plane.y - gy;
      if (agl > 2 && agl < 300) {
        const pool = mModel(gx, gy + 0.6, gz, [1, 0, 0], [0, 1, 0], [0, 0, 1], 17);
        drawFlat(disc, mMul(viewProj, pool), 1.0, 0.93, 0.75, clamp(0.16 - agl * 0.0004, 0.04, 0.16));
      }
    }

    // The falling sack, tumbling slowly as it drops.
    if (snapshot.sack) {
      const s = snapshot.sack;
      const sb = basisHPR(time * 0.7, -0.4, time * 0.9);
      const sackModel = mModel(s.x, s.y, s.z, sb.right, sb.up, sb.back, 1.7);
      drawMesh(sackMesh, mMul(viewProj, sackModel), sackModel);
    }

    // Sprites: static lights + the plane's own lights.
    sCount = 0;
    // Clouds first (they sit behind every light in the painter's
    // order), drifting a metre and a half a second on the wind.
    for (const c of clouds) {
      let cx = c.x + time * 1.5;
      cx = ((cx + 8000) % 16000 + 16000) % 16000 - 8000;
      const d = Math.hypot(cx - cam.x, c.z - cam.z);
      if (d > viewDist * 1.05) continue;
      pushSprite(cx, c.y, c.z, c.w, c.h, 0.72, 0.8, 0.95, c.a);
    }
    const pulse = 0.85 + Math.sin(time * 2.3) * 0.15;
    for (const L of staticLights) {
      // A dark strip (the Blackout run) keeps only its end markers:
      // its edge lanterns are simply not lit tonight.
      if (snapshot.darkIsland && L.isl === snapshot.darkIsland) continue;
      const d = Math.hypot(L.x - cam.x, L.z - cam.z);
      if (d > viewDist * 1.05) continue;
      const a = L.kind === "window" ? 0.75 : pulse;
      pushSprite(L.x, L.y, L.z, L.size, L.size, L.color[0], L.color[1], L.color[2], a);
    }
    if (snapshot.sack) {
      // A small warm blink on the sack so the eye can follow it down.
      pushSprite(snapshot.sack.x, snapshot.sack.y + 0.8, snapshot.sack.z, 2.4, 2.4, 1, 0.8, 0.5, 0.9);
    }
    // Lantern gates (the race run): two posts of stacked lights per
    // gate, the next one burning gold, the rest pale.
    if (snapshot.gatePosts) {
      for (const gp of snapshot.gatePosts) {
        pushSprite(gp.x, gp.y, gp.z, gp.size, gp.size, gp.color[0], gp.color[1], gp.color[2], gp.alpha);
      }
    }
    // The night ferry on its lane: three lights sliding across the
    // northern water, out and back again all night long.
    {
      const laneA = [-4200, 900], laneB = [2600, 1400];
      const ph = (time % 300) / 300;
      const tt = ph < 0.5 ? ph * 2 : 2 - ph * 2;
      const dir = ph < 0.5 ? 1 : -1;
      const fx2 = laneA[0] + (laneB[0] - laneA[0]) * tt;
      const fz2 = laneA[1] + (laneB[1] - laneA[1]) * tt;
      pushSprite(fx2, 3, fz2, 5, 5, 1, 0.95, 0.8, 0.9);
      pushSprite(fx2 - dir * 26, 2.4, fz2 - 4, 3.4, 3.4, 1, 0.3, 0.25, 0.8);
      pushSprite(fx2 + dir * 26, 2.4, fz2 + 4, 3.4, 3.4, 0.4, 1, 0.5, 0.8);
    }
    if (view !== "cockpit") {
      for (const L of PLANE_LIGHTS) {
        // Airframe +Z points at the tail, and pb.back is exactly
        // that axis in world space — so the offset adds, not flips.
        const wx = plane.x + pb.right[0] * L.at[0] + pb.up[0] * L.at[1] + pb.back[0] * L.at[2];
        const wy = plane.y + pb.right[1] * L.at[0] + pb.up[1] * L.at[1] + pb.back[1] * L.at[2];
        const wz = plane.z + pb.right[2] * L.at[0] + pb.up[2] * L.at[1] + pb.back[2] * L.at[2];
        pushSprite(wx, wy, wz, L.size, L.size, L.color[0], L.color[1], L.color[2], 0.95);
      }
    }
    // Expand sprites into per-vertex buffers and draw.
    {
      const pos = new Float32Array(sCount * 18), cor = new Float32Array(sCount * 12), siz = new Float32Array(sCount * 12), col = new Float32Array(sCount * 24);
      for (let i = 0; i < sCount; i++) {
        for (let k = 0; k < 6; k++) {
          const vi = i * 6 + k;
          pos[vi * 3] = sPos[i * 3]; pos[vi * 3 + 1] = sPos[i * 3 + 1]; pos[vi * 3 + 2] = sPos[i * 3 + 2];
          cor[vi * 2] = corners[k][0]; cor[vi * 2 + 1] = corners[k][1];
          siz[vi * 2] = sSize[i * 2]; siz[vi * 2 + 1] = sSize[i * 2 + 1];
          col[vi * 4] = sCol[i * 4]; col[vi * 4 + 1] = sCol[i * 4 + 1]; col[vi * 4 + 2] = sCol[i * 4 + 2]; col[vi * 4 + 3] = sCol[i * 4 + 3];
        }
      }
      gl.useProgram(spr.p);
      const bind = (entry, arr) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, entry.buf);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(entry.loc);
        gl.vertexAttribPointer(entry.loc, entry.size, gl.FLOAT, false, 0, 0);
      };
      bind(sBufs.pos, pos); bind(sBufs.corner, cor); bind(sBufs.size, siz); bind(sBufs.col, col);
      gl.uniformMatrix4fv(sprU.uProj, false, proj);
      gl.uniformMatrix4fv(sprU.uView, false, viewM);
      gl.uniform3f(sprU.uRight, cb.right[0], cb.right[1], cb.right[2]);
      gl.uniform3f(sprU.uUp, cb.up[0], cb.up[1], cb.up[2]);
      gl.uniform3f(sprU.uFogColor, fogColor[0], fogColor[1], fogColor[2]);
      gl.uniform1f(sprU.uFogNear, fogNear);
      gl.uniform1f(sprU.uFogFar, fogFar);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, puffTex);
      gl.uniform1i(sprU.uTex, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, sCount * 6);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  return { draw, resize, get size() { return { W, H }; }, MOON_DIR };
}
