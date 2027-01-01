// WIKI (Noxious halberd; Araxxor/Strategies): the noxious halberd, a crush weapon and a heavy ranged one always hit a
// hatched araxyte for their most (client/encounters/araxxor/encounter.js); others roll, and so does any on Araxxor.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { attack, meleeGear, rangedGear } from "../tools/determinism/scenarios/common.mjs";
import { scenarios } from "../tools/determinism/scenarios/araxxor.mjs";

const mirrorback = scenarios.find((scenario) => scenario.name === "araxxor/mirrorback");
// The hits that did damage on the Mirrorback and on him, over some seeds. Its hitpoints are kept up, to see each hit whole.
async function hitsWith(gear, style) {
  const hits = { araxyte: [], boss: [] };
  for (const seed of [1, 2, 3]) {
    let before = {};
    await runScenario({ ...mirrorback, seed, ticks: 110, ...gear, script(tick, api) {
      if (tick === 1) api.act({ type: "setAttackStyle", index: style });
      const target = api.npcs().some((npc) => npc.id === "araxyte-0" && npc.alive) ? "araxyte-0" : "araxxor";
      if (api.player().attackTarget !== target) attack(api, target);
    } }, {
      onTick(tick, engine) {
        const now = {};
        for (const npc of engine.worldState.getNpcs()) {
          if (npc.id !== "araxyte-0" && npc.id !== "araxxor") continue;
          const others = engine.worldState.getNpcs().some((each) => each.id === "araxyte-1"); // a Ruptura bursts for 80
          const lost = others ? 0 : (before[npc.id] ?? npc.vitals.hp) - npc.vitals.hp;
          if (lost > 0) (npc.id === "araxxor" ? hits.boss : hits.araxyte).push(lost);
          if (npc.id === "araxyte-0" && npc.alive) npc.vitals.hp = npc.vitals.maxHp = 1000;
          now[npc.id] = npc.vitals.hp;
        }
        before = now;
      },
    });
  }
  return hits;
}
const melee = (weapon) => ({ ...meleeGear, equipment: { ...meleeGear.equipment, weapon, shield: undefined } });
const distinct = (list) => new Set(list).size;
for (const [name, gear, style, always] of [
  ["noxious halberd, stab", melee(29796), 0, true],
  ["noxious halberd, slash", melee(29796), 1, true],
  ["elder maul, crush", melee(21003), 0, true],
  ["Zaryte crossbow", { ...rangedGear, equipment: { ...rangedGear.equipment, weapon: 26374 } , supplies: { ...rangedGear.supplies, equippedAmmo: { id: 21905 } } }, 0, true],
  ["abyssal whip, slash", melee(4151), 0, false],
]) {
  const { araxyte, boss } = await hitsWith(gear, style);
  assert.ok(araxyte.length >= 5, `${name}: hits on the araxyte (${araxyte.length})`);
  assert.equal(distinct(araxyte) === 1, always, `${name}: ${araxyte}`);
  assert.ok(distinct(boss) > 1, `${name}, on him: ${boss}`);
}
console.log("The noxious halberd, crush and heavy ranged weapons always hit an araxyte for their most");
