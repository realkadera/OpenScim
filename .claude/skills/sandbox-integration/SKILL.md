---
name: sandbox-integration
description: Bring the encounters that landed on main into OpenScim's sandbox (catalog entries, host arenas, gear presets, examples, tests, digests) and check every boss in "versus" and "ffa". Use when asked to update the sandbox with new bosses or arenas, to pull main into a sandbox branch, to audit the sandbox, or to write sandbox examples.
---

# Sandbox integration round

The checklist is `docs/SANDBOX-INTEGRATION.md`; the state of every boss is
`docs/SANDBOX-BOSSES.md`; the sandbox itself is `docs/SANDBOX.md`. Read them
first, then work through the steps below. Reply to the user in their
language (Spanish for this user).

## 1. Where to work

- The main checkout may be on another session's branch: never switch it.
  Make a worktree for the sandbox branch:
  `git worktree add ../OpenScim-sandbox <branch>`.
- A fresh worktree has no game assets: copy the ignored files from the main
  checkout (`git ls-files --others --ignored --exclude-standard`, without
  node_modules, dist, evidence) with `tar -cf - -T list | (cd ../wt && tar -xf -)`,
  then `npm ci` and `npm run assets` (in the background).
- Copy `.claude/launch.json` into the worktree for the "dev" preview.

## 2. Pull main

`git fetch origin`, a backup branch, `git rebase origin/main`. Conflicts:
- `sandbox/catalog.js`: union of both sides (imports, spreads, exclusions),
  then drop every exclusion whose NPC the catalog holds. Check with
  `node tools/sandbox/audit.mjs --no-probes` and a quick
  "excluded but in catalog" check (an exclusion and an entry of one NPC is
  silently allowed by JS but wrong).
- `test/determinism-digests/sandbox/**`: `git checkout --theirs`, recorded again later.
- `client/assets/*`: merge by hand, keeping main's signature changes.

## 3. See what is missing

    node tools/sandbox/audit.mjs --no-probes
    node tools/sandbox/audit.mjs                  # probes, ~5 min
    node tools/sandbox/audit.mjs --layout --arena <id>

New encounters = `client/encounters/<dir>/encounter.js` added since the
branch's old base (`git diff --stat <old-base> origin/main -- client/encounters`).
Also check the open pull requests the user names (`git ls-remote origin 'refs/pull/<n>/*'`
and `git log origin/main --grep`): not merged means not on main, so not in scope.

## 4. Integrate each encounter

Follow `docs/SANDBOX-INTEGRATION.md` section 2: `<dir>/sandbox.js`
(catalog, every number with its source), `sandbox/arenas.js` entry
(`hostKind`, `floorLevel` for rooms on another plane, `hostHealers` only for
NPCs that heal the boss, `hostRulesForMonsters`, `hostObjectives`), the
harness's `hostedArenas`, the `jaguarAt` table and the "newer hosts" block
in `test/test-sandbox-mechanics.mjs`, rows in the docs. Gear presets arrive
by themselves from the descriptor's `loadouts`.

Probe what a mechanic really does with a throwaway script at the repo root
(`*.tmp.mjs`, delete it after) that calls `loadEnvironment()` from
`tools/determinism/harness.mjs` and builds the engine as the tests do.

## 5. Examples

Two per arena (versus, ffa) round the arena's main boss (`boss()` options in a
host's arena), plus whatever challenge the user asks for. Place with
`--layout`. Then probe each example 200 ticks (infinite health): the player
is hit in versus, monsters hit each other in ffa, no example is won without
the player, no monster stands idle out of reach (ranged ones standing is
fine). `test/test-sandbox-examples.mjs` checks the tiles (with the arena's
refined floor), `test/test-sandbox-scenario.mjs` the rules.

## 6. Verify

    node tools/sandbox/audit.mjs
    node tools/determinism/harness.mjs --update --only sandbox/   # retry on Windows file locks
    node tools/determinism/harness.mjs        # any DIFFERENT outside sandbox/: check it on a clean origin/main worktree before calling it yours
    node tools/check-import-graph.mjs
    node tools/check-test-markers.mjs
    npm run build
    npm test                                  # background; test-vardorvis-spores is flaky under load

Browser pane: preview_start "dev", `/sandbox/<arena>`, open the editor, load
an example, Start encounter, read the console.

## 7. Ship

One kind of change per commit (catalog + arenas, brawler fix, examples,
tests, digests, docs, tools). Push to the fork remote. `gh` is not
installed: edit the pull request's description in the browser pane, every
heading of `.github/pull_request_template.md`.

## Multiplayer

The sandbox is single player; the server's party/lockstep is wired for Yama
duo only and its seeds cannot carry a scenario. Do not build protocol the
server does not serve: lay out the options for the user (see the pull
request of the second round) and check only the player's start per arena
and that lobby players are not drawn in the sandbox.
