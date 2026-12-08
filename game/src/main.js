import { PITCH, TEAMS } from './config.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { createWorld, resetKickoff, passBall, shootBall, updateWorld } from './world.js';
import { updateAI } from './ai.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
canvas.width = PITCH.W; canvas.height = PITCH.H;
const ctx = canvas.getContext('2d');
input.init(canvas);

const params = new URLSearchParams(location.search);
let shot = params.get('shot');
if (shot === 'start') shot = 'kickoff';
else if (shot === 'end') shot = 'fulltime';
const s = Number.parseInt(params.get('seed') || '7', 10);
const seed = Number.isFinite(s) ? s : 7;
const shotMode = !!shot;

let world = createWorld(seed);
let last = performance.now();
let raf;
let charge = 0;
let charging = false;

const controlled = () => world.players[world.controlled];

function restart() {
  world = createWorld(seed);
  audio.ensure();
}

function startMatch() {
  resetKickoff(world, world.kickoffTeam);
  world.state = 'play';
  world.controlled = world.players.indexOf(world.ball.owner);
  audio.ensure();
  audio.whistle();
}

function applyShot() {
  if (!shot) return;
  if (shot === 'kickoff') {
    resetKickoff(world, 'home');
    world.time = 0; world.score = { home: 0, away: 0 };
    world.state = 'kickoff';
  } else if (shot === 'play') {
    world.state = 'play'; world.time = 34 * 60 + 12;
    world.score = { home: 1, away: 0 };
    const home = world.players.filter(p => p.team === 'home');
    const away = world.players.filter(p => p.team === 'away');
    const fw = home.find(p => p.role === 'FW');
    if (fw) {
      fw.x = 1090; fw.y = 360; fw.moveX = 1; fw.moveY = 0;
      world.ball.owner = fw; fw.hasBall = true;
    }
    const b = world.ball;
    b.x = 1090; b.y = 360; b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0; b.owner = fw || null;
    const awaySpots = [[1150, 300], [1120, 420], [1060, 250], [1030, 470], [1190, 360]];
    away.forEach((p, k) => { const s = awaySpots[k % awaySpots.length]; p.x = s[0]; p.y = s[1]; p.moveX = -1; });
  } else if (shot === 'goal') {
    world.state = 'goal'; world.stateT = 0.6;
    world.score = { home: 2, away: 0 };
    world.time = 41 * 60; world.half = 1;
    world.scorers = ["8' FW 9", "41' FW 9"];
    world.ball.owner = null;
    world.ball.x = PITCH.W - 8; world.ball.y = PITCH.H / 2;
    world.ball.vx = 0; world.ball.vy = 0; world.ball.z = 0; world.ball.vz = 0;
    world.players.filter(p => p.team === 'home').forEach((p, k) => {
      p.x = PITCH.W - 90 - (k * 41 % 70); p.y = PITCH.H / 2 + (k * 53 % 60) - 30;
    });
  } else if (shot === 'fulltime') {
    world.state = 'fulltime';
    world.score = { home: 2, away: 1 };
    world.time = 90 * 60; world.half = 2;
    world.scorers = ["8' FW 9", "41' FW 9", "77' FW 9 (SAN)"];
  }
}

applyShot();

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (shotMode) return;
  audio.ensure();
  if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'Space') e.preventDefault();
  if (code === 'Enter') {
    if (world.state === 'title') startMatch();
  } else if (code === 'KeyP') {
    if (world.state === 'paused') world.state = world.prevState || 'play';
    else if (world.state === 'play' || world.state === 'kickoff') {
      world.prevState = world.state; world.state = 'paused';
    }
  } else if (code === 'KeyR') { restart(); }
  else if (code === 'KeyM') { audio.toggleMute(); }
  else if (code === 'KeyQ' && (world.state === 'play' || world.state === 'kickoff')) {
    // switch control to the home player nearest the ball
    let best = null, bd = 1e9;
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.team !== 'home') continue;
      const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
      if (d < bd) { bd = d; best = i; }
    }
    if (best !== null) world.controlled = best;
  }
  else if (world.state === 'play' || world.state === 'kickoff') {
    if (code === 'KeyX') { passBall(world); audio.kick(); }
    else if ((code === 'KeyZ' || code === 'Space') && !charging && world.ball.owner === controlled()) {
      charging = true; charge = 0;
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (shotMode) return;
  if (e.code === 'KeyZ' || e.code === 'Space') {
    if (charging) {
      const cp = controlled();
      let dx = cp.moveX, dy = cp.moveY;
      if (dx === 0 && dy === 0) { dx = TEAMS.home.attack; dy = 0; }
      shootBall(world, charge, dx, dy);
      audio.kick();
      charging = false; charge = 0;
    }
  }
});
canvas.addEventListener('mousedown', () => {
  if (shotMode) return;
  audio.ensure();
  if (input.takeClick() && (world.state === 'play' || world.state === 'kickoff')) {
    passBall(world); audio.kick();
  }
});

function frame(t) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.033, (t - last) / 1000);
  last = t;
  if (!shotMode && world.state !== 'title' && world.state !== 'paused' && world.state !== 'fulltime') {
    const cp = controlled();
    cp.moveX = 0; cp.moveY = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) cp.moveY -= 1;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) cp.moveY += 1;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) cp.moveX -= 1;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) cp.moveX += 1;
    const m = Math.hypot(cp.moveX, cp.moveY);
    if (m > 1) { cp.moveX /= m; cp.moveY /= m; }
    cp.sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    if (charging) charge = Math.min(1, charge + dt / 0.7);
    updateAI(world, dt);
    // AI carrier shoots when in range (GK punts)
    const carrier = world.ball.owner;
    if (carrier && carrier.wantShoot && world.players.indexOf(carrier) !== world.controlled) {
      shootBall(world, carrier.shotPower || 0.7, carrier.shotDir.x, carrier.shotDir.y);
      audio.kick();
    }
    updateWorld(world, input, dt);
    // auto-switch control to the home ball carrier
    const owner = world.ball.owner;
    if (owner && owner.team === 'home') {
      const oi = world.players.indexOf(owner);
      if (oi !== world.controlled) world.controlled = oi;
    }
  }
  render(ctx, world);
}
raf = requestAnimationFrame(frame);
