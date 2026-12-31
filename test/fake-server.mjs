// credit: veyzzdev
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const folder = (name) => [path.join(here, "../resources", name), path.join(here, "..")].find((entry) => fs.existsSync(path.join(entry, "package.json")));
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), "devcore-")));

export const world = { now: 1_700_000_000_000, players: [], sent: [], chat: [], policy: null, points: {}, errors: [], muted: new Set() };
Date.now = () => world.now;
console.error = (...args) => world.errors.push(args);
console.log = () => {};
let events = {};
let client = {};
const timers = new Set();
const timer = (every) => (work) => { const entry = { work, every, owner: loading }; timers.add(entry); return entry; };
globalThis.setInterval = timer(true);
globalThis.setTimeout = timer(false);
globalThis.clearInterval = globalThis.clearTimeout = (entry) => timers.delete(entry);
export const tick = () => [...timers].forEach((entry) => { if (!entry.every) timers.delete(entry); entry.work(); });
const owner = new Map();
const add = (table, name, work) => {
  owner.set(work, loading);
  (table[name] ??= []).push(work);
};
const GAME_POTIONS = ["WoundCleaning", "Edurus", "Maxima", "AMFillPotion", "AutoDamagePotion", "InvisibilityPotion", "FelixFelicis"];
const HOUSES = ["Gryffindor", "Hufflepuff", "Ravenclaw", "Slytherin"];
const setPoints = (house, points) => {
  const previous = world.points[house] ?? 0;
  if (previous === points) return;
  world.points[house] = points;
  emit("housePointsChanged", house, points, previous);
};
const exported = {};
let loading = "";
export const emit = (name, ...args) => (events[name] ?? []).map((work) => work(...args));
globalThis.Events = { on: (name, work) => add(events, name, work), listenerCount: (name) => events[name]?.length ?? 0, onClient: (name, work) => add(client, name, work), emit };
globalThis.Exports = { register: (name, value) => { (exported[loading] ??= {})[name] = value; }, get: (resource, name) => exported[resource]?.[name] };
globalThis.PlayerManager = { getAll: () => world.players.map((entry) => new Proxy(entry, {})) };
globalThis.Chat = { sendToAll: (text) => world.chat.push(text), sendToPlayer: (player, text) => world.chat.push(text) };
globalThis.Voice = { setPlayerMuted: (player, on) => (on ? world.muted.add(player.id) : world.muted.delete(player.id)), isPlayerMuted: (player) => world.muted.has(player.id) };
globalThis.HousePoints = { set: setPoints, setAll: (all) => Object.entries(all).forEach(([house, points]) => setPoints(house, points)), get: (house) => world.points[house] };
globalThis.Spells = { define: (spell) => { world.defined = [...(world.defined ?? []), spell]; return { ...spell, lock: `Spell_${spell.id}` }; } };
globalThis.InventoryCatalog = { list: () => ["Outfit_001_Basic", "Outfit_001_Rare", "Outfit_003_Rare", "Head_004_Rare"].map((itemId) => ({ itemId, kind: "gear" })), get: (itemId) => (GAME_POTIONS.includes(itemId) ? { itemId, usableFromInventory: true } : null) };
export const objects = new Set();
const shown = { create: (id) => { objects.add(id); return { setVirtualWorld() {}, attachTo: () => true }; }, destroy: (id) => objects.delete(id) };
Object.assign(globalThis, { Character: shown, WorldObject: shown, Fx: shown });
export const lights = new Set();
globalThis.Light = { create: (id) => { lights.add(id); return { setVirtualWorld() {}, attachTo: () => true }; }, destroy: (id) => lights.delete(id) };
globalThis.Pvp = { setPolicy: (work) => { world.policy = work; }, getVitals: (id) => { const it = world.players.find((entry) => entry.id === id); return it ? { hp: it.hp, max: it.maxHealth } : null; } };

globalThis.Audio = { playSoundOnPlayer: () => {}, playSound: () => {} };
globalThis.World = { duelingTable: "game", setDuelingTable: (table) => { World.duelingTable = table; } };
globalThis.NPC = { create: (enemy, at) => ({ id: "npc", enemy, at, destroy() {} }) };

