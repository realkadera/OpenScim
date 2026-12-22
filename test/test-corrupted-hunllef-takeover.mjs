// Taking over a recorded fight with the Corrupted Hunllef (encounters/corrupted-hunllef/takeover.js,
// CorruptedHunllefEncounter.restore), on a made-up recording of one (corrupted-hunllef-recording.mjs): what is read
// back at each moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeHunllefFight, ids, bossAt, hpAt } = await import("./corrupted-hunllef-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeHunllefFight().text);
const BOSS = "corrupted-hunllef";
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  const state = () => engine.encounter.getSnapshot({ world: engine.worldState }).state;
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, boss: () => engine.worldState.actors.get(BOSS), state, events };
}
const visuals = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual");
const clipsOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === BOSS).map((a) => a.clipId));
const projectilesOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.projectiles ?? []).map((p) => p.spotAnimId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};
const messagesOf = (tickEvents) => tickEvents.filter((event) => event.type === "game_message").map((event) => event.segments.map(({ text }) => text).join(""));
const hitsOn = (engine, n) => engine.damageHistory.filter((hit) => hit.tick === n && hit.source === "Corrupted Hunllef").length;
const tornadoes = (engine) => [...engine.worldState.actors.keys()].filter((id) => id.startsWith("hunllef-tornado-"));

{
  // 5, still preparing: not begun, the run's own fight with the player where the simulator starts him.
  const { taken, takeover } = playOn(5);
  assert.equal(taken.kind, "corrupted_hunllef");
  assert.equal(takeover.begun, false);
  assert.ok(taken.notes.includes("fight-not-begun"));
  assert.deepEqual(taken.config.startPosition, [55, 52]);
}

{
  // 12, just in his room (10): his first attack on 15, ranged.
  const { takeover, events } = playOn(12, 3);
  assert.deepEqual([takeover.hp, takeover.protection, takeover.attackStyle, takeover.nextAttackAt], [1000, "melee", "range", 3]);
  assert.equal(firstClip(events, ["attack"]), 3);
  assert.deepEqual(projectilesOf(events[2]), [1712]);
}

{
  // Adjacent before the attack, further away after moving. The shot has already landed on 21.
  const close = parseRecording(writeHunllefFight().text);
  const before = close.lines.find((line) => line.e === "tick" && line.t === 19);
  const tile = before.npcs[0].tile;
  before.me.tile = { ...tile, x: tile.x - 1 };
  const at = (t) => takeOverRecording(close, t).config.encounterConfig.options.takeover;
  assert.equal(at(20).shots[0].landsAt, 1);
  assert.deepEqual(at(21).shots, []);
}

{
  // 21: his ranged of 20 in the air (it hits on 22); two of his four ranged done, his next on 25.
  const { takeover, engine, boss } = playOn(21, 1);
  assert.deepEqual(takeover.shots, [{ style: "range", disable: false, landsAt: 1 }]);
  assert.equal(hitsOn(engine, 1), 1);
  assert.deepEqual(boss().position, bossAt);
}

{
  // 22: hurt twice (950); the player's two staff attacks counted against his melee prayer; the floor's first pattern
  // warning since 19: it burns on 27 and clears on 41, as recorded.
  const { takeover, state } = playOn(22);
  assert.deepEqual([takeover.hp, takeover.offProtectionHits, takeover.countedAttacks, takeover.nextAttackAt], [hpAt(22), 2, 2, 3]);
  assert.equal(takeover.floor.length, 36);
  assert.deepEqual(state().floor.map(({ state: s, damageAt, clearAt }) => [s, damageAt, clearAt])[0], ["warning", 5, 19]);
  assert.equal(playOn(22, 5).state().floor[0].state, "damage");
}

{
  // 31: his fourth ranged (30) done: his switch to magic on 32, his first magic on 35.
  const { takeover, events } = playOn(31, 4);
  assert.deepEqual([takeover.countedAttacks, takeover.switchAt], [0, 1]);
  assert.equal(firstClip(events, ["switchMagic"]), 1);
  assert.deepEqual(projectilesOf(events[3]), [1708]);
}

{
  // 41: magic since 32, his prayer magic since 35 (the staff's sixth); his prayer-disabling magic of 40 lands on 42.
  const { takeover, events } = playOn(41, 1);
  assert.deepEqual([takeover.protection, takeover.attackStyle, takeover.magicDisableUsed, takeover.offProtectionHits], ["magic", "magic", true, 1]);
  assert.deepEqual(messagesOf(events[0]), ["Your prayers have been disabled!"]);
}

{
  // 61: his tornadoes summoned (60): two (his hitpoints over two thirds) come on 63.
  const { takeover, engine } = playOn(61, 2);
  assert.equal(takeover.summonAt, 2);
  assert.equal(tornadoes(engine).length, 2);
  assert.equal(tornadoes(playOn(61, 1).engine).length, 0);
}

{
  // 70: his tornadoes out (63) go on 84; the floor burning since 69 clears on 79, his hitpoints now under two thirds.
  const { takeover, engine } = playOn(70, 14);
  assert.equal(takeover.tornadoes.length, 2);
  assert.deepEqual(takeover.tornadoes.map(({ expiresAt }) => expiresAt), [14, 14]);
  assert.equal(tornadoes(engine).length, 0);
  assert.equal(tornadoes(playOn(70, 13).engine).length, 2);
  assert.equal(takeover.nextPatternAt, 9);
  assert.equal(playOn(70, 8).state().floor.length, 36);
  assert.equal(playOn(70, 9).state().lastPattern.startTick, 9); // the simulator's own next pattern, on the game's tick
}

{
  // 150, under a third: the floor warning since 148 burns on 151 (3 ticks) and clears on 157 (6).
  const { state } = playOn(150);
  assert.deepEqual(state().floor.map(({ state: s, damageAt, clearAt }) => [s, damageAt, clearAt])[0], ["warning", 1, 7]);
}

// Dead (173): nothing to take over.
assert.throws(() => takeOverRecording(recording, 174), (error) => error instanceof RecordingError && error.reason === "boss-dead");
assert.equal(ids.dying, 9038);

console.log("Corrupted Hunllef takeover: ok");
