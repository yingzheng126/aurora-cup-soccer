// The match simulation: players, ball, AI, goals and the clock.
// Pure logic with no DOM, so a full match can be simulated headlessly in Node.

import {
  PITCH, TEAMS, FORMATION, TUNING, MATCH_SECONDS,
  KICKOFF_PAUSE, GOAL_PAUSE, makeRng, clamp, dist,
} from './config.js';

function homeSpot(team, spot) {
  const dir = TEAMS[team].dir;
  const fromOwnGoal = spot.x * PITCH.width;
  return {
    x: dir > 0 ? PITCH.left + fromOwnGoal : PITCH.right - fromOwnGoal,
    y: PITCH.top + spot.y * PITCH.height,
  };
}

function makePlayers() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    FORMATION.forEach((spot, i) => {
      const home = homeSpot(team, spot);
      players.push({
        team,
        role: spot.role,
        number: spot.number,
        skin: i,
        homeX: home.x,
        homeY: home.y,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        face: TEAMS[team].dir > 0 ? 0 : Math.PI,
        stamina: 1,
        exhausted: false,
        tackleCd: 0,
        decideCd: 0,
        holdTimer: 0,
        stumble: 0,
      });
    });
  }
  return players;
}

export function createWorld(seed = 7) {
  const world = {
    phase: 'title',
    clock: 0,
    score: [0, 0],
    players: makePlayers(),
    ball: {
      x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0, z: 0, vz: 0,
      owner: null, receiver: null, lastTouch: 0, spin: 0, humanPass: false,
    },
    controlled: 4, // Aurora's number 10 starts under the player's thumb
    charge: 0,
    charging: false,
    phaseTimer: 0,
    kickoffTeam: 0,
    lastScorer: -1,
    banner: { title: '', sub: '', timer: 0 },
    excitement: 0,
    confetti: [],
    events: [],
    rng: makeRng(seed),
    time: 0,
  };
  return world;
}

export function controlledPlayer(world) {
  return world.players[world.controlled];
}

function setBanner(world, title, sub, seconds) {
  world.banner = { title, sub, timer: seconds };
}

function resetFormation(world) {
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.face = TEAMS[p.team].dir > 0 ? 0 : Math.PI;
    p.stumble = 0;
  }
}

export function setupKickoff(world, team) {
  resetFormation(world);
  const taker = world.players.find((p) => p.team === team && p.role === 'FW');
  taker.x = PITCH.cx - TEAMS[team].dir * 18;
  taker.y = PITCH.cy;
  const ball = world.ball;
  ball.x = PITCH.cx;
  ball.y = PITCH.cy;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = taker;
  ball.receiver = null;
  ball.lastTouch = team;
  if (team === 0) world.controlled = world.players.indexOf(taker);
  world.phase = 'kickoff';
  world.phaseTimer = KICKOFF_PAUSE;
  setBanner(world, team === 0 ? 'AURORA KICK OFF' : 'EMBER KICK OFF', '', KICKOFF_PAUSE);
}

export function startMatch(world) {
  world.clock = 0;
  world.score = [0, 0];
  world.lastScorer = -1;
  for (const p of world.players) p.stamina = 1;
  setupKickoff(world, 0);
}

function goalMouthY(y) {
  return Math.abs(y - PITCH.cy) < PITCH.goalHalf;
}