export function player(id, nickname, gear = []) {
  const wearOnly = (slot, worn) => gear.filter((item) => item.itemId.startsWith(`${slot}_`)).forEach((item) => { item.equipped = item.itemId === worn; });
  const it = {
    id, nickname, accountId: `acc${id}`, connected: true, house: "Unaffiliated", scale: 1, cooldowns: [], hp: 40, maxHealth: 100, position: { x: 0, y: 0, z: 0 }, used: [],
    look: { format: "arcanemp-look", version: 7, presets: { hairStyle: `Hair${id}` } },
    emit: (name, json) => world.sent.push({ to: id, name, data: JSON.parse(json) }),
    location: () => ({ areaId: "Overland", yaw: 0 }), virtualWorld: 0,
    getLook: () => it.look, getScale: () => it.scale, setScale: (value) => { it.scale = value; },
    setLook: (look, done) => { it.look = typeof look === "string" ? JSON.parse(look) : look; done(null, {}); emit("playerAppearanceChanged", it, it.look, 1); },
    setSpellCooldown: (...args) => it.cooldowns.push(args), setHealth: (value) => { it.hp = value; },
    inventory: {
      list: () => gear,
      give(itemId, count, options, done) { wearOnly(itemId.split("_")[0], null); gear.push({ kind: "gear", itemId, equipped: true }); done(null, { revision: 1 }); },
      has: (itemId) => gear.some((item) => item.itemId === itemId), waitForRevision: async () => {},
      use(itemId, options, done) { it.used.push(itemId); if (!world.useFails) gear.splice(gear.findIndex((item) => item.itemId === itemId), 1); done(world.useFails ? { code: "refused" } : null); },
      remove(itemId, count, options, done) { gear.splice(gear.findIndex((item) => item.itemId === itemId), 1); done(null, {}); },
    },
    gear: {
      equipped: () => Object.fromEntries(gear.filter((item) => item.equipped).map((item) => [item.itemId.split("_")[0], item])),
      apply(changes, done) { for (const [slot, worn] of Object.entries(changes)) wearOnly(slot, worn); done(null); },
    },
  };
  it.kick = (reason) => {
    it.kicked = reason;
    leave(it);
  };
  it.moves = [];
  it.teleport = (x, y, z, options) => it.moves.push({ x, y, z, ...options });
  world.players.push(it);
  return it;
}

export function leave(who) {
  who.connected = false;
  emit("playerDisconnected", who);
  const at = world.players.findIndex((entry) => entry.id === who.id);
  if (at >= 0) world.players.splice(at, 1);
}
export function knock(accountId, nickname = "Someone") {
  let refused = null;
  emit("playerConnecting", { accountId, nickname, reject: (reason) => { refused = reason; } });
  return refused;
}
export const settle = () => new Promise((done) => setImmediate(done));

export function load(name) {
  const root = folder(name);
  for (const file of Object.keys(require.cache)) if (file.startsWith(path.resolve(root))) delete require.cache[file];
  loading = name;
  require(path.join(root, "server/main.js"));
  emit("resourceStart", name);
}
export function stop(name) {
  emit("resourceStop", name);
  for (const entry of timers) if (entry.owner === name) timers.delete(entry);
  for (const table of [events, client]) for (const key of Object.keys(table)) table[key] = table[key].filter((work) => owner.get(work) !== name);
}
export function restart(...names) {
  names.forEach(stop);
  events = {};
  client = {};
  names.forEach(load);
}
export function request(who, name, payload) {
  world.now += 5000;
  world.sent.length = 0;
  (client[name] ?? []).forEach((work) => work(who, payload));
  return [...world.sent];
}
export function command(who, line) {
  world.now += 5000;
  world.sent.length = 0;
  const [name, ...args] = line.split(" ");
  emit("chatCommand", who, `/${line}`, name, args);
  return [...world.sent];
}
export const notice = (sent, who) => sent.find((entry) => entry.name.endsWith(":notify") && (!who || entry.to === who.id))?.data.text;
export const last = (sent, name) => sent.findLast((entry) => entry.name.endsWith(`:${name}`))?.data;
