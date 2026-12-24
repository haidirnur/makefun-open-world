# makefun-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/haidirnur/makefun-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/haidirnur/makefun-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**LENTERA — Archipelago of the Dusk Lanterns.** An open-world keeper's journey across a hand-placed archipelago of eight named islands. You are the lantern keeper: the Great Lantern on Mount Aurum has gone out and dusk will not end. Walk the villages, forests and the old bridge on foot, sail your striped-sail boat between islands past the buoys, follow the golden route on the minimap and the full parchment map, talk to the islanders, gather sixteen fallen star shards, and light the five shrines — Windmill Hill, the Tide Temple, Crystal Hollow, Sunspill Market, and finally the Great Lantern itself — to bring back the dawn.

The world is fully explorable in any order: a live minimap and compass, a quest panel with distance and direction to the current shrine, a beacon of light over the active objective, click-to-set waypoints on the world or the map, a day that slides into firefly dusk, drifting cloud shadows, sheep, market stalls, a lighthouse with a sweeping beam, and a synthesized soundscape (waves, pentatonic pad, chimes) with no audio files. Everything is original code-drawn art; the game runs offline from static files with no network requests.

Controls: WASD / arrows to walk or sail, SHIFT to run or full sail, E to light shrines / board / step ashore / talk, B to call your boat to the nearest shore, M for the parchment map, mouse click for a waypoint, wheel to zoom, H for help, P to pause.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

To hand the entry in (copies `game/` and `screenshots/` to the output directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game's own code, posed through its built-in deterministic scenes (`?shot=cover`, `?shot=foot`, `?shot=boat`, `?shot=map`, listed in `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=16t6wrwd&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
