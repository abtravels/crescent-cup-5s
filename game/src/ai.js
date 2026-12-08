// Crescent Cup 5s — the AI: how every player except the controlled one
// moves. Teammates run and support, opponents press and mark, keepers
// guard their line. The AI only ever sets moveX/moveY/sprint and calls
// the same pass/shoot actions the human uses — it never touches
// ball.owner directly.

import { BOUNDS, TEAMS, PLAYER } from './config.js';
import { passBall, shootBall } from './world.js';

const SHOOT_RANGE = 220; // distance from the goal mouth where the AI shoots
const PRESS_DIST = 200; // how far a defender will chase the carrier

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Steer a player toward a point. Sprint only when chasing a loose ball
// that is far away; everything else is played at normal pace.
function seek(p, tx, ty, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) {
    p.moveX = 0;
    p.moveY = 0;
    p.sprint = false;
    return;
  }
  p.moveX = dx / len;
  p.moveY = dy / len;
  p.sprint = !!sprint;
}

function stop(p) {
  p.moveX = 0;
  p.moveY = 0;
  p.sprint = false;
}

function ownGoalX(teamKey) {
  return TEAMS[teamKey].attack === 1 ? BOUNDS.left : BOUNDS.right;
}

function targetGoalX(teamKey) {
  return TEAMS[teamKey].attack === 1 ? BOUNDS.right : BOUNDS.left;
}

function goalMouthCentre(teamKey) {
  return { x: targetGoalX(teamKey), y: BOUNDS.midY };
}

// Where a player stands when their team has the ball: forwards push up,
// midfielders support, defenders hold a shape behind the ball.
function supportSpot(world, p) {
  const attack = TEAMS[p.team].attack;
  const ball = world.ball;
  const w = BOUNDS.right - BOUNDS.left;
  if (p.role === 'FW') {
    return { x: clamp(ball.x + 150 * attack, BOUNDS.left + 60, BOUNDS.right - 60), y: ball.y < BOUNDS.midY ? BOUNDS.top + 200 : BOUNDS.bottom - 200 };
  }
  if (p.role === 'MF') {
    return { x: clamp(ball.x + 40 * attack, BOUNDS.left + 60, BOUNDS.right - 60), y: BOUNDS.midY + (p.idx % 2 === 0 ? -90 : 90) };
  }
  // Defenders: hold a line a little behind the ball, spread across.
  const lane = p.idx === 1 ? 0.3 : 0.7;
  return {
    x: clamp(ball.x - 190 * attack, BOUNDS.left + 60, BOUNDS.right - 60),
    y: BOUNDS.top + lane * (BOUNDS.bottom - BOUNDS.top),
  };
}

// Where a player stands when the other team has the ball: between the
// ball and their own goal, goalside.
function markSpot(world, p) {
  const gx = ownGoalX(p.team);
  const ball = world.ball;
  const t = 0.35;
  const lane = p.role === 'DF' ? (p.idx === 1 ? 0.3 : 0.7) : 0.5;
  return {
    x: clamp(gx + (ball.x - gx) * t, BOUNDS.left + 40, BOUNDS.right - 40),
    y: BOUNDS.top + lane * (BOUNDS.bottom - BOUNDS.top) * 0.6 + ball.y * 0.4,
  };
}

function updateKeeper(world, gk, dt) {
  void dt;
  const ball = world.ball;
  const attack = TEAMS[gk.team].attack;
  const lineX = ownGoalX(gk.team) + 26 * attack;
  // Dive only at a LOOSE ball that is fast, close, and travelling toward
  // this goal. Never at a ball a dribbler owns, and never the wrong way.
  if (!ball.owner) {
    const speed = Math.hypot(ball.vx, ball.vy);
    const headingAtGoal = (ball.vx * attack < 0);
    const goalCx = ownGoalX(gk.team);
    const dGoal = dist(ball.x, ball.y, goalCx, BOUNDS.midY);
    if (speed > 250 && headingAtGoal && dGoal < 260) {
      // Dive at normal pace, never a sprint: a keeper who could sprint
      // across the mouth would smother every far-corner shot. At normal
      // speed the dive still saves near-post efforts, but a well-placed
      // shot to the far corner beats it.
      seek(gk, ball.x, ball.y, false);
      return;
    }
  }
  // Otherwise hug the line and shuffle with the ball across the mouth.
  const gy = clamp(ball.y, BOUNDS.goalTop + 20, BOUNDS.goalBottom - 20);
  seek(gk, lineX, gy, false);
}

