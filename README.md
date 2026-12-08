[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/abtravels/crescent-cup-5s/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/abtravels/crescent-cup-5s/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Crescent Cup 5s

An original 5v5 arcade soccer game in vanilla JavaScript + canvas, built for the
[make.fun bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
Two teams of five battle on a striped night pitch under floodlights: pass, shoot,
tackle and sprint through two short halves, with a scoreboard, a match clock and a
full-time result. No libraries, no network requests — every pixel is drawn in code.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server, e.g. `node serve.ts` then http://localhost:8080).

- **Move:** WASD or arrow keys — you control the highlighted player (teal ring);
  the nearest teammate to the ball is always yours.
- **Pass:** **X** or left click — pass to the best-placed teammate.
- **Shoot:** **Z** or **Space** (hold to charge, release to shoot) — aim with your
  movement direction. **Shift** sprints (drains stamina).
- **Pause:** **P**. **R** restarts from the title screen. **M** mutes.
- The match is two halves of 90 seconds. Goals pause play for a celebration,
  then kickoff resumes. At full time the result screen shows the score and the
  player of the match.

## Screenshot states

For honest, reproducible screenshots the game reads `?shot=` from the URL:

- `?shot=kickoff` — teams lined up for kickoff, scoreboard 0–0, clock 00:00
- `?shot=play` — live play mid-attack near the goal
- `?shot=goal` — goal celebration, crowd roaring, scoreboard updated
- `?shot=fulltime` — full-time result screen

## Build

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the kit's `vendor/makefun-game.ts`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
