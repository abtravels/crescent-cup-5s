// Crescent Cup 5s — entry point: game loop, input wiring, shot states.
// Reads the keyboard and mouse, drives the controlled player, hands the
// rest to the AI, steps the world, and draws every frame. The ?shot=
// states build frozen, deterministic scenes for honest screenshots.

import { PITCH, BOUNDS, FORMATION } from './config.js';
import { RNG } from './random.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { createWorld, resetKickoff, updateWorld, passBall, shootBall } from './world.js';
import { updateAI } from './ai.js';
import { render } from './render.js';

const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = PITCH.W;
canvas.height = PITCH.H;
const ctx = canvas.getContext('2d');

input.init(canvas);

let world = createWorld(seed);
let charge = 0;
let prevShoot = false;

// Fresh key presses, collected by our own listener (input.js only
// tracks what is held down).
const pressed = new Set();
window.addEventListener('keydown', (e) => {
  if (!e.repeat) pressed.add(e.code);
});

function controlledPlayer() {
  return world.players.find((p) => p.team === 'home' && p.idx === world.controlled);
}

function placePlayer(team, idx, x, y) {
  const p = world.players.find((q) => q.team === team && q.idx === idx);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.moveX = 0;
  p.moveY = 0;
  p.hasBall = false;
  return p;
}

function giveBall(team, idx) {
  for (const p of world.players) p.hasBall = false;
  const p = world.players.find((q) => q.team === team && q.idx === idx);
  p.hasBall = true;
  world.ball.owner = p;
  world.ball.x = p.x + p.fx * 24;
  world.ball.y = p.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.lastTouch = p;
  return p;
}

// Build one frozen scene for screenshots. Positions come from a seeded
// RNG so the same ?shot= and seed always render the same frame.
function buildShot(kind) {
  const rng = new RNG(seed * 31 + kind.length);
  const jitter = (amt) => (rng.next() - 0.5) * amt;
  if (kind === 'kickoff') {
    resetKickoff(world, 'home');
    world.time = 0;
    return;
  }
  if (kind === 'play') {
    world.state = 'play';
    world.stateT = 0;
    world.time = 34 * 60 + 12;
    world.half = 1;
    world.score = { home: 1, away: 0 };
    placePlayer('home', 0, 90, 360);
    placePlayer('home', 1, 700 + jitter(20), 250);
    placePlayer('home', 2, 720 + jitter(20), 480);
    placePlayer('home', 3, 870 + jitter(20), 420);
    placePlayer('home', 4, 1050 + jitter(10), 330);
    placePlayer('away', 0, 1185, 365);
    placePlayer('away', 1, 1000 + jitter(10), 300);
    placePlayer('away', 2, 1010 + jitter(10), 400);
    placePlayer('away', 3, 830 + jitter(20), 290);
    placePlayer('away', 4, 680 + jitter(20), 360);
    giveBall('home', 4);
    world.controlled = 4;
    return;
  }
  if (kind === 'goal') {
    world.state = 'goal';
    world.stateT = 0.6;
    world.time = 41 * 60;
    world.half = 1;
    world.score = { home: 2, away: 0 };
    world.scorers = ["8' FW 9", "41' FW 9"];
    placePlayer('home', 0, 200, 360);
    placePlayer('home', 1, 1000 + jitter(20), 300);
    placePlayer('home', 2, 1010 + jitter(20), 430);
    placePlayer('home', 3, 1110 + jitter(10), 400);
    placePlayer('home', 4, 1150 + jitter(10), 330);
    placePlayer('away', 0, 1200, 430);
    placePlayer('away', 1, 1050 + jitter(20), 250);
    placePlayer('away', 2, 1060 + jitter(20), 470);
    placePlayer('away', 3, 900 + jitter(20), 360);
    placePlayer('away', 4, 800 + jitter(20), 300);
    world.ball.owner = null;
    world.ball.x = BOUNDS.right + 4;
    world.ball.y = BOUNDS.midY;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.z = 0;
    world.ball.vz = 0;
    world.message = 'GOAL!';
    return;
  }
  if (kind === 'fulltime') {
    resetKickoff(world, 'home');
    world.state = 'fulltime';
    world.stateT = 0;
    world.time = 90 * 60;
    world.half = 2;
    world.score = { home: 2, away: 1 };
    world.scorers = ["8' FW 9", "41' FW 9", "77' FW 9 (SAN)"];
    world.potm = 'FW 9 — Crescent';
    return;
  }
  // Unknown shot name: fall back to the kickoff scene.
  resetKickoff(world, 'home');
  world.time = 0;
}

const shotMode = !!shot;
if (shotMode) buildShot(shot);

function handleEdges() {
  if (pressed.has('Enter') && world.state === 'title') {
    audio.ensure();
    resetKickoff(world, 'home');
  }
  if (pressed.has('KeyP')) {
    if (world.state === 'paused') {
      world.state = world.prevState || 'play';
      world.stateT = 0;
    } else if (world.state === 'play' || world.state === 'kickoff' || world.state === 'goal' || world.state === 'halftime') {
      world.prevState = world.state;
      world.state = 'paused';
    }
  }
  if (pressed.has('KeyR') && !shotMode) {
    world = createWorld(seed);
    charge = 0;
    world.charge = 0;
    prevShoot = false;
  }
  if (pressed.has('KeyM')) audio.toggleMute();
  if (pressed.has('KeyQ') && world.state === 'play') {
    // Cycle control through the home outfield players, never the keeper.
    const order = [1, 2, 3, 4];
    const at = order.indexOf(world.controlled);
    world.controlled = order[(at + 1) % order.length];
    world.manualControl = true;
  }
  if (pressed.has('KeyX') && world.state === 'play') {
    const cp = controlledPlayer();
    if (cp && world.ball.owner === cp) passBall(world);
  }
}

function handleHeld(dt) {
  const cp = controlledPlayer();
  if (!cp) return;
  const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
  const right = input.isDown('KeyD') || input.isDown('ArrowRight');
  const up = input.isDown('KeyW') || input.isDown('ArrowUp');
  const down = input.isDown('KeyS') || input.isDown('ArrowDown');
  cp.moveX = (right ? 1 : 0) - (left ? 1 : 0);
  cp.moveY = (down ? 1 : 0) - (up ? 1 : 0);
  cp.sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');

  // Shot charging: hold Z or Space to charge, release to shoot.
  const shootHeld = input.isDown('KeyZ') || input.isDown('Space');
  if (shootHeld && world.ball.owner === cp) {
    charge = Math.min(1, charge + dt / 0.7);
    world.charge = charge;
  }
  if (!shootHeld && prevShoot) {
    if (world.ball.owner === cp && charge > 0.05) {
      let dx = cp.moveX;
      let dy = cp.moveY;
      if (Math.hypot(dx, dy) < 0.01) { dx = cp.fx; dy = cp.fy; }
      shootBall(world, charge, dx, dy);
    }
    charge = 0;
    world.charge = 0;
  }
  prevShoot = shootHeld;

  // Click to pass.
  if (input.takeClick()) {
    audio.ensure();
    if (world.ball.owner === cp) passBall(world);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  if (!shotMode) {
    handleEdges();
    if (world.state === 'play') {
      handleHeld(dt);
      updateAI(world, dt);
      updateWorld(world, input, dt);
    } else if (world.state === 'kickoff' || world.state === 'goal' || world.state === 'halftime') {
      updateWorld(world, input, dt);
    }
    if (world.state !== 'play') {
      charge = 0;
      world.charge = 0;
    }
    pressed.clear();
  }
  render(ctx, world);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
