import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

// OBS (six public recordings of the Fortis Colosseum): the first of the strikes that follow the player in Sol
// Heredit's last phase comes 6 to 8 ticks after he says "LET'S END THIS!" (6, 8, 8, 7, 6 and 6).
// Plain Node with the harness's module hooks.
await loadEnvironment();
const { SolHereditEncounter } = await import("../client/encounters/sol-heredit/SolHereditEncounter.js");
const delays = new Set();
for (let seed = 0; seed < 40; seed++) {
  const encounter = new SolHereditEncounter(seed);
  const said = [];
  encounter.phase = 4;
  const boss = {
    vitals: { hp: 140, maxHp: 1500 },
    state: { grapple: { pending: null }, immobileUntilTick: 0, scheduler: { pendingGround: null, pendingTriple: [], nextAttackTick: 100 } },
  };
  encounter.startPhaseTransition({ tick: 100, tickEvents: { emit: (event) => said.push(event.overheadText) } }, boss);
  assert.equal(encounter.phase, 5);
  assert.equal(said[0], "LET'S END THIS!");
  delays.add(encounter.nextEnrageSandTick - 100);
}
assert.deepEqual([...delays].sort(), [6, 7, 8]);
console.log("The last phase's first strike comes 6 to 8 ticks after its line.");
