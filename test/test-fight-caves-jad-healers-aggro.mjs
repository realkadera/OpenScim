// The Yt-HurKot the player has hit (client/encounters/fight-caves-jad/jad.js). OBS (an Outside recording of wave 63):
// with the four of them on a player who stands still, the one kept out of reach by the others never goes back to Jad,
// and none hurt but above half its hitpoints is healed. WIKI: they heal one below half, and lose interest in a
// player who gets too far away.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { attack, protect, rangedGear } from "../tools/determinism/scenarios/common.mjs";

const base = { name: "test/jad-healers", kind: "fight_caves_jad", seed: 7, ticks: 90, mechanics: { fightCavesJadSpawn: "centre", infiniteHealth: true }, ...rangedGear };
const healersOf = (api) => api.npcs().filter((npc) => npc.archetypeId === "fight_caves_jad_healer" && npc.death === undefined);
const stateOf = (npc) => npc.state;
const onPlayer = (npc) => npc.combat.targetId === "player";
const start = (tick, api) => {
  if (tick === 1) protect(api, "ProtectMelee");
  if (tick === 2) api.act({ type: "encounterCommand", command: { encounter: "fight_caves_jad", type: "spawn-healers" } });
};
// One shot at each healer, then none at anything.
const tagAll = (api) => {
  const next = healersOf(api).find((npc) => !onPlayer(npc));
  if ((next?.id ?? null) !== api.player().attackTarget) attack(api, next?.id ?? null);
};

// The player stands still: once all four are on them, all four stay.
let allOnAt = null, blocked = 0;
const hurt = new Set();
await runScenario({ ...base, script(tick, api) {
  start(tick, api);
  if (tick < 3) return;
  const healers = healersOf(api);
  if (allOnAt === null) tagAll(api);
  if (allOnAt === null && healers.length === 4 && healers.every(onPlayer)) {
    allOnAt = tick + 1;
    attack(api, null);
    // Out of each other's way for a tick, so that the tiles they stood on are free.
    healers.forEach((npc, index) => { npc.position = [api.player().position[0] - 6 + 2 * index, api.player().position[1] + 3]; });
    return;
  }
  if (tick === allOnAt) {
    // Where the recording has them round the player: the second behind the first, in line, so it cannot reach; it had
    // before. Three hurt but above half, one below it.
    const [x, y] = api.player().position;
    [[0, 1], [0, 2], [1, 0], [0, -1]].forEach(([dx, dy], index) => { healers[index].position = [x + dx, y + dy]; });
    healers[1].state.reachedTarget = true;
    healers.forEach((npc, index) => { npc.vitals = { ...npc.vitals, hp: index === 0 ? 20 : 40 }; });
  }
  if (allOnAt === null) return;
  assert.ok(healers.every(onPlayer), `a healer went back to Jad on tick ${tick}`);
  blocked += healers.filter((npc) => stateOf(npc).outOfReachTicks > 4).length;
  healers.forEach((npc, index) => { if (index > 0) assert.equal(npc.vitals.hp, 40, "one above half is not healed"); });
  if (healers[0].vitals.hp > 20) hurt.add(healers[0].vitals.hp);
} });
assert.ok(allOnAt !== null && allOnAt < 60, "the four were tagged: " + allOnAt);
assert.ok(blocked > 0, "one had been out of reach for more than 4 ticks");
assert.equal([...hurt].at(-1), 30, "one below half is healed up to half");

// The player runs off once one has reached them: it goes back to Jad.
let reached = null, back = null;
await runScenario({ ...base, script(tick, api) {
  start(tick, api);
  if (tick < 3 || back !== null) return;
  const healers = healersOf(api);
  if (reached === null) {
    if (!healers.some(onPlayer)) attack(api, healers[0].id);
    else if (api.player().attackTarget) attack(api, null);
    if (healers.some((npc) => stateOf(npc).reachedTarget)) { reached = tick; api.moveTo(api.player().position[0] - 14, api.player().position[1]); }
    return;
  }
  if (!healers.some(onPlayer)) back = tick - reached;
} });
assert.ok(back !== null && back >= 4 && back <= 9, `left behind, it goes back to Jad: ${back} ticks after`);
console.log("The Yt-HurKot keep to the player who hit them, and heal only below half");
