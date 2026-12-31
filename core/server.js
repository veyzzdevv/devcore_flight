// credit: veyzzdev
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { DatabaseSync } = require("node:sqlite");
const about = require("../package.json");

const ROLES = ["none", "professor", "admin"];

const check = {
  int: (min, max) => (value) => (Number.isInteger(value) && value >= min && value <= max ? value : undefined),
  number: (min, max) => (value) => (Number.isFinite(value) && value >= min && value <= max ? value : undefined),
  bool: (value) => (typeof value === "boolean" ? value : undefined),
  oneOf: (...values) => (value) => (values.includes(value) ? value : undefined),
  text: (min, max) => (value) => {
    if (typeof value !== "string") return undefined;
    const clean = value.normalize("NFC").replace(/[\p{C}<>{}]/gu, "").replace(/\s+/g, " ").trim();
    return clean.length >= min && clean.length <= max ? clean : undefined;
  },
  list: (rules, max) => (value) => {
    if (!Array.isArray(value) || value.length > max) return undefined;
    const clean = value.map((entry) => parse(rules, entry));
    return clean.includes(null) ? undefined : clean;
  },
  optional: (rule) => (value) => (value === undefined || value === null ? null : rule(value)),
};

function parse(rules, payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) payload = {};
  const clean = {};
  for (const [key, rule] of Object.entries(rules)) {
    const value = rule(Object.hasOwn(payload, key) ? payload[key] : undefined);
    if (value === undefined) return null;
    clean[key] = value;
  }
  return clean;
}

