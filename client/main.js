// credit: veyzzdev
const RESOURCE = "devcore_flight";
const STEP_MS = 16;
const WALL_CM = 60;
const BODY = [[0, 0], [35, 0], [-35, 0], [0, 70], [0, -70]];
const FALL_SPEED = 2200;
const send = (name, payload = {}) => Events.emitServer(`${RESOURCE}:${name}`, payload);
let rules = { on: false, speed: 0, boost: 0, doubleTapMs: 550 };
let flight = null;
let lastJump = 0;

const page = DevCore.mount(RESOURCE, "index.html", {
  close: () => {
    page.hide();
    send("close");
  },
  set: (payload) => send("set", payload),
  take: (payload) => send("take", payload),
});
DevCore.notices(RESOURCE, () => page);
Events.on(`${RESOURCE}:view`, (payload) => page.emit("view", payload));
Events.on(`${RESOURCE}:open`, () => page.show());

const riding = () => Broom.isMounted() || FlyingMount.isMounted() || GroundMount.isMounted();
const held = (key) => (Key.isDown(key) ? 1 : 0);
function groundBelow(at) {
  const hit = World.lineTrace(at, { x: at.x, y: at.y, z: at.z - 20000 });
  return hit && !hit.startPenetrating ? hit.location.z : null;
}

function wish() {
  const view = Camera.capture()?.rotation ?? LocalPlayer.getControlRotation();
  if (!view) return { x: 0, y: 0, z: 0 };
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = ((((view.pitch + 180) % 360) - 180) * Math.PI) / 180;
  const ahead = held("w") - held("s");
  const side = held("d") - held("a");
  const go = {
    x: Math.cos(pitch) * Math.cos(yaw) * ahead - Math.sin(yaw) * side,
    y: Math.cos(pitch) * Math.sin(yaw) * ahead + Math.cos(yaw) * side,
    z: Math.sin(pitch) * ahead + held("space") - held("ctrl"),
  };
  const length = Math.hypot(go.x, go.y, go.z);
  const speed = length ? (held("shift") ? rules.boost : rules.speed) / length : 0;
  return { x: go.x * speed, y: go.y * speed, z: go.z * speed };
}

function blocked(at, speed, seconds) {
  const pace = Math.hypot(speed.x, speed.y, speed.z);
  if (pace <= 1) return null;
  const reach = seconds + WALL_CM / pace;
  const flat = Math.hypot(speed.x, speed.y) || 1;
  for (const [side, up] of BODY) {
    const from = { x: at.x - (speed.y / flat) * side, y: at.y + (speed.x / flat) * side, z: at.z + up };
    const hit = World.lineTrace(from, { x: from.x + speed.x * reach, y: from.y + speed.y * reach, z: from.z + speed.z * reach }, { complex: true });
    if (hit && !hit.startPenetrating) return hit;
  }
  return null;
}

function step() {
  const now = Date.now();
  const seconds = Math.min(0.1, (now - flight.last) / 1000);
  flight.last = now;
  const real = LocalPlayer.getPosition();
  if (!real) return;
  if (Math.hypot(real.x - flight.at.x, real.y - flight.at.y, real.z - flight.at.z) > 1500) flight.at = real;
  const { at, speed } = flight;
  const goal = flight.landing ? { x: 0, y: 0, z: -FALL_SPEED } : wish();
  const ease = 1 - Math.exp(-6 * seconds);
  for (const axis of ["x", "y", "z"]) speed[axis] += (goal[axis] - speed[axis]) * ease;
  const ground = speed.z < 0 ? groundBelow(at) : null;
  if (ground !== null && at.z + speed.z * seconds <= ground + flight.stand + 5) {
    if (flight.landing || held("ctrl")) {
      flight.at = { ...at, z: ground + flight.stand };
      send("stop");
      finish();
      return;
    }
    speed.z = 0;
  }
  if (!(flight.landing && ground !== null)) {
    const wall = blocked(at, speed, seconds);
    if (wall) {
      const into = speed.x * wall.normal.x + speed.y * wall.normal.y + speed.z * wall.normal.z;
      for (const axis of ["x", "y", "z"]) speed[axis] -= wall.normal[axis] * Math.min(0, into);
      if (into >= 0 || blocked(at, speed, seconds)) Object.assign(speed, { x: 0, y: 0, z: 0 });
    }
  }
  flight.at = { x: at.x + speed.x * seconds, y: at.y + speed.y * seconds, z: at.z + speed.z * seconds };
  if (Math.hypot(speed.x, speed.y) > 100) LocalPlayer.setRotation((Math.atan2(speed.y, speed.x) * 180) / Math.PI);
  LocalPlayer.clearVelocity();
  LocalPlayer.setPosition(flight.at.x, flight.at.y, flight.at.z);
}

function takeOff() {
  const at = LocalPlayer.getPosition();
  if (flight || !at || riding()) return send("stop");
  LocalPlayer.stopPlayerInput();
  LocalPlayer.suspendGravity();
  LocalPlayer.setCollision(false);
  LocalPlayer.setVisible(false);
  flight = { at, speed: { x: 0, y: 0, z: 600 }, stand: 90 * (LocalPlayer.getScale?.() ?? 1), landing: false, last: Date.now(), timer: setInterval(step, STEP_MS) };
  return undefined;
}

function finish() {
  if (!flight) return;
  clearInterval(flight.timer);
  const { at } = flight;
  flight = null;
  LocalPlayer.clearVelocity();
  LocalPlayer.setPosition(at.x, at.y, at.z);
  LocalPlayer.resetFall();
  LocalPlayer.restoreGravity();
  LocalPlayer.setCollision(true);
  LocalPlayer.setVisible(true);
  LocalPlayer.restorePlayerInput();
}

Key.bind("space", "down", () => {
  const now = Date.now();
  const twice = now - lastJump < rules.doubleTapMs;
  lastJump = twice ? 0 : now;
  if (!twice) return;
  if (flight) flight.landing = !flight.landing;
  else if (rules.on && !riding()) send("start");
});
Events.on(`${RESOURCE}:allowed`, (payload) => { rules = payload; });
Events.on(`${RESOURCE}:fly`, takeOff);
Events.on(`${RESOURCE}:land`, finish);
Events.on("resourceStop", (name) => { if (name === RESOURCE) finish(); });
send("hello");
