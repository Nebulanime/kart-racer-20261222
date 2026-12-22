// Pseudo-3D renderer for TIDEPOOL GP: segmented road, parallax backdrop,
// roadside sprites and chunky hand-drawn karts, all on one 1280x720 canvas.
import {
  VIEW_W as W, VIEW_H as H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, PLAYER_Z,
  DRAW_DIST, FOG_DENSITY, MAX_SPEED, SHORTCUT_X0, SHORTCUT_X1, clamp, lerp,
} from "./config.js";
import { segmentAt, minimapPoints } from "./tracks.js";
import { ghostAt } from "./physics.js";

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + (p.screen.scale * p.camera.x * W) / 2);
  p.screen.y = Math.round(H / 2 - (p.screen.scale * p.camera.y * H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * W) / 2);
}
function foggy(ctx, x, y, w, h, fog, color) {
  if (fog <= 0.02 || h <= 0) return;
  ctx.globalAlpha = clamp(fog, 0, 0.92);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
}

function drawBackdrop(ctx, state, t) {
  const th = state.track.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, th.skyTop); grad.addColorStop(0.55, th.skyMid); grad.addColorStop(1, th.skyBot);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Sun with a soft halo.
  const sunX = W * 0.78 - (state.skyOffset * 40) % 60, sunY = 92;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  halo.addColorStop(0, th.sun); halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, 7); ctx.fill();
  ctx.fillStyle = th.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fill();
  // Clouds drift slowly; far + near silhouette ridges parallax with curves.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + t * 6 - state.skyOffset * 30) % (W + 260) + W + 260) % (W + 260) - 130;
    const cy = 46 + (i % 3) * 38;
    for (const [dx, dy, r] of [[0, 0, 30], [34, 6, 22], [-34, 8, 20]]) {
      ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, 7); ctx.fill();
    }
  }
  const ridge = (baseY, amp, color, par, seed) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 32) {
      const k = (x + state.skyOffset * par + seed) / 170;
      ctx.lineTo(x, baseY - Math.abs(Math.sin(k)) * amp - Math.sin(k * 2.7) * amp * 0.3);
    }
    ctx.lineTo(W, H * 0.62); ctx.closePath(); ctx.fill();
  };
  ridge(H * 0.52, 92, th.far, 90, 40);
  ridge(H * 0.58, 58, th.near, 190, 300);
  if (state.track.def.id === "tidepool") {
    ctx.fillStyle = th.water; ctx.globalAlpha = 0.55;
    ctx.fillRect(0, H * 0.545, W, 16); ctx.globalAlpha = 1;
  }
}

