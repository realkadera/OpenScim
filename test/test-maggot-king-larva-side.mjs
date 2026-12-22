// The Maggot King's larvae come west and east in turn, each larva of a fill taking a turn too (client/encounters/maggot-king/
// larvae.js; OBS, 49 recordings: 218 of 218 single larvae), and he comes near at a screech below 990 (OBS: 986 near, 990 far).
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { magicGear, setBossHp } from "../tools/determinism/scenarios/common.mjs";

const run = async (hpAt, ticks, onTick) => runScenario(
  { name: "larva-side", kind: "maggot_king", seed: 4, ticks, mechanics: { infiniteHealth: true, infinitePrayer: true }, ...magicGear, script: (tick, api) => setBossHp(api, hpAt(tick, api)) },
  { onTick },
);

let count = 0;
const launches = []; // [how many a tick, the side of the first, how many before it]
await run((tick, api) => (api.npcs().some((npc) => /^maggot-larva/.test(npc.id)) ? 290 : 1200), 260, (tick, engine) => {
  const { larvae } = engine.encounter;
  if (larvae.count > count) {
    const first = engine.worldState.getNpcs().find((npc) => npc.id === `maggot-larva-${count}`);
    launches.push([larvae.count - count, first.state.side, count]);
    count = larvae.count;
  }
});
const fill = launches.findIndex(([many]) => many === 3);
assert.ok(fill > 0 && launches.length > fill + 1, `a fill of three, then a larva: ${JSON.stringify(launches)}`);
for (const [many, side, before] of launches) if (many === 1) assert.equal(side, before % 2 ? "east" : "west", JSON.stringify(launches));

for (const [hp, phase] of [[986, "melee"], [990, "distant"]]) {
  let after = null;
  await run((tick, api) => (tick < 5 ? 1500 : hp), 60, (tick, engine) => {
    if (after === null && engine.encounter.screechAt > 5) after = engine.encounter.phase;
  });
  assert.equal(after, phase, `after a screech at ${hp}`);
}
console.log("The Maggot King's larvae take turns, a fill's too, and he comes near below 990");
process.exit(0);
