# The folder .owlcrew

Everything owlcrew knows about your project is in one folder. `/owlcrew:setup` writes it.

| In `.owlcrew/` | What it is | In git |
| --- | --- | --- |
| `config.json` | The settings below | yes |
| `app.mjs`, `features.json`, `features/` | How to start and use a [private copy of the app](app.md) | yes |
| `README.md` | What is special about this app, for agents and people | yes |
| `repos.json` | Only in the folder around [several repositories](repos.md): which there are, and who uses whom | if that folder has git |
| `state/` | Proofs, logs, the copies' data. It ignores itself | no |

Until 26 December 2026 these were `owlcrew.json` and `.claude/skills/verify/`. They are still read there. To move them: `git mv owlcrew.json .owlcrew/config.json`, the same for `app.mjs`, `features.json` and `features/`, and take `"state"` out of the settings.

**To take owlcrew out of a project,** ask your agent to remove it, or run `owlcrew remove`: it shows what would go and changes nothing until you add `--yes`. Do it before you uninstall the plugin, because Claude Code doesn't tell a plugin that it is being uninstalled.

## config.json

Every setting is optional. `owlcrew config` prints what is in force. In file patterns, `**` means any folders, `*` any part of a name, and `{a,b}` either one.

| Setting | What it is | Example |
| --- | --- | --- |
| `check` | Commands that must pass, by name. They run at the same time, with `node_modules/.bin` on the path | `{"types": "tsc --noEmit", "tests": "vitest run"}` |
| `app` | Files whose change people can notice. After a change to them, someone must have used the app | `["src/**", "db/**"]` |
| `docs` | Text no test or build reads. Changing it keeps earlier proofs valid | `["docs/**/*.md"]` |
| `proofs` | Only if you don't use [`owlcrew app`](app.md): the file your own tool writes, see below | `".verify/tries.json"` |
| `risks` | Harm that a revert doesn't undo: name → files. Such a change gets a security look and a second attacker, and the name tells them what to look for | `{"database change": ["db/migrations/**"]}` |
| `gates` | Files that decide what counts as good. Workers can't edit them, the lead has to ask you. CI, Claude Code's hooks and settings, `app.mjs`, `config.json` and `repos.json` are always gates | `["eslint.config.mjs", "budgets.json"]` |
| `history` | Files that are never edited once they are on the base branch | `["db/migrations/*.sql"]` |
| `base` | The branch that is live. Default `main` | `"main"` |
| `repository` | Where the project may be pushed. Anything else is refused | `"you/shop"` |
| `production` | Live hosts. Reaching them with ssh, scp or rsync needs your yes | `["shop.example"]` |
| `testDatabases` | A pattern for databases agents may change | `"shop_(test\|verify)_\\w+"` |
| `scratch` | Folders in the repository that may be deleted at any time | `[".next/**", "dist/**"]` |
| `commands` | Your own rules for shell commands. `match` is a regular expression | `[{"match": "db:reset", "decision": "ask", "reason": "This empties your local database"}]` |
| `read` | Documents the crew reads before it plans | `{"product": "docs/product.md", "security": "docs/SECURITY.md"}` |
| `state` | Where proofs are filed. It ignores itself, so there is nothing to add to `.gitignore`. Default `.owlcrew/state` | `".owlcrew/state"` |

## If you use a tool of your own
[`owlcrew app`](app.md) files its tries itself. Another tool writes a JSON list, or one JSON object per line:

```json
{"tree": "9f2c…", "ok": true, "command": "look", "target": "/cart", "time": "2026-01-31T10:00:00Z"}
```

`tree` is what `owlcrew tree` prints: a hash of all files as they are now, the same id git would give them. That is what ties a proof to one exact state of the code. For each command and target only the last try counts. If files changed while the app was being used, add `treeAfter`: that try proves nothing.
