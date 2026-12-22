// TIDEPOOL GP - shared constants. One place for every tuning number so the
// logic modules, the renderer and the Node tests all agree.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SEG_LEN = 200;            // world units per road segment
export const RUMBLE = 3;               // segments per rumble-strip colour band
export const ROAD_W = 2200;            // half-width of the road in world units
export const CAM_H = 1150;             // camera height above the road
export const CAM_DEPTH = 0.84;         // pseudo-3D projection depth
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_DIST = 72;           // segments drawn ahead of the camera
export const FOG_DENSITY = 2.1;
export const MAX_SPEED = 6200;         // world units / second, flat out
export const BOOST_SPEED = 8400;
export const OFFROAD_SPEED = 2700;
export const ACCEL = 3400;
export const BRAKE = 7200;
export const DECEL = 1500;
export const CENTRIFUGAL = 0.31;       // how hard a curve throws a kart wide
export const LAPS = 3;
export const RACER_COUNT = 8;
export const CUP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const SHORTCUT_X0 = 1.08;       // paved cut strip, in road half-widths
export const SHORTCUT_X1 = 1.78;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const h1 = (w1 * pct) / 2, h2 = (w2 * pct) / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
};
export function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return "--:--.--";
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2);
}
export function ordinal(n) {
  return n + (["th", "st", "nd", "rd"][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || "th");
}
