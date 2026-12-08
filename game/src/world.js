// Crescent Cup 5s — the world: players, ball, physics and match flow.
// Owns the whole simulation state. Rendering lives in render.js and
// decisions live in ai.js; this file only moves things and enforces
// the rules of the game.

import { PITCH, BOUNDS, GOAL, HALF_LEN, CELEBRATION, KICKOFF_WAIT, HALFTIME_WAIT, TEAMS, PLAYER, BALL, FORMATION } from './config.js';
import { RNG } from './random.js';
import { audio } from './audio.js';

const PICKUP_DIST = PLAYER.radius + BALL.radius + 6;
const TACKLE_DIST = 26;
const RELEASE_FREE_TIME = 0.15; // seconds a released ball can't be picked up
const GK_PUNT_DELAY = 0.7; // seconds a keeper holds the ball before clearing
const PASS_SPEED = 400;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(teamKey, slot) {
  const spot = FORMATION[slot];
  const team = TEAMS[teamKey];
  return {
    team: teamKey,
    idx: slot,
    num: spot.num,
    role: spot.role,
    x: 0, y: 0, vx: 0, vy: 0,
    moveX: 0, moveY: 0,
    sprint: false,
    stamina: PLAYER.staminaMax,
    hasBall: false,
    tackleCd: 0,
    fx: team.attack, fy: 0, // facing direction; defaults toward the goal attacked
    aiCd: 0,
    holdT: 0,
  };
}

// Place both teams on their formation spots for a kickoff.
function placeFormation(world) {
  const w = BOUNDS.right - BOUNDS.left;
  const h = BOUNDS.bottom - BOUNDS.top;
  for (const p of world.players) {
    const spot = FORMATION[p.idx];
    const fx = p.team === 'home' ? spot.fx : 1 - spot.fx;
    p.x = BOUNDS.left + fx * w;
    p.y = BOUNDS.top + spot.fy * h;
    p.vx = 0;
    p.vy = 0;
    p.moveX = 0;
    p.moveY = 0;
    p.sprint = false;
    p.stamina = PLAYER.staminaMax;
    p.hasBall = false;
    p.tackleCd = 0;
    p.fx = TEAMS[p.team].attack;
    p.fy = 0;
    p.aiCd = 0;
    p.holdT = 0;
  }
}

export function createWorld(seed) {
  const world = {
    seed,
    rng: new RNG(seed),
    time: 0,
    half: 1,
    state: 'title',
    stateT: 0,
    prevState: null,
    score: { home: 0, away: 0 },
    scorers: [],
    players: [],
    ball: { x: PITCH.W / 2, y: PITCH.H / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, freeT: 0 },
    controlled: 3, // home MF 8; resetKickoff picks the nearest outfield player
    kickoffTeam: 'home',
    nextKickoff: 'home',
    stats: { passes: 0, shots: 0 },
    message: '',
    charge: 0,
    gkHoldT: 0,
    lastOwnerKey: 'none',
    manualControl: false,
    potm: '',
    lastResult: '',
    crowdDots: null,
  };
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('home', i));
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('away', i));
  placeFormation(world);
  return world;
}

