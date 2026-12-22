// Race simulation for TIDEPOOL GP. DOM-free and deterministic for a given
// seed + input stream, so Node tests can run whole Grands Prix headlessly.
import {
  SEG_LEN, MAX_SPEED, BOOST_SPEED, OFFROAD_SPEED, ACCEL, BRAKE, DECEL,
  CENTRIFUGAL, LAPS, CUP_POINTS, SHORTCUT_X0, SHORTCUT_X1, clamp,
} from "./config.js";
import { TRACK_DEFS, buildTrack, segmentAt } from "./tracks.js";
import { RACER_DEFS, createRacer, gridOrder } from "./karts.js";
import { ITEMS, rollItem, grantItem, useItem, hitRacer } from "./items.js";
import { makeRng } from "./random.js";

export function createRace({ seed = 1, trackIndex = 0, raceMode = "gp", gpPoints = null, gpRace = 0 } = {}) {
  const track = buildTrack(TRACK_DEFS[trackIndex], seed);
  const order = gridOrder();
  const racers = RACER_DEFS.map((def, idx) => createRacer(def, idx, order.indexOf(idx)));
  const state = {
    seed, trackIndex, raceMode, track, racers, player: racers[0],
    phase: "countdown", countdown: 3.6, time: 0, goFlash: 0,
    projectiles: [], hazards: [], events: [], rng: makeRng(seed ^ (trackIndex * 2654435761)),
    message: "", messageT: 0, results: null,
    gpPoints: gpPoints || RACER_DEFS.map(() => 0), gpRace,
    ghost: [], ghostBest: null, ghostRec: [], ghostClock: 0, shake: 0, skyOffset: 0, hillOffset: 0,
  };
  updatePositions(state);
  return state;
}

export function updatePositions(state) {
  const sorted = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((r, i) => { r.position = i + 1; });
  return sorted;
}

function aiInput(state, r, dt) {
  const seg = segmentAt(state.track, r.dist + r.speed * 0.55);
  let targetX = clamp(-seg.curve * 0.16 + r.line, -0.78, 0.78);
  // Occasionally dive for the paved cut when it is coming up.
  const ahead = segmentAt(state.track, r.dist + 2600);
  if (ahead.cut && r.skill > 0.97) targetX = (SHORTCUT_X0 + SHORTCUT_X1) / 2;
  for (const h of state.hazards) {
    const gap = h.dist - r.dist;
    if (gap > 0 && gap < 1500 && Math.abs(h.x - r.x) < 0.5) targetX = h.x + (r.x >= h.x ? 0.75 : -0.75);
  }
  for (const o of state.racers) {
    const gap = o.dist - r.dist;
    if (o !== r && gap > 0 && gap < 1100 && Math.abs(o.x - r.x) < 0.45) {
      targetX = clamp(o.x + (r.x >= o.x ? 0.7 : -0.7), -0.9, 0.9);
    }
  }
  const steer = clamp((targetX - r.x) * 2.4, -1, 1);
  const curveBrake = clamp(1 - Math.abs(seg.curve) * 0.055 * (2 - r.skill), 0.62, 1);
  // Light rubber-banding keeps the pack honest without teleporting anyone.
  const gapToPlayer = state.player.dist - r.dist;
  const rubber = clamp(1 + gapToPlayer / 90000, 0.965, 1.035);
  const wantSpeed = MAX_SPEED * r.skill * curveBrake * rubber;
  r.itemTimer -= dt;
  let use = false;
  if (r.item && r.rouletteT <= 0 && r.itemTimer <= 0) {
    use = state.rng() < 0.25 + r.aggro * 0.6;
    r.itemTimer = state.rng.range(1.2, 3.2) / (0.4 + r.aggro);
  }
  const drift = Math.abs(seg.curve) >= 3 && Math.abs(steer) > 0.55 && state.rng() < r.driftLove;
  return { steer, gas: r.speed < wantSpeed, brake: r.speed > wantSpeed * 1.12, drift, use, wantSpeed };
}