function spawnConfetti(world, team) {
  const colors = [TEAMS[team].kit, TEAMS[team].trim, '#ffd94d', '#ffffff'];
  for (let i = 0; i < 130; i++) {
    world.confetti.push({
      x: world.rng() * 1280,
      y: -20 - world.rng() * 160,
      vx: (world.rng() - 0.5) * 60,
      vy: 90 + world.rng() * 130,
      size: 4 + world.rng() * 6,
      rot: world.rng() * Math.PI,
      vr: (world.rng() - 0.5) * 9,
      color: colors[i % colors.length],
      life: 3.2,
    });
  }
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.lastScorer = scoringTeam;
  world.phase = 'goal';
  world.phaseTimer = GOAL_PAUSE;
  world.excitement = 1;
  world.charging = false;
  world.charge = 0;
  spawnConfetti(world, scoringTeam);
  setBanner(
    world,
    'GOAL!',
    `${TEAMS[scoringTeam].name}  ${world.score[0]} - ${world.score[1]}  ${TEAMS[1 - scoringTeam].name}`,
    GOAL_PAUSE,
  );
  world.events.push('goal');
}

function fullTime(world) {
  world.phase = 'fulltime';
  const [a, e] = world.score;
  const sub = a === e
    ? `Honours even, ${a} - ${e}`
    : `${TEAMS[a > e ? 0 : 1].name} win ${Math.max(a, e)} - ${Math.min(a, e)}`;
  setBanner(world, 'FULL TIME', sub, 999);
  spawnConfetti(world, a >= e ? 0 : 1);
  world.excitement = 1;
  world.events.push('fulltime');
}

function giveBall(world, player, x, y) {
  const ball = world.ball;
  ball.owner = player;
  ball.receiver = null;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = player.team;
  if (x !== undefined) {
    player.x = clamp(x, PITCH.left + 14, PITCH.right - 14);
    player.y = clamp(y, PITCH.top + 14, PITCH.bottom - 14);
  }
  ball.x = player.x + Math.cos(player.face) * 17;
  ball.y = player.y + Math.sin(player.face) * 17;
  if (player.team === 0 && player.role !== 'GK') {
    world.controlled = world.players.indexOf(player);
  }
}

