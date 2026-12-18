// The Great Olm's sounds that the game's server sends (great-olm/audio.js): the rule answers the Olm's own events
// (marked `olm`) and no others, and every sound it names is in the trimmed cache's list; one that is not is silent
// (docs/ADDING-AN-ENCOUNTER.md, section 7). Then the harness's kill, heard through the rule.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readCacheGroups } from "../tools/assets/cache-groups.mjs";
import { cacheZip, loadEnvironment, loadScenarios, runScenario } from "../tools/determinism/harness.mjs";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

const fights = existsSync(cacheZip);
if (fights) await loadEnvironment();
else installHooks();
for (const name of ["self", "window"]) globalThis[name] ??= globalThis;
const { greatOlmAudio, olmSoundIds } = await import("../client/encounters/great-olm/audio.js");

const visual = greatOlmAudio.rules.inferno_visual;
const pass = { kind: "pass" };
const everywhere = (id, delayCycles) => ({ id, ...(delayCycles ? { delayCycles } : {}), channel: "sfx" });
const event = (fields) => ({ type: "inferno_visual", animations: [], projectiles: [], graphics: [], ...fields });
const atTile = (spotAnimId) => ({ spotAnimId, target: { kind: "tile", position: [31, 43] }, height: 0, delayCycles: 0 });

// Its orbs as they are thrown; another fight's projectile with the same id is not its.
assert.deepEqual(visual.resolve(event({ olm: true, projectiles: [{ spotAnimId: 1339 }] })), { kind: "play", sound: [everywhere(3749, 12)] });
assert.deepEqual(visual.resolve(event({ olm: true, projectiles: [{ spotAnimId: 1340 }] })), { kind: "play", sound: [everywhere(1784, 12)] });
assert.deepEqual(visual.resolve(event({ projectiles: [{ spotAnimId: 1339 }] })), pass);
assert.deepEqual(visual.resolve(event({ graphics: [atTile(40)] })), pass);
// Twelve lightning bolts on their tiles are heard once.
assert.deepEqual(visual.resolve(event({ olm: true, graphics: Array.from({ length: 12 }, () => atTile(1356)) })), { kind: "play", sound: [everywhere(3887)] });
// What has no graphic: the claw's special, the head sinking.
assert.deepEqual(visual.resolve(event({ olm: true, olmSounds: [{ id: olmSoundIds.clawSpecial, delayCycles: 0 }] })), { kind: "play", sound: [everywhere(1551)] });
assert.deepEqual(visual.resolve(event({ olm: true })), pass);

const listed = new Set(readCacheGroups()[4]);
assert.deepEqual([...new Set(visual.preloadIds)].sort((a, b) => a - b), [200, 324, 585, 740, 1021, 1551, 1784, 3405, 3749, 3750, 3821, 3887]);
for (const id of visual.preloadIds) assert.ok(listed.has(id), `sound ${id} is not in the trimmed cache's list`);

// The kill, heard: its orbs, a claw's specials, the falling crystals, the head sinking twice.
if (fights) {
  const scenario = (await loadScenarios()).find((each) => each.name === "great-olm/kill");
  const heard = new Set();
  await runScenario(scenario, {
    onTick(tick, engine) {
      for (const each of engine.getLastTickEvents()) {
        const answer = greatOlmAudio.rules[each.type]?.resolve(each);
        for (const { id } of answer?.kind === "play" ? answer.sound : []) heard.add(id);
      }
    },
  });
  for (const id of [3749, 1784, 1551, 1021, 3405]) assert.ok(heard.has(id), `sound ${id} was not heard in the kill`);
}
console.log("The Great Olm's sounds: its own events only, all in the trimmed cache, and heard through a kill");
process.exit(0);
