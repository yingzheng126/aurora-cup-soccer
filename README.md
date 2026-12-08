# aurora-cup-soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/yingzheng126/aurora-cup-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/yingzheng126/aurora-cup-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Aurora Cup Soccer: a complete six-a-side soccer game in the browser. Aurora FC
versus Ember Utd over two minutes — pass, press, tackle and shoot your way to
more goals before the clock runs out. Built for the make.fun
[best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Play

- WASD / arrow keys — move the highlighted player
- SHIFT — sprint, draining the stamina bar
- SPACE / J — pass to the best-placed teammate, or tackle when defending
- L — through ball into space
- Hold K — charge a shot; aim it with the mouse, release to strike
- Q — switch player, P — pause, R — restart, M — mute

Teammates hold a formation that shifts with the ball, the nearest opponent
presses the carrier, the second screens the goal, and both keepers cut the
angle and parry strong shots. Throw-ins, corners and goal kicks keep the
match flowing, and the crowd reacts to saves, posts and goals. All art and
sound are drawn and synthesized in code; the game loads nothing from the
network.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Hand-in check (writes `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards
