// Canvas rendering: stadium, marked pitch, kits, ball, scoreboard and banners.
// Everything is drawn from the world state each frame; there are no image assets.

import { VIEW, PITCH, TEAMS, MATCH_SECONDS, makeRng, clamp } from './config.js';
import { controlledPlayer } from './world.js';

const CROWD_COLORS = ['#d8e6f2', '#f2c79b', '#9fb6cc', '#e8b4b8', '#b8d8c8', '#f7e3a1', '#c9c2e8'];
const crowd = [];
{
  const rng = makeRng(20261208);
  for (let i = 0; i < 900; i++) {
    const band = rng();
    let x;
    let y;
    if (band < 0.42) { x = rng() * VIEW.width; y = 58 + rng() * 46; }
    else if (band < 0.84) { x = rng() * VIEW.width; y = 656 + rng() * 52; }
    else if (band < 0.92) { x = 8 + rng() * 72; y = 116 + rng() * 528; }
    else { x = 1200 + rng() * 72; y = 116 + rng() * 528; }
    crowd.push({ x, y, color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], phase: rng() * 6.28 });
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(total / 60);
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function drawCrowd(ctx, world) {
  const bounce = 1 + world.excitement * 5;
  for (const fan of crowd) {
    const lift = Math.abs(Math.sin(world.time * (2 + world.excitement * 6) + fan.phase)) * bounce;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - lift, 3.1, 0, 6.29);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  ctx.fillStyle = '#123524';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#1a4a30';
  ctx.fillRect(0, 52, VIEW.width, 616);
  const stripes = 12;
  const stripeW = PITCH.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#2e9e57' : '#35ad62';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
  }
  // A soft vignette of light from the floodlights.
  const glow = ctx.createRadialGradient(PITCH.cx, PITCH.cy, 120, PITCH.cx, PITCH.cy, 760);
  glow.addColorStop(0, 'rgba(255,255,230,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = glow;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 80, 0, 6.29);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, 6.29);
  ctx.fill();

  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const lineX = side === 0 ? PITCH.left : PITCH.right;
    // Penalty box and six-yard box.
    ctx.strokeRect(
      dir > 0 ? lineX : lineX - 152, PITCH.cy - 152, 152, 304,
    );
    ctx.strokeRect(
      dir > 0 ? lineX : lineX - 58, PITCH.cy - 86, 58, 172,
    );
    const spotX = lineX + dir * 104;
    ctx.beginPath();
    ctx.arc(spotX, PITCH.cy, 4, 0, 6.29);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, PITCH.cy, 62, dir > 0 ? -0.95 : Math.PI - 0.95, dir > 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
  }
  for (const [cx, cy, start] of [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const lineX = side === 0 ? PITCH.left : PITCH.right;
  const dir = side === 0 ? -1 : 1;
  const x = dir < 0 ? lineX - PITCH.goalDepth : lineX;
  const y = PITCH.cy - PITCH.goalHalf;
  const h = PITCH.goalHalf * 2;
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.fillRect(x, y, PITCH.goalDepth, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (PITCH.goalDepth / 4) * i, y);
    ctx.lineTo(x + (PITCH.goalDepth / 4) * i, y + h);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + (h / 8) * i);
    ctx.lineTo(x + PITCH.goalDepth, y + (h / 8) * i);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, PITCH.goalDepth, h);
  ctx.fillStyle = '#ffffff';
  for (const postY of [y, y + h]) {
    ctx.beginPath();
    ctx.arc(lineX, postY, 5, 0, 6.29);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, p) {
  const team = TEAMS[p.team];
  const keeperKit = p.team === 0 ? '#ffd94d' : '#8b5cf6';
  const kit = p.role === 'GK' ? keeperKit : team.kit;
  const kitDark = p.role === 'GK' ? '#b8860b' : team.kitDark;
  const bob = Math.hypot(p.vx, p.vy) > 30 ? Math.sin(world.time * 13 + p.number * 2) * 1.6 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 13, 15, 6, 0, 0, 6.29);
  ctx.fill();

  if (world.players[world.controlled] === p && world.phase !== 'title') {
    const pulse = 21 + Math.sin(world.time * 6) * 2.5;
    ctx.strokeStyle = '#ffe94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, pulse, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = '#ffe94d';
    ctx.beginPath();
    ctx.moveTo(p.x - 7, p.y - 34 + bob);
    ctx.lineTo(p.x + 7, p.y - 34 + bob);
    ctx.lineTo(p.x, p.y - 24 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Boots peeking out in the facing direction.
  const fx = Math.cos(p.face);
  const fy = Math.sin(p.face);
  ctx.fillStyle = '#191922';
  for (const sideSign of [-1, 1]) {
    const bx = p.x + fx * 13 - fy * sideSign * 7;
    const by = p.y + bob + fy * 13 + fx * sideSign * 7;
    ctx.beginPath();
    ctx.ellipse(bx, by, 5.5, 3.6, p.face, 0, 6.29);
    ctx.fill();
  }

  // Shirt with a chest band, then shorts toward the facing side.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 17, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = kitDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 17, 0, 6.29);
  ctx.clip();
  ctx.fillStyle = team.trim;
  ctx.fillRect(p.x - 17, p.y + bob - 5, 34, 6);
  ctx.fillStyle = team.shorts;
  ctx.fillRect(p.x + fx * 7 - 10, p.y + bob + fy * 7 + 5, 20, 10);
  ctx.restore();

  // Head and shirt number.
  ctx.fillStyle = team.skin[p.skin % team.skin.length];
  ctx.beginPath();
  ctx.arc(p.x + fx * 3, p.y + bob + fy * 3 - 3, 6.2, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = p.team === 0 ? '#063b37' : '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + bob + 10);
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && speed > 360) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y - ball.z * 0.55);
    ctx.lineTo(ball.x - ball.vx * 0.07, ball.y - ball.z * 0.55 - ball.vy * 0.07);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + ball.z * 0.18, ball.y + 6, 9 - clamp(ball.z * 0.03, 0, 4), 4, 0, 0, 6.29);
  ctx.fill();
  const r = 9 + ball.z * 0.028;
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#2a2a33';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#2a2a33';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.24, 0, 6.29);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, by, r * 0.3, 0, 6.29);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const w = 470;
  const x = (VIEW.width - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(8,18,28,0.88)';
  rr(ctx, x, y, w, 48, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS[0].name, x + 168, y + 23);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[1].name, x + w - 168, y + 23);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]} - ${world.score[1]}`, VIEW.width / 2, y + 20);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(formatClock(world.clock), VIEW.width / 2, y + 39);
  // Match progress hairline under the board.
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x + 14, y + 53, w - 28, 3);
  ctx.fillStyle = '#ffd94d';
  ctx.fillRect(x + 14, y + 53, (w - 28) * clamp(world.clock / MATCH_SECONDS, 0, 1), 3);
}

function drawBanner(ctx, world) {
  const banner = world.banner;
  if (!banner.title || banner.timer <= 0 || world.phase === 'title' || world.phase === 'fulltime') return;
  const big = banner.title === 'GOAL!';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${big ? 92 : 40}px system-ui, sans-serif`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(4,24,18,0.85)';
  const y = big ? 300 : 168;
  ctx.strokeText(banner.title, VIEW.width / 2, y);
  ctx.fillStyle = big ? '#ffe94d' : '#ffffff';
  ctx.fillText(banner.title, VIEW.width / 2, y);
  if (banner.sub) {
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, VIEW.width / 2, y + (big ? 66 : 42));
    ctx.fillStyle = '#ffffff';
    ctx.fillText(banner.sub, VIEW.width / 2, y + (big ? 66 : 42));
  }
}

