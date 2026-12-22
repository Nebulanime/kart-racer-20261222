// The 8 racers of TIDEPOOL GP: you plus 7 rivals with distinct colours,
// skill and personality (aggression = how eagerly they fire items, line =
// preferred racing-line offset, drift = how often they slide for boost).
export const RACER_DEFS = [
  { name: "YOU",     color: "#ffcf3f", accent: "#e8452c", helmet: "#ffffff", skill: 1.0,  aggro: 0.5, line: 0,     drift: 0.5 },
  { name: "PIPPA",   color: "#ff5d8f", accent: "#ffffff", helmet: "#ff5d8f", skill: 0.985, aggro: 0.8, line: -0.25, drift: 0.7 },
  { name: "BRUNO",   color: "#3f7fbf", accent: "#ffd23f", helmet: "#22456b", skill: 0.975, aggro: 0.4, line: 0.3,   drift: 0.3 },
  { name: "WREN",    color: "#37c978", accent: "#123f27", helmet: "#ffffff", skill: 0.99,  aggro: 0.6, line: -0.1,  drift: 0.85 },
  { name: "OTTO",    color: "#9b5de5", accent: "#f1fa8c", helmet: "#3b1d63", skill: 0.965, aggro: 0.9, line: 0.15,  drift: 0.4 },
  { name: "SABLE",   color: "#23272f", accent: "#ff8c42", helmet: "#ff8c42", skill: 0.995, aggro: 0.7, line: -0.35, drift: 0.9 },
  { name: "MOSS",    color: "#8ac926", accent: "#386641", helmet: "#386641", skill: 0.955, aggro: 0.3, line: 0.45,  drift: 0.2 },
  { name: "CORAL",   color: "#ff8c42", accent: "#7a2e0e", helmet: "#ffffff", skill: 0.98,  aggro: 0.65, line: 0.05, drift: 0.6 },
];

export function createRacer(def, idx, gridSlot) {
  // Grid: two columns behind the start line, player starts 4th (slot 3).
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  return {
    idx, name: def.name, color: def.color, accent: def.accent, helmet: def.helmet,
    skill: def.skill, aggro: def.aggro, line: def.line, driftLove: def.drift,
    isPlayer: idx === 0,
    dist: -row * 1600 - 700, x: col === 0 ? -0.42 : 0.42,
    speed: 0, steerVis: 0, bob: idx * 1.7,
    lap: 1, lapStart: 0, lastLap: null, bestLap: null,
    finished: false, finishTime: null, position: gridSlot + 1,
    item: null, charges: 0, rouletteT: 0, rouletteFace: 0,
    boostT: 0, driftCharge: 0, drifting: false, driftDir: 0,
    spinT: 0, invulnT: 0, shieldT: 0, starT: 0, slowT: 0, magnetT: 0,
    offroad: false, onCut: false, itemTimer: 2 + idx, bumpT: 0, wheel: 0,
  };
}
export function gridOrder() { return [5, 3, 1, 0, 7, 2, 6, 4]; } // racer idx per slot
