// Taking over a wave of the Fortis Colosseum in the middle of its fight (encounters/colosseum/waveTakeover.js): at
// every tick of a wave played through (colosseum-wave-recording.mjs), the ticks that follow the takeover against the
// same ticks uninterrupted: where the monsters go and what they do, their hitpoints, the orbs of Solarflare, the hits
// on the player, the javelins from above, the explosions, the reinforcements and the wave's end. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");
const { writeColosseumWave, stateOf, monstersOf, hurtMonsters, targetAt } = await import("./colosseum-wave-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
// The player of the made-up run, for a run of the simulator's own that begins at `wave`.
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;
function play({ wave, modifiers, hurts, lastTick }) {
  const engine = buildSimulationEngine({ ...player, encounterConfig: { kind: "colosseum", options: { modifiers }, mechanics: {} }, objTypeLoader, combatSeed: 9 }, { encounterSeed: 3 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true, colosseumStartWave: String(wave), colosseumModifierChoice: false });
  return writeColosseumWave(engine, { wave, modifiers, hurts, lastTick });
}

const playedOn = 14;
const hasOrbs = ({ monsters }) => monsters.some((monster) => monster.split(" ")[5] !== "");
// The wave taken over at every tick from the one its monsters appear on, till its end or the last from which the
// recording still shows how what is under way comes out, and played on.
function assertPlaysOn(name, options) {
  const { text, states, placeTick, damages } = play(options);
  const recording = parseRecording(text);
  const seen = { notes: new Set(), hits: 0, javelins: 0, volleys: 0, explosions: 0, compared: 0 };
  const end = states.findIndex(({ phase }, t) => t > placeTick && phase !== "active" && phase !== "cleared");
  for (let T = placeTick; T < (end < 0 ? options.lastTick - 7 : end); T++) {
    const taken = takeOverRecording(recording, T);
    assert.equal(taken.tick, T, `${name}: begins at the tick asked for`);
    const { takeover } = taken.config.encounterConfig.options;
    assert.equal(takeover.phase, "fight");
    for (const note of taken.notes) seen.notes.add(note);
    seen.hits += takeover.fight.hits.length;
    seen.javelins += takeover.fight.highJavelins.length;
    seen.volleys += takeover.fight.monsters.filter(({ volleyTick }) => volleyTick !== undefined).length;
    seen.explosions += takeover.fight.explosions.length;
    for (const { tick, damage } of takeover.fight.hits) assert.ok(damages.get(T + tick)?.includes(damage), `${name} ${T}: a hit of the recording's`);

    const engine = engineOf(taken.config, 11);
    // The run's monsters by their place in the wave: the living of that tick, in the order of their turns, and then
    // those that come later.
    const living = states[T].monsters.map((monster) => Number(monster.split(" ")[0]));
    const placed = Math.max(-1, ...states.slice(0, T + 1).flatMap(({ monsters }) => monsters.map((monster) => Number(monster.split(" ")[0])))) + 1;
    const nthOf = (id) => {
      const index = engine.encounter.placedIds.indexOf(id);
      return index < living.length ? living[index] : placed + index - living.length;
    };
    hurtMonsters(engine, options.hurts, nthOf, T);
    const begun = stateOf(engine, nthOf, T);
    assert.deepEqual([begun.monsters, begun.orbs], [states[T].monsters, states[T].orbs], `${name}: as taken over at ${T}`);
    for (let t = T + 1; t <= Math.min(T + playedOn, options.lastTick, end < 0 ? Infinity : end); t++) {
      engine.advanceTick(targetAt(t));
      // Where the reinforcements come is drawn anew: from then on the wave is another.
      const arrived = states[t].monsters.some((monster) => Number(monster.split(" ")[0]) >= placed);
      const run = stateOf(engine, nthOf, T);
      if (arrived) {
        assert.equal(run.monsters.length, states[t].monsters.length, `${name}, taken over at ${T}: the reinforcements on ${t}`);
        break;
      }
      // So are the orbs of the first charge, if it begins later, and the side a monster steps out to from over the player.
      if (states[t].steppedOut || (!hasOrbs(states[T]) && hasOrbs(states[t]))) break;
      assert.deepEqual(run, states[t], `${name}, taken over at ${T}: on ${t}`);
      seen.compared++;
    }
  }
  return { ...seen, states, placeTick, end };
}

{
  // Wave 8, two javelin colossi, a manticore and a shockwave colossus, with Solarflare II, Volatility and Doom; the
  // warband and two of the monsters killed, a minotaur joining under way.
  const seen = assertPlaysOn("wave 8", {
    wave: 8,
    modifiers: { solarflare: 2, volatility: 1, doom: 1 },
    hurts: [[14, 0, 200], [17, 3, 40], [20, 1, 200], [22, 2, 200], [40, 4, 90], [58, 5, 300], [80, 3, 60], [90, 6, 400]],
    lastTick: 130,
  });
  assert.ok(seen.compared > 500, "played on against the wave itself, not cut short by what is drawn anew");
  for (const kind of ["hits", "javelins", "volleys", "explosions"]) assert.ok(seen[kind] > 0, `taken over with ${kind} under way`);
  assert.ok(!seen.notes.has("wave-restarted") && !seen.notes.has("orb-order-drawn"));
}

{
  // Wave 10, two manticores that hold each other back, Mantimayhem III: any order of orbs, each of them two hits.
  const seen = assertPlaysOn("wave 10", { wave: 10, modifiers: { mantimayhem: 3 }, hurts: [[14, 0, 200], [20, 1, 200], [22, 2, 200]], lastTick: 70 });
  assert.ok(seen.volleys > 0 && seen.compared > 500);
}

{
  // Wave 1 to its end: the last of its monsters dead and still there, then gone.
  const seen = assertPlaysOn("wave 1", { wave: 1, modifiers: {}, hurts: [[12, 0, 200], [14, 1, 200], [15, 2, 200], [30, 3, 400]], lastTick: 60 });
  assert.ok(seen.end > 30, "the wave is completed");
  assert.ok(seen.states.slice(30, seen.end).some(({ phase }) => phase === "cleared"));
}

{
  // The recording ends with a charge begun and no orb shown: its order is the run's to draw, and said so. What was on
  // its way then is not known, and said so.
  const options = { wave: 4, modifiers: {}, hurts: [], lastTick: 60 };
  const { text, states, placeTick } = play(options);
  const charged = states.findIndex(hasOrbs);
  assert.ok(charged > placeTick);
  const cut = (last) => parseRecording(text.split("\n").filter((each) => JSON.parse(each).t <= last).join("\n"));
  // Not begun as far as the recording shows till its sequence, 4 ticks on.
  const taken = takeOverRecording(cut(charged + 4), charged + 4);
  assert.ok(taken.notes.includes("orb-order-drawn"));
  const manticore = monstersOf(engineOf(taken.config, 11)).find(({ id }) => id.includes("manticore"));
  assert.equal(manticore.state.orbOrder.length, 3);
  assert.equal(manticore.combat.nextActionTick, 6);
  const flying = states.findIndex((_, t) => t > placeTick && takeOverRecording(parseRecording(text), t).config.encounterConfig.options.takeover.fight?.hits.length > 0);
  assert.ok(takeOverRecording(cut(flying), flying).notes.includes("attack-in-flight"));
}

console.log("colosseum wave takeover: ok");