function stepRacer(state, r, input, dt) {
  const track = state.track;
  const seg = segmentAt(track, r.dist);
  const speedPct = r.speed / MAX_SPEED;
  for (const k of ["boostT", "spinT", "invulnT", "shieldT", "starT", "slowT", "magnetT", "bumpT"]) {
    if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
  }
  if (r.rouletteT > 0) {
    r.rouletteT -= dt;
    r.rouletteFace = Math.floor(state.time * 14 + r.idx * 3) % ITEMS.length;
    if (r.rouletteT <= 0) {
      grantItem(state, r, rollItem(state.rng, r.position));
      state.events.push({ type: "itemget", racer: r.idx, item: r.item });
    }
  }
  if (input.use) useItem(state, r);

  // Drift: hold drift while steering to charge sparks, release for boost.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && r.speed > MAX_SPEED * 0.42 && r.spinT <= 0;
  if (wantDrift) {
    if (!r.drifting) { r.drifting = true; r.driftDir = Math.sign(input.steer); r.driftCharge = 0; }
    r.driftCharge = Math.min(2.2, r.driftCharge + dt * (0.75 + Math.abs(seg.curve) * 0.12));
  } else if (r.drifting) {
    r.drifting = false;
    if (r.driftCharge >= 0.55 && r.spinT <= 0) {
      r.boostT = Math.max(r.boostT, r.driftCharge >= 1.5 ? 1.5 : 0.85);
      state.events.push({ type: "driftboost", racer: r.idx, tier: r.driftCharge >= 1.5 ? 2 : 1 });
    }
    r.driftCharge = 0;
  }

  const onCut = seg.cut && r.x >= SHORTCUT_X0 && r.x <= SHORTCUT_X1;
  r.onCut = onCut;
  r.offroad = Math.abs(r.x) > 1.04 && !onCut;
  let cap = MAX_SPEED * (r.isPlayer ? 1 : r.skill * 1.012);
  if (input.wantSpeed && !r.isPlayer) cap = Math.min(cap, input.wantSpeed * 1.03);
  if (r.boostT > 0 || r.starT > 0) cap = BOOST_SPEED;
  if (r.magnetT > 0) cap = Math.max(cap, BOOST_SPEED * 0.94);
  if (r.slowT > 0) cap = Math.min(cap, MAX_SPEED * 0.52);
  if (r.offroad) cap = Math.min(cap, OFFROAD_SPEED);
  if (r.spinT > 0) cap = MAX_SPEED * 0.12;

  if (r.spinT > 0) r.speed = Math.max(0, r.speed - BRAKE * 0.7 * dt);
  else if (input.gas) r.speed += ACCEL * (r.boostT > 0 ? 1.9 : 1) * dt;
  else if (input.brake) r.speed -= BRAKE * dt;
  else r.speed -= DECEL * dt;
  if (r.speed > cap) r.speed = Math.max(cap, r.speed - (r.offroad ? 5200 : 2600) * dt);
  r.speed = clamp(r.speed, 0, BOOST_SPEED);

  // Steering + centrifugal throw; drifting turns sharper and slides wide.
  const steerPower = (1.02 + speedPct * 0.72) * (r.drifting ? 1.45 : 1);
  if (r.spinT <= 0) r.x += input.steer * steerPower * dt * clamp(speedPct * 1.6, 0.12, 1);
  r.x -= seg.curve * speedPct * CENTRIFUGAL * dt * (r.drifting ? 0.55 : 1);
  if (r.magnetT > 0) {
    let best = null, gap = 1e18;
    for (const o of state.racers) { const g = o.dist - r.dist; if (o !== r && g > 0 && g < gap) { gap = g; best = o; } }
    if (best) r.x += clamp(best.x - r.x, -1, 1) * dt * 1.4;
  }
  r.x = clamp(r.x, -2.35, 2.35);
  r.steerVis += ((r.drifting ? r.driftDir * 0.85 : input.steer * 0.55) - r.steerVis) * Math.min(1, dt * 9);
  r.wheel += r.speed * dt * 0.02;

  const prevDist = r.dist;
  r.dist += r.speed * dt;

  // Boost pads (main road) and the cut's own pads.
  if ((seg.boost && Math.abs(r.x) < 0.55) || (seg.cutBoost && onCut)) {
    if (r.boostT < 0.7) { r.boostT = 0.95; state.events.push({ type: "pad", racer: r.idx }); }
  }
  // Item boxes: one roulette at a time, box re-arms after a few seconds.
  for (const box of seg.items) {
    if (box.takenT > 0) box.takenT -= dt;
    else if (!r.item && r.rouletteT <= 0 && Math.abs(r.x - box.x) < 0.38 && r.speed > 800) {
      box.takenT = 6; r.rouletteT = 0.9;
      state.events.push({ type: "box", racer: r.idx });
    }
  }
  // Roadside sprites are solid-ish: clip one and you scrub speed.
  for (const spr of seg.sprites) {
    if (Math.abs(spr.x) < 2.6 && Math.abs(r.x - spr.x) < 0.3 && r.speed > 1500 && r.bumpT <= 0) {
      r.speed *= 0.45; r.bumpT = 0.8; r.x += r.x < spr.x ? -0.35 : 0.35;
      state.events.push({ type: "spritehit", racer: r.idx });
    }
  }
  // Lap / finish bookkeeping.
  const lapFloat = r.dist / track.length;
  const newLap = Math.floor(lapFloat) + 1;
  if (newLap > r.lap && r.dist > 0) {
    r.lastLap = state.time - r.lapStart;
    if (r.bestLap == null || r.lastLap < r.bestLap) r.bestLap = r.lastLap;
    r.lapStart = state.time;
    if (r.isPlayer && state.raceMode === "trial") finishGhostLap(state, r.lastLap);
    if (newLap === LAPS && r.isPlayer) showMessage(state, "FINAL LAP!");
    if (newLap > LAPS && !r.finished) {
      r.finished = true; r.finishTime = state.time;
      state.events.push({ type: "finish", racer: r.idx });
      if (r.isPlayer) finishRace(state);
    }
    r.lap = Math.min(newLap, LAPS);
  }
  if (r.isPlayer && state.raceMode === "trial" && !r.finished) {
    state.ghostClock += dt;
    if (state.ghostRec.length === 0 || state.ghostClock - state.ghostRec[state.ghostRec.length - 1].t >= 0.1) {
      state.ghostRec.push({ t: state.ghostClock, d: ((r.dist % track.length) + track.length) % track.length, x: r.x });
    }
  }
  return prevDist;
}

