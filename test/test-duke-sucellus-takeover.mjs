// Taking over a recorded kill of Duke Sucellus (encounters/duke-sucellus/takeover.js, DukeSucellusEncounter.restore),
// on a made-up recording of one (duke-sucellus-recording.mjs): what is read back at each moment, and it playing on
// from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeDukeFight, actions, hpAt } = await import("./duke-sucellus-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const recording = parseRecording(writeDukeFight().text);
const BOSS = "duke-sucellus";
function playOn(T, count = 0, { recorded = recording, walk = true } = {}) {
  const taken = takeOverRecording(recorded, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(walk ? taken.config.startPosition : engine.player().position);
    events.push(engine.getLastTickEvents());
  }
  const state = () => engine.encounter.getSnapshot({ world: engine.worldState }).state;
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, boss: () => engine.worldState.actors.get(BOSS), state, events };
}
const visuals = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual");
const clipsOf = (tickEvents) => visuals(tickEvents).flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === BOSS).map((a) => a.clipId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};
const hitsFrom = (engine, source) => engine.damageHistory.filter((hit) => hit.source === source).map((hit) => hit.tick);

{
  // 5: gathering outside his asylum, before he wakes: the run's own fight from its start, the player where the
  // simulator starts them. 12: in the row before him, still asleep: there.
  const { taken, takeover } = playOn(5);
  assert.equal(taken.kind, "duke_sucellus");
  assert.equal(takeover.begun, false);
  assert.ok(taken.notes.includes("duke-asleep"));
  assert.deepEqual(taken.config.startPosition, [31, 40]);
  assert.deepEqual(playOn(12).taken.config.startPosition, [28, 51]);
}

{
  // An awakened kill: his bar drawn against 1,697 hitpoints.
  const awakened = parseRecording(writeDukeFight({ barMax: 1697 }).text);
  assert.equal(takeOverRecording(awakened, 30).kind, "duke_sucellus_awakened");
}

{
  // 14, "Duke is waking up.": he wakes on 15 and acts first on 20.
  const { takeover, events } = playOn(14, 7);
  assert.deepEqual([takeover.begun, takeover.wakeAt, takeover.hp, takeover.nextAt], [true, 1, 485, 6]);
  assert.equal(firstClip(events, ["wake"]), 1);
  assert.equal(firstClip(events, ["melee", "magic"]), 6);
}

{
  // 21: his melee of 20 done, its slam to come on 22 on the player in the row; hit once (465); his next on 25.
  const { takeover, engine, events } = playOn(21, 4);
  assert.deepEqual([takeover.hp, takeover.autos, takeover.nextAt, takeover.slams], [465, 1, 4, [1]]);
  assert.deepEqual(hitsFrom(engine, "Duke Sucellus' slam"), [1]);
  assert.equal(firstClip(events, ["melee", "magic"]), 4);
}

{
  // 47: his gaze (45) under way, its check on 49: the run's player in the row, not behind a pillar, is found (hit on
  // 50). 50: the game's player avoided it (49): no hit. His next action on 51.
  const { takeover, engine } = playOn(47, 4);
  assert.deepEqual([takeover.gaze, takeover.sightAt, takeover.nextAt, takeover.autos, takeover.seenGaze], [{ checkAt: 2, hitAt: 3, hit: false }, -2, 4, 0, true]);
  assert.deepEqual(hitsFrom(engine, "Duke Sucellus' gaze"), [3]);
  const after = playOn(48, 3);
  assert.deepEqual(hitsFrom(after.engine, "Duke Sucellus' gaze"), [2]);
  const avoided = playOn(49, 3);
  assert.equal(avoided.takeover.gaze.hit, false);
  assert.deepEqual(hitsFrom(avoided.engine, "Duke Sucellus' gaze"), []);
}

{
  // 58: his magic of 56 in the air (it lands on 60).
  const { takeover, engine } = playOn(58, 3);
  assert.deepEqual(takeover.shots, [{ landsAt: 2 }]);
  assert.deepEqual(engine.damageHistory.filter((hit) => hit.tick === 2).length, 1);
}

{
  // 67: his gas of 66 on its way to the vent at 28,50 (up on 68, hurting from 70, gone on 84); the player standing in
  // it is hurt on the puffs at 70 and 72 (OBS, encounter.js).
  const { takeover, engine, state } = playOn(67, 5);
  assert.deepEqual(takeover.clouds, [{ vent: [28, 50], riseAt: 1, hurtFrom: 3, endAt: 17 }]);
  assert.deepEqual([takeover.gasAutos, takeover.gasEvery, takeover.nextAt], [0, 4, 4]);
  assert.deepEqual(hitsFrom(engine, "Duke Sucellus' gas"), [3, 5]);
  assert.deepEqual(state().gas.map(({ endTick }) => endTick), [17]);
}

{
  // 98: his gas of 97, two spits below half his hitpoints: the second on 100; his next action on 104 (2 ticks more).
  const { takeover, events } = playOn(98, 7);
  assert.deepEqual([takeover.spits, takeover.nextAt], [[{ at: 2, endAt: 18 }], 6]);
  assert.equal(firstClip(events, ["gas"]), 2);
  assert.equal(firstClip(events, ["melee", "magic"]), 6);
}

{
  // 110: enraged (125, from 106): every 4 ticks; his next on 113, then a gaze on 117 (his fifth since the last).
  const { takeover, events } = playOn(110, 8);
  assert.deepEqual([takeover.hp, takeover.nextAt, takeover.autos], [hpAt(110), 3, 4]);
  assert.equal(firstClip(events, ["melee", "magic"]), 3);
  assert.equal(firstClip(events, ["gaze"]), 7);
}

{
  // 121: his gaze of 117 checked and not avoided: it hits on 122.
  const { takeover, engine } = playOn(121, 2);
  assert.deepEqual(takeover.gaze, { checkAt: 0, hitAt: 1, hit: true });
  assert.deepEqual(hitsFrom(engine, "Duke Sucellus' gaze"), [1]);
}

{
  // Every tick he is awake, his next action read as the recording has it.
  for (let T = 15; T < 141; T++) {
    const { takeover } = playOn(T);
    const next = actions.find(([t]) => t > T)?.[0];
    if (next !== undefined) assert.equal(T + takeover.nextAt, next, `next action read at ${T}`);
  }
}

assert.throws(() => takeOverRecording(recording, 150), (error) => error instanceof RecordingError && error.reason === "boss-dead");
// His death written on the form he dies as.
const diesAsDying = parseRecording(writeDukeFight({ diesAsDying: true }).text);
assert.equal(takeOverRecording(diesAsDying, 140).config.encounterConfig.options.takeover.begun, true);
assert.throws(() => takeOverRecording(diesAsDying, 141), (error) => error instanceof RecordingError && error.reason === "boss-dead");

console.log("Duke Sucellus takeover: ok");
