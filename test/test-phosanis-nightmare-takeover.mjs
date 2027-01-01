// Taking over a recorded fight with Phosani's Nightmare (encounters/phosanis-nightmare/takeover.js,
// PhosanisNightmareEncounter.restore), on a made-up recording of one (phosanis-nightmare-recording.mjs): what is read
// back at each moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writePhosaniFight, ids, lane } = await import("./phosanis-nightmare-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writePhosaniFight().text);
const BOSS = "phosanis-nightmare";
function playOn(T, count = 0) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  const state = () => engine.encounter.getSnapshot({ tick: engine.worldState.tick }).state;
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, boss: () => engine.worldState.actors.get(BOSS), state, events };
}
const clipsOf = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual").flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === BOSS).map((a) => a.clipId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};
const messagesOf = (tickEvents) => tickEvents.filter((event) => event.type === "game_message").map((event) => event.segments.map(({ text }) => text).join(""));
const hitsOn = (engine, n, source) => engine.damageHistory.filter((hit) => hit.tick === n && hit.source === source).length;
const npcs = (engine, part) => [...engine.worldState.actors.values()].filter((actor) => actor.id.includes(part));

{
  // 10, asleep: her countdown goes on (12) and she wakes on 19 as recorded; her forms are not seen yet (the run draws).
  const { taken, takeover, events, boss } = playOn(10, 9);
  assert.equal(taken.kind, "phosanis_nightmare");
  assert.deepEqual([takeover.begun, takeover.stage, takeover.forms], [true, "asleep", null]);
  assert.deepEqual(messagesOf(events[1]), ["The Nightmare will awaken in 5 seconds!"]);
  assert.equal(firstClip(events, ["wake"]), 9);
  assert.equal(boss().untargetable, true);
}

{
  // 31: her first form (27), her ranged of 29 in the air (lands on 33); her magic on 35, as recorded.
  const { takeover, engine, events } = playOn(31, 4);
  assert.deepEqual(takeover.forms, [ids.first, ids.second, ids.third]);
  assert.deepEqual(takeover.turns, [{ t: -2, kind: "range" }]);
  assert.equal(hitsOn(engine, 2, "Phosani's Nightmare"), 1);
  assert.equal(firstClip(events, ["magic"]), 4);
}

{
  // 46: her husks (41) up beside the player since 45, holding him; their first attacks on 48 and 50; her magic on 47.
  const { takeover, engine, encounter, events } = playOn(46, 4);
  assert.deepEqual([takeover.order.last, takeover.order.afterSpecial, takeover.shield], ["husks", true, 336]);
  assert.deepEqual(takeover.husks.map(({ style, tile }) => [style, tile]), [["magic", [33, 26]], ["range", [31, 26]]]);
  assert.equal(encounter.minions.frozen, true);
  const husks = npcs(engine, "husk");
  assert.equal(husks.length, 2);
  assert.equal(firstClip(events, ["magic"]), 1);
  assert.equal(hitsOn(engine, 4, "Husk"), 1);
}

{
  // 55: her claws of 53 come down on 57.
  const { takeover, engine } = playOn(55, 2);
  assert.deepEqual(takeover.clawSets.map(({ at }) => at), [2]);
  assert.equal(hitsOn(engine, 2, "Grasping Claws"), 1);
}

{
  // 80: her spores (68, 16 of them) out and her claws running (74): four sets left, the run ending on 104 as recorded.
  const { takeover, state } = playOn(80);
  assert.equal(takeover.sporeTiles.length, 16);
  assert.deepEqual(state().clawRun, { left: 4, next: 4 });
  assert.equal(firstClip(playOn(80, 24).events, ["clawRunEnd"]), 24);
}

