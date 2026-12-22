// The 3 circuits of TIDEPOOL GP. Each track is a list of road sections
// [enter, hold, leave, curve, hill]; buildTrack() expands them into the
// segmented pseudo-3D road the physics and renderer share. DOM-free.
import { SEG_LEN, RUMBLE } from "./config.js";
import { makeRng } from "./random.js";

// curve: -6..6 (sign = direction), hill: world-unit height change of section.
export const TRACK_DEFS = [
  {
    id: "tidepool", name: "Tidepool Coast", tag: "Palms, sea breeze, lighthouse",
    theme: {
      skyTop: "#2b7fd4", skyMid: "#7ec8ee", skyBot: "#dff6ff", sun: "#fff3b0",
      far: "#3d8f7a", near: "#2e7d5b", groundA: "#f2d492", groundB: "#ecca7e",
      roadA: "#5b6470", roadB: "#525a66", rumbleA: "#ffffff", rumbleB: "#e8452c",
      lane: "#f7f3d8", fog: "#bfe6f5", cut: "#ffb84d", water: "#35b6d9",
    },
    sprites: ["palm", "palm", "rock", "sign", "palm", "umbrella"],
    landmark: "lighthouse",
    sections: [
      [25, 25, 25, 0, 0], [30, 30, 30, 2, 600], [25, 25, 25, -3, -400],
      [20, 20, 20, 0, 900], [35, 35, 35, 4, -900], [25, 25, 25, -2, 300],
      [30, 30, 30, -5, 700], [25, 25, 25, 3, -1000], [30, 30, 30, 0, 0],
    ],
    shortcut: [0.52, 0.66], itemRows: [0.10, 0.34, 0.58, 0.82], boostPads: [0.22, 0.72],
  },
  {
    id: "ember", name: "Ember Canyon", tag: "Red rock and cactus slalom",
    theme: {
      skyTop: "#7a3b8f", skyMid: "#e2703a", skyBot: "#ffd9a0", sun: "#ffe9a8",
      far: "#9c4a2f", near: "#7c3822", groundA: "#d98d54", groundB: "#cf8147",
      roadA: "#4e4a52", roadB: "#45414b", rumbleA: "#ffe9c9", rumbleB: "#b8321f",
      lane: "#ffd9a0", fog: "#f2b183", cut: "#ffd23f", water: "#e2703a",
    },
    sprites: ["cactus", "rock", "cactus", "bones", "sign", "rock"],
    landmark: "mesa",
    sections: [
      [25, 25, 25, 0, 0], [25, 25, 25, -4, 800], [30, 30, 30, 3, -600],
      [20, 20, 20, 5, 1200], [30, 30, 30, -2, -1200], [25, 25, 25, -5, 400],
      [35, 35, 35, 2, 900], [25, 25, 25, 4, -900], [25, 25, 25, 0, 0],
    ],
    shortcut: [0.40, 0.55], itemRows: [0.08, 0.30, 0.62, 0.86], boostPads: [0.18, 0.68],
  },
  {
    id: "frostpine", name: "Frostpine Pass", tag: "Snow pines, corners that bite",
    theme: {
      skyTop: "#274b8f", skyMid: "#6fa8dc", skyBot: "#eaf6ff", sun: "#ffffff",
      far: "#4a6b8a", near: "#33506b", groundA: "#eef6fb", groundB: "#ddeef8",
      roadA: "#5a6675", roadB: "#505b6a", rumbleA: "#ffffff", rumbleB: "#2b6cb0",
      lane: "#ffffff", fog: "#d7ecfa", cut: "#7fe7dc", water: "#a8d8f0",
    },
    sprites: ["pine", "pine", "snowman", "rock", "sign", "pine"],
    landmark: "cabin",
    sections: [
      [25, 25, 25, 0, 0], [30, 30, 30, 3, 1000], [25, 25, 25, -4, -500],
      [30, 30, 30, -3, 1400], [20, 20, 20, 5, -1400], [35, 35, 35, -2, 600],
      [25, 25, 25, 4, -800], [30, 30, 30, -5, 200], [25, 25, 25, 0, 0],
    ],
    shortcut: [0.63, 0.78], itemRows: [0.12, 0.36, 0.55, 0.88], boostPads: [0.26, 0.80],
  },
];

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export function buildTrack(def, seed = 1) {
  const rng = makeRng(seed * 7919 + def.id.length * 131);
  const segments = [];
  const lastY = () => (segments.length ? segments[segments.length - 1].p2.world.y : 0);
  const addSegment = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n, curve,
      p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], items: [], boost: false, cut: false, cutBoost: false,
      color: Math.floor(n / RUMBLE) % 2, fog: 0, clip: 0, looped: false,
    });
  };
  const addRoad = (enter, hold, leave, curve, hill) => {
    const startY = lastY(), endY = startY + hill * SEG_LEN / 10, total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  for (const s of def.sections) addRoad(s[0], s[1], s[2], s[3], s[4]);
  // Close the loop smoothly back to height 0 at the start line.
  const n = segments.length, endY = lastY();
  for (let i = 0; i < n; i++) {
    const t = i / n;
    segments[i].p1.world.y -= endY * t;
    segments[i].p2.world.y -= endY * ((i + 1) / n);
  }
  const cutA = Math.floor(def.shortcut[0] * n), cutB = Math.floor(def.shortcut[1] * n);
  for (let i = 0; i < n; i++) {
    const seg = segments[i];
    seg.cut = i >= cutA && i < cutB;
    seg.cutBoost = seg.cut && i % 14 === 0;
    if (def.boostPads.some((f) => Math.abs(i - f * n) < 2)) seg.boost = true;
    if (def.itemRows.some((f) => Math.abs(i - f * n) < 1)) {
      seg.items = [-0.62, 0, 0.62].map((x) => ({ x, takenT: 0 }));
    }
    // Roadside dressing, kept off the shortcut strip so the cut stays readable.
    if (i % 4 === 0 && rng.chance(0.85)) {
      const side = rng.chance(0.5) ? -1 : 1;
      if (!(seg.cut && side > 0)) seg.sprites.push({ type: rng.pick(def.sprites), x: side * rng.range(1.7, 3.4) });
    }
    if (i % 37 === 0) seg.sprites.push({ type: def.landmark, x: -3.6 });
    if (i === cutA - 3) seg.sprites.push({ type: "cutsign", x: 1.55 });
    if (i === 0) seg.start = true;
  }
  return {
    def, segments, length: n * SEG_LEN, count: n,
    cutA, cutB, name: def.name, theme: def.theme,
  };
}

export function segmentAt(track, dist) {
  const n = track.count;
  const idx = Math.floor(dist / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}
// Minimap outline: integrate heading from curvature once, normalise to 0..1.
export function minimapPoints(track) {
  if (track._map) return track._map;
  let x = 0, y = 0, heading = -Math.PI / 2;
  const pts = [];
  for (const seg of track.segments) {
    // Base turn closes the loop; curvature wiggles the outline into shape.
    heading += (Math.PI * 2) / track.count + seg.curve * 0.0011;
    x += Math.cos(heading); y += Math.sin(heading);
    pts.push([x, y]);
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [px, py] of pts) { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); }
  const sx = 1 / Math.max(1, maxX - minX), sy = 1 / Math.max(1, maxY - minY), s = Math.min(sx, sy);
  track._map = pts.map(([px, py]) => [0.5 + (px - (minX + maxX) / 2) * s, 0.5 + (py - (minY + maxY) / 2) * s]);
  return track._map;
}
