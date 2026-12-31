// credit: veyzzdev
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function fly(wallAt, aim, frames = 120) {
  const handlers = {};
  let now = 0;
  let tick;
  let position = { x: 0, y: 0, z: 1000 };
  let space;
  const nothing = () => {};
  const context = {
    Date: { now: () => now }, Math,
    setInterval: (work) => { tick = work; return 1; }, clearInterval: nothing,
    DevCore: { mount: () => ({ emit: nothing, show: nothing, hide: nothing }), notices: nothing },
    Events: { emitServer: nothing, on: (name, work) => { handlers[name] = work; } },
    Broom: { isMounted: () => false }, FlyingMount: { isMounted: () => false }, GroundMount: { isMounted: () => false },
    Key: { isDown: (key) => key === "w", bind: (key, way, work) => { space = work; } },
    Camera: { capture: () => ({ rotation: { yaw: aim, pitch: 0 } }) },
    LocalPlayer: new Proxy({}, { get: (_, name) => (name === "getPosition" ? () => position : name === "getScale" ? () => 1 : name === "setPosition" ? (x, y, z) => { position = { x, y, z }; } : nothing) }),
    World: { lineTrace: (from, to) => {
      if (!wallAt(from.y, from.z) || from.x > 1000 || to.x < 1000) return null;
      return { normal: { x: -1, y: 0, z: 0 }, location: { x: 1000, y: from.y, z: from.z }, startPenetrating: false };
    } },
  };
  vm.runInNewContext(fs.readFileSync(new URL("../client/main.js", import.meta.url), "utf8"), context);
  assert.ok(space);
  handlers["devcore_flight:allowed"]({ on: true, speed: 1400, boost: 3200, doubleTapMs: 550 });
  handlers["devcore_flight:fly"]();
  for (let frame = 0; frame < frames; frame += 1) { now += 16; tick(); }
  return position;
}

assert.ok(fly(() => false, 0).x > 1500);
assert.ok(fly(() => true, 0).x < 1000);
assert.ok(fly((y) => y > 20, 0).x < 1000);
const slid = fly(() => true, 45);
assert.ok(slid.x < 1000 && slid.y > 1200);
process.stdout.write("walls ok\n");
