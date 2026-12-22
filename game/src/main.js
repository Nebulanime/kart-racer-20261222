// TIDEPOOL GP entry point: menu -> countdown -> race -> results, with
// Grand Prix / Single Race / Time Trial, pause, restart and mute.
import { createRace, stepRace } from "./physics.js";
import { renderRace } from "./render.js";
import { drawHud, drawMenu, drawResults, drawPause, menuButtons } from "./hud.js";
import { createInput } from "./input.js";
import { createSound } from "./sound.js";
import { setupShot } from "./shots.js";
import { seedFromQuery } from "./random.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);
const sound = createSound();
const seed = seedFromQuery(location.search);
const shotName = new URLSearchParams(location.search).get("shot");

const menu = { mode: "gp", track: 0, hover: null };
let screen = "menu"; // menu | race
let state = createRace({ seed, trackIndex: 0, raceMode: "gp" });
let paused = false;
let gpPoints = null;

function startRace(trackIndex, gpRace) {
  state = createRace({
    seed, trackIndex, raceMode: menu.mode,
    gpPoints: menu.mode === "gp" ? gpPoints : null, gpRace,
  });
  if (menu.mode === "gp") gpPoints = state.gpPoints;
  screen = "race"; paused = false;
}
function startFromMenu() {
  gpPoints = null;
  startRace(menu.mode === "gp" ? 0 : menu.track, 0);
}
function advanceAfterResults() {
  if (menu.mode === "gp" && state.gpRace < 2) startRace(state.gpRace + 1, state.gpRace + 1);
  else { screen = "menu"; gpPoints = null; }
}

if (shotName) {
  // Frozen deterministic frame for screenshots.
  const shot = setupShot(shotName, seed);
  renderRace(ctx, shot, 12.34);
  drawHud(ctx, shot, 12.34);
  if (shot.phase === "finished") drawResults(ctx, shot);
  document.title = "TIDEPOOL GP shot " + shotName;
} else {
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const t = now / 1000;
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const click = input.takeClick();
    if (click) sound.ensure();
    if (input.takePress("KeyM")) sound.toggleMute();

    if (screen === "menu") {
      menu.hover = null;
      for (const b of menuButtons(menu)) {
        const inside = input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
          input.mouse.y >= b.y && input.mouse.y <= b.y + b.h;
        if (inside) menu.hover = b.id;
        if (click && click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          sound.ensure();
          if (b.id.startsWith("mode:")) menu.mode = b.id.slice(5);
          else if (b.id.startsWith("track:")) menu.track = Number(b.id.slice(6));
          else if (b.id === "start") startFromMenu();
        }
      }
      if (screen === "menu" && input.takePress("Enter", "Space")) { sound.ensure(); startFromMenu(); }
      if (screen === "menu") drawMenu(ctx, menu, t, state);
    }
    if (screen === "race") {
      if (input.takePress("KeyP", "Escape") && state.phase !== "finished") paused = !paused;
      if (input.takePress("KeyR")) {
        const keepPoints = menu.mode === "gp" ? state.gpPoints.map((v, i) => v - (state.results?.find((r) => r.idx === i)?.points || 0)) : null;
        gpPoints = keepPoints;
        startRace(state.trackIndex, state.gpRace);
      }
      if (input.takePress("KeyQ")) { screen = "menu"; paused = false; }
      if (state.phase === "finished" && (input.takePress("Enter", "Space") || click)) advanceAfterResults();
      if (screen === "race" && !paused) {
        acc += dt;
        let first = true;
        while (acc >= STEP) {
          const inp = input.read();
          if (!first) inp.use = false;
          if (click && state.phase === "race") inp.use = true;
          stepRace(state, STEP, inp);
          for (const ev of state.events) {
            if (ev.racer === undefined || ev.racer === 0 || ev.type === "spin" || ev.type === "bell") sound.event(ev);
          }
          acc -= STEP; first = false;
        }
        sound.engine(state.player.speed / 8400, state.phase === "race");
        sound.drift(state.player.drifting && state.phase === "race");
      } else {
        sound.engine(0, false); sound.drift(false);
      }
      if (screen === "race") {
        renderRace(ctx, state, t);
        drawHud(ctx, state, t);
        if (state.phase === "finished") drawResults(ctx, state);
        if (paused) drawPause(ctx, state);
      }
    }
    input.endFrame();
  };
  requestAnimationFrame(frame);
}
