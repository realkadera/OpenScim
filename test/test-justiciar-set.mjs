// Justiciar armour's set effect (WIKI: Justiciar armour): with the faceguard, chestguard and legguards an NPC's hit
// loses bonus / 3000 of its damage, the bonus being the defence bonus against the attack's kind, and at least 1;
// typeless damage is left alone, a negative bonus adds nothing, and the Elysian spirit shield's quarter adds to it.
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, item } from "../tools/determinism/scenarios/common.mjs";

await loadEnvironment();
const { applyJusticiarSet, wearsJusticiarSet } = await import("../client/engine/justiciar.js");

const set = { head: 22326, body: 22327, legs: 22328 };
const stats = { defenceStab: 300, defenceSlash: 330, defenceCrush: 450, defenceRanged: 360, defenceMagic: -30 };
const wearer = (equipment = set, equipmentStats = stats) => ({ equipment, equipmentStats });

assert.ok(wearsJusticiarSet(set));
for (const slot of Object.keys(set)) assert.ok(!wearsJusticiarSet({ ...set, [slot]: item.torvaHelm }), `not without the ${slot}`);

// The wiki's example: a crush attack against +450 loses 15%.
assert.equal(applyJusticiarSet(wearer(), 40, "melee", "melee_crush"), 34);
assert.equal(applyJusticiarSet(wearer(), 40, "melee", undefined), 34, "a melee attack of no named kind is crush");
assert.equal(applyJusticiarSet(wearer(), 40, "melee", "melee_stab"), 36);
assert.equal(applyJusticiarSet(wearer(), 40, "melee", "melee_slash"), 36); // 4.4 off, rounded down
assert.equal(applyJusticiarSet(wearer(), 50, "range", "range_arrow"), 44);
// At least 1 off, of a small hit and against a negative bonus; never under 0, and nothing off a miss.
assert.equal(applyJusticiarSet(wearer(), 3, "melee", "melee_crush"), 2);
assert.equal(applyJusticiarSet(wearer(), 60, "magic", "magic_fire"), 59);
assert.equal(applyJusticiarSet(wearer(), 1, "magic", "magic_fire"), 0);
assert.equal(applyJusticiarSet(wearer(), 0, "melee", "melee_crush"), 0);
// Typeless damage, and anything short of the set, is as it was.
assert.equal(applyJusticiarSet(wearer(), 40, "typeless", "typeless"), 40);
assert.equal(applyJusticiarSet(wearer({ ...set, legs: item.torvaHelm }), 40, "melee", "melee_crush"), 40);
// With the Elysian's quarter: 25% + 15% of 40.
assert.equal(applyJusticiarSet(wearer(), 40, "melee", "melee_crush", 0.25), 24);
assert.equal(applyJusticiarSet(wearer(), 40, "magic", "magic_fire", 0.25), 30);

// In a fight: every hit General Graardor's room lands on a player in the set is its damage less the share, and the
// same hits on a player with other legs are whole. The combat system's own figures are read as it applies them.
async function fight(equipment) {
  const hits = [];
  let defences;
  await runScenario(
    {
      name: "justiciar",
      kind: "general_graardor",
      seed: 3,
      ticks: 150,
      mechanics: { infiniteHealth: true, graardorStartMode: "six_zero" },
      inventory: [],
      equipment: { ...equipment, weapon: 4151 /* Abyssal whip */, shield: item.avernicDefender },
      script: (tick, api) => tick % 10 === 1 && api.npcs().length > 0 && attack(api, "general_graardor"),
    },
    {
      onTick(tick, engine) {
        defences = engine.player().equipmentStats;
        if (tick !== 1) return;
        const combat = engine.combatSystem;
        const applyDamage = combat.applyDamage.bind(combat);
        combat.applyDamage = (...args) => {
          const applied = applyDamage(...args);
          if (args[1].kind === "player" && args[0].kind !== "player") hits.push({ style: args[3], kind: args[14], base: applied.baseDamage, dealt: applied.effectiveDamage });
          return applied;
        };
      },
    },
  );
  return { hits, defences };
}
const bonusOf = (defences, hit) =>
  hit.style === "magic" ? defences.defenceMagic : hit.style === "range" ? defences.defenceRanged : hit.kind === "melee_stab" ? defences.defenceStab : hit.kind === "melee_slash" ? defences.defenceSlash : defences.defenceCrush;

const inSet = await fight(set);
const landed = inSet.hits.filter((hit) => hit.base > 0);
assert.ok(landed.length >= 5, `the room landed ${landed.length} hits`);
assert.ok(new Set(landed.map((hit) => hit.style)).size >= 2, "of more than one style");
for (const hit of inSet.hits) {
  const expected = hit.base === 0 || hit.style === "typeless" ? hit.base : hit.base - Math.max(1, Math.floor((hit.base * Math.max(0, bonusOf(inSet.defences, hit))) / 3000));
  assert.equal(hit.dealt, expected, JSON.stringify(hit));
}
const partSet = await fight({ ...set, legs: 11834 /* Bandos tassets */ });
assert.ok(partSet.hits.some((hit) => hit.base > 0));
for (const hit of partSet.hits) assert.equal(hit.dealt, hit.base, "two pieces take nothing off");
console.log("ok");