function nearestPlayer(world, team, x, y, skipKeeper) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    if (skipKeeper && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function kickBall(world, from, tx, ty, speed, vz, receiver) {
  const ball = world.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = vz || 0;
  ball.z = Math.max(ball.z, 0);
  ball.owner = null;
  ball.receiver = receiver || null;
  ball.lastTouch = from.team;
  from.face = Math.atan2(dy, dx);
}

function passBall(world, from, aimX, aimY, through) {
  const mates = world.players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
  const dirX = aimX - from.x;
  const dirY = aimY - from.y;
  const dirLen = Math.hypot(dirX, dirY) || 1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const alignment = (dx * dirX + dy * dirY) / (d * dirLen);
    const forward = TEAMS[from.team].dir * dx;
    const score = alignment * 420 - d * 0.35 + (through ? forward * 0.8 : forward * 0.15);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return;
  const lead = through ? 0.85 : 0.32;
  const tx = best.x + best.vx * lead + (through ? TEAMS[from.team].dir * 90 : 0);
  const ty = clamp(best.y + best.vy * lead, PITCH.top + 20, PITCH.bottom - 20);
  const distance = dist(world.ball.x, world.ball.y, tx, ty);
  const speed = clamp(distance * 2.1, 300, TUNING.passSpeed + (through ? 130 : 0));
  world.ball.humanPass = from.team === 0;
  kickBall(world, from, tx, ty, speed, 0, best);
  world.events.push('pass');
}

function shootBall(world, from, aimX, aimY, power) {
  const speed = TUNING.shotSpeed * (0.55 + 0.5 * power);
  const vz = 90 + 300 * power;
  world.ball.humanPass = false;
  kickBall(world, from, aimX, aimY, speed, vz, null);
  world.excitement = Math.max(world.excitement, 0.45);
  world.events.push('shoot');
}

function tryTackle(world, tackler) {
  const carrier = world.ball.owner;
  if (!carrier || carrier.team === tackler.team || tackler.tackleCd > 0) return;
  tackler.tackleCd = 0.75;
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  // Lunge toward the carrier either way: pressing has a cost when it misses.
  tackler.vx += ((carrier.x - tackler.x) / (d || 1)) * 190;
  tackler.vy += ((carrier.y - tackler.y) / (d || 1)) * 190;
  if (d > TUNING.tackleRange + 14) return;
  const facingBall = Math.cos(carrier.face - Math.atan2(tackler.y - carrier.y, tackler.x - carrier.x));
  // Aurora's press is a touch sharper than Ember's: the human side should
  // feel rewarded for hunting the ball, not punished for it.
  const edge = tackler.team === 0 ? 0.1 : -0.14;
  const chance = clamp(0.72 - facingBall * 0.25 + edge, 0.25, 0.92);
  if (world.rng() < chance) {
    carrier.stumble = 0.55;
    giveBall(world, tackler);
    world.events.push('tackle');
    world.excitement = Math.max(world.excitement, 0.4);
  } else {
    tackler.stumble = 0.4;
  }
}

function handleActions(world, input) {
  const me = controlledPlayer(world);
  const carrier = world.ball.owner;
  for (const action of input.actions) {
    if (action === 'switch') {
      const next = nearestPlayer(world, 0, world.ball.x, world.ball.y, true);
      if (next) world.controlled = world.players.indexOf(next);
    } else if (action === 'pass') {
      if (carrier === me) {
        const aimX = input.moveX || input.moveY ? me.x + input.moveX * 300 : me.x + Math.cos(me.face) * 300;
        const aimY = input.moveX || input.moveY ? me.y + input.moveY * 300 : me.y + Math.sin(me.face) * 300;
        passBall(world, me, aimX, aimY, false);
      } else if (carrier && carrier.team === 1) {
        tryTackle(world, me);
      }
    } else if (action === 'through') {
      if (carrier === me) passBall(world, me, PITCH.right, me.y, true);
    } else if (action === 'shoot-down') {
      if (carrier === me) {
        world.charging = true;
        world.charge = 0;
      } else if (carrier && carrier.team === 1) {
        tryTackle(world, me);
      }
    } else if (action === 'shoot-up') {
      if (world.charging && carrier === me) {
        const aimX = input.aimActive ? input.aimX : PITCH.right + 10;
        const aimY = input.aimActive
          ? clamp(input.aimY, PITCH.cy - PITCH.goalHalf + 8, PITCH.cy + PITCH.goalHalf - 8)
          : PITCH.cy + (me.y < PITCH.cy ? 42 : -42);
        shootBall(world, me, aimX, aimY, Math.max(world.charge, 0.25));
      }
      world.charging = false;
      world.charge = 0;
    }
  }
  if (world.charging && carrier === me) {
    world.charge = clamp(world.charge + 0.016 * 1.5, 0, 1);
  }
}

function shiftedHome(world, p) {
  const ball = world.ball;
  const pull = p.role === 'GK' ? 0.04 : 0.24;
  const attacking = ball.owner && ball.owner.team === p.team;
  const push = attacking && p.role !== 'GK' ? TEAMS[p.team].dir * 55 : 0;
  return {
    x: clamp(p.homeX + (ball.x - PITCH.cx) * pull + push, PITCH.left + 18, PITCH.right - 18),
    y: clamp(p.homeY + (ball.y - PITCH.cy) * pull * 0.7, PITCH.top + 18, PITCH.bottom - 18),
  };
}

function keeperTarget(world, p) {
  const ball = world.ball;
  const dir = TEAMS[p.team].dir;
  const lineX = dir > 0 ? PITCH.left + 24 : PITCH.right - 24;
  const ballThreat = dir > 0 ? ball.x < PITCH.left + 340 : ball.x > PITCH.right - 340;
  // Come out to cut the angle, and shade toward the middle of the goal so a
  // shot to either corner is within a dive.
  const comeOut = ballThreat ? 34 : 10;
  const shadedY = PITCH.cy + (ball.y - PITCH.cy) * 0.72;
  return {
    x: lineX + dir * comeOut,
    y: clamp(shadedY, PITCH.cy - PITCH.goalHalf - 10, PITCH.cy + PITCH.goalHalf + 10),
  };
}

function aiCarrier(world, p, dt) {
  const dir = TEAMS[p.team].dir;
  const goalX = dir > 0 ? PITCH.right : PITCH.left;
  const goalDist = dist(p.x, p.y, goalX, PITCH.cy);
  p.decideCd -= dt;
  const presser = nearestPlayer(world, 1 - p.team, p.x, p.y, true);
  const pressure = presser ? dist(p.x, p.y, presser.x, presser.y) : 999;
  if (p.decideCd <= 0) {
    p.decideCd = 0.45 + world.rng() * 0.4;
    if (goalDist < 290 && Math.abs(p.y - PITCH.cy) < 175 && world.rng() < (p.team === 0 ? 0.6 : 0.42)) {
      // AI finishing is human: aimed at a corner, with real error on top.
      // Ember's finishing is the sloppier of the two.
      const error = p.team === 0 ? 52 : 92;
      const corner = PITCH.cy + (world.rng() < 0.5 ? -44 : 44) + (world.rng() - 0.5) * error;
      shootBall(world, p, goalX + dir * 8, corner, 0.45 + world.rng() * 0.35);
      return null;
    }
    if (pressure < 92 && world.rng() < 0.78) {
      passBall(world, p, goalX, p.y + (world.rng() - 0.5) * 260, world.rng() < 0.3);
      return null;
    }
  }
  // Dribble at goal, veering away from the nearest presser.
  let tx = goalX;
  let ty = PITCH.cy + Math.sin(world.time * 1.7 + p.number) * 60;
  if (presser && pressure < 130) {
    tx += (p.x - presser.x) * 0.9;
    ty += (p.y - presser.y) * 1.4;
  }
  return { x: tx, y: clamp(ty, PITCH.top + 24, PITCH.bottom - 24), speed: TUNING.carrierSpeed };
}

function aiTarget(world, p, dt) {
  const ball = world.ball;
  if (p.role === 'GK') {
    if (ball.owner === p) {
      p.holdTimer += dt;
      if (p.holdTimer > 0.85) {
        p.holdTimer = 0;
        const mate = world.players.find((q) => q.team === p.team && q.role === 'MF');
        kickBall(world, p, mate.x, mate.y, 560, 240, mate);
        world.ball.humanPass = p.team === 0;
        world.events.push('pass');
      }
      return { x: p.x, y: p.y, speed: 0 };
    }
    p.holdTimer = 0;
    const spot = keeperTarget(world, p);
    return { ...spot, speed: TUNING.aiSpeed + 84 };
  }
  if (ball.owner === p) return aiCarrier(world, p, dt);
  if (!ball.owner) {
    if (ball.receiver === p) {
      return { x: ball.x + ball.vx * 0.18, y: ball.y + ball.vy * 0.18, speed: TUNING.sprintSpeed - 18 };
    }
    const chaser = nearestPlayer(world, p.team, ball.x, ball.y, true);
    if (chaser === p && !(ball.receiver && ball.receiver.team === p.team)) {
      return { x: ball.x, y: ball.y, speed: TUNING.sprintSpeed - 26 };
    }
    const home = shiftedHome(world, p);
    return { ...home, speed: TUNING.aiSpeed };
  }
  if (ball.owner.team === p.team) {
    const home = shiftedHome(world, p);
    return { ...home, speed: TUNING.aiSpeed };
  }
  // Defending: the nearest presses, the next screens the goal, the rest hold shape.
  const carrier = ball.owner;
  const presser = nearestPlayer(world, p.team, carrier.x, carrier.y, true);
  if (presser === p) {
    if (dist(p.x, p.y, carrier.x, carrier.y) < TUNING.tackleRange + 8) tryTackle(world, p);
    return { x: carrier.x, y: carrier.y, speed: TUNING.sprintSpeed - 30 };
  }
  const goalX = TEAMS[p.team].dir > 0 ? PITCH.left : PITCH.right;
  const screeners = world.players
    .filter((q) => q.team === p.team && q.role !== 'GK' && q !== presser)
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
  if (screeners[0] === p) {
    return {
      x: carrier.x + (goalX - carrier.x) * 0.34,
      y: carrier.y + (PITCH.cy - carrier.y) * 0.34,
      speed: TUNING.aiSpeed + 26,
    };
  }
  const home = shiftedHome(world, p);
  return { ...home, speed: TUNING.aiSpeed };
}

function movePlayer(world, p, target, dt, sprinting) {
  if (!target) return;
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  let speed = target.speed;
  if (p.stumble > 0) speed *= 0.35;
  if (sprinting && !p.exhausted && p.stamina > 0.02) {
    p.stamina = clamp(p.stamina - TUNING.staminaDrain * dt, 0, 1);
    if (p.stamina <= 0.02) p.exhausted = true;
  } else {
    p.stamina = clamp(p.stamina + TUNING.staminaRegen * dt, 0, 1);
    if (p.stamina > 0.3) p.exhausted = false;
  }
  const wantX = d > 6 ? (dx / d) * Math.min(speed, d * 6) : 0;
  const wantY = d > 6 ? (dy / d) * Math.min(speed, d * 6) : 0;
  const blend = clamp(dt * 7, 0, 1);
  p.vx += (wantX - p.vx) * blend;
  p.vy += (wantY - p.vy) * blend;
  p.x = clamp(p.x + p.vx * dt, PITCH.left - 26, PITCH.right + 26);
  p.y = clamp(p.y + p.vy * dt, PITCH.top - 10, PITCH.bottom + 10);
  const moving = Math.hypot(p.vx, p.vy);
  if (moving > 26) p.face = Math.atan2(p.vy, p.vx);
}

function separatePlayers(world) {
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 27) {
        const push = ((27 - d) / d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + Math.cos(owner.face) * 17;
    ball.y = owner.y + Math.sin(owner.face) * 17;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.z = 0;
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.045;
  const keep = Math.pow(TUNING.ballFriction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 780 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.42 : 0;
    }
  }

  // Goalposts: four small circles that can turn a goal into a groan.
  for (const postX of [PITCH.left, PITCH.right]) {
    for (const postY of [PITCH.cy - PITCH.goalHalf, PITCH.cy + PITCH.goalHalf]) {
      const d = dist(ball.x, ball.y, postX, postY);
      if (d < 13 && d > 0.01 && ball.z < 30) {
        const nx = (ball.x - postX) / d;
        const ny = (ball.y - postY) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.72 * dot * nx;
          ball.vy -= 1.72 * dot * ny;
          if (Math.hypot(ball.vx, ball.vy) > 240) {
            world.events.push('post');
            world.excitement = Math.max(world.excitement, 0.65);
          }
        }
        ball.x = postX + nx * 13;
        ball.y = postY + ny * 13;
      }
    }
  }

  // Goals first: crossing a line inside the mouth ends the attack.
  if (ball.x > PITCH.right + 8 && goalMouthY(ball.y)) return onGoal(world, 0);
  if (ball.x < PITCH.left - 8 && goalMouthY(ball.y)) return onGoal(world, 1);

  // Touchlines: throw-in to the side that did not touch it last.
  if (ball.y < PITCH.top - 4 || ball.y > PITCH.bottom + 4) {
    const team = 1 - ball.lastTouch;
    const taker = nearestPlayer(world, team, ball.x, ball.y, true);
    const y = ball.y < PITCH.cy ? PITCH.top + 16 : PITCH.bottom - 16;
    setBanner(world, 'THROW-IN', TEAMS[team].name, 1.1);
    giveBall(world, taker, clamp(ball.x, PITCH.left + 30, PITCH.right - 30), y);
    world.events.push('whistle');
    return;
  }

  // Behind a goal outside the mouth: corner or goal kick.
  if (ball.x < PITCH.left - 6 || ball.x > PITCH.right + 6) {
    const defendingTeam = ball.x < PITCH.left ? 0 : 1;
    const attackingTeam = 1 - defendingTeam;
    if (ball.lastTouch === attackingTeam) {
      const keeper = world.players.find((p) => p.team === defendingTeam && p.role === 'GK');
      setBanner(world, 'GOAL KICK', TEAMS[defendingTeam].name, 1.1);
      giveBall(world, keeper, keeper.homeX, PITCH.cy);
    } else {
      const taker = nearestPlayer(world, attackingTeam, ball.x, ball.y, true);
      const cornerX = ball.x < PITCH.cx ? PITCH.left + 18 : PITCH.right - 18;
      const cornerY = ball.y < PITCH.cy ? PITCH.top + 18 : PITCH.bottom - 18;
      setBanner(world, 'CORNER', TEAMS[attackingTeam].name, 1.1);
      giveBall(world, taker, cornerX, cornerY);
      world.excitement = Math.max(world.excitement, 0.5);
    }
    world.events.push('whistle');
    return;
  }

  // Capture, block or save.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of world.players) {
    const range = p.role === 'GK' ? TUNING.keeperRange : TUNING.captureRange;
    if (ball.z > 34) continue;
    if (dist(p.x, p.y, ball.x, ball.y) > range) continue;
    if (p.role === 'GK' && speed > 350) {
      // A strong hand: parry it away from goal and let the crowd roar.
      const dir = TEAMS[p.team].dir;
      ball.vx = dir * (260 + world.rng() * 160);
      ball.vy = (ball.y < PITCH.cy ? -1 : 1) * (140 + world.rng() * 160);
      ball.vz = 120;
      ball.receiver = null;
      ball.lastTouch = p.team;
      world.events.push('save');
      world.excitement = Math.max(world.excitement, 0.8);
      return;
    }
    if (speed > 500 && ball.receiver !== p) {
      ball.vx *= -0.32;
      ball.vy = ball.vy * -0.32 + (world.rng() - 0.5) * 120;
      ball.receiver = null;
      ball.lastTouch = p.team;
      world.events.push('tackle');
      return;
    }
    const wasHumanPass = ball.humanPass;
    giveBall(world, p);
    if (wasHumanPass && p.team === 0 && p.role !== 'GK') {
      world.controlled = world.players.indexOf(p);
    }
    return;
  }
}

