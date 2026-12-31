// credit: veyzzdev
module.exports = ({ db }) => ({
  has: (account) => Boolean(db.get("SELECT 1 AS n FROM dc_flight WHERE account = ?", account)),
  list: () => db.all("SELECT id, account, name, given_by AS givenBy, at FROM dc_flight ORDER BY name"),
  get: (id) => db.get("SELECT id, account, name FROM dc_flight WHERE id = ?", id) ?? null,
  give: (account, name, by) => db.run("INSERT INTO dc_flight (account, name, given_by, at) VALUES (?, ?, ?, ?) ON CONFLICT (account) DO UPDATE SET name = excluded.name", account, name, by, Date.now()),
  take: (account) => db.run("DELETE FROM dc_flight WHERE account = ?", account).changes > 0,
  smoke: (account) => db.get("SELECT smoke FROM dc_flight_smoke WHERE account = ?", account)?.smoke,
  setSmoke: (account, smoke) => db.run("INSERT INTO dc_flight_smoke (account, smoke) VALUES (?, ?) ON CONFLICT (account) DO UPDATE SET smoke = excluded.smoke", account, smoke),
});
module.exports.migrations = [`
  CREATE TABLE dc_flight (id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL UNIQUE, name TEXT NOT NULL, given_by TEXT NOT NULL, at INTEGER NOT NULL);
`, `
  CREATE TABLE dc_flight_smoke (account TEXT PRIMARY KEY, smoke TEXT NOT NULL);
`];
