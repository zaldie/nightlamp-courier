// mesh.js — raw geometry, built by hand. One job: turn boxes,
// lathe profiles, wing panels and cylinders into the interleaved
// arrays the renderer uploads (positions, normals, colours, a
// specular strength per vertex). Flat-shaded: every face carries
// its own vertices and its own honest normal.

export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.specs = [];
    this.indices = [];
  }

  vert(x, y, z, color, spec) {
    this.positions.push(x, y, z);
    this.normals.push(0, 1, 0); // tri() overwrites with the face normal
    this.colors.push(color[0], color[1], color[2]);
    this.specs.push(spec);
    return this.positions.length / 3 - 1;
  }

  tri(a, b, c) {
    const P = this.positions;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    for (const i of [a, b, c]) {
      this.normals[i * 3] = nx;
      this.normals[i * 3 + 1] = ny;
      this.normals[i * 3 + 2] = nz;
    }
    this.indices.push(a, b, c);
  }

  quad(p1, p2, p3, p4, color, spec = 0.05) {
    const a = this.vert(...p1, color, spec);
    const b = this.vert(...p2, color, spec);
    const c = this.vert(...p3, color, spec);
    const d = this.vert(...p4, color, spec);
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  // Centre + size box, optionally yawed.
  box(cx, cy, cz, w, h, d, color, spec = 0.05, rotY = 0) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (x, y, z) => [cx + x * cs - z * sn, cy + y, cz + x * sn + z * cs];
    const t = [
      P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd),
    ];
    const b = [
      P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(-hw, hh, hd),
    ];
    this.quad(t[3], t[2], b[2], b[3], color, spec); // +z
    this.quad(t[1], t[0], b[0], b[1], color, spec); // -z
    this.quad(t[2], t[1], b[1], b[2], color, spec); // +x
    this.quad(t[0], t[3], b[3], b[0], color, spec); // -x
    this.quad(b[0], b[1], b[2], b[3], color, spec); // top
    this.quad(t[0], t[2], t[3], t[1], color, spec); // bottom
  }

  // A surface of revolution around the Z axis: profile [z, radius].
  lathe(profile, segs, color, spec = 0.1) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [z0, r0] = profile[j];
      const [z1, r1] = profile[j + 1];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const p = (a, z, r) => [Math.cos(a) * r, Math.sin(a) * r, z];
        this.quad(p(a0, z0, r0), p(a1, z0, r0), p(a1, z1, r1), p(a0, z1, r1), color, spec);
      }
    }
  }

  // A tapered wing panel in the XZ plane: root x0 to tip x1,
  // leading edge from zLead0 to zLead1, chords c0/c1, thickness t.
  wing(x0, x1, y, zLead0, zLead1, c0, c1, thick, color, spec = 0.1) {
    const t = thick / 2;
    const top = [[x0, y + t, zLead0], [x1, y + t, zLead1], [x1, y + t, zLead1 + c1], [x0, y + t, zLead0 + c0]];
    const bot = [[x0, y - t, zLead0], [x1, y - t, zLead1], [x1, y - t, zLead1 + c1], [x0, y - t, zLead0 + c0]];
    this.quad(top[0], top[1], top[2], top[3], color, spec);
    this.quad(bot[3], bot[2], bot[1], bot[0], color, spec);
    this.quad(bot[0], bot[1], top[1], top[0], color, spec);
    this.quad(bot[2], bot[3], top[3], top[2], color, spec);
    this.quad(bot[1], bot[2], top[2], top[1], color, spec);
  }

  cylinder(cx, cy, cz, r, h, segs, color, spec = 0.05) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const p = (a, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      this.quad(p(a0, cy - h / 2), p(a1, cy - h / 2), p(a1, cy + h / 2), p(a0, cy + h / 2), color, spec);
    }
  }

  build() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      specs: new Float32Array(this.specs),
      indices: new Uint32Array(this.indices),
    };
  }
}

// A heightfield mesh over the whole Reach, coloured by surface
// kind — the renderer's ground. Segments are coarse far out; the
// strips are pressed flat by terrainHeight itself.
export function buildGroundGeometry(heightAt, colorAt, half, segments) {
  const vertsPerSide = segments + 1;
  const positions = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const normals = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const colors = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const specs = new Float32Array(vertsPerSide * vertsPerSide);
  const step = (half * 2) / segments;
  for (let j = 0; j < vertsPerSide; j++) {
    for (let i = 0; i < vertsPerSide; i++) {
      const x = -half + i * step, z = -half + j * step;
      const h = heightAt(x, z);
      const k = j * vertsPerSide + i;
      positions[k * 3] = x; positions[k * 3 + 1] = h; positions[k * 3 + 2] = z;
      const e = step;
      const dx = heightAt(x + e, z) - heightAt(x - e, z);
      const dz = heightAt(x, z + e) - heightAt(x, z - e);
      let nx = -dx / (2 * e), ny = 1, nz = -dz / (2 * e);
      const nl = Math.hypot(nx, ny, nz);
      normals[k * 3] = nx / nl; normals[k * 3 + 1] = ny / nl; normals[k * 3 + 2] = nz / nl;
      const c = colorAt(x, z, h);
      colors[k * 3] = c[0]; colors[k * 3 + 1] = c[1]; colors[k * 3 + 2] = c[2];
      specs[k] = c[3] ?? 0.04;
    }
  }
  const indices = new Uint32Array(segments * segments * 6);
  let q = 0;
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * vertsPerSide + i, b = a + 1, c = a + vertsPerSide, d = c + 1;
      indices[q++] = a; indices[q++] = c; indices[q++] = b;
      indices[q++] = b; indices[q++] = c; indices[q++] = d;
    }
  }
  return { positions, normals, colors, specs, indices };
}