function finishGhostLap(state, lapTime) {
  if (state.ghostBest == null || lapTime < state.ghostBest) {
    state.ghostBest = lapTime;
    state.ghost = state.ghostRec.slice();
  }
  state.ghostRec = []; state.ghostClock = 0;
}
export function ghostAt(state) {
  if (!state.ghost.length) return null;
  const t = state.ghostClock;
  let lo = state.ghost[0];
  for (const p of state.ghost) { if (p.t <= t) lo = p; else break; }
  const lapBase = Math.floor(Math.max(0, state.player.dist) / state.track.length) * state.track.length;
  return { dist: lapBase + lo.d, x: lo.x };
}

export function showMessage(state, text, dur = 2.2) {
  state.message = text; state.messageT = dur;
}

function finishRace(state) {
  state.phase = "finished";
  const sorted = updatePositions(state);
  state.results = sorted.map((r, i) => ({
    idx: r.idx, name: r.name, color: r.color, position: i + 1,
    time: r.finished ? r.finishTime : state.time + Math.max(0, (LAPS * state.track.length - r.dist)) / (MAX_SPEED * 0.82),
    points: CUP_POINTS[i], bestLap: r.bestLap,
  }));
  if (state.raceMode === "gp") {
    for (const res of state.results) state.gpPoints[res.idx] += res.points;
  }
  showMessage(state, "FINISH!", 3);
  state.events.push({ type: "fanfare" });
}