function createCore(resource, migrations) {
  const file = path.join(process.cwd(), "data", "devcore.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON;");
  const statements = new Map();
  const prepare = (sql) => {
    if (!statements.has(sql)) statements.set(sql, raw.prepare(sql));
    return statements.get(sql);
  };
  let depth = 0;
  const db = {
    run: (sql, ...args) => prepare(sql).run(...args),
    get: (sql, ...args) => prepare(sql).get(...args),
    all: (sql, ...args) => prepare(sql).all(...args),
    tx(work) {
      if (depth) return work();
      raw.exec("BEGIN IMMEDIATE");
      depth = 1;
      try {
        const result = work();
        raw.exec("COMMIT");
        return result;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      } finally {
        depth = 0;
      }
    },
  };

  const migrate = (owner, steps) => db.tx(() => {
    const done = db.get("SELECT version FROM dc_migrations WHERE owner = ?", owner)?.version ?? 0;
    if (done > steps.length) throw new Error(`${owner}: data/devcore.db was written by a newer version`);
    steps.slice(done).forEach((sql) => raw.exec(sql));
    db.run("INSERT INTO dc_migrations (owner, version) VALUES (?, ?) ON CONFLICT (owner) DO UPDATE SET version = excluded.version", owner, steps.length);
  });
  raw.exec("CREATE TABLE IF NOT EXISTS dc_migrations (owner TEXT PRIMARY KEY, version INTEGER NOT NULL)");
  migrate("devcore", [`
    CREATE TABLE dc_staff (account TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL);
    CREATE TABLE dc_audit (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, resource TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TABLE dc_active (account TEXT PRIMARY KEY, character TEXT NOT NULL);
  `]);
  raw.exec(`
    CREATE TABLE IF NOT EXISTS dc_grants (account TEXT NOT NULL, permission TEXT NOT NULL, PRIMARY KEY (account, permission));
    CREATE TABLE IF NOT EXISTS dc_paused (resource TEXT PRIMARY KEY);
  `);
  migrate(resource, migrations);

  const tell = async (name, ...args) => {
    try {
      await Events.emit(name, ...args);
    } catch {}
  };
  const written = (level, args) => {
    const lines = args.map((entry) => entry?.stack ?? entry);
    console[level === "error" ? "error" : "log"](...lines);
    tell("devcore:log", { resource, level, at: Date.now(), text: lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join(" ") });
  };
  const log = { info: (...args) => written("info", args), error: (...args) => written("error", args) };

  const buckets = new Map();
  function allow(player, name, perMinute) {
    const key = `${player.id}|${name}`;
    const now = Date.now();
    const recent = (buckets.get(key) ?? []).filter((at) => now - at < 60_000);
    if (recent.length >= perMinute) return false;
    recent.push(now);
    buckets.set(key, recent);
    return true;
  }
  Events.on("playerDisconnected", (player) => {
    for (const key of buckets.keys()) if (key.startsWith(`${player.id}|`)) buckets.delete(key);
  });

  const send = (player, name, payload) => player.emit(`${resource}:${name}`, JSON.stringify(payload ?? {}));
  const notify = (player, text, options) => send(player, "notify", { ...options, text });

  const stats = new Map();
  function guarded(player, name, work) {
    const seen = stats.get(name) ?? { count: 0, failed: 0, ms: 0, max: 0 };
    stats.set(name, seen);
    const from = performance.now();
    const fail = (error) => {
      if (error?.expected) return notify(player, error.message, { type: "warning" });
      seen.failed += 1;
      log.error(error);
      notify(player, "Something went wrong. The server log has the details.", { type: "error" });
    };
    try {
      const result = work();
      if (typeof result?.then === "function") result.then(null, fail).then(null, log.error);
    } catch (error) {
      fail(error);
    } finally {
      const took = performance.now() - from;
      seen.count += 1;
      seen.ms += took;
      seen.max = Math.max(seen.max, took);
    }
  }

  const refuse = (message) => {
    throw Object.assign(new Error(message), { expected: true });
  };

  function on(name, rules, perMinute, work) {
    Events.onClient(`${resource}:${name}`, (player, payload) => {
      if (!player?.accountId) return;
      if (!allow(player, name, perMinute)) return notify(player, "Slow down a little.", { type: "warning" });
      if (paused(player)) return;
      const clean = parse(rules, payload);
      if (!clean) return notify(player, "That request was not valid.", { type: "warning" });
      guarded(player, name, () => work(player, clean));
    });
  }

  const stopping = [];
  const commands = new Map();
  Events.on("chatCommand", (player, message, command, args) => {
    const work = commands.get(command.toLowerCase());
    if (!work || !player.accountId) return;
    if (!allow(player, "command", 40)) return notify(player, "Slow down a little.", { type: "warning" });
    if (paused(player)) return;
    guarded(player, `/${command.toLowerCase()}`, () => work(player, args));
  });

  const granted = (player, id) => Boolean(db.get("SELECT 1 FROM dc_grants WHERE account = ? AND permission = ?", player.accountId, `${resource}.${id}`));
  const staffRole = (player) => db.get("SELECT role FROM dc_staff WHERE account = ?", player.accountId)?.role ?? "none";
  const roleOf = (player) => {
    const role = staffRole(player);
    if (role === "admin") return role;
    return granted(player, "admin") ? "admin" : granted(player, "professor") ? "professor" : role;
  };
  const atLeast = (player, role) => ROLES.indexOf(roleOf(player)) >= ROLES.indexOf(role);
  const permissions = new Map();
  const can = (player, id) => atLeast(player, permissions.get(id)?.role ?? "admin") || (permissions.has(id) && granted(player, id));
  function permission(id, label, role = "admin") {
    if (!/^[a-z][a-zA-Z0-9]*$/.test(id) || ROLES.includes(id) || !ROLES.includes(role) || role === "none") throw new TypeError("permission(id, label, professor or admin)");
    permissions.set(id, { id, label, role });
    return (player) => can(player, id);
  }
  function paused(player) {
    if (!db.get("SELECT 1 FROM dc_paused WHERE resource = ?", resource) || atLeast(player, "admin")) return false;
    if (allow(player, "paused", 2)) notify(player, "This part of the school is closed for now.", { type: "warning" });
    return true;
  }
  const announce = () => tell("devcore:module", {
    name: resource, version: about.version, description: about.description ?? "",
    needs: (about.mafiahub?.resourceDependencies ?? []).map((entry) => (typeof entry === "string" ? { name: entry, optional: false } : { name: entry.name, optional: Boolean(entry.optional) })),
    exports: about.mafiahub?.exports ?? [], commands: [...commands.keys()],
    permissions: [...permissions.values()], stats: Object.fromEntries([...stats].map(([name, seen]) => [name, { ...seen }])),
  });
  Events.on("devcore:ask", announce);
  Events.on("resourceStart", (name) => { if (name === resource) announce(); });
  Events.onClient(`${resource}:pageError`, (player, payload) => {
    const clean = player?.accountId && allow(player, "pageError", 5) ? parse({ text: check.text(1, 600) }, payload) : null;
    if (clean) tell("devcore:log", { resource, level: "page", at: Date.now(), text: `${player.nickname}: ${clean.text}` });
  });

  const identity = (player) => db.get("SELECT character FROM dc_active WHERE account = ?", player.accountId)?.character ?? player.accountId;
  const nameOf = (player) => {
    try {
      return Exports.get("devcore_appearance", "getCharacter")?.(player)?.name ?? player.nickname;
    } catch {
      return player.nickname;
    }
  };
  const online = () => PlayerManager.getAll().filter((player) => player.accountId);

  function find(query) {
    const wanted = String(query ?? "").toLowerCase();
    if (!wanted) return null;
    const list = online();
    const exact = list.find((player) => String(player.id) === wanted || player.nickname.toLowerCase() === wanted);
    if (exact) return exact;
    const partial = list.filter((player) => player.nickname.toLowerCase().startsWith(wanted));
    return partial.length === 1 ? partial[0] : null;
  }

  function audit(actor, action, detail) {
    db.run("INSERT INTO dc_audit (at, resource, actor, action, detail) VALUES (?, ?, ?, ?, ?)",
      Date.now(), resource, typeof actor === "string" ? actor : actor.accountId, action, JSON.stringify(detail ?? {}));
  }

  Events.on("consoleCommand", (command, args) => {
    if (command !== "devcore" || args?.[0] !== "staff") return;
    const role = args.at(-1);
    const player = find(args.slice(1, -1).join(" "));
    if (!ROLES.includes(role) || !player) {
      log.info("Usage: devcore staff <online player> <none|professor|admin>");
      return;
    }
    const leftover = role === "none" && db.get("SELECT 1 FROM dc_grants WHERE account = ?", player.accountId);
    if (staffRole(player) === role && !leftover) return;
    db.tx(() => {
      if (role === "none") {
        db.run("DELETE FROM dc_staff WHERE account = ?", player.accountId);
        db.run("DELETE FROM dc_grants WHERE account = ?", player.accountId);
      } else db.run("INSERT INTO dc_staff (account, name, role) VALUES (?, ?, ?) ON CONFLICT (account) DO UPDATE SET name = excluded.name, role = excluded.role", player.accountId, player.nickname, role);
      audit("console", "staff", { account: player.accountId, role });
    });
    log.info(`${player.nickname} is now ${role}.`);
    Events.emit("devcore:staffChanged", player, role);
  });

  Events.on("resourceStop", (name) => {
    if (name !== resource) return;
    try {
      stopping.forEach((work) => work());
    } finally {
      raw.close();
    }
  });

  const isUp = (player) => (Pvp.getVitals(player.id)?.hp ?? 0) > 0;
  const heal = (player, amount) => {
    const vitals = Pvp.getVitals(player.id);
    if (vitals?.hp > 0 && vitals.hp < vitals.max) player.setHealth(Math.min(vitals.max, Math.round(vitals.hp + amount)));
  };

  return {
    resource, db, migrate, isUp, heal, log, on, send, notify, refuse, tell, allow, audit, roleOf, staffRole, atLeast, can, permission, identity, nameOf, online, find,
    onStop: (work) => stopping.push(work),
    command: (name, work) => commands.set(name, work),
  };
}

module.exports = { createCore, check, parse };
