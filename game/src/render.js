// Crescent Cup 5s — rendering: everything the player sees.
// One function draws the whole frame from the world state: stands and
// crowd, striped night pitch, markings, goals, players, ball, scoreboard
// and the state banners. It never changes the world.

import { PITCH, BOUNDS, GOAL, TEAMS, PLAYER, BALL } from './config.js';
import { mulberry32 } from './random.js';

function fmtClock(time) {
  const m = Math.floor(time / 60);
  const s = Math.floor(time % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function halfLabel(world) {
  if (world.state === 'fulltime') return 'FULL TIME';
  if (world.state === 'halftime') return 'HALF TIME';
  return world.half === 1 ? '1st Half' : '2nd Half';
}

function crowdDots(world) {
  if (world.crowdDots) return world.crowdDots;
  const rnd = mulberry32(1234);
  const dots = [];
  for (let i = 0; i < 160; i++) {
    // Dots live in the stands ring, never on the pitch.
    const side = Math.floor(rnd() * 4);
    let x;
    let y;
    if (side === 0) { x = rnd() * PITCH.W; y = rnd() * 32; }
    else if (side === 1) { x = rnd() * PITCH.W; y = PITCH.H - 8 - rnd() * 24; }
    else if (side === 2) { x = rnd() * 32; y = rnd() * PITCH.H; }
    else { x = PITCH.W - 8 - rnd() * 24; y = rnd() * PITCH.H; }
    dots.push({ x, y, c: rnd() < 0.5 ? '#f8fafc' : '#fbbf24', p: rnd() * Math.PI * 2 });
  }
  world.crowdDots = dots;
  return dots;
}

function drawStands(ctx, world) {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, PITCH.W, PITCH.H);
  const jumping = world.state === 'goal';
  for (const d of crowdDots(world)) {
    const lift = jumping ? Math.abs(Math.sin(world.stateT * 10 + d.p)) * 7 : 0;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - lift, 3, 3);
  }
  // Floodlight glow in the four corners.
  ctx.fillStyle = 'rgba(255, 255, 220, 0.05)';
  for (const [cx, cy] of [[40, 40], [1240, 40], [40, 680], [1240, 680]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripeW = (BOUNDS.right - BOUNDS.left) / 10;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
    ctx.fillRect(BOUNDS.left + i * stripeW, BOUNDS.top, stripeW + 1, BOUNDS.bottom - BOUNDS.top);
  }
  // Markings.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(BOUNDS.left, BOUNDS.top, BOUNDS.right - BOUNDS.left, BOUNDS.bottom - BOUNDS.top);
  ctx.beginPath();
  ctx.moveTo(PITCH.W / 2, BOUNDS.top);
  ctx.lineTo(PITCH.W / 2, BOUNDS.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.W / 2, BOUNDS.midY, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(PITCH.W / 2, BOUNDS.midY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and spots.
  for (const side of [1, -1]) {
    const boxX = side === 1 ? BOUNDS.left : BOUNDS.right - 130;
    ctx.strokeRect(boxX, BOUNDS.midY - 150, 130, 300);
    ctx.beginPath();
    ctx.arc(side === 1 ? BOUNDS.left + 90 : BOUNDS.right - 90, BOUNDS.midY, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [BOUNDS.left, BOUNDS.top, 0],
    [BOUNDS.right, BOUNDS.top, Math.PI / 2],
    [BOUNDS.right, BOUNDS.bottom, Math.PI],
    [BOUNDS.left, BOUNDS.bottom, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [1, -1]) {
    const x0 = side === 1 ? BOUNDS.left - GOAL.depth : BOUNDS.right;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x0, BOUNDS.goalTop, GOAL.depth, GOAL.mouth);
    // Net cross-hatch.
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.8)';
    ctx.lineWidth = 1;
    for (let y = BOUNDS.goalTop + 10; y < BOUNDS.goalBottom; y += 14) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth, y);
      ctx.stroke();
    }
    for (let x = x0 + 5; x < x0 + GOAL.depth; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, BOUNDS.goalTop);
      ctx.lineTo(x, BOUNDS.goalBottom);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(side === 1 ? BOUNDS.left - 3 : BOUNDS.right - 1, BOUNDS.goalTop - 3, 4, 6);
    ctx.fillRect(side === 1 ? BOUNDS.left - 3 : BOUNDS.right - 1, BOUNDS.goalBottom - 3, 4, 6);
  }
}

function drawPlayers(ctx, world) {
  const controlled = world.players.find((p) => p.team === 'home' && p.idx === world.controlled);
  for (const p of world.players) {
    const team = TEAMS[p.team];
    // Teal ring under the player the human controls.
    if (p === controlled) {
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Direction tick.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.fx * (PLAYER.radius + 3), p.y + p.fy * (PLAYER.radius + 3));
    ctx.stroke();
    // Goalkeeper gloves: two white dots on the facing side.
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x + p.fx * 9, p.y + p.fy * 9 - 4, 2.5, 0, Math.PI * 2);
      ctx.arc(p.x + p.fx * 9, p.y + p.fy * 9 + 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar underneath.
    const bw = 26;
    const frac = p.stamina / 100;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(p.x - bw / 2, p.y + PLAYER.radius + 4, bw, 3);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
    ctx.fillRect(p.x - bw / 2, p.y + PLAYER.radius + 4, bw * frac, 3);
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const scale = 1 + b.z / 300;
  // Shadow stays on the ground while the ball rises.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 6, BALL.radius * scale, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - b.z * 0.4;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Dark pentagon, spinning slowly with the ball's travel.
  const ang = b.x * 0.01 + b.y * 0.01;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = ang + (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = b.x + Math.cos(a) * 4.5 * scale;
    const py = by + Math.sin(a) * 4.5 * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const cx = PITCH.W / 2;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.beginPath();
  ctx.roundRect(cx - 150, 6, 300, 46, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'CRE ' + world.score.home + ' - ' + world.score.away + ' SAN',
    cx, 24,
  );
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(fmtClock(world.time) + '  •  ' + halfLabel(world), cx, 43);
}

function drawChargeBar(ctx, world) {
  if (world.charge <= 0.01) return;
  const p = world.players.find((q) => q.team === 'home' && q.idx === world.controlled);
  if (!p || !p.hasBall) return;
  const w = 44;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 14, w, 6);
  ctx.fillStyle = world.charge > 0.66 ? '#f87171' : '#facc15';
  ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 14, w * world.charge, 6);
}

function banner(ctx, title, sub) {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(0, 0, PITCH.W, PITCH.H);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, PITCH.W / 2, PITCH.H / 2 - 30);
  if (sub) {
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    const lines = sub.split('\n');
    lines.forEach((line, i) => {
      ctx.fillText(line, PITCH.W / 2, PITCH.H / 2 + 30 + i * 30);
    });
  }
}