export function stepWorld(world, input, dt) {
  world.time += dt;
  if (world.banner.timer > 0 && world.banner.timer < 900) world.banner.timer -= dt;
  world.excitement = clamp(world.excitement - dt * 0.16, 0, 1);
  for (const piece of world.confetti) {
    piece.x += piece.vx * dt + Math.sin(world.time * 3 + piece.rot) * 22 * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.vr * dt;
    piece.life -= dt;
  }
  world.confetti = world.confetti.filter((piece) => piece.life > 0 && piece.y < 760);

  if (world.phase === 'kickoff') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.phase = 'play';
      world.events.push('whistle');
    }
    return;
  }
  if (world.phase === 'goal') {
    world.phaseTimer -= dt;
    const ball = world.ball;
    ball.x += ball.vx * dt * 0.25;
    ball.y += ball.vy * dt * 0.25;
    ball.vx *= 0.9;
    ball.vy *= 0.9;
    if (world.phaseTimer <= 0) {
      if (world.clock >= MATCH_SECONDS) fullTime(world);
      else setupKickoff(world, 1 - world.lastScorer);
    }
    return;
  }
  if (world.phase !== 'play') return;

  world.clock += dt;
  handleActions(world, input);
  const me = controlledPlayer(world);
  for (const p of world.players) {
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.stumble = Math.max(0, p.stumble - dt);
    if (p === me) {
      const hasBall = world.ball.owner === p;
      const base = hasBall ? TUNING.carrierSpeed : TUNING.playerSpeed;
      const speed = input.sprint && !p.exhausted ? TUNING.sprintSpeed : base;
      movePlayer(world, p, {
        x: p.x + input.moveX * 120,
        y: p.y + input.moveY * 120,
        speed: input.moveX || input.moveY ? speed : 0,
      }, dt, input.sprint && Boolean(input.moveX || input.moveY));
      if ((input.moveX || input.moveY) && !hasBall) {
        // keep facing the run
      } else if (!input.moveX && !input.moveY) {
        p.face = Math.atan2(world.ball.y - p.y, world.ball.x - p.x);
      }
    } else {
      const target = aiTarget(world, p, dt);
      // Ember runs a half-step slower than Aurora's AI: one human plus five
      // teammates should be a fair fight against six, not a siege.
      if (target) target.speed *= p.team === 1 ? 0.87 : 1.04;
      const sprinting = target && target.speed > TUNING.aiSpeed + 20;
      movePlayer(world, p, target, dt, sprinting);
    }
  }
  separatePlayers(world);
  updateBall(world, dt);
  if (world.phase === 'play' && world.clock >= MATCH_SECONDS) fullTime(world);
}

