// Aurora Cup Soccer: shared pitch geometry, team identity and match tuning.
// Every other module reads its numbers from here so the game stays in balance.

export const VIEW = { width: 1280, height: 720 };

// The playable rectangle. Goals sit on the left and right lines, centred.
export const PITCH = {
  left: 96,
  right: 1184,
  top: 116,
  bottom: 644,
  goalHalf: 66, // half the goal mouth, in pixels
  goalDepth: 36,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
PITCH.cx = (PITCH.left + PITCH.right) / 2;
PITCH.cy = (PITCH.top + PITCH.bottom) / 2;

export const MATCH_SECONDS = 120; // a two-minute match: short, tense, replayable
export const KICKOFF_PAUSE = 1.1; // seconds of stillness before each kickoff
export const GOAL_PAUSE = 2.6; // celebration time after a goal

// Aurora attacks right in the first half of the screen; Ember attacks left.
export const TEAMS = [
  {
    id: 'aurora',
    name: 'AURORA FC',
    short: 'AUR',
    dir: 1,
    kit: '#0fb5a8',
    kitDark: '#07756d',
    trim: '#f4fffb',
    shorts: '#0b2e4f',
    skin: ['#f2c79b', '#c98a5e', '#8a5a3b', '#f7d7b5', '#a96f47', '#6f452a'],
  },
  {
    id: 'ember',
    name: 'EMBER UTD',
    short: 'EMB',
    dir: -1,
    kit: '#ff7a29',
    kitDark: '#c24e08',
    trim: '#1c1c22',
    shorts: '#1c1c22',
    skin: ['#c98a5e', '#f2c79b', '#6f452a', '#a96f47', '#f7d7b5', '#8a5a3b'],
  },
];

// Home spots as fractions of the pitch, measured from the team's own goal.
// role drives behaviour in world.js; number is printed on the shirt.
export const FORMATION = [
  { role: 'GK', number: 1, x: 0.035, y: 0.5 },
  { role: 'DF', number: 4, x: 0.2, y: 0.3 },
  { role: 'DF', number: 5, x: 0.2, y: 0.7 },
  { role: 'MF', number: 8, x: 0.4, y: 0.36 },
  { role: 'MF', number: 10, x: 0.44, y: 0.64 },
  { role: 'FW', number: 9, x: 0.62, y: 0.5 },
];

export const TUNING = {
  playerSpeed: 238, // px per second, cruising
  sprintSpeed: 332,
  aiSpeed: 224,
  carrierSpeed: 216, // dribbling is a touch slower than running free
  ballFriction: 0.55, // velocity kept per second while rolling
  passSpeed: 520,
  shotSpeed: 760,
  tackleRange: 30,
  captureRange: 20,
  keeperRange: 46,
  staminaDrain: 0.34, // per second of sprinting
  staminaRegen: 0.16,
};

// Small deterministic RNG so staged screenshots and AI jitter are repeatable.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}
