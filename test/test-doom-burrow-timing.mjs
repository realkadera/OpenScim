// The Doom's burrow is timed from where each zoom stops (client/encounters/doom-of-mokhaiotl/burrow.js; OBS, 26 burrows of 7
// recorded runs): the next eye 10 ticks after, the slam 6 after, his surfacing 6 after the last (8 and 4 at delve 5), and
// his orbs every other tick of the burrow, from setting off until he stops.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/doom-of-mokhaiotl.mjs";

const eyeId = 3416, slamId = 3405, trails = [2487, 2488, 2489], burrowedId = 14709;
const run = scenarios.find((each) => each.name === "doom/run-delves-5-to-8");
const burrows = []; // { delve, eyes, slams, orbs, stops: [tick], sets: [tick], up }
for (const seed of [run.seed, 1, 2, 3, 4]) {
  let burrow = null;
  let last = null;
  await runScenario({ ...run, seed }, {
    onTick(tick, engine) {
      const boss = engine.worldState.getNpcs().find((npc) => npc.id === "doom" && npc.alive);
      const burrowed = boss?.npcTypeId === burrowedId;
      if (burrow && !burrowed) {
        burrow.up = boss ? tick : null;
        burrow = null;
      }
      if (!burrowed) return;
      if (!burrow) {
        burrows.push((burrow = { delve: engine.encounter.rules.delve, eyes: [], slams: [], orbs: [], stops: [], sets: [], up: null }));
        last = null;
      }
      const at = boss.position.join();
      const { zoom } = engine.encounter.burrow.active;
      const visuals = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
      const drawn = visuals.flatMap((event) => event.graphics.map((each) => each.spotAnimId));
      if (zoom && tick === zoom.setsOff) burrow.sets.push(tick);
      // The engine holds an NPC with its attacker under it: he stops short, seen as a rest that isn't where the eye was.
      if (zoom && tick > zoom.setsOff && at === last && at !== zoom.to.join()) burrow.held = true;
      // Seen: the first tick at rest after a step, or the tick he would have set off on.
      if (zoom && tick >= zoom.setsOff && at === last && burrow.stops.length < burrow.sets.length) burrow.stops.push(tick);
      if (drawn.includes(eyeId)) burrow.eyes.push(tick);
      if (drawn.includes(slamId)) burrow.slams.push(tick);
      if (visuals.some((event) => event.projectiles.some((each) => trails.includes(each.spotAnimId)))) burrow.orbs.push(tick);
      last = at;
    },
  });
}
let whole = 0;
for (const { delve, eyes, slams, orbs, stops, sets, up, held } of burrows) {
  if (held) continue;
  const told = JSON.stringify({ delve, eyes, slams, orbs, stops, sets, up });
  const deep = delve >= 6;
  eyes.slice(1).forEach((eye, i) => assert.equal(eye - stops[i], deep ? 10 : 8, told));
  if (deep) slams.forEach((slam) => assert.ok(stops.includes(slam - 6), told));
  else assert.deepEqual([slams, orbs], [[], []], told);
  assert.ok(new Set(orbs.map((tick) => tick % 2)).size <= 1, told);
  for (const orb of orbs) assert.ok(sets.some((set, i) => orb >= set && orb <= (stops[i] ?? Infinity)), told);
  if (up !== null && stops.length === (deep ? 3 : 2)) {
    whole++;
    assert.equal(up - stops.at(-1), deep ? 6 : 4, told);
  }
}
assert.ok(whole > 0 && burrows.some(({ delve, eyes, orbs }) => delve >= 6 && eyes.length > 1 && orbs.length > 1), `${burrows.length} burrows, ${whole} whole`);
console.log(`The Doom's burrows (${burrows.length}, ${whole} to the end) are timed from where his zooms stop`);
process.exit(0);
