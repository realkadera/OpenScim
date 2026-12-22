// Taking over a recording of Zebak's fight (toa/zebak/takeover.js): at every tick of a fight played through
// (zebak-recording.mjs), the ticks that follow the takeover against the same ticks uninterrupted, the run given the
// draws of chance the fight had. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { registerArenaConfig } = await import("../client/engine/arena.js");
const { createCollisionMap } = await import("../client/engine/collision.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");
const { writeZebakFight, stateOf, follow } = await import("./zebak-recording.mjs");

// His platform, columns 22 to 38 and rows 22 to 42 (phases.js: crestShore).
const walkableTiles = new Set();
for (let x = 22; x <= 38; x++) for (let y = 22; y <= 42; y++) walkableTiles.add(`${x},${y}`);
registerArenaConfig("zebak", { bounds: { minX: 19, maxX: 39, minY: 20, maxY: 45 }, collisionMap: createCollisionMap(64, 64), walkableTiles });

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed, mechanics = {}) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...mechanics, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
const landed = 8, playedOn = 14;
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;
const refuses = (lines, tick, reason) => assert.throws(() => takeOverRecording(parseRecording(lines), tick), (error) => error instanceof RecordingError && error.reason === reason);
const steps = (points) => (tick) => points.filter(([from]) => from <= tick).at(-1)[1];

// Both speeds of his whose spits take the simulator as long as the game (timing.js: the fast spit is a tick short).
for (const { mechanics, seed, plan } of [
  {
    mechanics: { path: "0", other: "100", blood: true, clouds: true, upset: true }, seed: 3,
    plan: { pushes: [46, 130], death: 380, stops: [[30, 32], [27, 30], [33, 27], [35, 36], [29, 38]], hitpoints: steps([[0, 100], [20, 90], [30, 84], [100, 68], [180, 50], [260, 38], [330, 20]]) },
  },
  {
    mechanics: { path: "3", other: "0", blood: true }, seed: 8,
    plan: { pushes: [50], death: 330, stops: [[31, 40], [36, 26], [28, 25], [33, 33]], hitpoints: steps([[0, 97], [12, 84], [90, 69], [165, 54], [240, 40], [290, 24]]) },
  },
]) {
  const lastTick = plan.death + 5;
  const own = engineOf({ ...player, startPosition: undefined, encounterConfig: { kind: "zebak", options: {}, mechanics } }, seed, mechanics);
  const { text, states, draws } = writeZebakFight(own, plan, { lastTick, landed });
  const recording = parseRecording(text);
  assert.deepEqual([...new Set(states.map(({ special }) => special?.split(" ")[0] ?? null))].sort(), [null, "roar", "waves"].sort());
  assert.equal(new Set(states.map(({ special }) => special)).size, 5, "four specials");
  const seen = { flights: 0, throws: 0, jugs: 0, rocks: 0, clouds: 0, crests: 0, acid: 0, water: 0, spells: 0, enraged: 0 };
  for (let T = 0; T < plan.death; T++) {
    const taken = takeOverRecording(recording, landed + T);
    assert.deepEqual([taken.kind, taken.tick], ["zebak", landed + T]);
    const { takeover } = taken.config.encounterConfig.options;
    for (const what of ["flights", "jugs", "rocks", "clouds", "crests", "acid"]) seen[what] += takeover[what].length;
    seen.throws += takeover.specials.active?.throws ? 1 : 0;
    seen.water += takeover.water ? 1 : 0;
    seen.spells += takeover.blood.spells.length;
    seen.enraged += takeover.enraged ? 1 : 0;
    const engine = engineOf(taken.config, 11);
    const left = Object.fromEntries(Object.entries(draws).map(([tick, drawn]) => [tick, [...drawn]]));
    const play = follow(engine, plan, (tick, draw) => left[tick]?.shift() ?? draw(), T);
    // What was drawn, played and hit on the tick itself is past.
    const still = ({ launches, hits, ...rest }) => rest;
    assert.deepEqual(still(stateOf(engine, T)), still(states[T]), `as taken over at ${T}`);
    for (let t = T + 1; t <= Math.min(T + playedOn, lastTick); t++) {
      play(t);
      assert.deepEqual(stateOf(engine, T), states[t], `taken over at ${T}: on ${t}`);
    }
  }
  for (const [what, times] of Object.entries(seen)) assert.ok(times > 0, `taken over with ${what}`);
  refuses(text, landed + plan.death, "boss-dead");
}

console.log("zebak takeover: ok");