function renderSegment(ctx, state, seg) {
  const th = state.track.theme;
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const r1 = p1.w / 5.5, r2 = p2.w / 5.5;
  const l1 = p1.w / 32, l2 = p2.w / 32;
  ctx.fillStyle = seg.color ? th.groundA : th.groundB;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  if (seg.cut) { // paved shortcut strip on the right shoulder
    poly(ctx, p1.x + p1.w * SHORTCUT_X0, p1.y, p1.x + p1.w * SHORTCUT_X1, p1.y,
      p2.x + p2.w * SHORTCUT_X1, p2.y, p2.x + p2.w * SHORTCUT_X0, p2.y, th.cut);
    if (seg.color) {
      poly(ctx, p1.x + p1.w * 1.38, p1.y, p1.x + p1.w * 1.5, p1.y,
        p2.x + p2.w * 1.5, p2.y, p2.x + p2.w * 1.38, p2.y, "rgba(255,255,255,0.75)");
    }
    if (seg.cutBoost) {
      poly(ctx, p1.x + p1.w * 1.16, p1.y, p1.x + p1.w * 1.7, p1.y,
        p2.x + p2.w * 1.7, p2.y, p2.x + p2.w * 1.16, p2.y, "#35e0ff");
    }
  }
  poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
    seg.color ? th.rumbleA : th.rumbleB);
  poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
    seg.color ? th.rumbleA : th.rumbleB);
  poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
    seg.start ? "#f5f5f5" : seg.color ? th.roadA : th.roadB);
  if (seg.start) { // checkered start/finish band
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      if ((c + seg.index) % 2) continue;
      const xa1 = p1.x - p1.w + (2 * p1.w * c) / cols, xb1 = p1.x - p1.w + (2 * p1.w * (c + 1)) / cols;
      const xa2 = p2.x - p2.w + (2 * p2.w * c) / cols, xb2 = p2.x - p2.w + (2 * p2.w * (c + 1)) / cols;
      poly(ctx, xa1, p1.y, xb1, p1.y, xb2, p2.y, xa2, p2.y, "#15181d");
    }
  } else if (seg.color) {
    for (const lx of [-0.34, 0.34]) {
      poly(ctx, p1.x + p1.w * lx - l1, p1.y, p1.x + p1.w * lx + l1, p1.y,
        p2.x + p2.w * lx + l2, p2.y, p2.x + p2.w * lx - l2, p2.y, th.lane);
    }
  }
  if (seg.boost) {
    poly(ctx, p1.x - p1.w * 0.55, p1.y, p1.x + p1.w * 0.55, p1.y,
      p2.x + p2.w * 0.55, p2.y, p2.x - p2.w * 0.55, p2.y, "#35e0ff");
    poly(ctx, p1.x - p1.w * 0.3, p1.y, p1.x + p1.w * 0.3, p1.y,
      p2.x + p2.w * 0.3, p2.y, p2.x - p2.w * 0.3, p2.y, "#ffffff");
  }
  foggy(ctx, 0, p2.y, W, p1.y - p2.y, seg.fog, th.fog);
}

