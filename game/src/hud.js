// HUD, menus and result panels for TIDEPOOL GP. Everything is sized to stay
// readable in a small thumbnail: giant position, lap, item slot with name.
import { VIEW_W as W, VIEW_H as H, LAPS, MAX_SPEED, fmtTime, ordinal, clamp } from "./config.js";
import { TRACK_DEFS, buildTrack } from "./tracks.js";
import { ITEMS, itemById } from "./items.js";
import { drawKart, drawMinimap } from "./render.js";
import { cupStandings, updatePositions } from "./physics.js";

const FONT = "system-ui, 'Segoe UI', sans-serif";
function panel(ctx, x, y, w, h, fill = "rgba(8,14,24,0.72)") {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2; ctx.stroke();
}
// Item icons are drawn shapes, never emoji, so they render on every system.
export function drawItemIcon(ctx, id, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  if (id === "pepper" || id === "triple") {
    const n = id === "triple" ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const ox = (i - (n - 1) / 2) * s * 0.34;
      ctx.fillStyle = "#e8452c";
      ctx.beginPath();
      ctx.moveTo(ox - s * 0.16, -s * 0.28);
      ctx.quadraticCurveTo(ox + s * 0.3, -s * 0.1, ox + s * 0.05, s * 0.42);
      ctx.quadraticCurveTo(ox - s * 0.28, s * 0.05, ox - s * 0.16, -s * 0.28);
      ctx.fill();
      ctx.fillStyle = "#2e9e5b";
      ctx.beginPath(); ctx.ellipse(ox - s * 0.08, -s * 0.34, s * 0.18, s * 0.1, -0.4, 0, 7); ctx.fill();
    }
  } else if (id === "shield") {
    ctx.globalAlpha = 0.55; ctx.fillStyle = "#7fe7ff";
    ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, 7); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(-s * 0.15, -s * 0.16, s * 0.1, 0, 7); ctx.fill();
  } else if (id === "gull") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.34, s * 0.2, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s * 0.08, 0); ctx.lineTo(-s * 0.52, -s * 0.38); ctx.lineTo(-s * 0.02, s * 0.14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.08, 0); ctx.lineTo(s * 0.52, -s * 0.38); ctx.lineTo(s * 0.02, s * 0.14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff8c42";
    ctx.beginPath(); ctx.moveTo(s * 0.3, 0); ctx.lineTo(s * 0.55, s * 0.08); ctx.lineTo(s * 0.3, s * 0.16); ctx.closePath(); ctx.fill();
  } else if (id === "rind") {
    ctx.fillStyle = "#2e9e5b";
    ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.46, s * 0.3, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#ff5d8f";
    ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.38, s * 0.22, 0, 0, Math.PI); ctx.fill();
  } else if (id === "bell") {
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, s * 0.3); ctx.quadraticCurveTo(-s * 0.3, -s * 0.34, 0, -s * 0.38);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.34, s * 0.34, s * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillRect(-s * 0.42, s * 0.3, s * 0.84, s * 0.12);
    ctx.beginPath(); ctx.arc(0, s * 0.52, s * 0.11, 0, 7); ctx.fill();
  } else if (id === "magnet") {
    ctx.lineWidth = s * 0.26; ctx.strokeStyle = "#c0392b";
    ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.3, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = "#e8edf2";
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.05); ctx.lineTo(-s * 0.3, s * 0.42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.05); ctx.lineTo(s * 0.3, s * 0.42); ctx.stroke();
  } else if (id === "star") {
    ctx.fillStyle = "#ffe45e";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? s * 0.2 : s * 0.46;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else if (id === "ink") {
    ctx.fillStyle = "#2b1a4d";
    ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.3, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2b1a4d"; ctx.lineWidth = s * 0.09;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-s * 0.18 + i * s * 0.12, s * 0.12);
      ctx.quadraticCurveTo(-s * 0.3 + i * s * 0.18, s * 0.36, -s * 0.4 + i * s * 0.24, s * 0.48); ctx.stroke();
    }
  }
  ctx.restore();
}
function text(ctx, str, x, y, size, color = "#ffffff", align = "left", weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, state, t) {
  const p = state.player;
  // Giant position, top-left.
  panel(ctx, 22, 20, 196, 118);
  text(ctx, `${p.position}`, 44, 82, 92, p.position === 1 ? "#ffd23f" : "#ffffff", "left", 900);
  text(ctx, "/ 8", 128, 104, 40, "#bfe6ff", "left", 900);
  text(ctx, "POSITION", 44, 40, 19, "#9fd8f5", "left", 800);
  // Lap + times, top-centre-left.
  panel(ctx, 232, 20, 252, 118);
  text(ctx, `LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 252, 52, 42, "#ffffff", "left", 900);
  text(ctx, `TIME ${fmtTime(state.time)}`, 252, 92, 25, "#d9f2ff");
  text(ctx, `BEST ${fmtTime(p.bestLap)}`, 252, 120, 22, "#9fd8f5");
  // Item slot, top-centre: icon + name, roulette spins through all 9.
  panel(ctx, 500, 20, 280, 118);
  text(ctx, "ITEM  [SPACE]", 640, 42, 19, "#9fd8f5", "center");
  if (p.rouletteT > 0) {
    const face = ITEMS[p.rouletteFace];
    drawItemIcon(ctx, face.id, 640, 92, 58);
  } else if (p.item) {
    const item = itemById(p.item);
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.roundRect(522, 58, 236, 66, 12); ctx.fill();
    ctx.fillStyle = ["gull", "bell", "star"].includes(item.id) ? "rgba(20,30,45,0.9)" : "rgba(255,255,255,0.92)";
    ctx.beginPath(); ctx.arc(566, 91, 27, 0, 7); ctx.fill();
    drawItemIcon(ctx, item.id, 562, 91, 46);
    const dark = ["gull", "bell", "star"].includes(item.id);
    // Label sits clear of the icon disc (right edge x=589): left-aligned at
    // x=600 and shrunk to fit the slot, so the first letter is never covered.
    const label = `${item.name}${p.charges > 1 ? " ×" + p.charges : ""}`;
    let labelSize = 27;
    ctx.font = `900 ${labelSize}px ${FONT}`;
    while (labelSize > 17 && ctx.measureText(label).width > 148) {
      labelSize -= 1;
      ctx.font = `900 ${labelSize}px ${FONT}`;
    }
    text(ctx, label, 600, 92, labelSize, dark ? "#15181d" : "#ffffff", "left", 900);
  } else {
    text(ctx, "— empty —", 640, 92, 28, "rgba(255,255,255,0.55)", "center");
  }
  // Speed, bottom-right.
  const kmh = Math.round(p.speed * 0.019);
  panel(ctx, W - 232, H - 132, 210, 110);
  text(ctx, `${kmh}`, W - 70, H - 82, 64, p.boostT > 0 ? "#35e0ff" : "#ffffff", "right", 900);
  text(ctx, "km/h", W - 44, H - 52, 22, "#9fd8f5", "right");
  if (p.boostT > 0) text(ctx, "BOOST!", W - 127, H - 122, 24, "#35e0ff", "center", 900);
  // Minimap + standings, right side.
  drawMinimap(ctx, state, W - 232, 20, 210, 176);
  const sorted = updatePositions(state);
  panel(ctx, W - 232, 208, 210, 8 * 27 + 16);
  sorted.forEach((r, i) => {
    const y = 208 + 22 + i * 27;
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.roundRect(W - 216, y - 9, 18, 18, 5); ctx.fill();
    text(ctx, `${i + 1} ${r.name}`, W - 190, y, 20, r.isPlayer ? "#ffd23f" : "#ffffff", "left", r.isPlayer ? 900 : 700);
  });
  // Title banner for the cover shot: below the item slot, clear of the karts.
  if (state.coverBanner) {
    panel(ctx, 414, 146, 452, 62, "rgba(8,14,24,0.82)");
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) {
      ctx.fillStyle = (c + r) % 2 ? "#15181d" : "#ffffff";
      ctx.fillRect(428 + c * 15, 155 + r * 15, 15, 15);
      ctx.fillRect(807 + c * 15, 155 + r * 15, 15, 15);
    }
    text(ctx, "TIDEPOOL GP", W / 2, 178, 47, "#ffd23f", "center", 900);
  }
  // Drift meter above the player kart.
  if (p.drifting || p.driftCharge > 0) {
    const bw = 260, bx = 30, by = H - 64;
    panel(ctx, bx - 8, by - 26, bw + 16, 52);
    text(ctx, p.driftCharge >= 1.5 ? "DRIFT MAX!" : "DRIFT", bx + bw / 2, by - 12, 19,
      p.driftCharge >= 1.5 ? "#ff8c1a" : "#35b6ff", "center", 900);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.beginPath(); ctx.roundRect(bx, by + 2, bw, 14, 7); ctx.fill();
    ctx.fillStyle = p.driftCharge >= 1.5 ? "#ff8c1a" : "#35b6ff";
    ctx.beginPath(); ctx.roundRect(bx, by + 2, bw * clamp(p.driftCharge / 1.5, 0, 1), 14, 7); ctx.fill();
  }
  if (p.shieldT > 0) text(ctx, "SHIELD UP", W / 2, 168, 26, "#7fe7ff", "center", 900);
  if (p.starT > 0) text(ctx, "STARFRUIT!", W / 2, 168, 26, "#ffe45e", "center", 900);
  if (p.onCut) text(ctx, "SHORTCUT!", W / 2, 200, 30, "#ffb84d", "center", 900);
  // Centre message + countdown.
  if (state.phase === "countdown") {
    const n = Math.ceil(state.countdown);
    text(ctx, state.track.name, W / 2, 150, 54, "#ffffff", "center", 900);
    text(ctx, `${n}`, W / 2, 300, 190, "#ffd23f", "center", 900);
    text(ctx, "Hold ↑ to rev — release on GO!", W / 2, 430, 30, "#ffffff", "center");
  } else if (state.messageT > 0 && state.message) {
    const scale = 1 + Math.max(0, state.messageT - 1.9) * 0.6;
    text(ctx, state.message, W / 2, 240, 84 * scale, state.message === "GO!" ? "#37c978" : "#ffd23f", "center", 900);
  }
  void t;
}

export function drawResults(ctx, state) {
  const p = state.player;
  ctx.fillStyle = "rgba(5,10,18,0.45)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, 290, 64, 700, 592, "rgba(8,14,24,0.92)");
  text(ctx, p.position === 1 ? "YOU WIN!" : `FINISHED ${ordinal(p.position).toUpperCase()}`,
    W / 2, 116, 56, p.position === 1 ? "#ffd23f" : "#ffffff", "center", 900);
  text(ctx, `${state.track.name} · ${state.raceMode === "gp" ? `Grand Prix race ${state.gpRace + 1} of 3` : state.raceMode === "trial" ? "Time Trial" : "Single Race"}`,
    W / 2, 158, 24, "#9fd8f5", "center");
  (state.results || []).forEach((res, i) => {
    const y = 206 + i * 42;
    if (res.idx === 0) { ctx.fillStyle = "rgba(255,210,63,0.18)"; ctx.beginPath(); ctx.roundRect(320, y - 19, 640, 38, 9); ctx.fill(); }
    ctx.fillStyle = res.color;
    ctx.beginPath(); ctx.roundRect(336, y - 13, 26, 26, 6); ctx.fill();
    text(ctx, `${res.position}. ${res.name}`, 376, y, 27, res.idx === 0 ? "#ffd23f" : "#ffffff", "left", 900);
    text(ctx, fmtTime(res.time), 700, y, 26, "#d9f2ff", "right");
    text(ctx, state.raceMode === "gp" ? `+${res.points} pts` : `best ${fmtTime(res.bestLap)}`, 944, y, 24, "#9fd8f5", "right");
  });
  if (state.raceMode === "gp") {
    const cup = cupStandings(state);
    text(ctx, "CUP: " + cup.map((c) => `${c.name} ${c.points}`).join(" · "), W / 2, 562, 21, "#ffd23f", "center", 800);
  }
  const last = state.raceMode !== "gp" || state.gpRace >= 2;
  text(ctx, last ? "ENTER / CLICK — back to menu" : "ENTER / CLICK — next race",
    W / 2, 612, 27, "#37c978", "center", 900);
}

export function drawPause(ctx, state) {
  ctx.fillStyle = "rgba(5,10,18,0.55)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, 390, 210, 500, 300, "rgba(8,14,24,0.94)");
  text(ctx, "PAUSED", W / 2, 272, 58, "#ffffff", "center", 900);
  text(ctx, "P / ESC — resume", W / 2, 340, 28, "#d9f2ff", "center");
  text(ctx, "R — restart race", W / 2, 386, 28, "#d9f2ff", "center");
  text(ctx, "M — mute · Q — quit to menu", W / 2, 432, 28, "#d9f2ff", "center");
  void state;
}

// Menu layout is shared between drawing and click handling.
export function menuButtons(menu) {
  const btns = [];
  const modes = [["gp", "GRAND PRIX"], ["single", "SINGLE RACE"], ["trial", "TIME TRIAL"]];
  modes.forEach(([id, label], i) => {
    btns.push({ id: "mode:" + id, label, x: 250 + i * 270, y: 468, w: 250, h: 58, active: menu.mode === id });
  });
  TRACK_DEFS.forEach((def, i) => {
    btns.push({ id: "track:" + i, label: def.name, x: 130 + i * 350, y: 238, w: 330, h: 206, active: menu.track === i });
  });
  btns.push({ id: "start", label: "▶  START RACE", x: 440, y: 548, w: 400, h: 72, active: true });
  return btns;
}

const menuTracks = TRACK_DEFS.map((def, i) => buildTrack(def, 7 + i));
export function drawMenu(ctx, menu, t, demoState) {
  const th = TRACK_DEFS[menu.track].theme;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, th.skyTop); grad.addColorStop(0.6, th.skyMid); grad.addColorStop(1, th.groundA);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Chequered banner.
  for (let c = 0; c < 32; c++) for (let r = 0; r < 2; r++) {
    ctx.fillStyle = (c + r) % 2 ? "#15181d" : "#ffffff";
    ctx.fillRect(c * 40, r * 22, 40, 22);
  }
  text(ctx, "TIDEPOOL GP", W / 2, 108, 96, "#ffffff", "center", 900);
  text(ctx, "8 karts · 3 tracks · 9 items · drift-boost & shortcuts", W / 2, 168, 32, "#fff3b0", "center", 900);
  text(ctx, "Pick a track (Grand Prix races all three):", W / 2, 212, 24, "#ffffff", "center");
  const btns = menuButtons(menu);
  for (const b of btns) {
    const hover = menu.hover === b.id;
    if (b.id.startsWith("track:")) {
      const i = Number(b.id.slice(6));
      panel(ctx, b.x, b.y, b.w, b.h, b.active ? "rgba(8,14,24,0.92)" : "rgba(8,14,24,0.62)");
      if (b.active || hover) { ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.stroke(); }
      const fake = { track: menuTracks[i], racers: [], raceMode: "single" };
      drawMinimap(ctx, fake, b.x + 75, b.y + 14, 180, 104, false);
      text(ctx, TRACK_DEFS[i].name, b.x + b.w / 2, b.y + 142, 30, "#ffffff", "center", 900);
      text(ctx, TRACK_DEFS[i].tag, b.x + b.w / 2, b.y + 174, 15, "#bfe6ff", "center", 600);
    } else if (b.id === "start") {
      ctx.fillStyle = hover ? "#2ea85e" : "#37c978";
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 18); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.stroke();
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 40, "#ffffff", "center", 900);
    } else {
      ctx.fillStyle = b.active ? "#ffd23f" : hover ? "rgba(255,255,255,0.85)" : "rgba(8,14,24,0.7)";
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 25, b.active ? "#15181d" : b.active ? "#15181d" : "#ffffff", "center", 900);
    }
  }
  text(ctx, "↑/W gas · ↓/S brake · ←→/AD steer · SHIFT drift (release = boost) · SPACE item · P pause · R restart · M mute",
    W / 2, 656, 23, "#ffffff", "center", 700);
  text(ctx, "Grab ? boxes for 9 items · orange CUT strips are shortcuts · cyan pads boost",
    W / 2, 690, 21, "#fff3b0", "center", 700);
  if (demoState) {
    drawKart(ctx, demoState.racers[5], 108, 636, 150, t, {});
    drawKart(ctx, demoState.racers[1], 1172, 636, 150, t, {});
  }
}
export { MAX_SPEED };
