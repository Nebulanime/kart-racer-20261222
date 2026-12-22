// Deterministic screenshot setups for TIDEPOOL GP (?shot=cover|grid|items|finish).
// Each builds a real race state, poses it mid-action and lets the normal
// renderer + HUD draw one frozen frame. No mock art, no title screens.
import { createRace, updatePositions } from "./physics.js";
import { CUP_POINTS } from "./config.js";

function pose(state, dist, x, speed) {
  const p = state.player;
  p.dist = dist; p.x = x; p.speed = speed;
  return p;
}
function rival(state, idx, dist, x, speed = 6000) {
  const r = state.racers[idx];
  r.dist = dist; r.x = x; r.speed = speed;
  return r;
}

export function setupShot(name, seed = 1) {
  if (name === "grid") {
    const s = createRace({ seed, trackIndex: 0, raceMode: "gp" });
    s.phase = "countdown"; s.countdown = 1.6; // big "2" over the grid
    // Whole grid in frame: 7 rivals in two columns ahead, gantry beyond.
    s.player.dist = -7600; s.player.x = 0.42;
    const rows = [[5, 3], [1, 7], [2, 6], [4, null]];
    rows.forEach(([a, b], row) => {
      rival(s, a, -7600 + 2100 + row * 1750, -0.45, 0);
      if (b !== null) rival(s, b, -7600 + 2100 + row * 1750, 0.45, 0);
    });
    for (const r of s.racers) r.speed = 0;
    updatePositions(s);
    return s;
  }
  if (name === "items") {
    const s = createRace({ seed, trackIndex: 1, raceMode: "single" });
    const len = s.track.length;
    const base = len * 1.30; // lap 2, Ember Canyon
    const p = pose(s, base, -0.15, 6400);
    p.lap = 2; p.shieldT = 6; p.item = "gull"; p.bestLap = 41.7;
    s.phase = "race"; s.time = 47.3;
    rival(s, 5, base + 3600, 0.35).spinT = 1.0;      // SABLE spinning from the ink
    rival(s, 3, base + 6200, -0.4);
    rival(s, 1, base + 9800, 0.1);
    rival(s, 7, base - 1400, 0.55);
    rival(s, 2, base - 3200, -0.5);
    rival(s, 4, base - 5200, 0.2);
    rival(s, 6, base - 7600, -0.2);
    s.projectiles.push({ kind: "gull", owner: 0, dist: base + 2100, x: 0.05, speed: 11000, target: 5, life: 5 });
    s.hazards.push({ kind: "rind", owner: 3, dist: base + 5200, x: -0.1, life: 20 });
    updatePositions(s);
    return s;
  }
  if (name === "finish") {
    const s = createRace({ seed, trackIndex: 2, raceMode: "gp", gpRace: 0 });
    const len = s.track.length;
    const base = len * 3 - 350; // crossing the line, Frostpine Pass
    const p = pose(s, base, 0.05, 7000);
    p.lap = 3; p.finished = true; p.finishTime = 96.42; p.bestLap = 31.08; p.boostT = 0.8;
    s.phase = "finished"; s.time = 96.42; s.message = "FINISH!"; s.messageT = 2.5;
    const gaps = [0, 1800, 3400, 5100, 7000, 9200, 11800, 14900];
    const order = [0, 5, 3, 1, 7, 2, 4, 6];
    order.forEach((idx, place) => {
      if (idx !== 0) rival(s, idx, base - gaps[place], [-0.5, 0.45, -0.2, 0.6, -0.6, 0.25, -0.35][place - 1] || 0);
    });
    updatePositions(s);
    s.results = order.map((idx, i) => ({
      idx, name: s.racers[idx].name, color: s.racers[idx].color, position: i + 1,
      time: 96.42 + i * 1.37, points: CUP_POINTS[i], bestLap: 31.08 + i * 0.42,
    }));
    s.gpPoints = s.racers.map(() => 0);
    for (const res of s.results) s.gpPoints[res.idx] += res.points;
    return s;
  }
  // cover: mid-race action — drifting with sparks + boost flame, rivals
  // alongside and ahead, item boxes coming up, LAP 2/3 and POS 3/8.
  const s = createRace({ seed, trackIndex: 0, raceMode: "gp" });
  const len = s.track.length;
  // Lap 2 inside the shortcut zone (0.52-0.66): orange CUT strip alongside
  // on the right, item row at 0.58 just ahead.
  const base = len * 1.55;
  s.coverBanner = true;
  const p = pose(s, base, 0.18, 7900);
  p.lap = 2; p.bestLap = 34.56; p.item = "pepper";
  p.drifting = true; p.driftDir = 1; p.driftCharge = 1.85; p.boostT = 1.1; p.steerVis = 0.85;
  s.phase = "race"; s.time = 44.18;
  rival(s, 5, base + 4600, -0.4, 6600);   // SABLE ahead
  rival(s, 1, base + 2350, -0.58, 6800);  // PIPPA right alongside, a nose ahead
  rival(s, 3, base - 1900, 0.4, 6500);    // WREN chasing behind
  rival(s, 7, base - 2100, 0.6);
  rival(s, 2, base - 4300, -0.4);
  rival(s, 4, base - 6600, 0.15);
  rival(s, 6, base - 9400, -0.55);
  updatePositions(s);
  return s;
}
export const SHOT_NAMES = ["cover", "grid", "items", "finish"];
