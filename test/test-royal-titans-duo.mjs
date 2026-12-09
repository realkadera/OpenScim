// The Royal Titans with two players (client/encounters/royal-titans/): what 48 recorded duo kills show. A stomp
// strikes whoever is in its rows, a call's three elementals all go for one of the two, the Elemental Blast has one
// safe tile for both, the titans have the hitpoints they have alone, and the fight is won by two as by one.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/royal-titans.mjs";

await loadEnvironment();
const second = "player:1";
const duo = scenarios.find((scenario) => scenario.name === "royal-titans/duo");
const state = (engine) => engine.getEncounterSnapshot().state;

async function watch(scenario) {
  const seen = { splats: [], calls: new Map(), hp: null, outcome: null, blasts: [] };
  await runScenario(scenario, {
    onTick(tick, engine) {
      const npcs = engine.worldState.getNpcs();
      seen.hp ??= Object.fromEntries(npcs.filter((npc) => npc.id === "branda" || npc.id === "eldric").map((npc) => [npc.id, npc.vitals.maxHp]));
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "hitsplat_spawned") seen.splats.push({ tick, on: event.targetId, amount: event.amount });
      }
      // Each elemental by the tick it came on and its kind: one call.
      for (const npc of npcs) {
        if (!npc.id.includes("-elemental-") || npc.spawnTick !== tick) continue;
        const call = tick + ":" + (npc.id.includes("fire") ? "fire" : "ice");
        seen.calls.set(call, [...(seen.calls.get(call) ?? []), npc.combat.targetId]);
      }
      const { blast } = state(engine);
      if (blast && blast.hitsAt.includes(tick)) seen.blasts.push({ tick, safe: blast.safe });
      seen.outcome = engine.getEncounterOutcome().phase;
    },
  });
  return seen;
}

// --- the whole fight ---------------------------------------------------------------------------------------------
{
  const seen = await watch(duo);
  assert.equal(seen.outcome, "victory", "two players win it");
  // OBS (48 duo kills): each titan has 600 hitpoints, as alone.
  assert.deepEqual(seen.hp, { branda: 600, eldric: 600 });
  // OBS: a call is three elementals, all for one player (366 of 375 calls).
  assert.ok(seen.calls.size >= 1, "elementals were called");
  for (const [call, targets] of seen.calls) {
    assert.equal(targets.length, 3, call + ": three");
    assert.equal(new Set(targets).size, 1, call + ": one player's");
    assert.ok(["player", second].includes(targets[0]), call + ": " + targets[0]);
  }
}

// --- stomps and the blast, stood in ------------------------------------------------------------------------------
{
  // Both stand where they come in, in one row, with no prayer: a titan back in their rows stomps both.
  const stood = await watch({ ...duo, name: "royal-titans/duo-stood", ticks: 120, players: [{ ...duo.players[0], start: [30, 37] }], script() {} });
  const byTick = new Map();
  for (const splat of stood.splats) if (splat.on === "player" || splat.on === second) byTick.set(splat.tick, [...(byTick.get(splat.tick) ?? []), splat.on]);
  assert.ok([...byTick.values()].some((on) => on.includes("player") && on.includes(second)), "a stomp struck both");
}
{
  // The second phase from the start, neither on the safe tile: each burst strikes both.
  const blasted = await watch({
    ...duo, name: "royal-titans/duo-blast", ticks: 60,
    script(tick, api) {
      if (tick === 1) api.engine.worldState.getNpc("branda").vitals.hp = 200;
      const { blast } = state(api.engine);
      for (const id of [undefined, second]) {
        const at = api.player(id).position;
        if (blast && at[0] === blast.safe[0] && at[1] === blast.safe[1]) api.moveTo(blast.safe[0] === 29 ? 30 : 29, blast.safe[1], id);
      }
    },
  });
  assert.ok(blasted.blasts.length >= 3, "a blast burst: " + blasted.blasts.length);
  const { tick } = blasted.blasts[0];
  const struck = blasted.splats.filter((splat) => splat.tick === tick || splat.tick === tick + 1).map((splat) => splat.on);
  assert.ok(struck.includes("player") && struck.includes(second), "the burst struck both: " + struck);
}

console.log("royal titans duo: the kill, 600 hitpoints each, a call's three elementals for one player, a stomp and a blast on both");