function stepProjectiles(state, dt) {
  for (const p of state.projectiles) {
    p.life -= dt;
    const target = p.target >= 0 ? state.racers[p.target] : null;
    if (p.kind === "gull" && target && !target.finished) {
      p.x += clamp(target.x - p.x, -1, 1) * dt * 2.6;
      p.speed = Math.max(p.speed, target.speed + 3600);
    }
    p.dist += p.speed * dt;
    for (const r of state.racers) {
      if (r.idx === p.owner || r.finished) continue;
      if (Math.abs(r.dist - p.dist) < 650 && Math.abs(r.x - p.x) < 0.42) {
        hitRacer(state, r, p.owner);
        p.life = 0;
        break;
      }
    }
    if (target && p.dist > target.dist + 9000) p.life = 0;
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);
  for (const h of state.hazards) {
    h.life -= dt;
    for (const r of state.racers) {
      if (r.finished) continue;
      if (Math.abs(r.dist - h.dist) < 520 && Math.abs(r.x - h.x) < 0.4) {
        if (hitRacer(state, r, h.owner) !== "none") h.life = 0;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.life > 0);
}

function kartCollisions(state) {
  const rs = state.racers;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    const gap = Math.abs(a.dist - b.dist);
    if (gap < 620 && Math.abs(a.x - b.x) < 0.44) {
      const push = (a.x <= b.x ? -1 : 1) * 0.045;
      a.x = clamp(a.x + push, -2.35, 2.35);
      b.x = clamp(b.x - push, -2.35, 2.35);
      if (a.starT > 0 && b.starT <= 0) hitRacer(state, b, a.idx);
      else if (b.starT > 0 && a.starT <= 0) hitRacer(state, a, b.idx);
      else {
        const slower = a.speed < b.speed ? a : b;
        slower.speed *= 0.985;
        if (a.isPlayer || b.isPlayer) state.shake = Math.max(state.shake, 0.25);
      }
    }
  }
}

// playerInput: {steer:-1..1, gas, brake, drift, use}
export function stepRace(state, dt, playerInput) {
  state.events.length = 0;
  if (state.messageT > 0) state.messageT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
  if (state.phase === "countdown") {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after >= 1) state.events.push({ type: "beep", n: after });
    if (state.countdown <= 0) {
      state.phase = "race"; state.goFlash = 1;
      showMessage(state, "GO!", 1.1);
      state.events.push({ type: "go" });
      for (const r of state.racers) r.lapStart = 0;
    }
    return state;
  }
  if (state.phase !== "race" && state.phase !== "finished") return state;
  state.time += dt;
  if (state.goFlash > 0) state.goFlash -= dt;
  for (const r of state.racers) {
    if (state.raceMode === "trial" && !r.isPlayer) continue; // solo vs ghost
    const input = r.isPlayer
      ? (state.phase === "finished" ? { steer: 0, gas: true, brake: false, drift: false, use: false } : playerInput)
      : aiInput(state, r, dt);
    stepRacer(state, r, input, dt);
  }
  stepProjectiles(state, dt);
  kartCollisions(state);
  updatePositions(state);
  const seg = segmentAt(state.track, state.player.dist);
  state.skyOffset += seg.curve * (state.player.speed / MAX_SPEED) * dt * 0.6;
  return state;
}

export function cupStandings(state) {
  return RACER_DEFS.map((d, i) => ({ idx: i, name: d.name, color: d.color, points: state.gpPoints[i] }))
    .sort((a, b) => b.points - a.points);
}
export { SEG_LEN };
