import { PITCH, GOAL, HALF_LEN, CELEBRATION, TEAMS, PLAYER, BALL, FORMATION } from './config.js';
import { RNG } from './random.js';
import { audio } from './audio.js';

const PX0 = 40, PY0 = 40, PX1 = PITCH.W - 40, PY1 = PITCH.H - 40;
const GY0 = PITCH.H / 2 - GOAL.mouth / 2, GY1 = PITCH.H / 2 + GOAL.mouth / 2;
const GRAVITY = 750, STICK = PLAYER.radius + BALL.radius + 4, SEP = PLAYER.radius * 2 + 2;
const TACKLE_DIST = 26, TACKLE_WIN = 0.55, TACKLE_CD = 1.2;

const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const formX = (team, fx) => TEAMS[team].attack === 1 ? fx : 1 - fx;

function makePlayer(team, idx, f) {
  return {
    team, idx, num: f.num, role: f.role,
    x: PX0 + formX(team, f.x) * (PITCH.W - 80),
    y: PY0 + f.y * (PITCH.H - 80),
    vx: 0, vy: 0, moveX: 0, moveY: 0, sprint: false,
    stamina: PLAYER.staminaMax, hasBall: false, tackleCd: 0,
  };
}

function setFormation(world) {
  world.players.forEach((p, i) => {
    const home = i < 5, j = home ? i : i - 5, team = home ? 'home' : 'away';
    p.team = team; p.idx = j;
    p.x = PX0 + formX(team, FORMATION[j].x) * (PITCH.W - 80);
    p.y = PY0 + FORMATION[j].y * (PITCH.H - 80);
    p.vx = 0; p.vy = 0; p.moveX = 0; p.moveY = 0; p.hasBall = false;
  });
}

function scoreGoal(world, ball, team) {
  const scorer = ball.owner, m = Math.floor(world.time / 60), tag = team === 'away' ? ' (SAN)' : '';
  if (scorer) world.scorers.push(`${m}' ${scorer.role} ${scorer.num}${tag}`);
  if (team === 'home') { world.score.home++; world.kickoffTeam = 'away'; }
  else { world.score.away++; world.kickoffTeam = 'home'; }
  ball.owner = null;
  if (scorer) scorer.hasBall = false;
  world.state = 'goal'; world.stateT = 0;
  audio.cheer();
}

export function createWorld(seed) {
  const rng = new RNG(seed), players = [];
  for (let i = 0; i < 5; i++) players.push(makePlayer('home', i, FORMATION[i]));
  for (let i = 0; i < 5; i++) players.push(makePlayer('away', i, FORMATION[i]));
  const world = {
    seed, rng, time: 0, half: 1, state: 'title', stateT: 0, prevState: null,
    score: { home: 0, away: 0 }, scorers: [], players,
    ball: { x: PITCH.W / 2, y: PITCH.H / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, freeT: 0 },
    controlled: 0, kickoffTeam: 'home', stats: { passes: 0, shots: 0 }, message: '',
  };
  setFormation(world);
  return world;
}

export function resetKickoff(world, team) {
  setFormation(world);
  const b = world.ball;
  b.x = PITCH.W / 2; b.y = PITCH.H / 2; b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0; b.owner = null; b.freeT = 0;
  world.players.forEach(p => { p.hasBall = false; });
  const fw = world.players.find(p => p.team === team && p.role === 'FW');
  if (fw) { b.owner = fw; fw.hasBall = true; }
  world.state = 'kickoff'; world.stateT = 0; world.kickoffTeam = team;
}