{
  // 111: she has left (110) and not come back: her form has only the surge, the lane is the run's. 114: back at the
  // south end of the lane recorded (112), she crosses on 116.
  const { takeover } = playOn(111);
  assert.equal(takeover.turns.at(-1).kind, "surge");
  assert.equal(takeover.turns.at(-1).way, undefined);
  assert.deepEqual(playOn(114).boss().position, lane[0]);
  const { state, events, boss } = playOn(114, 2);
  assert.equal(firstClip(events, ["surge"]), 2);
  assert.deepEqual(boss().position, lane[1]);
  assert.equal(state().surge, null);
}

{
  // 126: her shield failed (125): the totems' stage, her weakened form; her magic on 127.
  const { takeover, boss, events } = playOn(126, 1);
  assert.deepEqual([takeover.stage, takeover.brokeAt, takeover.shield], ["totems", -1, 0]);
  assert.equal(boss().npcTypeId, 11155);
  assert.deepEqual(clipsOf(events[0]), ["magic"]);
}

{
  // 172: the four totems charged (by 170): her blast takes a third of her hitpoints on 174, her blast form on 176.
  const { takeover, boss, events } = playOn(172, 4);
  assert.deepEqual([takeover.stage, takeover.chargedAt], ["blast", -2]);
  assert.ok(takeover.totems.every(({ charged }) => charged));
  assert.equal(boss().vitals.hp, 2134);
  assert.equal(firstClip(events, ["blastForm"]), 4);
  assert.equal(boss().npcTypeId, ids.blast);
}

{
  // 192: her blast landed (190), its hit on the player on 196; her second form on 199, her first attack on 200.
  const { engine, boss, events } = playOn(192, 8);
  assert.equal(hitsOn(engine, 4, "The Nightmare's blast"), 1);
  assert.equal(boss().npcTypeId, ids.second);
  assert.equal(firstClip(events, ["range", "magic"]), 8);
}

{
  // 216: her parasite in the player (211), weakened by his potion (215): it bursts out weakened on 232.
  const { takeover, events, engine } = playOn(216, 16);
  assert.deepEqual(takeover.infection, { since: -5, weak: true });
  assert.ok(messagesOf(events[15]).includes("The parasite bursts out of you, weakened by your potion!"));
  assert.equal(npcs(engine, "parasite")[0].state.weak, true);
}

{
  // 233: her flowers planted (230), the north-east spared: her claws run from 238 as recorded.
  const { takeover, state, events } = playOn(233, 5);
  assert.equal(takeover.turns.find(({ kind }) => kind === "flowers").safe, "ne");
  assert.equal(firstClip(events, ["clawRunStart"]), 5);
  assert.equal(state().flowers.stage, "active");
}

{
  // 272: cursed (her curse of 269, on since 271): it wears off 5 ticks after her fifth turn under it.
  const { takeover, events } = playOn(272, 35);
  assert.equal(takeover.cursedSince, -1);
  const off = events.findIndex((tickEvents) => messagesOf(tickEvents).includes("You feel the effects of the Nightmare's curse wear off."));
  assert.equal(off + 1, 35);
}

{
  // 330: her second blast (323): her three sleepwalkers (328) walking to her; all three taken in, her blast on 340.
  const { engine, state, events } = playOn(330, 10);
  assert.equal(firstClip(events, ["blast"]), 10);
  assert.deepEqual(state().sleepwalkers, { spawned: 3, absorbed: 3, blasted: true });
  assert.equal(npcs(engine, "sleepwalker").length, 0);
}

{
  // 438: her desperation (423, healed): her claws on and on; the sleepwalker taken in on 437 hits on 441.
  const { takeover, engine, boss, state } = playOn(438, 3);
  assert.deepEqual([takeover.stage, takeover.desperateAt, takeover.hp], ["desperate", -15, 50]);
  assert.equal(boss().npcTypeId, ids.desperation);
  assert.equal(hitsOn(engine, 3, "Sleepwalker"), 1);
  assert.ok(state().clawRun);
}

// Dead (446): nothing to take over.
assert.throws(() => takeOverRecording(recording, 447), (error) => error instanceof RecordingError && error.reason === "boss-dead");

console.log("Phosani's Nightmare takeover: ok");
