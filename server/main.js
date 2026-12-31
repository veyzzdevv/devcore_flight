// credit: veyzzdev
const { createCore, check } = require("../core/server.js");
const config = require("../config/config.json");
const openStore = require("./store.js");

const RESOURCE = "devcore_flight";
const core = createCore(RESOURCE, openStore.migrations);
const store = openStore(core);
const flying = new Map();
const watching = new Set();

const canFly = (player) => core.atLeast(player, "admin") || store.has(player.accountId);
const tell = (player) => core.send(player, "allowed", { on: canFly(player), speed: config.speed, boost: config.boost, doubleTapMs: config.doubleTapMs });
const where = (player) => [player.virtualWorld, player.location()?.areaId];

const smokeName = (player) => {
  const chosen = store.smoke(player.accountId);
  return Object.hasOwn(config.smoke, chosen ?? "") ? chosen : config.defaultSmoke;
};
function smokeFor(player) {
  const { x, y, z } = player.position;
  return config.smoke[smokeName(player)].map(({ path, scale = 1 }, index) => {
    const key = `${RESOURCE}:smoke:${player.id}:${index}`;
    const smoke = Fx.create(key, path, { x, y, z, scale, drawDistance: 0 });
    smoke?.setVirtualWorld(...where(player));
    smoke?.attachTo(player, { x: 0, y: 0, z: 0 });
    return key;
  });
}

function stop(player, { quiet = false } = {}) {
  const flight = flying.get(player.id);
  if (!flight) return;
  flying.delete(player.id);
  flight.keys.forEach((key) => Fx.destroy(key));
  if (quiet) return;
  core.send(player, "land");
}

function start(player) {
  if (flying.has(player.id)) return;
  if (!canFly(player)) core.refuse("You have not learned to fly.");
  if (!core.isUp(player) || !player.position || !player.location()) return;
  flying.set(player.id, { keys: smokeFor(player), place: where(player).join() });
  core.send(player, "fly");
}

core.on("hello", {}, 20, tell);
Events.on("loadingFinished", tell);
core.on("start", {}, 40, start);
core.on("stop", {}, 60, (player) => stop(player));

const forAdmin = (player) => core.atLeast(player, "admin") || core.refuse("Only admins can do that.");
const view = () => {
  const online = core.online();
  return {
    online: online.map((player) => ({ id: player.id, name: core.nameOf(player), nickname: player.nickname, admin: core.atLeast(player, "admin"), allowed: store.has(player.accountId), flying: flying.has(player.id) })),
    away: store.list().filter(({ account }) => !online.some((player) => player.accountId === account)).map(({ id, name, at }) => ({ id, name, at })),
  };
};
const refresh = () => core.online().filter((player) => watching.has(player.id) && core.atLeast(player, "admin")).forEach((player) => core.send(player, "view", view()));

function setAllowed(player, on, actor = "script") {
  if (on === store.has(player.accountId)) return;
  if (on) store.give(player.accountId, player.nickname, typeof actor === "string" ? actor : actor.nickname);
  else store.take(player.accountId);
  core.audit(actor, on ? "give flight" : "take flight", { account: player.accountId });
  tell(player);
  if (!canFly(player)) stop(player);
  core.notify(player, on ? "You can fly now. Press jump twice." : "You can no longer fly.");
  refresh();
}

core.on("set", { player: check.int(0, Number.MAX_SAFE_INTEGER), on: check.bool }, 60, (player, { player: id, on }) => {
  forAdmin(player);
  setAllowed(core.online().find((entry) => entry.id === id) ?? core.refuse("That player has left."), on, player);
});
core.on("take", { id: check.int(1, Number.MAX_SAFE_INTEGER) }, 60, (player, { id }) => {
  forAdmin(player);
  const entry = store.get(id) ?? core.refuse("That was already taken away.");
  const target = core.online().find(({ accountId }) => accountId === entry.account);
  if (target) return setAllowed(target, false, player);
  store.take(entry.account);
  core.audit(player, "take flight", { account: entry.account });
  return refresh();
});
core.on("close", {}, 60, (player) => watching.delete(player.id));
core.command("flight", (player) => {
  forAdmin(player);
  watching.add(player.id);
  core.send(player, "view", view());
  core.send(player, "open");
});

core.command("smoke", (player, [name = ""]) => {
  if (!canFly(player)) core.refuse("You have not learned to fly.");
  const wanted = name.toLowerCase();
  if (!Object.hasOwn(config.smoke, wanted)) core.refuse(`Choose a smoke: ${Object.keys(config.smoke).join(", ")}.`);
  store.setSmoke(player.accountId, wanted);
  const flight = flying.get(player.id);
  if (flight) {
    flight.keys.forEach((key) => Fx.destroy(key));
    flight.keys = smokeFor(player);
  }
  core.notify(player, `Your smoke is now ${wanted}.`);
});

const timer = setInterval(() => core.online().forEach((player) => {
  const flight = flying.get(player.id);
  if (!flight) return;
  if (!core.isUp(player) || flight.place !== where(player).join()) stop(player);
}), 1000);

Events.on("playerDied", (player) => stop(player));
Events.on("playerDisconnected", (player) => {
  stop(player, { quiet: true });
  watching.delete(player.id);
});
Events.on("devcore:staffChanged", (player) => {
  tell(player);
  if (!canFly(player)) stop(player);
});
core.onStop(() => {
  clearInterval(timer);
  core.online().forEach((player) => stop(player, { quiet: true }));
});

Exports.register("canFly", canFly);
Exports.register("isFlying", (player) => flying.has(player.id));
Exports.register("setAllowed", (player, on) => setAllowed(player, Boolean(on)));
Exports.register("land", (player) => stop(player));
core.log.info("ready");
