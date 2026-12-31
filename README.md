# devcore_flight

![In-game preview](preview.jpg)
![Silver smoke](silver.jpg)

Double jump, turn into a trail of smoke and fly. Made for ArcaneMP / HogwartsMP. Tested on ArcaneMP 1.20.3.

- Take off with a double jump, land with another one
- Your character turns into a comet of smoke that everyone near can see
- Five smokes: black, red, orange, purple and silver
- Boost, climb and dive, always in the direction of the camera
- Slides along walls instead of flying through them
- Admins can always fly and decide who else may, in a window with all online players
- Permission and smoke are remembered after a restart

| Control | What it does |
| --- | --- |
| `Space` twice | Takes off, and lands again |
| `W` `S` `A` `D` | Flies in the direction you look |
| `Shift` | Boost |
| `Space` / `Ctrl` | Up / down, `Ctrl` near the ground lands |
| `/smoke <black, red, orange, purple, silver>` | Chooses your smoke |
| `/flight` | Admin: opens the list of who may fly |

Staff roles are given in the server console: `devcore staff <player> professor` or `admin`.

## Install

1. Open your server's `resources` folder and run `git clone https://github.com/veyzzdevv/devcore_flight`. If you download the ZIP instead, rename the folder to `devcore_flight`.
2. Adjust `config/config.json` if you want.
3. Restart the server.

No external database and no Foundations needed. Data is kept in `data/devcore.db`, see [docs/CORE.md](docs/CORE.md).

## Configuration

| Setting | Meaning |
| --- | --- |
| `speed`, `boost` | Flying speed in centimetres per second |
| `doubleTapMs` | Longest time between the two jumps |
| `defaultSmoke` | Smoke for players who have not chosen one |
| `smoke` | The smokes by name. Each is a list of game effects with a scale, so you can add your own |

## For developers

Add `devcore_flight` to `resourceDependencies` in your own script's `package.json`, then call its functions on the server:

```js
const flight = (name, ...args) => Exports.get("devcore_flight", name)(...args);

flight("canFly", player);
flight("isFlying", player);
flight("setAllowed", player, true);
flight("land", player);
```

## Test

`node test/test.mjs` runs the server side against a simulated server. It needs Node.js 24 or newer.

## Credit

veyzzdev (DevCore). MIT license.

Unofficial fan project, not affiliated with ArcaneMP or Warner Bros.
