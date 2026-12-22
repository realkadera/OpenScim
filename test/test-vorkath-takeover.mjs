// Taking over a recorded kill of Vorkath (encounters/vorkath/takeover.js, VorkathEncounter.restore), on a made-up
// recording of one (vorkath-recording.mjs): what is read back at each moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeVorkathFight, turns, hpAt, meAt, pools, spawnTile } = await import("./vorkath-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeVorkathFight().text);
const BOSS = "vorkath";
// Played on from T for `count` ticks, the player walking where the recording has them.
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(meAt(T + n));
    events.push(engine.getLastTickEvents());
  }
  const state = () => engine.encounter.getSnapshot().state;
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, boss: () => engine.worldState.actors.get(BOSS), state, events };
}
const visuals = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual");
const clipsOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === BOSS).map((a) => a.clipId));
const turnTicks = (events) => events.flatMap((tickEvents, n) => (clipsOf(tickEvents).some((clip) => ["melee", "breath", "high", "acid"].includes(clip)) ? [n + 1] : []));
const projectileTicks = (events, spotAnimId) =>
  events.flatMap((tickEvents, n) => (visuals(tickEvents).some((event) => (event.projectiles ?? []).some((p) => p.spotAnimId === spotAnimId)) ? [n + 1] : []));
const hitsFrom = (engine, source) => engine.damageHistory.filter((hit) => hit.source === source).map((hit) => hit.tick);

{
  // 5: asleep: the run's own fight from its start, the player where the recording has them.
  const { taken, takeover } = playOn(5);
  assert.equal(taken.kind, "vorkath");
  assert.equal(takeover.begun, false);
  assert.ok(taken.notes.includes("vorkath-asleep"));
  assert.deepEqual(taken.config.startPosition, [32, 22]);
}

{
  // 12, rising since 10: awake on 17, her first attack on 18; her first special not yet seen, so the simulator's draw.
  const { takeover, events, state, engine, boss } = playOn(12, 7);
  assert.deepEqual([takeover.phase, takeover.riseAt, takeover.nextAt, takeover.attacks, takeover.nextSpecial], ["rising", -2, 6, 0, null]);
  assert.deepEqual(turnTicks(events), [6]);
  assert.equal(state().phase, "active");
  // Untouchable while she rises.
  assert.equal(engine.encounter.playerDamage(30, boss(), {}), 30);
  assert.equal(playOn(12).engine.encounter.playerDamage(30, playOn(12).boss(), {}), 0);
}

{
  // 19: her magic of 18 in the air, landing on 20; her next on 23. Her hitpoints are the hitsplats'.
  const { takeover, engine, events, boss } = playOn(19, 5);
  assert.deepEqual([takeover.shots, takeover.attacks, takeover.nextAt, takeover.hp], [[{ kind: "magic", landsAt: 1 }], 1, 4, 750]);
  assert.equal(engine.damageHistory.filter((hit) => hit.tick === 1).length, 1);
  assert.deepEqual(turnTicks(events), [4]);
  assert.equal(playOn(30).takeover.hp, hpAt(30));
  assert.equal(boss().vitals.hp, 750);
}

{
  // 29: her dragonfire of 28 in the air, landing on 30.
  const { takeover, engine } = playOn(29, 2);
  assert.deepEqual(takeover.breaths, [{ kind: "dragonfire", landsAt: 1 }]);
  assert.deepEqual(hitsFrom(engine, "Dragonfire"), [1]);
}

{
  // 38: reared for the fireball: it leaves on 39 at the player's tile and lands on 43 on the player still there.
  const thrown = playOn(38, 6);
  assert.equal(thrown.takeover.fireballThrowAt, 1);
  assert.deepEqual(hitsFrom(thrown.engine, "Fireball"), [5]);
  // 40: on its way to 32,22.
  const flying = playOn(40, 4);
  assert.deepEqual(flying.takeover.fireballs, [{ tile: [32, 22], landsAt: 3 }]);
  assert.deepEqual(hitsFrom(flying.engine, "Fireball"), [3]);
}

{
  // 47: six standard attacks done, the special next on 48 (which one is the simulator's draw).
  const { taken, takeover, events, state } = playOn(47, 2);
  assert.deepEqual([takeover.attacks, takeover.nextAt, takeover.nextSpecial], [6, 1, null]);
  assert.ok(taken.notes.includes("first-special-drawn"));
  assert.deepEqual(turnTicks(events), [1]);
  assert.ok(["acid", "spawn"].includes(state().phase));
}