function drawConfetti(ctx, world) {
  for (const piece of world.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
}

function drawHud(ctx, world, input) {
  const me = controlledPlayer(world);
  if (world.phase === 'play' || world.phase === 'kickoff' || world.phase === 'goal') {
    // Stamina of the controlled player, bottom left.
    ctx.fillStyle = 'rgba(8,18,28,0.8)';
    rr(ctx, 22, VIEW.height - 44, 190, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA', 34, VIEW.height - 29);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(104, VIEW.height - 35, 96, 10);
    ctx.fillStyle = me.exhausted ? '#ff5a4d' : '#37e08b';
    ctx.fillRect(104, VIEW.height - 35, 96 * clamp(me.stamina, 0, 1), 10);
    ctx.fillStyle = 'rgba(8,18,28,0.82)';
    rr(ctx, VIEW.width / 2 - 360, VIEW.height - 30, 720, 24, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'WASD move · SHIFT sprint · SPACE/J pass · L through ball · hold K shoot · Q switch · P pause',
      VIEW.width / 2, VIEW.height - 17,
    );
  }
  // Shot charge above the carrier, and a dotted aim line to the mouse.
  if (world.ball.owner === me && world.phase === 'play') {
    if (input.aimActive) {
      ctx.strokeStyle = 'rgba(255,233,77,0.65)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(world.ball.x, world.ball.y);
      ctx.lineTo(input.aimX, input.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(input.aimX, input.aimY, 9, 0, 6.29);
      ctx.stroke();
    }
    if (world.charging) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      rr(ctx, me.x - 34, me.y - 52, 68, 10, 5);
      ctx.fill();
      ctx.fillStyle = world.charge > 0.8 ? '#ff5a4d' : '#ffe94d';
      ctx.fillRect(me.x - 31, me.y - 49, 62 * world.charge, 4);
    }
  }
}

function drawTitle(ctx, world) {
  const w = 620;
  const h = 380;
  const x = (VIEW.width - w) / 2;
  const y = 150;
  ctx.fillStyle = 'rgba(6,22,30,0.9)';
  rr(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = TEAMS[0].kit;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('AURORA CUP', VIEW.width / 2, y + 66);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('S O C C E R', VIEW.width / 2, y + 118);
  ctx.fillStyle = '#d8e6f2';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Aurora FC vs Ember Utd · two minutes · most goals wins', VIEW.width / 2, y + 160);
  ctx.font = '17px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — move        SHIFT — sprint (watch stamina)',
    'SPACE / J — pass or tackle    L — through ball',
    'Hold K — charge a shot, aim with the mouse',
    'Q — switch player        P — pause        M — mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 206 + i * 30));
  const pulse = 0.72 + Math.sin(world.time * 4) * 0.28;
  ctx.fillStyle = `rgba(255,233,77,${pulse})`;
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO KICK OFF', VIEW.width / 2, y + h - 36);
}

function drawFullTime(ctx, world) {
  const w = 560;
  const h = 250;
  const x = (VIEW.width - w) / 2;
  const y = 225;
  ctx.fillStyle = 'rgba(6,22,30,0.92)';
  rr(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, y + 58);
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText(`${TEAMS[0].short} ${world.score[0]} - ${world.score[1]} ${TEAMS[1].short}`, VIEW.width / 2, y + 122);
  ctx.fillStyle = '#d8e6f2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(world.banner.sub, VIEW.width / 2, y + 168);
  ctx.fillStyle = '#ffe94d';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press ENTER for a rematch', VIEW.width / 2, y + 210);
}

export function drawWorld(ctx, world, input, ui) {
  drawPitch(ctx);
  drawCrowd(ctx, world);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, world, p);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  drawHud(ctx, world, input);
  drawBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(4,14,20,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 20);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Press P to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 30);
  }
  if (ui.muted) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', VIEW.width - 24, 30);
  }
}
