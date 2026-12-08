import { PITCH, GOAL, BALL, TEAMS, PLAYER } from './config.js';

const PX0 = 40, PY0 = 40, PX1 = PITCH.W - 40, PY1 = PITCH.H - 40;
const PW = PX1 - PX0, PH = PY1 - PY0;
const CX = PITCH.W / 2, CY = PITCH.H / 2;
const GY0 = CY - GOAL.mouth / 2, GY1 = CY + GOAL.mouth / 2;
const BOX_DEPTH = 170, BOX_HALF = 140, CORNER = 20;
const STRIPE = 72;

const C_STAND = '#0b1120';
const C_CROWD = '#374151';
const C_GRASS = '#14532d';
const C_GRASS2 = '#166534';
const C_LINE = '#ffffff';
const C_GOAL = '#ffffff';
const C_NET = '#d1d5db';
const C_TEAL = '#14b8a6';

const hash = (x, y) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

const text = (ctx, s, x, y, size, color, align = 'center') => {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
};

const seg = (ctx, x0, y0, x1, y1) => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

export function render(ctx, world) {
  const W = PITCH.W, H = PITCH.H;
  const st = world.state || 'title';
  const goaling = st === 'goal';

  ctx.fillStyle = C_STAND;
  ctx.fillRect(0, 0, W, H);

  // crowd dots in the stands (jump when a goal is being celebrated)
  ctx.fillStyle = C_CROWD;
  const step = 8;
  const dots = (x0, y0, x1, y1) => {
    for (let x = x0; x < x1; x += step) {
      for (let y = y0; y < y1; y += step) {
        if (hash(x, y) > 0.52) {
          let dy = 0;
          if (goaling) dy = (hash(x + 991, y + 123) - 0.5) * 8;
          ctx.fillRect(x, y + dy, 2.5, 2.5);
        }
      }
    }
  };
  dots(0, 0, W, PY0);
  dots(0, PY1, W, H);
  dots(0, PY0, PX0, PY1);
  dots(PX1, PY0, W, PY1);

  // striped pitch
  ctx.fillStyle = C_GRASS;
  ctx.fillRect(PX0, PY0, PW, PH);
  ctx.fillStyle = C_GRASS2;
  for (let x = PX0; x < PX1; x += STRIPE * 2) ctx.fillRect(x, PY0, STRIPE, PH);

  // white markings
  ctx.strokeStyle = C_LINE;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeRect(PX0, PY0, PW, PH);
  seg(ctx, CX, PY0, CX, PY1);
  ctx.beginPath(); ctx.arc(CX, CY, 72, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeRect(PX0, CY - BOX_HALF, BOX_DEPTH, BOX_HALF * 2);
  ctx.strokeRect(PX1 - BOX_DEPTH, CY - BOX_HALF, BOX_DEPTH, BOX_HALF * 2);
  ctx.fillRect(PX0 + 110 - 3, CY - 3, 6, 6);
  ctx.fillRect(PX1 - 110 - 3, CY - 3, 6, 6);
  ctx.beginPath(); ctx.arc(PX0, PY0, CORNER, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(PX1, PY0, CORNER, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(PX0, PY1, CORNER, 3 * Math.PI / 2, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(PX1, PY1, CORNER, Math.PI, 3 * Math.PI / 2); ctx.stroke();

  // goals with net cross-hatch
  ctx.strokeStyle = C_NET;
  ctx.lineWidth = 1.2;
  [[PX0 - GOAL.depth, PX0], [PX1, PX1 + GOAL.depth]].forEach(([nx, gx]) => {
    const slant = GOAL.depth * 0.5;
    for (let yy = GY0; yy <= GY1; yy += 10) {
      seg(ctx, nx, yy, gx, Math.min(GY1, yy + slant));
      seg(ctx, gx, yy, nx, Math.min(GY1, yy + slant));
    }
  });
  ctx.strokeStyle = C_GOAL;
  ctx.lineWidth = 7;
  [[PX0 - GOAL.depth, PX0], [PX1, PX1 + GOAL.depth]].forEach(([nx, gx]) => {
    seg(ctx, nx, GY0 - 8, nx, GY1 + 8); // back frame
    seg(ctx, gx, GY0 - 8, gx, GY1 + 8); // post
    seg(ctx, nx - 6, GY0, gx + 6, GY0); // crossbar
  });

  // players
  world.players.forEach((p, i) => {
    const t = TEAMS[p.team];
    const controlled = i === world.controlled;
    let dx = p.moveX, dy = p.moveY;
    if (dx === 0 && dy === 0) { dx = p.vx || 0; dy = p.vy || 0; }
    if (dx === 0 && dy === 0) dx = t.attack;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L; dy /= L;
    const r = PLAYER.radius;

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r + 5, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    if (controlled) {
      ctx.strokeStyle = C_TEAL; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.fillStyle = t.color;
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.num, p.x, p.y);

    ctx.strokeStyle = t.dark;
    ctx.beginPath();
    ctx.moveTo(p.x + dx * r, p.y + dy * r);
    ctx.lineTo(p.x + dx * (r + 7), p.y + dy * (r + 7));
    ctx.stroke();

    const bw = 30, bh = 5;
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(p.x - bw / 2, p.y + r + 10, bw, bh);
    ctx.fillStyle = p.stamina > 30 ? '#22c55e' : '#f59e0b';
    ctx.fillRect(p.x - bw / 2, p.y + r + 10, bw * Math.max(0, p.stamina) / PLAYER.staminaMax, bh);

    if (p.role === 'GK') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y - r - 7, 3, 0, Math.PI * 2); ctx.fill();
    }
  });

  // ball
  const b = world.ball;
  const scale = 1 + b.z / 300;
  const br = Math.max(1, BALL.radius * scale);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y, br * 1.1, br * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b.x, b.y, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = (Math.PI * 2 * k) / 5 - Math.PI / 2;
    const x = b.x + Math.cos(a) * br * 0.45;
    const y = b.y + Math.sin(a) * br * 0.45;
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();

  // scoreboard top centre
  const min = Math.floor(world.time / 60);
  const sec = Math.floor(world.time % 60);
  text(ctx, `${TEAMS.home.code} ${world.score.home} - ${world.score.away} ${TEAMS.away.code}`, CX, 30, 34, '#ffffff');
  text(ctx, `${min}:${String(sec).padStart(2, '0')}`, CX, 58, 22, '#e5e7eb');
  text(ctx, world.state === 'fulltime' ? 'FULL TIME' : `HALF ${world.half}`, CX, 82, 16, '#9ca3af');

  // charge bar above shooter when charging
  const ch = world.charge;
  if (ch && ch.value > 0) {
    const p = ch.player;
    const v = Math.max(0, Math.min(1, ch.value));
    const bw2 = 64, by = p.y - PLAYER.radius - 16;
    ctx.fillStyle = '#1f2937'; ctx.fillRect(p.x - bw2 / 2, by - 4, bw2, 8);
    ctx.fillStyle = TEAMS[p.team].color; ctx.fillRect(p.x - bw2 / 2, by - 4, bw2 * v, 8);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(p.x - bw2 / 2, by - 4, bw2, 8);
  }

  // state overlays and banners
  if (st !== 'play' && st !== 'kickoff') {
    ctx.fillStyle = st === 'title' ? 'rgba(2,6,23,0.5)' : 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
  }
  if (st === 'title') {
    text(ctx, 'CRESCENT CUP 5s', CX, CY - 44, 46, '#ffffff');
    text(ctx, 'WASD/Arrows move  •  X pass  •  Z/Space shoot & charge  •  Shift sprint  •  P pause  •  M mute', CX, CY + 4, 15, '#e5e7eb');
    if (Date.now() % 1000 < 600) text(ctx, 'Press Enter', CX, CY + 42, 26, C_TEAL);
  } else if (st === 'goal') {
    text(ctx, 'GOAL!', CX, CY - 36, 54, '#fbbf24');
    const last = world.scorers[world.scorers.length - 1];
    if (last) text(ctx, last, CX, CY + 8, 18, '#e5e7eb');
  } else if (st === 'halftime') {
    text(ctx, 'HALF TIME', CX, CY - 20, 46, '#ffffff');
    text(ctx, `${TEAMS.home.code} ${world.score.home} - ${world.score.away} ${TEAMS.away.code}`, CX, CY + 22, 24, '#e5e7eb');
  } else if (st === 'fulltime') {
    text(ctx, 'FULL TIME', CX, CY - 72, 46, '#ffffff');
    text(ctx, `${TEAMS.home.code} ${world.score.home} - ${world.score.away} ${TEAMS.away.code}`, CX, CY - 24, 30, '#ffffff');
    text(ctx, 'SCORERS', CX, CY + 10, 16, '#9ca3af');
    const start = CY + 32;
    const scorers = world.scorers || [];
    scorers.forEach((sc, i) => text(ctx, sc, CX, start + i * 22, 18, '#e5e7eb'));
    const potm = world.potm || 'FW 9 — Crescent';
    text(ctx, `PLAYER OF THE MATCH: ${potm}`, CX, start + scorers.length * 22 + 30, 19, '#fbbf24');
    text(ctx, 'Press R to play again', CX, start + scorers.length * 22 + 64, 22, C_TEAL);
  } else if (st === 'paused') {
    text(ctx, 'PAUSED — P to resume', CX, CY, 32, '#ffffff');
  }
}
