// Keyboard + mouse input for TIDEPOOL GP. Held keys feed the physics each
// frame; one-shot presses (item, pause, restart, mute, confirm) are queued.
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: null };
  const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
  window.addEventListener("keydown", (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => held.clear());
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener("mousemove", (e) => { const p = toCanvas(e); mouse.x = p.x; mouse.y = p.y; });
  canvas.addEventListener("mousedown", (e) => { mouse.clicked = toCanvas(e); });
  const down = (...codes) => codes.some((c) => held.has(c));
  return {
    mouse,
    read() {
      const steer = (down("ArrowLeft", "KeyA") ? -1 : 0) + (down("ArrowRight", "KeyD") ? 1 : 0);
      return {
        steer,
        gas: down("ArrowUp", "KeyW"),
        brake: down("ArrowDown", "KeyS"),
        drift: down("ShiftLeft", "ShiftRight"),
        use: pressed.has("Space") || pressed.has("Enter"),
      };
    },
    takePress(...codes) {
      for (const c of codes) if (pressed.has(c)) { pressed.delete(c); return true; }
      return false;
    },
    takeClick() { const c = mouse.clicked; mouse.clicked = null; return c; },
    endFrame() { pressed.clear(); },
  };
}
