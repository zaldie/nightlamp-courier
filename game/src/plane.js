// plane.js — the Courier as geometry: a high-wing single-prop mail
// plane in night-mail orange and cream. One job: describe the
// airframe for the renderer — body, wing, tail, gear, and the
// separate little meshes that move or glow (prop disc, nav lights).
// Forward is -Z, up is +Y, right wing is +X. Metres, origin at the
// fuselage centre on the gear line.

import { MeshBuilder } from "./mesh.js";

export function buildPlaneGeometries() {
  const cream = [0.88, 0.84, 0.76];
  const orange = [0.92, 0.45, 0.16];
  const dark = [0.1, 0.11, 0.13];

  const body = new MeshBuilder();
  // Fuselage: a boxy lathe, nose at -3.4, tail cone to +3.9.
  body.lathe([
    [-3.4, 0.05], [-3.2, 0.34], [-2.4, 0.52], [-0.8, 0.58], [0.8, 0.56],
    [2.0, 0.46], [3.0, 0.3], [3.9, 0.1],
  ], 12, cream, 0.25);
  // The mail cheatline: an orange band down each side.
  body.box(0.53, 0.02, 0.2, 0.04, 0.3, 3.4, orange, 0.2);
  body.box(-0.53, 0.02, 0.2, 0.04, 0.3, 3.4, orange, 0.2);
  // High wing + struts.
  body.wing(-5.4, 5.4, 0.62, -0.9, -0.9, 1.5, 1.5, 0.09, [1.0, 0.55, 0.2], 0.3);
  body.box(1.15, 0.3, -0.35, 0.07, 0.7, 0.07, dark, 0.1);
  body.box(-1.15, 0.3, -0.35, 0.07, 0.7, 0.07, dark, 0.1);
  // Tail: horizontal + single fin, orange tips.
  body.wing(-1.9, 1.9, 0.28, 3.1, 3.1, 0.85, 0.85, 0.07, cream, 0.2);
  body.box(0, 0.78, 3.35, 0.07, 1.0, 0.8, orange, 0.2);
  // Fixed gear: two legs, two wheels, a tail wheel.
  body.box(0.62, -0.72, -0.9, 0.09, 0.65, 0.09, dark, 0.1);
  body.box(-0.62, -0.72, -0.9, 0.09, 0.65, 0.09, dark, 0.1);
  body.box(0.62, -1.12, -0.9, 0.22, 0.42, 0.42, dark, 0.05);
  body.box(-0.62, -1.12, -0.9, 0.22, 0.42, 0.42, dark, 0.05);
  body.box(0, -0.42, 3.6, 0.16, 0.3, 0.3, dark, 0.05);
  // Engine cowling face + exhaust stub.
  body.box(0, 0, -3.42, 0.62, 0.62, 0.06, dark, 0.3);
  body.box(0.3, -0.34, -3.1, 0.12, 0.12, 0.5, dark, 0.3);
  // The mail pod: a canvas-brown belly box between the gear legs —
  // the reason for the aeroplane, worn where everyone can see it.
  body.box(0, -0.52, 0.5, 0.72, 0.34, 2.2, [0.42, 0.33, 0.2], 0.05);
  // Wheel spats over the mains, a dorsal antenna mast, and the
  // little beacon fairing on the fin — the small shapes that make
  // a silhouette read as a particular aeroplane, not any aeroplane.
  body.box(0.62, -1.06, -0.9, 0.3, 0.3, 0.62, orange, 0.2);
  body.box(-0.62, -1.06, -0.9, 0.3, 0.3, 0.62, orange, 0.2);
  body.box(0, 0.78, 0.9, 0.04, 0.42, 0.04, dark, 0.1);
  body.box(0, 1.3, 3.3, 0.12, 0.1, 0.3, [1, 0.3, 0.2], 0.4);

  const glass = new MeshBuilder();
  glass.box(0, 0.42, -1.55, 0.78, 0.34, 0.9, [0.35, 0.55, 0.7], 0.9);

  // The prop: a blurred disc (drawn translucent by the renderer)
  // and a spinner cone. It lives at the nose and spins by rpm —
  // the renderer rotates the disc's texture-less shimmer, so the
  // geometry itself is static: a thin cylinder shell.
  const prop = new MeshBuilder();
  prop.cylinder(0, 0, -3.52, 1.05, 0.04, 20, [0.75, 0.78, 0.8], 0.4);
  prop.lathe([[-3.62, 0.02], [-3.5, 0.14], [-3.42, 0.05]], 10, orange, 0.3);

  return { body: body.build(), glass: glass.build(), prop: prop.build() };
}

// Where the lights sit, in airframe space — the renderer turns
// these into sprites every frame: port red, starboard green, tail
// white, and the two landing lamps in the wing roots.
export const PLANE_LIGHTS = [
  { at: [-5.42, 0.62, -0.2], color: [1, 0.18, 0.15], size: 0.9 },
  { at: [5.42, 0.62, -0.2], color: [0.2, 1, 0.4], size: 0.9 },
  { at: [0, 0.35, 3.95], color: [0.95, 0.97, 1], size: 0.85 },
  { at: [0.9, 0.45, -1.15], color: [1, 0.95, 0.8], size: 0.85 },
  { at: [-0.9, 0.45, -1.15], color: [1, 0.95, 0.8], size: 0.85 },
];
