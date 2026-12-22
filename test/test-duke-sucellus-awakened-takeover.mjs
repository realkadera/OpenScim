// Taking over an awakened kill of Duke Sucellus with his bile or the Orb of Darkness under way
// (encounters/duke-sucellus/takeover.js): at every tick of a kill played through (duke-sucellus-awakened-recording.mjs),
// the ticks that follow the takeover against the same ticks uninterrupted.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { bossActorId, dukeAwakenedKind } = await import("../client/encounters/duke-sucellus/encounter.js");
const { writeDukeFight } = await import("./duke-sucellus-recording.mjs");
const { writeAwakenedDukeFight, stateOf, targetAt, hurtAt, lastTick, visualsOf } = await import("./duke-sucellus-awakened-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
// A kill not begun, the player in the row before him.
const asleep = takeOverRecording(parseRecording(writeDukeFight().text), 12).config;
const play = (options) => writeAwakenedDukeFight(engineOf({ ...asleep, encounterConfig: { ...asleep.encounterConfig, kind: dukeAwakenedKind } }, 7), options);
const { text, states } = play();
const recording = parseRecording(text);
const volleys = states.map(({ nextAction }, t) => (t > 0 && nextAction - states[t - 1].nextAction >= 10 ? t : null)).filter((t) => t !== null);
const biles = [...new Set(states.map(({ bile }) => bile?.landed).filter((t) => t != null))];

function takeOver(from, T) {
  const taken = takeOverRecording(from, T, { kind: dukeAwakenedKind }); // told, till he has been hurt
  assert.equal(taken.kind, dukeAwakenedKind);
  return { taken, notes: taken.notes, takeover: taken.config.encounterConfig.options.takeover, engine: engineOf(taken.config, 11) };
}
// The run taken over at `T` and the 14 ticks after it against the kill's own: the orb all along, the rest to his next
// volley of gas (whether bile follows it is the run's own draw).
function assertPlaysOn(T, from = recording) {
  const { engine, notes } = takeOver(from, T);
  const nextVolley = volleys.find((t) => t > T) ?? Infinity;
  const { orbTile, pools } = stateOf(engine, T);
  assert.deepEqual([orbTile, pools], [states[T].orbTile, states[T].pools], `at ${T}`);
  for (let t = T + 1; t <= Math.min(T + 14, lastTick); t++) {
    engine.advanceTick(targetAt(t));
    engine.worldState.actors.get(bossActorId).vitals.hp -= hurtAt.get(t) ?? 0;
    const run = stateOf(engine, T), { bile, pools: ownPools, bileHits, gas, nextAction, ...orb } = states[t];
    const { bile: runBile, pools: runPools, bileHits: runBileHits, gas: runGas, nextAction: runNext, ...runOrb } = run;
    assert.deepEqual(runOrb, orb, `taken over at ${T}: the orb on ${t}`);
    if (t < nextVolley) assert.deepEqual([runBile, runPools, runBileHits, runGas, runNext], [bile, ownPools, bileHits, gas, nextAction], `taken over at ${T}: the bile, the gas and his next action on ${t}`);
  }
  return notes;
}

{
  // The kill has what is to be carried: bile after a volley and none after another, the orb both ways, and hits of each.
  const passes = [...new Set(states.map(({ orb }) => orb?.pass && orb.pass.fromX))];
  assert.ok(passes.includes(36) && passes.includes(26), "the orb both ways");
  assert.ok(states.some(({ orbHits }) => orbHits) && states.some(({ bileHits }) => bileHits), "hits of both");
  const bileVolleys = volleys.filter((t) => t > 30);
  assert.ok(biles.length > 0 && biles.length < bileVolleys.length, `bile after some volleys: ${biles.length} of ${bileVolleys.length}`);
}

{
  // Every tick of the kill once he is awake: nothing lost, nothing started over.
  const seen = new Set();
  for (let T = 4; T < lastTick; T++) for (const note of assertPlaysOn(T)) seen.add(note);
  for (const note of ["bile-drawn", "bile-pools-from-path", "bile-trail-guessed", "orb-direction-guessed", "orb-not-seen"]) assert.ok(!seen.has(note), note);
}

{
  // No pools in the recording: laid along the player's way, and said so.
  const bare = parseRecording(play({ poolLines: false }).text);
  assert.ok(assertPlaysOn(biles[0] + 4, bare).includes("bile-pools-from-path"));
}

{
  // The recording ends before it shows whether bile follows the volley: the run draws it, and says so.
  const volley = volleys.find((t) => biles.includes(t + 10));
  const cut = parseRecording(play({ until: volley + 8 }).text);
  const { notes, takeover } = takeOver(cut, volley + 8);
  assert.ok(notes.includes("bile-drawn"));
  assert.equal(takeover.bileDrawn, 2);
  const taken = takeOverRecording(cut, volley + 8).config;
  const drawn = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const engine = engineOf(taken, seed);
    const { bile } = engine.encounter;
    const next = engine.worldState.actors.get(bossActorId).combat.nextActionTick;
    assert.equal(next, takeover.nextAt + (bile ? 3 : 0), "his next action waits for the bile");
    drawn.add(bile !== null);
  }
  assert.equal(drawn.size, 2, "both ways");
}

{
  // A recording that joins the kill with the orb half way: which way it goes is its next tile's to say; on its first
  // tick there is none, and that is said.
  const start = states.findIndex(({ orb }, t) => orb?.pass?.start === t && orb.pass.fromX === 26);
  const joined = parseRecording(play({ joinedAt: start + 5 }).text);
  assert.ok(takeOver(joined, 0).notes.includes("orb-direction-guessed"));
  const { notes, takeover } = takeOver(joined, 1);
  assert.ok(!notes.includes("orb-direction-guessed"));
  assert.deepEqual([takeover.orb.pass.start, takeover.orb.pass.fromX, takeover.orb.warnAt], [-6, 26, 3]);
}

{
  // The orb due and nowhere in the recording: not dropped, the run warns of it at once, and says so.
  const without = parseRecording(text.split("\n").map(JSON.parse)
    .filter((line) => line.who?.id !== 11708 && !(line.e === "gfx" && line.id === 382))
    .map((line) => JSON.stringify(line.npcs ? { ...line, npcs: line.npcs.filter(({ who }) => who.id !== 11708) } : line)).join("\n"));
  const { notes, engine } = takeOver(without, 260);
  assert.ok(notes.includes("orb-not-seen"));
  engine.advanceTick(targetAt(261));
  assert.equal(visualsOf(engine.getLastTickEvents()).flatMap(({ graphics }) => graphics ?? []).filter(({ spotAnimId }) => spotAnimId === 382).length, 1);
}

console.log("Duke Sucellus awakened takeover: ok");
