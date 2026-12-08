// Entry point: wires input, simulation, rendering and sound into one loop.

import { createWorld, startMatch, stepWorld, stageScene } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, formatClock } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();
const ui = { paused: false, muted: false };

const shot = params.get('shot');
if (shot) {
  stageScene(world, shot);
  world.time = 3;
  drawWorld(ctx, world, input, ui);
  window.__shotReady = true;
}

let lastStatus = '';
function announce() {
  const text = `${world.phase} Aurora ${world.score[0]} Ember ${world.score[1]} ${formatClock(world.clock)}`;
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}

function handleUiAction(action) {
  if (action === 'confirm') {
    audio.unlock();
    if (world.phase === 'title' || world.phase === 'fulltime') {
      startMatch(world);
      ui.paused = false;
    }
  } else if (action === 'pause') {
    if (world.phase === 'play' || world.phase === 'kickoff') ui.paused = !ui.paused;
  } else if (action === 'restart') {
    audio.unlock();
    startMatch(world);
    ui.paused = false;
  } else if (action === 'mute') {
    ui.muted = audio.toggleMute();
  }
}

canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (world.phase === 'title' || world.phase === 'fulltime') startMatch(world);
});
window.addEventListener('keydown', () => audio.unlock(), { once: true });

let previous = performance.now();
function frame(now) {
  const dt = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  if (!shot) {
    const events = input.takeEvents();
    const worldActions = [];
    for (const action of events) {
      if (['confirm', 'pause', 'restart', 'mute'].includes(action)) handleUiAction(action);
      else worldActions.push(action);
    }
    if (!ui.paused) {
      stepWorld(world, {
        moveX: input.moveX,
        moveY: input.moveY,
        sprint: input.sprint,
        aimX: input.aimX,
        aimY: input.aimY,
        aimActive: input.aimActive,
        actions: worldActions,
      }, dt);
    }
    for (const event of world.events.splice(0)) audio.play(event);
    announce();
  }
  drawWorld(ctx, world, input, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
