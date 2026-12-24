# Emberfall Vale — a dusk courier's open world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sunqincang/open-world-entry/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sunqincang/open-world-entry/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

Emberfall Vale is a complete open-world delivery game that runs from static
files in a desktop browser. You are the vale's last courier: seven parcels
wait between five landmark villages — Windmill Hill, Stonebridge Town,
Lighthouse Point, Pinewood Camp and the Ember Shrine — across a river
valley with two stone bridges, a southern lake and a ring of mountains.
Walk each commission over, or take the little jeep and drive the roads.
The light fades from golden hour to starlight as you work.

## Play

No build step and no network requests. Open `game/index.html` directly in
a desktop browser, or serve the folder with any static server:

```sh
cd game
python3 -m http.server 8080
# then visit http://localhost:8080
```

## Controls

- **W A S D** — move (on foot or driving)
- **Shift** — run
- **Space** — jump / handbrake
- **E** — collect and deliver parcels, get in and out of the jeep
- **M** — full map with landmarks and the current route
- **Mouse drag** — look around · **wheel** — zoom

## What's in the vale

- A continuous low-poly valley: terraced villages, a bending river, a
  lake, instanced pine and autumn forests, rocks and wildflowers.
- Five distinct landmarks, each with its own keeper: a turning windmill,
  a market town with stalls and a well, a striped lighthouse with a
  rotating beam, a campfire camp, and a pagoda shrine with a torii gate
  and a ribbon tree.
- Seven chained commissions (collect → deliver → reward) that route you
  around the whole map, with a quest card, compass, minimap, full map,
  route dots and a light pillar marking the destination.
- A drivable jeep with steering, off-road drag, bridge handling,
  headlights after dusk and a speedometer.
- A full dusk cycle — golden hour, sunset, starlight — with lit windows,
  lamps, a campfire and procedural WebAudio ambience (no audio files).

## Layout

- `game/` — the playable static site (`index.html`, `css/`, `js/`,
  vendored `three.min.js`)
- `main.ts` — Node 22 entry program that assembles the submission dossier
- `vendor/makefun-game.ts` — the competition kit library, copied unchanged
- `screenshots/` — real renders of the game (`?shot=1` … `?shot=4` stages
  the same scenes in the browser)

## License

MIT — see `LICENSE`. Three.js is vendored under its own MIT license.
