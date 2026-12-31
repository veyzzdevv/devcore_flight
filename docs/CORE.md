# DevCore core

Every DevCore script ships its own copy of the same small core, so each one runs alone and all of them work together without a load order.

| File | Role |
| --- | --- |
| `core/server.js` | Database, checked events, permissions, rate limits, audit log |
| `core/client.js` | Opens and closes the interface pages |
| `core/registry.js` | Lists the DevCore scripts on the server, only in scripts that need it |
| `ui/devcore.js`, `ui/devcore.css` | Shared interface parts, icons and theme |

## Data

All scripts write to one SQLite file, `data/devcore.db`, beside the server. It is created on the first start. Each script migrates only its own tables. To back up, stop the server and copy the file.

| Table | Contents |
| --- | --- |
| `dc_staff` | Staff roles by account |
| `dc_active` | The character each account is playing |
| `dc_audit` | Every staff action, with who, when and what |
| `dc_migrations` | Database version of each script |
| `dc_grants` | Permissions given by custom roles, written by `devcore_permissions` while it runs |
| `dc_paused` | Scripts closed to players, written by `devcore_admin` while it runs |

With `devcore_appearance` installed, houses and magic levels belong to the character. Without it they belong to the account.

## Staff

Give roles from the server console while the player is online:

```
devcore staff <player> <none|professor|admin>
```

The role applies to every DevCore script. `none` also takes away the permissions of every custom role.

A script can name its own permissions. Each one has a built-in role that always holds it, and `devcore_permissions` can give it to custom roles:

```js
const mayBan = core.permission("ban", "Ban players", "admin");
if (!mayBan(player)) core.refuse("You cannot ban players.");
```

A custom role can also make someone a professor or an admin in one script only. `core.roleOf` and `core.atLeast` include that. `core.staffRole` reads only the role given in the console. Without `devcore_permissions` only the built-in roles count.

## Messages to players

`core.notify(player, text, options)` shows a message. With `devcore_notify` installed, `options` may hold `type` (`info`, `success`, `warning`, `error` or `event`), `title`, `sound` and `seconds`. Without it the game shows the text.

## Server checks

- Every request from a client is checked for type, range and length before it is used
- Every request has a limit per minute and player
- Prices, points, mana, cooldowns, ownership and roles are decided on the server
- Changes that belong together are written in one transaction

## Shared events

| Server event | Arguments | When |
| --- | --- | --- |
| `devcore:characterChanged` | `player, key` | A player created or switched a character |
| `devcore:characterRemoved` | `key` | A character was deleted |
| `devcore:staffChanged` | `player, role` | A staff role changed |
| `devcore:ask` | none | Asks every DevCore script to describe itself |
| `devcore:module` | `{ name, version, description, needs, exports, commands, permissions, stats }` | A script started or was asked |
| `devcore:log` | `{ resource, level, at, text }` | A script wrote to the log, or one of its pages failed on a player's PC |

## Restarting

Restart the scripts one at a time while players are online, or restart the server.

## Tests

| Command | What it runs |
| --- | --- |
| `node resources/devcore_x/test/test.mjs` | One script alone |
| `node test/collection.mjs` | A story through every finished script on one server |
| `node test/smoke.mjs` | Every command of every script together, then again with each script missing |

They run against a simulated server. A script that needs game objects the simulation lacks can define them in `test/seed.mjs`.
