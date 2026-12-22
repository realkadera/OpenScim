// Taking over a recording of TzTok-Jad's wave (encounters/fight-caves-jad/takeover.js): at every tick of a fight played
// through (fight-caves-jad-recording.mjs), the ticks that follow the takeover against the same ticks uninterrupted, the
// run given the draws of chance the fight had. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");
const { writeJadFight, stateOf, follow } = await import("./fight-caves-jad-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
const landed = 4, playedOn = 16;
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;
const refuses = (recording, tick, reason) => assert.throws(() => takeOverRecording(recording, tick), (error) => error instanceof RecordingError && error.reason === reason);

// He is hit under 150, which calls his healers; three of them are turned on the player, one of those is left behind
// and goes back to him, and one is killed.
const wave = {
  prayFor: 7, death: 200,
  hits: [[5, "jad", 60], [20, "jad", 45], [33, "jad", 10], [48, "jad", 0], [60, 2, 14], [64, 3, 9], [70, 1, 21], [90, "jad", 30], [111, 2, 46], [130, "jad", 25], [150, 0, 5], [200, "jad", 250]],
};
let compared = 0;
const seen = { wound: 0, landing: 0, fighting: 0, healers: 0, styles: new Set() };
for (const [seed, fifth] of [[4, [28, 27]], [8, [31, 29]]]) {
  // The second goes up beside him (his melee).
  const plan = { ...wave, stops: [[34, 30], [30, 27], [40, 27], [33, 21], fifth, [44, 40]] };
  const own = engineOf({ ...player, startPosition: undefined, encounterConfig: { kind: "fight_caves_jad", options: {}, mechanics: {} } }, seed);
  const { text, states, draws, flags } = writeJadFight(own, plan, { lastTick: plan.death + 4, landed });
  const recording = parseRecording(text);
  refuses(recording, landed - 1, "boss-not-seen");
  refuses(recording, landed + wave.death, "boss-dead");
  for (let T = 0; T < plan.death; T++) {
    const taken = takeOverRecording(recording, landed + T);
    assert.deepEqual([taken.kind, taken.tick], ["fight_caves_jad", landed + T]);
    const { jad, landing, healers } = taken.config.encounterConfig.options.takeover;
    seen.wound += jad.pendingAttack ? 1 : 0;
    seen.landing += landing.length;
    seen.healers += healers.length;
    seen.fighting += healers.filter(({ fighting }) => fighting).length;
    if (jad.style) seen.styles.add(jad.style);
    const engine = engineOf(taken.config, 11);
    // A tile someone has run through blocks no longer, whoever stands on it: the recording does not say, the fight does.
    const { occupancy } = engine.worldState;
    occupancy.flags.clear();
    for (const tile of flags[T]) occupancy.flags.add(tile);
    const given = new Map();
    const play = follow(engine, plan, (tick) => {
      const n = given.get(tick) ?? 0;
      given.set(tick, n + 1);
      assert.ok(draws[tick]?.length > n, `taken over at ${T}: a draw on ${tick} the fight did not have`);
      return draws[tick][n];
    }, T);
    const { clips: _clips, hits: _hits, stepsOut: _stepsOut, ...stands } = states[T];
    const { clips, hits, stepsOut, ...begun } = stateOf(engine, T);
    assert.deepEqual(begun, stands, `seed ${seed}: as taken over at ${T}`);
    for (let t = T + 1; t <= Math.min(T + playedOn, states.length - 1); t++) {
      play(t);
      if (states[t].stepsOut) break;
      assert.deepEqual(stateOf(engine, T), states[t], `seed ${seed}, taken over at ${T}: on ${t}`);
      compared++;
    }
  }
}
assert.deepEqual([...seen.styles].sort(), ["magic", "melee", "range"]);
for (const what of ["wound", "landing", "fighting", "healers"]) assert.ok(seen[what] > 40, `taken over with ${what}: ${seen[what]}`);
assert.ok(compared > 5000);

// A recording of another place is not his.
refuses(parseRecording(writeColosseumRun().text.replaceAll("Fortis Colosseum", "Elsewhere").replaceAll(/Wave: \d+/g, "")), 10, "no-takeover");
console.log(`fight caves jad takeover: ok (${compared} ticks)`);