function updateOutfield(world, p) {
  const ball = world.ball;
  const owner = ball.owner;
  const attack = TEAMS[p.team].attack;
  const goal = goalMouthCentre(p.team);

  // I have the ball: shoot when close, pass when pressed, otherwise run.
  if (owner === p) {
    const dGoal = dist(ball.x, ball.y, goal.x, goal.y);
    if (dGoal < SHOOT_RANGE && p.aiCd <= 0) {
      // Aim at the far corner, 35px inside the post: close enough to
      // score, far enough that the keeper has a real chance. And one
      // shot in five is simply misplaced — fair difficulty, not perfect.
      const cornerY = ball.y < BOUNDS.midY ? BOUNDS.goalBottom - 35 : BOUNDS.goalTop + 35;
      const miss = world.rng.next() < 0.2;
      const aimY = miss
        ? cornerY + (cornerY > BOUNDS.midY ? 55 : -55)
        : cornerY;
      const dx = goal.x - ball.x;
      const dy = aimY - ball.y;
      const len = Math.hypot(dx, dy) || 1;
      shootBall(world, 0.75 + world.rng.next() * 0.25, dx / len, dy / len);
      p.aiCd = 1.5;
      stop(p);
      return;
    }
    // Under pressure? Move the ball on to a teammate.
    let nearestOpp = Infinity;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    p.holdT += 1 / 60;
    if ((nearestOpp < 45 || p.holdT > 3) && p.aiCd <= 0) {
      passBall(world);
      p.aiCd = 1.0;
      p.holdT = 0;
      stop(p);
      return;
    }
    // Dribble upfield, away from the nearest defender.
    let awayX = 0;
    let awayY = 0;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      const d = dist(p.x, p.y, q.x, q.y);
      if (d < 120 && d > 0.01) {
        awayX += (p.x - q.x) / d;
        awayY += (p.y - q.y) / d;
      }
    }
    seek(p, p.x + attack * 120 + awayX * 60, p.y + awayY * 60, false);
    return;
  }

  // My team has the ball: make runs and support.
  if (owner && owner.team === p.team) {
    const spot = supportSpot(world, p);
    seek(p, spot.x, spot.y, false);
    return;
  }

  // The ball is loose: the nearest player on each side chases it.
  if (!owner) {
    let nearest = true;
    for (const q of world.players) {
      if (q.team !== p.team || q.role === 'GK' || q === p) continue;
      if (dist(q.x, q.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) nearest = false;
    }
    if (nearest) {
      seek(p, ball.x, ball.y, dist(p.x, p.y, ball.x, ball.y) > 200);
      return;
    }
    const spot = markSpot(world, p);
    seek(p, spot.x, spot.y, false);
    return;
  }

  // Defending: the two nearest outfielders press the carrier, the rest
  // drop goalside and mark.
  const carrier = owner;
  const myDist = dist(p.x, p.y, carrier.x, carrier.y);
  let pressRank = 0;
  for (const q of world.players) {
    if (q.team !== p.team || q.role === 'GK' || q === p) continue;
    if (dist(q.x, q.y, carrier.x, carrier.y) < myDist) pressRank++;
  }
  if (pressRank < 2 && myDist < PRESS_DIST + 120) {
    // Cut off the carrier's run: aim ahead of where they are going,
    // not at where they are — otherwise a dribbler at full pace can
    // never be caught from behind.
    seek(p, carrier.x + carrier.vx * 0.35, carrier.y + carrier.vy * 0.35, false);
    return;
  }
  const spot = markSpot(world, p);
  seek(p, spot.x, spot.y, false);
}

export function updateAI(world, dt) {
  for (const p of world.players) {
    // The human's player is driven by the keyboard, never by the AI.
    if (p.team === 'home' && p.idx === world.controlled) continue;
    if (p.role === 'GK') updateKeeper(world, p, dt);
    else updateOutfield(world, p);
  }
}