{
  // 49: the acid of 48 under way: its pools on the floor on 51, the rapid fire from 52 at the player's tile; she
  // attacks again on 81, and the spawn comes next.
  const { takeover, events, state } = playOn(49, 33);
  assert.deepEqual([takeover.phase, takeover.nextAt, takeover.nextSpecial, takeover.poolsAt, takeover.pools], ["acid", 32, "spawn", 2, []]);
  assert.deepEqual(takeover.acid.tiles, pools);
  assert.deepEqual(projectileTicks(events, 1482), Array.from({ length: 25 }, (_, n) => 3 + n));
  assert.deepEqual(turnTicks(events), [32]);
  assert.equal(state().phase, "active");
}

{
  // 60: nine shots fired (52 to 60, its own landing on 61), one more each tick to the 25th on 76; the pools under the player hurt and heal her.
  const { takeover, events, engine, state } = playOn(60, 3);
  assert.deepEqual([takeover.acid.shots, takeover.rapid], [9, [{ tile: [32, 22], landsAt: 1 }]]);
  assert.deepEqual(takeover.pools, pools);
  assert.deepEqual(projectileTicks(events, 1482), [1, 2, 3]);
  assert.deepEqual(hitsFrom(engine, "Acid").length > 0, true);
  assert.equal(state().acidPools.length, pools.length);
  // 77: the acid over (its 25th shot on 76): no pools; she attacks on 81.
  const over = playOn(77, 4);
  assert.deepEqual([over.takeover.phase, over.takeover.pools, over.takeover.nextAt], ["active", [], 4]);
  assert.deepEqual(turnTicks(over.events), [4]);
}

{
  // 112: her icy breath of 111 on its way: the player frozen on 113, the spawn landing 4 ticks on.
  const { takeover, state, engine, events } = playOn(112, 6);
  assert.deepEqual([takeover.phase, takeover.freezeAt, takeover.nextSpecial], ["spawn", 1, "acid"]);
  assert.equal(state().frozen, true);
  assert.equal(engine.worldState.actors.get("vorkath-spawn")?.spawnTick, 5);
  assert.deepEqual(turnTicks(events), []);
  // 115: frozen, the spawn thrown to 24,26, landing on 117.
  const thrown = playOn(115, 2);
  assert.deepEqual([thrown.takeover.frozenUntil, thrown.takeover.spawnLanding], [98, { tile: spawnTile, landsAt: 2 }]);
  assert.deepEqual(thrown.engine.worldState.actors.get("vorkath-spawn")?.position, spawnTile);
  // 119: the spawn up, hurt as its bar has it; she is immune while it is.
  const up = playOn(119);
  assert.deepEqual([up.takeover.spawn.tile, up.takeover.spawn.bornAt], [spawnTile, -2]);
  assert.equal(up.engine.worldState.actors.get("vorkath-spawn")?.alive, true);
  assert.equal(up.engine.encounter.playerDamage(30, up.boss(), {}), 0);
}

{
  // 122: the spawn killed on 121: the player unfrozen on 124, it gone and she on again on 126.
  const { takeover, events, state } = playOn(122, 5);
  assert.deepEqual([takeover.frozenUntil, takeover.spawnGoneAt, takeover.spawn], [2, 4, null]);
  assert.deepEqual(turnTicks(events), [4]);
  assert.equal(state().phase, "active");
}

{
  // Every tick she is up and no spawn is up or on its way, her next turn read as the recording has it.
  for (let T = 17; T < 145; T++) {
    if (T >= 111 && T < 121) continue;
    const { takeover } = playOn(T);
    const next = turns.find(([t]) => t > T)?.[0];
    if (next !== undefined && takeover.phase !== "spawn") assert.equal(T + takeover.nextAt, next, `next turn read at ${T}`);
  }
}

{
  // A recording that joins the kill on 26: her turns counted from 28, her count to the special guessed until it shows.
  const joined = parseRecording(writeVorkathFight({ joinAt: 26 }).text);
  const taken = takeOverRecording(joined, 30);
  const takeover = taken.config.encounterConfig.options.takeover;
  assert.ok(taken.notes.includes("fight-joined-under-way") && taken.notes.includes("attacks-before-special-guessed"));
  assert.deepEqual([takeover.phase, takeover.nextAt, takeover.attacks], ["active", 3, 1]);
  // The hits before it joined are not in it: her health bar has them.
  assert.ok(taken.notes.includes("boss-hitpoints-differ-from-bar") && Math.abs(takeover.hp - hpAt(30)) <= 5);
  const after = takeOverRecording(joined, 90).config.encounterConfig.options.takeover;
  assert.deepEqual([after.attacks, after.nextSpecial, after.nextAt], [2, "spawn", 1]);
}

assert.throws(() => takeOverRecording(recording, 150), (error) => error instanceof RecordingError && error.reason === "boss-dead");

console.log("Vorkath takeover: ok");
