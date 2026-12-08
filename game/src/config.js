// Crescent Cup 5s — tuning constants and team definitions.
// Every number the game balances on lives here, so physics, AI and
// rendering all agree on pitch size, speeds and timings.

export const PITCH = { W: 1280, H: 720 };
export const INSET = 40; // stands ring around the pitch on all sides
export const GOAL = { depth: 16, mouth: 170 }; // mouth height, centred on y=360
export const HALF_LEN = 90; // real seconds per half
export const CELEBRATION = 2.5; // seconds the GOAL! banner stays up
export const KICKOFF_WAIT = 1.0; // seconds of kickoff pose before play resumes
export const HALFTIME_WAIT = 3.0; // seconds the HALF TIME banner stays up

export const TEAMS = {
  home: { code: 'CRE', name: 'Crescent', color: '#14b8a6', dark: '#0f766e', attack: 1 },
  away: { code: 'SAN', name: 'Sandstorm', color: '#f59e0b', dark: '#b45309', attack: -1 },
};

export const PLAYER = {
  radius: 13,
  maxSpeed: 235,
  accel: 950,
  sprintMult: 1.35,
  staminaMax: 100,
  staminaDrain: 30,
  staminaRegen: 16,
};

export const BALL = { radius: 9, maxShot: 740, friction: 0.9 };

// Formation spots as fractions of the play area, home attacking right.
// Away mirrors x. Numbers: GK 1, DF 4 and 5, MF 8, FW 9.
export const FORMATION = [
  { role: 'GK', num: 1, fx: 0.06, fy: 0.50 },
  { role: 'DF', num: 4, fx: 0.26, fy: 0.28 },
  { role: 'DF', num: 5, fx: 0.26, fy: 0.72 },
  { role: 'MF', num: 8, fx: 0.48, fy: 0.50 },
  { role: 'FW', num: 9, fx: 0.70, fy: 0.50 },
];

// Play-area bounds, derived from the canvas size and the inset.
export const BOUNDS = {
  left: INSET,
  right: PITCH.W - INSET,
  top: INSET,
  bottom: PITCH.H - INSET,
  midY: PITCH.H / 2,
  goalTop: PITCH.H / 2 - GOAL.mouth / 2,
  goalBottom: PITCH.H / 2 + GOAL.mouth / 2,
};