export function updateWorld(world, input, dt) {
  if (world.state === 'goal') {
    world.stateT += dt;
    if (world.stateT >= CELEBRATION) { resetKickoff(world, world.kickoffTeam); world.state = 'play'; }
    return;
  }
  if (world.state === 'halftime') {
    world.stateT += dt;
    if (world.stateT >= CELEBRATION) {
      world.half = 2; world.time = 0;
      world.kickoffTeam = world.kickoffTeam === 'home' ? 'away' : 'home';
      resetKickoff(world, world.kickoffTeam); world.state = 'play';
    }
    return;
  }
  if (world.state === 'play') {
    world.time += dt;
    if (world.time >= HALF_LEN) {
      if (world.half === 1) { world.state = 'halftime'; world.stateT = 0; world.time = HALF_LEN; return; }
      world.state = 'fulltime'; return;
    }
  }

  const ball = world.ball, att = t => TEAMS[t].attack;
  for (const p of world.players) {
    const sprinting = p.sprint && p.stamina > 0, mult = sprinting ? PLAYER.sprintMult : 1;
    if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    if (p.stamina <= 0) p.sprint = false;
    const sp = PLAYER.maxSpeed * mult;
    const k = Math.min(1, PLAYER.accel * dt);
    p.vx += (p.moveX * sp - p.vx) * k;
    p.vy += (p.moveY * sp - p.vy) * k;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = clamp(p.x, PX0 + PLAYER.radius, PX1 - PLAYER.radius);
    p.y = clamp(p.y, PY0 + PLAYER.radius, PY1 - PLAYER.radius);
    p.tackleCd = Math.max(0, p.tackleCd - dt);
  }
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < SEP) { const push = (SEP - d) * 0.5 / d;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push; }
    }
  }
  const owner = ball.owner;
  if (owner) {
    let fx = owner.moveX, fy = owner.moveY;
    if (fx === 0 && fy === 0) { fx = att(owner.team); fy = 0; }
    const L = Math.hypot(fx, fy) || 1; fx /= L; fy /= L;
    ball.x = clamp(owner.x + fx * STICK, PX0 + BALL.radius, PX1 - BALL.radius);
    ball.y = clamp(owner.y + fy * STICK, PY0 + BALL.radius, PY1 - BALL.radius);
    ball.vx = owner.vx; ball.vy = owner.vy; ball.z = 0; ball.vz = 0;
  } else {
    ball.freeT = Math.max(0, (ball.freeT || 0) - dt);
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp; ball.vy *= damp; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.z > 0) {
      ball.z += ball.vz * dt; ball.vz -= GRAVITY * dt;
      if (ball.z < 0) { ball.z = 0; ball.vz = 0; }
    }
    if (ball.x - BALL.radius < PX0) {
      if (ball.y >= GY0 && ball.y <= GY1) scoreGoal(world, ball, 'away');
      else { ball.x = PX0 + BALL.radius; ball.vx *= -0.5; }
    } else if (ball.x + BALL.radius > PX1) {
      if (ball.y >= GY0 && ball.y <= GY1) scoreGoal(world, ball, 'home');
      else { ball.x = PX1 - BALL.radius; ball.vx *= -0.5; }
    }
    if (ball.y - BALL.radius < PY0) { ball.y = PY0 + BALL.radius; ball.vy *= -0.5; }
    else if (ball.y + BALL.radius > PY1) { ball.y = PY1 - BALL.radius; ball.vy *= -0.5; }
    // loose ball pickup: nearest player within reach takes possession
    if (world.state !== 'goal' && ball.freeT <= 0 && ball.z < 40) {
      let best = null, bd = 1e9;
      for (const p of world.players) {
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best && bd <= STICK + 14) {
        ball.owner = best; best.hasBall = true;
        ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
      }
    }
  }
  const carrier = ball.owner;
  if (carrier) {
    for (const d of world.players) {
      if (d.team === carrier.team || d.tackleCd > 0) continue;
      const dx = d.x - carrier.x, dy = d.y - carrier.y;
      if (dx * dx + dy * dy <= TACKLE_DIST * TACKLE_DIST) {
        d.tackleCd = TACKLE_CD;
        if (world.rng.next() < TACKLE_WIN) {
          ball.owner = null; carrier.hasBall = false; ball.freeT = 0.15;
          ball.vx = world.rng.range(-60, 60); ball.vy = world.rng.range(-60, 60);
        }
      }
    }
  }
}

export function passBall(world) {
  const owner = world.ball.owner;
  if (!owner) return;
  const att = TEAMS[owner.team].attack;
  const mates = world.players.filter(p => p.team === owner.team && p !== owner);
  if (!mates.length) { world.ball.owner = null; owner.hasBall = false; return; }
  const open = mates.filter(m => !world.players.some(o => o.team !== owner.team && Math.hypot(o.x - m.x, o.y - m.y) < 150));
  const pool = open.length ? open : mates;
  pool.sort((a, b) => b.x * att - a.x * att);
  const target = pool[0];
  world.ball.owner = null; owner.hasBall = false; world.ball.freeT = 0.15;
  const dist = Math.hypot(target.x - owner.x, target.y - owner.y), lead = dist / 400;
  let tx = target.x + target.vx * lead, ty = target.y + target.vy * lead;
  // a backward pass along the goal-mouth line must go diagonal, never straight at our own net
  if ((tx - owner.x) * att < 0 && owner.y >= GY0 && owner.y <= GY1) {
    ty = PITCH.H / 2 + (owner.y >= PITCH.H / 2 ? 150 : -150);
  }
  let dx = tx - owner.x, dy = ty - owner.y;
  const L = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / L) * 400; world.ball.vy = (dy / L) * 400;
  world.ball.z = 0; world.ball.vz = 0; world.stats.passes++;
}

export function shootBall(world, power01, dirX, dirY) {
  const owner = world.ball.owner;
  if (!owner) return;
  const p = Math.max(0, Math.min(1, power01));
  let dx = dirX, dy = dirY, L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const speed = 300 + p * 440;
  world.ball.owner = null; owner.hasBall = false; world.ball.freeT = 0.15;
  world.ball.x = owner.x; world.ball.y = owner.y;
  world.ball.vx = dx * speed; world.ball.vy = dy * speed;
  world.ball.z = 0; world.ball.vz = 140 * p; world.stats.shots++;
}