// Deterministic scenes for the entry screenshots: real renders of this code.
export function stageScene(world, name) {
  world.confetti = [];
  world.events = [];
  if (name === 'title') {
    world.phase = 'title';
    world.score = [0, 0];
    world.clock = 0;
    resetFormation(world);
    world.ball.owner = null;
    world.ball.x = PITCH.cx;
    world.ball.y = PITCH.cy;
    world.banner = { title: '', sub: '', timer: 0 };
    return;
  }
  if (name === 'play') {
    world.phase = 'play';
    world.score = [2, 1];
    world.clock = 77;
    world.excitement = 0.35;
    const spots = [
      [150, 380], [420, 250], [430, 510], [650, 300], [745, 445], [905, 360],
      [1130, 380], [880, 235], [865, 525], [700, 205], [690, 565], [520, 380],
    ];
    world.players.forEach((p, i) => {
      p.x = spots[i][0];
      p.y = spots[i][1];
      p.vx = 0;
      p.vy = 0;
      p.face = p.team === 0 ? -0.25 : Math.PI + 0.3;
      p.stamina = i === 4 ? 0.68 : 0.9;
    });
    world.controlled = 4;
    const me = controlledPlayer(world);
    me.face = -0.18;
    world.ball.owner = me;
    world.ball.x = me.x + 17;
    world.ball.y = me.y - 3;
    world.ball.z = 0;
    world.banner = { title: '', sub: '', timer: 0 };
    return;
  }
  if (name === 'goal') {
    stageScene(world, 'play');
    world.phase = 'goal';
    world.score = [3, 1];
    world.clock = 104;
    world.excitement = 1;
    world.ball.owner = null;
    world.ball.x = PITCH.right + 24;
    world.ball.y = PITCH.cy - 26;
    world.ball.z = 12;
    const scorer = world.players[5];
    scorer.x = 1010;
    scorer.y = 300;
    scorer.face = -0.7;
    spawnConfetti(world, 0);
    for (const piece of world.confetti) piece.y += 240;
    setBanner(world, 'GOAL!', 'AURORA FC  3 - 1  EMBER UTD', 999);
    return;
  }
  if (name === 'end') {
    stageScene(world, 'play');
    world.score = [3, 1];
    world.clock = MATCH_SECONDS;
    world.ball.owner = null;
    world.ball.x = PITCH.cx + 60;
    world.ball.y = PITCH.cy + 40;
    fullTime(world);
    world.events = [];
    for (const piece of world.confetti) piece.y += 200;
  }
}