// ---- roadside sprites: simple bold shapes that read at speed ----
function drawSprite(ctx, type, x, y, w, t) {
  const h = w;
  ctx.save(); ctx.translate(x, y);
  if (type === "palm") {
    ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = w * 0.07;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.12, -h * 0.6, w * 0.3, -h); ctx.stroke();
    ctx.strokeStyle = "#2e9e5b"; ctx.lineWidth = w * 0.06;
    for (let i = 0; i < 6; i++) {
      const a = -0.4 - i * 0.5;
      ctx.beginPath(); ctx.moveTo(w * 0.3, -h);
      ctx.quadraticCurveTo(w * 0.3 + Math.cos(a) * w * 0.4, -h + Math.sin(a) * h * 0.3 - h * 0.12,
        w * 0.3 + Math.cos(a) * w * 0.62, -h + Math.sin(a) * h * 0.42 + h * 0.1);
      ctx.stroke();
    }
  } else if (type === "cactus") {
    ctx.fillStyle = "#2e8b57";
    const bw = w * 0.2;
    ctx.fillRect(-bw / 2, -h, bw, h);
    ctx.fillRect(-bw * 1.7, -h * 0.72, bw * 0.7, h * 0.34);
    ctx.fillRect(-bw * 1.7, -h * 0.72, bw * 1.4, bw * 0.7);
    ctx.fillRect(bw * 1.0, -h * 0.58, bw * 0.7, h * 0.3);
    ctx.fillRect(bw * 0.3, -h * 0.58, bw * 1.4, bw * 0.7);
    ctx.fillStyle = "#ff5d8f"; ctx.beginPath(); ctx.arc(0, -h - bw * 0.3, bw * 0.45, 0, 7); ctx.fill();
  } else if (type === "pine") {
    ctx.fillStyle = "#6b4226"; ctx.fillRect(-w * 0.05, -h * 0.22, w * 0.1, h * 0.22);
    for (let i = 0; i < 3; i++) {
      const tw = w * (0.85 - i * 0.2), ty = -h * (0.18 + i * 0.27);
      ctx.fillStyle = i % 2 ? "#1f6b4a" : "#27855c";
      ctx.beginPath(); ctx.moveTo(-tw / 2, ty); ctx.lineTo(tw / 2, ty); ctx.lineTo(0, ty - h * 0.42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.moveTo(-tw * 0.18, ty - h * 0.27); ctx.lineTo(tw * 0.18, ty - h * 0.27); ctx.lineTo(0, ty - h * 0.42); ctx.closePath(); ctx.fill();
    }
  } else if (type === "rock") {
    ctx.fillStyle = "#8d9299";
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0); ctx.lineTo(-w * 0.3, -h * 0.55); ctx.lineTo(w * 0.15, -h * 0.75);
    ctx.lineTo(w * 0.5, -h * 0.3); ctx.lineTo(w * 0.45, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.55); ctx.lineTo(w * 0.15, -h * 0.75); ctx.lineTo(w * 0.2, -h * 0.3); ctx.closePath(); ctx.fill();
  } else if (type === "sign" || type === "cutsign") {
    ctx.fillStyle = "#5b4632"; ctx.fillRect(-w * 0.04, -h * 0.8, w * 0.08, h * 0.8);
    ctx.fillStyle = type === "cutsign" ? "#ffb84d" : "#2b6cb0";
    const bw = type === "cutsign" ? w * 1.15 : w * 0.8;
    ctx.fillRect(-bw / 2, -h * 1.15, bw, h * 0.42);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, w * 0.04);
    ctx.strokeRect(-bw / 2, -h * 1.15, bw, h * 0.42);
    ctx.fillStyle = "#ffffff"; ctx.font = `900 ${Math.max(9, h * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(type === "cutsign" ? "CUT →" : "GP", 0, -h * 0.94);
  } else if (type === "umbrella") {
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = w * 0.05;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.15, -h * 0.8); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#ffffff" : "#ff5d8f";
      ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 0.95);
      ctx.arc(w * 0.15, -h * 0.78, w * 0.55, Math.PI + (i * Math.PI) / 4, Math.PI + ((i + 1) * Math.PI) / 4);
      ctx.closePath(); ctx.fill();
    }
  } else if (type === "bones") {
    ctx.strokeStyle = "#f4ead5"; ctx.lineWidth = w * 0.09; ctx.lineCap = "round";
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * w * 0.18, 0);
      ctx.quadraticCurveTo(i * w * 0.22, -h * 0.5, i * w * 0.3, -h * 0.72); ctx.stroke();
    }
  } else if (type === "snowman") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, -h * 0.28, w * 0.34, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -h * 0.72, w * 0.24, 0, 7); ctx.fill();
    ctx.fillStyle = "#ff8c42";
    ctx.beginPath(); ctx.moveTo(0, -h * 0.72); ctx.lineTo(w * 0.3, -h * 0.66); ctx.lineTo(0, -h * 0.62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#23272f"; ctx.fillRect(-w * 0.2, -h * 1.02, w * 0.4, h * 0.08);
    ctx.fillRect(-w * 0.13, -h * 1.24, w * 0.26, h * 0.24);
  } else if (type === "lighthouse") {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#ffffff" : "#e8452c";
      const bw = w * (0.52 - i * 0.05);
      ctx.fillRect(-bw / 2, -h * (0.32 + i * 0.3), bw, h * 0.3);
    }
    ctx.fillStyle = "#23272f"; ctx.fillRect(-w * 0.2, -h * 2.0, w * 0.4, h * 0.2);
    ctx.fillStyle = "#ffe45e"; ctx.beginPath(); ctx.arc(0, -h * 1.9, w * 0.13, 0, 7); ctx.fill();
  } else if (type === "mesa") {
    ctx.fillStyle = "#a0522d";
    ctx.beginPath();
    ctx.moveTo(-w * 0.9, 0); ctx.lineTo(-w * 0.55, -h * 1.1); ctx.lineTo(w * 0.55, -h * 1.1); ctx.lineTo(w * 0.9, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,220,180,0.5)"; ctx.fillRect(-w * 0.55, -h * 1.1, w * 1.1, h * 0.14);
  } else if (type === "cabin") {
    ctx.fillStyle = "#7a4a2b"; ctx.fillRect(-w * 0.55, -h * 0.62, w * 1.1, h * 0.62);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.moveTo(-w * 0.68, -h * 0.62); ctx.lineTo(0, -h * 1.12); ctx.lineTo(w * 0.68, -h * 0.62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(-w * 0.14, -h * 0.45, w * 0.28, h * 0.28);
  }
  ctx.restore();
}

// ---- one kart, drawn facing away from the camera, width w px ----
export function drawKart(ctx, r, x, y, w, t, opts = {}) {
  const h = w * 0.62;
  ctx.save();
  ctx.translate(x, y);
  if (opts.ghost) ctx.globalAlpha = 0.45;
  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, 7); ctx.fill();
  const lean = (r.steerVis || 0) * 0.16;
  ctx.rotate(lean + (r.spinT > 0 ? Math.sin(t * 22) * 0.7 : 0));
  const bob = Math.sin(t * 18 + (r.bob || 0)) * h * 0.012 * clamp(r.speed / MAX_SPEED, 0, 1);
  ctx.translate(0, bob);
  // boost flames
  if (r.boostT > 0 || r.starT > 0) {
    for (const fx of [-0.24, 0.24]) {
      const fl = h * (0.5 + 0.25 * Math.sin(t * 40 + fx * 9));
      const grad = ctx.createLinearGradient(0, -h * 0.16, 0, -h * 0.16 + fl);
      grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.35, "#35e0ff"); grad.addColorStop(1, "rgba(53,224,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.09, -h * 0.16); ctx.lineTo(w * fx + w * 0.09, -h * 0.16);
      ctx.lineTo(w * fx, -h * 0.16 + fl); ctx.closePath(); ctx.fill();
    }
  }
  // wheels
  ctx.fillStyle = "#15181d";
  for (const [wx, wy, ww, wh] of [[-0.5, -0.3, 0.2, 0.34], [0.3, -0.3, 0.2, 0.34], [-0.44, -0.62, 0.15, 0.24], [0.29, -0.62, 0.15, 0.24]]) {
    ctx.beginPath(); ctx.roundRect(w * wx, h * wy, w * ww, h * wh, w * 0.05); ctx.fill();
    ctx.fillStyle = "#cfd6dd";
    ctx.beginPath(); ctx.arc(w * (wx + ww / 2), h * (wy + wh / 2), w * ww * 0.26, 0, 7); ctx.fill();
    ctx.fillStyle = "#15181d";
  }
  // body
  ctx.fillStyle = r.color;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.18); ctx.lineTo(-w * 0.36, -h * 0.52);
  ctx.quadraticCurveTo(0, -h * 0.66, w * 0.36, -h * 0.52);
  ctx.lineTo(w * 0.42, -h * 0.18); ctx.quadraticCurveTo(0, -h * 0.06, -w * 0.42, -h * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = r.accent;
  ctx.fillRect(-w * 0.42, -h * 0.3, w * 0.84, h * 0.1);
  // rear wing
  ctx.fillStyle = r.accent;
  ctx.fillRect(-w * 0.46, -h * 0.86, w * 0.92, h * 0.11);
  ctx.fillRect(-w * 0.08, -h * 0.78, w * 0.16, h * 0.2);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = `900 ${Math.max(8, h * 0.1)}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (w > 90) ctx.fillText(r.name, 0, -h * 0.805);
  // driver: suit + helmet with visor stripe
  ctx.fillStyle = r.accent;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.58, w * 0.17, h * 0.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = r.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.82, w * 0.165, 0, 7); ctx.fill();
  ctx.fillStyle = r.color;
  ctx.beginPath(); ctx.arc(0, -h * 0.82, w * 0.165, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(0, -h * 0.82); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(20,30,45,0.85)";
  ctx.fillRect(-w * 0.15, -h * 0.88, w * 0.3, h * 0.07);
  // exhausts
  ctx.fillStyle = "#6b7280";
  for (const fx of [-0.24, 0.24]) { ctx.beginPath(); ctx.arc(w * fx, -h * 0.17, w * 0.055, 0, 7); ctx.fill(); }
  // drift sparks, blue then orange as the charge builds
  if (r.drifting) {
    const col = r.driftCharge >= 1.5 ? "#ff8c1a" : r.driftCharge >= 0.55 ? "#35b6ff" : "#bfe6ff";
    ctx.fillStyle = col;
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const px = side * w * (0.42 + ((i * 37 + Math.floor(t * 30) * 13) % 20) / 90);
      const py = -h * 0.06 - ((i * 23 + Math.floor(t * 24) * 7) % 16) / 100 * h;
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, w * 0.018), 0, 7); ctx.fill();
    }
  }
  if (r.starT > 0) {
    ctx.fillStyle = "#ffe45e";
    for (let i = 0; i < 8; i++) {
      const a = t * 6 + (i * Math.PI) / 4;
      const px = Math.cos(a) * w * 0.55, py = -h * 0.5 + Math.sin(a) * h * 0.45;
      ctx.beginPath(); ctx.arc(px, py, Math.max(2, w * 0.025), 0, 7); ctx.fill();
    }
  }
  ctx.restore();
  if (r.shieldT > 0) {
    ctx.save();
    ctx.globalAlpha = 0.32 + 0.1 * Math.sin(t * 6);
    ctx.fillStyle = "#7fe7ff";
    ctx.beginPath(); ctx.arc(x, y - h * 0.48, w * 0.62, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.strokeStyle = "#d9fbff"; ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.beginPath(); ctx.arc(x, y - h * 0.48, w * 0.62, 0, 7); ctx.stroke();
    ctx.restore();
  }
  if (opts.label && w > 46) {
    ctx.save();
    ctx.font = `800 ${clamp(w * 0.14, 11, 22)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    const label = `${r.position} ${r.name}`;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = "rgba(10,16,26,0.72)";
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - h - 30, tw, 24, 7); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textBaseline = "middle";
    ctx.fillText(label, x, y - h - 17);
    ctx.restore();
  }
}

function drawItemBox(ctx, x, y, w, t) {
  const s = w, bobY = Math.sin(t * 4 + x * 0.01) * s * 0.08;
  ctx.save(); ctx.translate(x, y - s * 0.7 + bobY); ctx.rotate(Math.sin(t * 2.4) * 0.16);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, "#7fe7ff"); grad.addColorStop(0.5, "#35b6d9"); grad.addColorStop(1, "#ff5d8f");
  ctx.globalAlpha = 0.92; ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.font = `900 ${s * 0.62}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("?", 0, s * 0.03);
  ctx.restore();
}

function drawGantry(ctx, seg, state) {
  const p = seg.p1.screen;
  if (p.w < 30) return;
  const topY = p.y - p.w * 1.05;
  ctx.fillStyle = "#23272f";
  ctx.fillRect(p.x - p.w * 1.22, topY, p.w * 0.09, p.y - topY);
  ctx.fillRect(p.x + p.w * 1.13, topY, p.w * 0.09, p.y - topY);
  ctx.fillStyle = "#15181d";
  ctx.fillRect(p.x - p.w * 1.3, topY - p.w * 0.3, p.w * 2.6, p.w * 0.34);
  const cols = 16;
  for (let c = 0; c < cols; c++) for (let r2 = 0; r2 < 2; r2++) {
    if ((c + r2) % 2) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(p.x - p.w * 1.3 + (p.w * 2.6 * c) / cols, topY - p.w * 0.3 + (p.w * 0.17 * r2), (p.w * 2.6) / cols, p.w * 0.17);
  }
  ctx.fillStyle = "#ffd23f";
  ctx.font = `900 ${clamp(p.w * 0.22, 10, 44)}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(state.track.name.toUpperCase(), p.x, topY + p.w * 0.22);
}

export function renderRace(ctx, state, t) {
  const track = state.track, player = state.player;
  drawBackdrop(ctx, state, t);
  const position = ((player.dist % track.length) + track.length) % track.length;
  const baseSeg = segmentAt(track, position);
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(track, position + PLAYER_Z);
  const playerPct = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  let maxY = H, x = 0, dx = -(baseSeg.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DIST, 2)) ;
    seg.fog = 1 - seg.fog;
    seg.clip = maxY;
    const camZ = position - (seg.looped ? track.length : 0);
    project(seg.p1, player.x * ROAD_W * 0.72 - x, playerY + CAM_H, camZ);
    project(seg.p2, player.x * ROAD_W * 0.72 - x - dx, playerY + CAM_H, camZ);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, state, seg);
    drawn.push(seg);
    maxY = seg.p1.screen.y;
  }
  // Sprites, boxes, hazards, projectiles and rivals, far to near.
  const screenOf = (dist, rx) => {
    const seg = segmentAt(track, dist);
    if (!drawn.includes(seg)) return null;
    const pct = (((dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
    const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
    return {
      seg, scale,
      x: lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + (scale * rx * ROAD_W * W) / 2,
      y: lerp(seg.p1.screen.y, seg.p2.screen.y, pct),
    };
  };
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    if (seg.start) drawGantry(ctx, seg, state);
    for (const spr of seg.sprites) {
      const s = screenOf(seg.index * SEG_LEN + SEG_LEN / 2, spr.x);
      if (!s) continue;
      const w = (s.scale * 2600 * W) / 2;
      if (w < 4) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      ctx.globalAlpha = 1 - seg.fog * 0.55;
      drawSprite(ctx, spr.type, s.x, s.y, clamp(w, 0, 400), t);
      ctx.restore();
    }
    for (const box of seg.items) {
      if (box.takenT > 0) continue;
      const s = screenOf(seg.index * SEG_LEN + SEG_LEN / 2, box.x);
      if (!s) continue;
      const w = clamp((s.scale * 800 * W) / 2, 0, 96);
      if (w > 6) drawItemBox(ctx, s.x, s.y, w, t);
    }
  }
  for (const h of state.hazards) {
    const s = screenOf(h.dist, h.x);
    if (!s) continue;
    const w = clamp((s.scale * 700 * W) / 2, 4, 90);
    ctx.save(); ctx.translate(s.x, s.y);
    ctx.fillStyle = "#2e9e5b";
    ctx.beginPath(); ctx.ellipse(0, -w * 0.18, w * 0.5, w * 0.24, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#ff5d8f";
    ctx.beginPath(); ctx.ellipse(0, -w * 0.24, w * 0.4, w * 0.17, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  const ghost = state.raceMode === "trial" ? ghostAt(state) : null;
  const bodies = state.racers.filter((r) => !r.isPlayer && !(state.raceMode === "trial"))
    .map((r) => ({ r, dist: r.dist, x: r.x }));
  if (ghost) bodies.push({ r: { ...player, name: "GHOST", color: "#bfe6ff", accent: "#ffffff", helmet: "#ffffff", spinT: 0, shieldT: 0, starT: 0, boostT: 0, drifting: false }, dist: ghost.dist, x: ghost.x, ghost: true });
  bodies.sort((a, b) => b.dist - a.dist);
  for (const b of bodies) {
    // Wrap-aware: only draw rivals within the visible stretch ahead/behind.
    let rel = b.dist - player.dist;
    if (rel < -track.length / 2) rel += track.length;
    if (rel > track.length / 2) rel -= track.length;
    if (rel < -400 || rel > DRAW_DIST * SEG_LEN) continue;
    const s = screenOf(player.dist + rel, b.x);
    if (!s) continue;
    const w = clamp((s.scale * 1050 * W) / 2, 0, 340);
    if (w < 8) continue;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, s.seg.clip + 4); ctx.clip();
    drawKart(ctx, b.r, s.x, s.y, w, t, { label: !b.ghost, ghost: b.ghost });
    ctx.restore();
  }
  for (const p of state.projectiles) {
    const s = screenOf(p.dist, p.x);
    if (!s) continue;
    const w = clamp((s.scale * 800 * W) / 2, 8, 110);
    ctx.save(); ctx.translate(s.x, s.y - w * 0.9);
    if (p.kind === "gull") {
      const flap = Math.sin(t * 26) * w * 0.35;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.34, w * 0.2, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-w * 0.1, 0); ctx.lineTo(-w * 0.75, -flap - w * 0.2); ctx.lineTo(-w * 0.05, w * 0.16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.1, 0); ctx.lineTo(w * 0.75, -flap - w * 0.2); ctx.lineTo(w * 0.05, w * 0.16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ff8c42";
      ctx.beginPath(); ctx.moveTo(w * 0.3, -w * 0.05); ctx.lineTo(w * 0.55, 0); ctx.lineTo(w * 0.3, w * 0.08); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = "#2b1a4d";
      ctx.beginPath(); ctx.arc(0, 0, w * 0.3, 0, 7); ctx.fill();
      ctx.strokeStyle = "#2b1a4d"; ctx.lineWidth = w * 0.09;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(-w * 0.15 + i * w * 0.1, w * 0.2);
        ctx.quadraticCurveTo(-w * 0.3 + i * w * 0.16, w * 0.5, -w * 0.42 + i * w * 0.2, w * 0.62); ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Player kart, big at the bottom centre, leaning with steering and drift.
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 22 : 0;
  const shakeY = player.offroad && player.speed > 1200 ? Math.sin(t * 55) * 3 : 0;
  drawKart(ctx, player, W / 2 + clamp(player.x, -1.7, 1.7) * 128 + shakeX, H - 26 + shakeY, 318, t, {});
  if (player.slowT > 0) { // storm rain streaks
    ctx.strokeStyle = "rgba(190,225,255,0.7)"; ctx.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const rx = (i * 173 + Math.floor(t * 900)) % W, ry = (i * 97 + Math.floor(t * 1400)) % H;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 8, ry + 34); ctx.stroke();
    }
  }
}

export function drawMinimap(ctx, state, x, y, w, h, showRacers = true) {
  const pts = minimapPoints(state.track);
  ctx.save();
  ctx.fillStyle = "rgba(8,14,24,0.62)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.stroke();
  const px = (p) => x + 12 + p[0] * (w - 24), py = (p) => y + 12 + p[1] * (h - 24);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(4, w * 0.035); ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = state.track.theme.cut; ctx.lineWidth = Math.max(2, w * 0.018);
  ctx.beginPath();
  for (let i = state.track.cutA; i < state.track.cutB; i += 2) {
    const p = pts[i];
    if (i === state.track.cutA) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p));
  }
  ctx.stroke();
  // start dot
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath(); ctx.arc(px(pts[0]), py(pts[0]), 5, 0, 7); ctx.fill();
  if (showRacers) {
    for (const r of state.racers) {
      if (state.raceMode === "trial" && !r.isPlayer) continue;
      const idx = ((Math.floor(r.dist / SEG_LEN) % pts.length) + pts.length) % pts.length;
      const p = pts[idx];
      ctx.fillStyle = r.color;
      ctx.strokeStyle = r.isPlayer ? "#ffffff" : "rgba(0,0,0,0.5)";
      ctx.lineWidth = r.isPlayer ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(px(p), py(p), r.isPlayer ? 8 : 6, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}
