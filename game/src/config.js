export const PITCH = { W: 1280, H: 720 };

export const GOAL = { depth: 16, mouth: 170 };

export const HALF_LEN = 90;
export const CELEBRATION = 2.5;

export const TEAMS = {
  home: { code: 'CRE', name: 'Crescent', color: '#14b8a6', dark: '#0f766e', attack: 1 },
  away: { code: 'SAN', name: 'Sandstorm', color: '#f59e0b', dark: '#b45309', attack: -1 },
};

export const PLAYER = {
  radius: 13,
  maxSpeed: 235,
  accel: 12,
  sprintMult: 1.35,
  staminaMax: 100,
  staminaDrain: 30,
  staminaRegen: 16,
};

export const BALL = { radius: 9, maxShot: 740, friction: 0.9 };

export const FORMATION = [
  { x: 0.06, y: 0.50, num: 1, role: 'GK' },
  { x: 0.26, y: 0.28, num: 4, role: 'DF' },
  { x: 0.26, y: 0.72, num: 5, role: 'DF' },
  { x: 0.48, y: 0.50, num: 8, role: 'MF' },
  { x: 0.70, y: 0.50, num: 9, role: 'FW' },
];
