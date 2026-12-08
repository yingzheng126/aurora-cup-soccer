// Keyboard and mouse input, translated into one plain object the world reads.
// Held keys are state; one-shot actions queue up as named events for main.js.

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const ACTION_KEYS = {
  Space: 'pass',
  KeyJ: 'pass',
  KeyK: 'shoot',
  KeyL: 'through',
  KeyQ: 'switch',
  Tab: 'switch',
  Enter: 'confirm',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = new Set();
  const queue = [];
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    shootHeld: false,
    aimX: 1184,
    aimY: 380,
    aimActive: false,
    takeEvents() {
      return queue.splice(0, queue.length);
    },
  };

  function refreshMove() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const step = MOVE_KEYS[code];
      if (step) {
        x += step[0];
        y += step[1];
      }
    }
    const len = Math.hypot(x, y) || 1;
    input.moveX = x / len;
    input.moveY = y / len;
    input.sprint = held.has('ShiftLeft') || held.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || ACTION_KEYS[event.code]) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    refreshMove();
    const action = ACTION_KEYS[event.code];
    if (action === 'shoot') {
      input.shootHeld = true;
      queue.push('shoot-down');
    } else if (action) {
      queue.push(action);
    }
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refreshMove();
    if (ACTION_KEYS[event.code] === 'shoot') {
      input.shootHeld = false;
      queue.push('shoot-up');
    }
  });

  window.addEventListener('blur', () => {
    held.clear();
    input.shootHeld = false;
    refreshMove();
  });

  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const point = toGameCoords(event);
    input.aimX = point.x;
    input.aimY = point.y;
    input.aimActive = true;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toGameCoords(event);
    input.aimX = point.x;
    input.aimY = point.y;
    input.aimActive = true;
    if (event.button === 0) queue.push('pass');
    if (event.button === 2) {
      input.shootHeld = true;
      queue.push('shoot-down');
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (event.button === 2) {
      input.shootHeld = false;
      queue.push('shoot-up');
    }
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}
