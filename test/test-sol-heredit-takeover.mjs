// Taking over a recording of Sol Heredit's fight (encounters/sol-heredit/takeover.js): at every tick of a fight played
// through (sol-heredit-recording.mjs), the ticks that follow the takeover against the same ticks uninterrupted, until
// the run draws something the fight drew otherwise. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");
const { writeSolFight, stateOf, hurtSol, playTick } = await import("./sol-heredit-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
const landed = 4, playedOn = 14;
const hasWarbander = ({ beside }) => beside.some((actor) => actor.startsWith("sol_quartet"));
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;

function assertPlaysOn(name, { modifiers, glory, hurts, lastTick, seed }) {
  const own = engineOf({ ...player, startPosition: undefined, equipment: { cape: 6570, weapon: 4151, body: 10551, legs: 4087, hands: 7462, boots: 11840 }, encounterConfig: { kind: "sol_heredit", options: { modifiers }, mechanics: {} } }, seed);
  const { text, states, deathTick } = writeSolFight(own, { modifiers, glory, hurts, lastTick, landed });
  const recording = parseRecording(text);
  const seen = { compared: 0, grapples: 0, triples: 0, rounds: 0, owed: 0, launches: new Set(), phases: new Set() };
  const end = deathTick === null ? lastTick - 9 : deathTick - landed;
  for (let T = 0; T < end; T++) {
    const taken = takeOverRecording(recording, landed + T);
    assert.deepEqual([taken.kind, taken.tick], ["sol_heredit", landed + T]);
    const engine = engineOf(taken.config, 11);
    hurtSol(engine, hurts, T);
    const { grapple, beams } = taken.config.encounterConfig.options.takeover;
    seen.phases.add(states[T].phase);
    if (grapple) seen.grapples++;
    if (beams.round || beams.prepared) seen.rounds++;
    if (engine.encounter.boss.state.scheduler.pendingTriple.length > 0) seen.triples++;
    if (states[T].owed !== null) seen.owed++;
    const begun = stateOf(engine, T);
    const still = ({ phase, me, boss, regulars, grapple: held, beside, owed }) => ({ phase, me, boss, regulars, grapple: held, beside, owed });
    assert.deepEqual(still(begun), still(states[T]), `${name}: as taken over at ${T}`);
    // The waits and tiles the run draws once more: a burst of sand to come, the first strike of the last phase.
    let sandIsAlike = states[T].burning.length === begun.burning.length || engine.encounter.sand.pending.length > 0;
    for (let t = T + 1; t <= Math.min(T + playedOn, end); t++) {
      playTick(engine, t);
      const run = stateOf(engine, T);
      const fight = states[t];
      // Drawn anew: where he steps out to from over the player, and where and who the warbander is.
      if (fight.stepsOut || run.stepsOut || hasWarbander(fight) !== hasWarbander(states[T])) break;
      // What his next attack is, the run draws: when, it does not.
      assert.equal(run.launch !== null, fight.launch !== null, `${name}, taken over at ${T}: an attack on ${t}`);
      if (run.launch !== fight.launch) break;
      if (fight.launch) seen.launches.add(fight.launch);
      if (fight.phase !== states[T].phase) sandIsAlike = false;
      const compared = ({ burning, enrageSandTick, stepsOut, grapple: held, ...rest }) => ({ ...rest, ...(sandIsAlike ? { enrageSandTick } : {}), grapple: held?.split(" ")[1] ?? null });
      assert.deepEqual(compared(run), compared(fight), `${name}, taken over at ${T}: on ${t}`);
      seen.compared++;
    }
  }
  return seen;
}

const hurts = [[14, 151], [48, 230], [95, 380], [140, 375], [190, 230], [225, 200]];
{
  // Every phase to his death, with Solarflare II and Doom, and then with none.
  for (const [name, modifiers, seed] of [["with Solarflare", { solarflare: 2, doom: 1 }, 3], ["with no modifier", {}, 8]]) {
    const seen = assertPlaysOn(name, { modifiers, hurts, lastTick: 240, seed });
    assert.deepEqual([...seen.phases], [0, 1, 2, 3, 4, 5]);
    assert.ok(seen.compared > 1000, `${name}: played on against the fight itself`);
    for (const kind of ["grapples", "triples", "rounds", "owed"]) assert.ok(seen[kind] > 0, `${name}: taken over with ${kind} under way`);
  }
}

{
  // The warbander of Quartet, which only the Glory of the choice tells the run of.
  const seen = assertPlaysOn("with a warbander", { modifiers: { quartet: 1 }, glory: 100, hurts: [], lastTick: 60, seed: 5 });
  assert.ok(seen.compared > 200);
}

{
  // The Bees! or Dynamic Duo (150 Glory): with no swarm by the tick one comes on it is the second, which his fight
  // does not have. A recording that joined him dead is not taken over.
  const own = engineOf({ ...player, encounterConfig: { kind: "sol_heredit", options: { modifiers: {} }, mechanics: {} } }, 3);
  const { text, deathTick } = writeSolFight(own, { glory: 150, hurts: [[20, 1500]], lastTick: 24, landed });
  const recording = parseRecording(text);
  const early = takeOverRecording(recording, landed + 5);
  assert.deepEqual(early.config.encounterConfig.options.takeover.modifiers, { bees: 1 });
  assert.ok(early.notes.includes("modifier-guessed"));
  assert.deepEqual(takeOverRecording(recording, landed + 10).config.encounterConfig.options.takeover.modifiers, {});
  assert.throws(() => takeOverRecording(recording, deathTick), (error) => error instanceof RecordingError && error.reason === "boss-dead");
}

console.log("sol heredit takeover: ok");
