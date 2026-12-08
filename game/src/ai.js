import { PITCH, GOAL, TEAMS } from './config.js';

const PX0 = 40, PX1 = PITCH.W - 40;
const PY0 = 40, PY1 = PITCH.H - 40;
const GY0 = PITCH.H / 2 - GOAL.mouth / 2;
const GY1 = PITCH.H / 2 + GOAL.mouth / 2;
const CY = PITCH.H / 2;
const BOX_DEPTH = 170, BOX_HALF = 140;

const FORMATION = [
  { x: 0.06, y: 0.50 }, { x: 0.26, y: 0.28 }, { x: 0.26, y: 0.72 },
  { x: 0.48, y: 0.50 }, { x: 0.70, y: 0.50 },
];

const formX = (team, fx) => TEAMS[team].attack === 1 ? fx : 1 - fx;
const formPos = (team, idx) => {
  const f = FORMATION[idx];
  return { x: PX0 + formX(team, f.x) * (PITCH.W - 80), y: PY0 + f.y * (PITCH.H - 80) };
};
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const toward = (p, tx, ty, mul = 1) => {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
  p.moveX = (dx / d) * mul; p.moveY = (dy / d) * mul;
  return d;
};

export function updateAI(world, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  const pressing = new Set();
  if (carrier) {
    const defs = world.players.filter((p, i) => i !== world.controlled && p.team !== carrier.team);
    defs.sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
    for (let s = 0; s < Math.min(2, defs.length); s++) pressing.add(defs[s]);
  }

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (i === world.controlled) continue;
    p.moveX = 0; p.moveY = 0; p.sprint = false; p.wantShoot = false;

    const team = p.team;
    const att = TEAMS[team].attack;
    const oppGoalX = att === 1 ? PX1 : PX0;
    const ownGoalX = att === 1 ? PX0 : PX1;

    if (p.role === 'GK') {
      if (p.hasBall) {
        // punt upfield instead of dribbling
        p.wantShoot = true; p.shotPower = 0.9;
        p.shotDir = { x: oppGoalX - p.x, y: (p.y > CY ? CY - 140 : CY + 140) - p.y };
        toward(p, oppGoalX, CY);
        continue;
      }
      const speed = Math.hypot(ball.vx, ball.vy);
      const dive = !ball.owner && speed > 100 && ((att === 1 ? -ball.vx : ball.vx) > 90)
        && dist(p.x, p.y, ball.x, ball.y) < 330;
      if (dive) { toward(p, ball.x, ball.y); p.sprint = true; continue; }
      toward(p, ownGoalX + 26 * att, clamp(ball.y, GY0, GY1), 0.6);
      continue;
    }

    if (p.hasBall) {
      const dGoal = dist(p.x, p.y, oppGoalX, CY);
      if (dGoal < 200) {
        // shoot at the far corner
        p.wantShoot = true; p.shotPower = Math.max(0.6, Math.min(1, dGoal / 300));
        const aimY = CY + (p.y > CY ? -55 : 55);
        p.shotDir = { x: oppGoalX - p.x, y: aimY - p.y };
      }
      toward(p, oppGoalX, CY);
      continue;
    }

    if (carrier && carrier.team === team) {
      if (p.role === 'FW' || p.role === 'MF') {
        toward(p, clamp(ball.x + 160 * att, PX0, PX1), CY + (p.idx % 2 ? -80 : 80));
      } else {
        const fp = formPos(team, p.idx); toward(p, fp.x, fp.y, 0.5);
      }
    } else if (!carrier) {
      const d = toward(p, ball.x, ball.y); p.sprint = d > 240; // chase loose ball
    } else if (pressing.has(p)) {
      toward(p, carrier.x, carrier.y); // nearest two press
    } else {
      let mark = null, md = 1e9;
      for (const o of world.players) {
        if (o.team === team || o.role === 'GK') continue;
        const d2 = dist(p.x, p.y, o.x, o.y);
        if (d2 < md) { md = d2; mark = o; }
      }
      const fp = formPos(team, p.idx);
      toward(p, mark ? mark.x + (ownGoalX - mark.x) * 0.5 : fp.x,
             mark ? mark.y + (CY - mark.y) * 0.4 : fp.y, 0.7); // mark goalside
    }
  }
}