function drawTitle(ctx, world) {
  banner(
    ctx,
    'CRESCENT CUP 5s',
    '5-a-side arcade soccer — Crescent vs Sandstorm\n' +
    'Move: WASD / arrows    Pass: X or click    Shoot: hold Z / Space\n' +
    'Sprint: Shift (drains stamina)    Pause: P    Restart: R    Mute: M\n' +
    (world.lastResult ? world.lastResult + '\n' : '') +
    'Press Enter to kick off',
  );
}

function drawFulltime(ctx, world) {
  const lines = [
    'CRE ' + world.score.home + ' - ' + world.score.away + ' SAN',
    '',
    ...world.scorers.map((s) => '⚽ ' + s),
    '',
    'Player of the match: ' + world.potm,
    'Press R to play again',
  ];
  banner(ctx, 'FULL TIME', lines.join('\n'));
}

export function render(ctx, world) {
  ctx.clearRect(0, 0, PITCH.W, PITCH.H);
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawScoreboard(ctx, world);
  drawChargeBar(ctx, world);
  if (world.state === 'title') drawTitle(ctx, world);
  if (world.state === 'goal') {
    banner(ctx, 'GOAL!', 'CRE ' + world.score.home + ' - ' + world.score.away + ' SAN');
  }
  if (world.state === 'halftime') {
    banner(ctx, 'HALF TIME', 'CRE ' + world.score.home + ' - ' + world.score.away + ' SAN');
  }
  if (world.state === 'fulltime') drawFulltime(ctx, world);
  if (world.state === 'paused') {
    banner(ctx, 'PAUSED', 'Press P to resume');
  }
}
