// The 9 items of TIDEPOOL GP. Item boxes run a short roulette, then the
// slot shows icon + name so every threat is readable before it lands.
// DOM-free: effects mutate race state only; physics moves projectiles.
export const ITEMS = [
  { id: "pepper",  name: "Pepper Boost", icon: "🌶", color: "#e8452c", blurb: "Instant fiery boost" },
  { id: "triple",  name: "Triple Pepper", icon: "🌶🌶", color: "#ff7b39", blurb: "Three boosts in a row" },
  { id: "shield",  name: "Bubble Shield", icon: "🫧", color: "#35b6d9", blurb: "Blocks one hit" },
  { id: "gull",    name: "Homing Gull", icon: "🕊", color: "#f4f6f8", blurb: "Chases the kart ahead" },
  { id: "rind",    name: "Melon Rind", icon: "🍉", color: "#37c978", blurb: "Drop it behind you" },
  { id: "bell",    name: "Storm Bell", icon: "🔔", color: "#ffd23f", blurb: "Slows everyone ahead" },
  { id: "magnet",  name: "Magnet", icon: "🧲", color: "#c0392b", blurb: "Yanks you toward the pack" },
  { id: "star",    name: "Starfruit", icon: "⭐", color: "#ffe45e", blurb: "Fast, glowing, untouchable" },
  { id: "ink",     name: "Ink Jar", icon: "🦑", color: "#3b1d63", blurb: "Spins the kart in front" },
];
export const itemById = (id) => ITEMS.find((i) => i.id === id);

// Comeback-friendly table: leaders get defence, tail-enders get fireworks.
export function rollItem(rng, position) {
  const table = position <= 2
    ? ["rind", "shield", "pepper", "rind", "shield", "gull"]
    : position <= 5
      ? ["pepper", "gull", "shield", "ink", "triple", "rind", "magnet"]
      : ["triple", "star", "bell", "magnet", "gull", "ink", "pepper", "star"];
  return table[Math.floor(rng() * table.length)];
}

// One clean hit: shield pops, star shrugs, otherwise spin once + brief mercy.
export function hitRacer(state, target, source) {
  if (!target || target.finished || target.invulnT > 0 || target.spinT > 0) return "none";
  if (target.starT > 0) return "star";
  if (target.shieldT > 0) {
    target.shieldT = 0; target.invulnT = 1.2;
    state.events.push({ type: "shieldpop", racer: target.idx });
    return "shield";
  }
  target.spinT = 1.15; target.speed *= 0.22; target.invulnT = 2.2;
  target.drifting = false; target.driftCharge = 0;
  state.events.push({ type: "spin", racer: target.idx, by: source });
  return "spin";
}

function racerAhead(state, user) {
  let best = null, bestGap = 1e18;
  for (const r of state.racers) {
    const gap = r.dist - user.dist;
    if (r !== user && gap > 0 && gap < bestGap) { best = r; bestGap = gap; }
  }
  return best;
}

// Fire the held item. Returns true when the slot should clear.
export function useItem(state, user) {
  if (!user.item || user.rouletteT > 0 || user.spinT > 0 || user.finished) return false;
  const id = user.item;
  state.events.push({ type: "itemuse", racer: user.idx, item: id });
  if (id === "pepper") user.boostT = Math.max(user.boostT, 1.25);
  else if (id === "triple") {
    user.boostT = Math.max(user.boostT, 1.25);
    user.charges -= 1;
    if (user.charges > 0) return false; // keep the remaining peppers
  } else if (id === "shield") user.shieldT = 9;
  else if (id === "star") { user.starT = 4.5; user.boostT = Math.max(user.boostT, 4.5); }
  else if (id === "magnet") user.magnetT = 2.6;
  else if (id === "gull" || id === "ink") {
    const target = racerAhead(state, user);
    state.projectiles.push({
      kind: id, owner: user.idx, dist: user.dist + 700, x: user.x,
      speed: user.speed + 5200, target: target ? target.idx : -1, life: 6,
    });
  } else if (id === "rind") {
    state.hazards.push({ kind: "rind", owner: user.idx, dist: user.dist - 800, x: user.x, life: 25 });
  } else if (id === "bell") {
    for (const r of state.racers) {
      if (r.dist > user.dist && r.starT <= 0 && r.shieldT <= 0) r.slowT = Math.max(r.slowT, 2.2);
      else if (r.dist > user.dist && r.shieldT > 0) hitRacer(state, r, user.idx);
    }
    state.events.push({ type: "bell", racer: user.idx });
  }
  user.item = null; user.charges = 0;
  return true;
}

export function grantItem(state, racer, id) {
  racer.item = id;
  racer.charges = id === "triple" ? 3 : 0;
}