// Nearest home outfield player to the ball — never the goalkeeper.
function nearestHomeOutfield(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function resetKickoff(world, team) {
  placeFormation(world);
  const fw = world.players.find((p) => p.team === team && p.role === 'FW');
  world.ball.x = PITCH.W / 2;
  world.ball.y = PITCH.H / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = fw;
  world.ball.freeT = 0;
  fw.hasBall = true;
  world.kickoffTeam = team;
  world.gkHoldT = 0;
  world.state = 'kickoff';
  world.stateT = 0;
  world.message = '';
  const first = nearestHomeOutfield(world);
  world.controlled = first ? first.idx : 3;
  world.manualControl = false;
  world.lastOwnerKey = team + ':4';
}

// Match minute label for a scorer, e.g. "41' FW 9" or "77' FW 9 (SAN)".
function scorerLabel(world, player) {
  const minute = (world.half - 1) * 45 + Math.floor(world.time * 0.5) + 1;
  const tag = player.team === 'home' ? '' : ' (SAN)';
  return minute + "' " + player.role + ' ' + player.num + tag;
}

function scoreGoal(world, scoringTeam) {
  const scorer = world.lastTouch;
  world.score[scoringTeam]++;
  if (scorer) world.scorers.push(scorerLabel(world, scorer));
  world.message = 'GOAL!';
  world.state = 'goal';
  world.stateT = 0;
  // The team that conceded kicks off again.
  world.nextKickoff = scoringTeam === 'home' ? 'away' : 'home';
  world.ball.owner = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  audio.cheer();
}

// Pick the player of the match from the scorer list (most goals wins).
function computePotm(world) {
  const tally = {};
  for (const s of world.scorers) {
    const label = s.replace(/^\d+' /, '');
    tally[label] = (tally[label] || 0) + 1;
  }
  let bestLabel = '';
  let bestCount = 0;
  for (const label of Object.keys(tally)) {
    if (tally[label] > bestCount) { bestCount = tally[label]; bestLabel = label; }
  }
  if (!bestLabel) return 'No scorer — honours shared';
  const teamName = bestLabel.includes('(SAN)') ? 'Sandstorm' : 'Crescent';
  return bestLabel.replace(' (SAN)', '') + ' — ' + teamName;
}

function integratePlayers(world, dt) {
  for (const p of world.players) {
    const len = Math.hypot(p.moveX, p.moveY);
    let tx = 0;
    let ty = 0;
    if (len > 0.01) {
      tx = (p.moveX / len) * PLAYER.maxSpeed;
      ty = (p.moveY / len) * PLAYER.maxSpeed;
      if (p.sprint && p.stamina > 0) {
        tx *= PLAYER.sprintMult;
        ty *= PLAYER.sprintMult;
        p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
      } else {
        p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
      }
      p.fx = p.moveX / len;
      p.fy = p.moveY / len;
    } else {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    }
    // Blend velocity toward the target. The blend factor is clamped to
    // at most 1 per frame, so the velocity can never overshoot the
    // target and run away — that was the corner-pinning bug.
    const f = Math.min(1, PLAYER.accel * dt);
    p.vx += (tx - p.vx) * f;
    p.vy += (ty - p.vy) * f;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keep players on the pitch.
    p.x = clamp(p.x, BOUNDS.left + PLAYER.radius, BOUNDS.right - PLAYER.radius);
    p.y = clamp(p.y, BOUNDS.top + PLAYER.radius, BOUNDS.bottom - PLAYER.radius);
    // The goalkeeper never leaves the penalty box.
    if (p.role === 'GK') {
      const attack = TEAMS[p.team].attack;
      const lineX = attack === 1 ? BOUNDS.left : BOUNDS.right;
      const nearX = lineX + 130 * attack;
      p.x = attack === 1
        ? clamp(p.x, BOUNDS.left + PLAYER.radius, nearX)
        : clamp(p.x, nearX, BOUNDS.right - PLAYER.radius);
      p.y = clamp(p.y, BOUNDS.midY - 150, BOUNDS.midY + 150);
    }
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.aiCd > 0) p.aiCd -= dt;
  }
  // Soft separation so players never stack on top of each other.
  for (let i = 0; i < world.players.length; i++) {
    for (let j = i + 1; j < world.players.length; j++) {
      const a = world.players[i];
      const b = world.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = PLAYER.radius * 2;
      if (d > 0.01 && d < minD) {
        const push = (minD - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    // The ball rides just ahead of its owner.
    ball.x = ball.owner.x + ball.owner.fx * (PLAYER.radius + BALL.radius + 2);
    ball.y = ball.owner.y + ball.owner.fy * (PLAYER.radius + BALL.radius + 2);
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    return;
  }
  if (ball.freeT > 0) ball.freeT -= dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 480 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  // Top and bottom walls always bounce.
  if (ball.y - BALL.radius < BOUNDS.top) {
    ball.y = BOUNDS.top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.6;
  }
  if (ball.y + BALL.radius > BOUNDS.bottom) {
    ball.y = BOUNDS.bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }
  const inMouth = ball.y > BOUNDS.goalTop && ball.y < BOUNDS.goalBottom;
  // Goal detection: the ball's leading edge crosses the line inside the
  // posts. (Checking the centre would never fire: the wall bounce
  // triggers as soon as the edge touches the line, so the centre can
  // never reach it — that was a dead goal check.)
  if (inMouth && ball.x - BALL.radius <= BOUNDS.left) {
    ball.x = BOUNDS.left - 4;
    scoreGoal(world, 'away');
    return;
  }
  if (inMouth && ball.x + BALL.radius >= BOUNDS.right) {
    ball.x = BOUNDS.right + 4;
    scoreGoal(world, 'home');
    return;
  }
  // Outside the mouth the goal lines bounce the ball back.
  if (ball.x - BALL.radius < BOUNDS.left) {
    ball.x = BOUNDS.left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.6;
  }
  if (ball.x + BALL.radius > BOUNDS.right) {
    ball.x = BOUNDS.right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  // A loose ball can be picked up by the nearest player in reach.
  if (!ball.owner && ball.freeT <= 0) {
    let best = null;
    let bestD = Infinity;
    for (const p of world.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < PICKUP_DIST && d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      ball.owner = best;
      best.hasBall = true;
      ball.vx = 0;
      ball.vy = 0;
      world.lastTouch = best;
      if (best.role === 'GK') world.gkHoldT = 0;
    }
  }
}

function updateTackles(world) {
  const ball = world.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of world.players) {
    if (p.team === carrier.team || p.tackleCd > 0) continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) > TACKLE_DIST) continue;
    p.tackleCd = 1.2;
    if (world.rng.next() < 0.55) {
      carrier.hasBall = false;
      ball.owner = null;
      ball.freeT = RELEASE_FREE_TIME;
      ball.vx = world.rng.range(-90, 90);
      ball.vy = world.rng.range(-90, 90);
      ball.z = 0;
      ball.vz = 0;
    }
    break; // one tackle attempt per frame
  }
}

function updateControl(world) {
  const ball = world.ball;
  const key = ball.owner ? ball.owner.team + ':' + ball.owner.idx : 'loose';
  if (key === world.lastOwnerKey) return;
  world.lastOwnerKey = key;
  world.manualControl = false;
  if (ball.owner && ball.owner.team === 'home' && ball.owner.role !== 'GK') {
    world.controlled = ball.owner.idx;
  } else {
    const near = nearestHomeOutfield(world);
    if (near) world.controlled = near.idx;
  }
}

function updateGkPunt(world, dt) {
  const ball = world.ball;
  if (!ball.owner || ball.owner.role !== 'GK') {
    world.gkHoldT = 0;
    return;
  }
  world.gkHoldT += dt;
  if (world.gkHoldT <= GK_PUNT_DELAY) return;
  world.gkHoldT = 0;
  // Clear upfield, drifting back toward the middle of the pitch.
  const attack = TEAMS[ball.owner.team].attack;
  const dirY = clamp((BOUNDS.midY - ball.owner.y) / 300, -0.5, 0.5);
  const len = Math.hypot(attack, dirY);
  shootBall(world, 0.55, attack / len, dirY / len);
}

function endHalf(world) {
  if (world.half === 1) {
    world.state = 'halftime';
    world.stateT = 0;
    audio.whistle(2);
  } else {
    world.state = 'fulltime';
    world.stateT = 0;
    world.potm = computePotm(world);
    world.lastResult = 'Last match: CRE ' + world.score.home + ' - ' + world.score.away + ' SAN';
    audio.whistle(3);
  }
}

export function updateWorld(world, input, dt) {
  void input; // movement is applied by main.js through moveX/moveY
  world.stateT += dt;
  if (world.state === 'kickoff') {
    if (world.stateT >= KICKOFF_WAIT) {
      world.state = 'play';
      world.stateT = 0;
    }
    return;
  }
  if (world.state === 'goal') {
    if (world.stateT >= CELEBRATION) resetKickoff(world, world.nextKickoff);
    return;
  }
  if (world.state === 'halftime') {
    if (world.stateT >= HALFTIME_WAIT) {
      world.half = 2;
      world.time = 0;
      resetKickoff(world, 'away');
    }
    return;
  }
  if (world.state !== 'play') return;

  world.time += dt;
  integratePlayers(world, dt);
  updateBall(world, dt);
  if (world.state !== 'play') return; // a goal was scored mid-frame
  updateTackles(world);
  updateControl(world);
  updateGkPunt(world, dt);
  if (world.time >= HALF_LEN) endHalf(world);
}

// Choose the best teammate to pass to: most forward and most open.
function bestPassTarget(world, owner) {
  const attack = TEAMS[owner.team].attack;
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    if (p.team !== owner.team || p === owner) continue;
    const forward = p.x * attack;
    let nearestOpp = Infinity;
    for (const q of world.players) {
      if (q.team === owner.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    const score = forward + Math.min(nearestOpp, 200);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

export function passBall(world) {
  const ball = world.ball;
  if (!ball.owner) return;
  const owner = ball.owner;
  const target = bestPassTarget(world, owner);
  if (!target) return;
  const attack = TEAMS[owner.team].attack;
  // Lead the target slightly so the pass arrives in stride.
  let tx = target.x + target.vx * 0.3;
  let ty = target.y + target.vy * 0.3;
  // A backward pass from near your own goal mouth is asking for trouble:
  // send it diagonally forward instead.
  const ownLine = attack === 1 ? BOUNDS.left : BOUNDS.right;
  const nearOwnGoal = Math.abs(owner.x - ownLine) < 220;
  const goingBackward = (tx - owner.x) * attack < 0;
  if (nearOwnGoal && goingBackward) {
    tx = owner.x + 260 * attack;
    ty = owner.y + (owner.y < BOUNDS.midY ? 220 : -220);
    tx = clamp(tx, BOUNDS.left + 20, BOUNDS.right - 20);
    ty = clamp(ty, BOUNDS.top + 20, BOUNDS.bottom - 20);
  }
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  owner.hasBall = false;
  ball.owner = null;
  ball.vx = (dx / len) * PASS_SPEED;
  ball.vy = (dy / len) * PASS_SPEED;
  ball.z = 0;
  ball.vz = 0;
  ball.freeT = RELEASE_FREE_TIME;
  world.stats.passes++;
  world.lastTouch = owner;
  audio.kick();
}

export function shootBall(world, power01, dirX, dirY) {
  const ball = world.ball;
  if (!ball.owner) return;
  const owner = ball.owner;
  let dx = dirX;
  let dy = dirY;
  if (Math.hypot(dx, dy) < 0.01) {
    dx = owner.fx;
    dy = owner.fy;
  }
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.maxShot, 300 + power01 * 440);
  owner.hasBall = false;
  ball.owner = null;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 140 * power01; // the shot rises, then gravity pulls it down
  ball.z = 0;
  ball.freeT = RELEASE_FREE_TIME;
  world.stats.shots++;
  world.lastTouch = owner;
  audio.kick();
}
