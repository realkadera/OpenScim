// Taking over a recording of General Graardor (encounters/general-graardor/takeover.js): at every tick of a fight played
// through (general-graardor-recording.mjs), the ticks that follow the takeover against the same ticks uninterrupted, the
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
const { writeGraardorFight, stateOf, follow } = await import("./general-graardor-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
const landed = 4, playedOn = 16;
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;
const refuses = (recording, tick, reason) => assert.throws(() => takeOverRecording(recording, tick), (error) => error instanceof RecordingError && error.reason === reason);

// The player goes round the room, freezes him, kills two of his bodyguards and then him.
const boss = "general_graardor";
const plan = {
  stops: [[52, 45], [50, 52], [59, 53], [60, 44], [54, 41]], freezes: [30, 100], death: 150,
  hits: [[9, boss, 0], [15, boss, 40], [44, "sergeant_steelwill", 60], [52, "sergeant_steelwill", 68], [63, boss, 71], [80, "sergeant_grimspike", 20], [90, "sergeant_strongstack", 128], [120, boss, 60], [150, boss, 200]],
};
const seen = { landing: 0, bound: 0, styles: new Set(), compared: 0 };
let recorded;
for (const seed of [3, 8]) {
  const own = engineOf({ ...player, startPosition: undefined, encounterConfig: { kind: "general_graardor", options: {}, mechanics: {} } }, seed);
  const { text, states, draws } = writeGraardorFight(own, plan, { lastTick: plan.death + 8, landed });
  recorded ??= text;
  const recording = parseRecording(text);
  refuses(recording, landed - 1, "boss-not-seen");
  refuses(recording, landed + plan.death, "boss-dead");
  for (const { clips } of states) for (const clip of clips) seen.styles.add(clip);
  for (let T = 0; T < plan.death; T++) {
    const taken = takeOverRecording(recording, landed + T);
    assert.deepEqual([taken.kind, taken.tick], ["general_graardor", landed + T]);
    const { landing, graardor } = taken.config.encounterConfig.options.takeover;
    seen.landing += landing.length;
    seen.bound += graardor.bound ? 1 : 0;
    const engine = engineOf(taken.config, 11);
    const given = new Map();
    const play = follow(engine, plan, (tick) => {
      const n = given.get(tick) ?? 0;
      given.set(tick, n + 1);
      assert.ok(draws[tick]?.length > n, `taken over at ${T}: a draw on ${tick} the fight did not have`);
      return draws[tick][n];
    }, T);
    // What was played and hit on the tick itself is past.
    const still = ({ clips, hits, stepsOut, ...rest }) => rest;
    assert.deepEqual(still(stateOf(engine, T)), still(states[T]), `seed ${seed}: as taken over at ${T}`);
    for (let t = T + 1; t <= Math.min(T + playedOn, states.length - 1); t++) {
      play(t);
      if (states[t].stepsOut) break;
      // Where a shot already sent off lands with other hits, which hitsplat was its is not known.
      const sent = landing.filter(({ tick }) => tick === t - T).length;
      const compared = ({ hits, ...rest }) => ({ ...rest, hits: sent > 0 && sent < states[t].hits.length ? hits.length : hits });
      assert.deepEqual(compared(stateOf(engine, T)), compared(states[t]), `seed ${seed}, taken over at ${T}: on ${t}`);
      seen.compared++;
    }
  }
}
for (const clip of ["melee", "ranged"]) assert.ok(seen.styles.has(`${boss} ${clip}`), clip);
assert.ok(seen.landing > 40 && seen.bound > 40 && seen.compared > 4000);

{
  // His bodyguards come 4 ticks after him in the game: taken over before that, the run brings them in then.
  const isBefore = (line) => line.t < landed + 4;
  const lines = recorded.split("\n").map((raw) => JSON.parse(raw));
  const isGuard = (who) => who?.k === "npc" && who.id !== 2215;
  const late = lines.flatMap((line) => {
    if (line.e === "tick" && isBefore(line)) return [{ ...line, npcs: line.npcs.filter(({ who }) => !isGuard(who)) }];
    if (isGuard(line.who)) return line.e === "npc_spawn" ? [] : isBefore(line) ? [] : [line];
    return line.e === "proj" && isBefore(line) ? [] : [line];
  });
  const at = late.findIndex((line) => line.t === landed + 4);
  late.splice(at, 0, ...lines.filter((line) => line.e === "npc_spawn" && isGuard(line.who)).map((line) => ({ ...line, t: landed + 4 })));
  const taken = takeOverRecording(parseRecording(late.map((line) => JSON.stringify(line)).join("\n")), landed + 1);
  const engine = engineOf(taken.config, 1);
  const count = () => engine.worldState.getNpcs().length;
  const counts = [count()];
  for (let n = 0; n < 4; n++) {
    engine.advanceTick(engine.player().position);
    counts.push(count());
  }
  assert.deepEqual(counts, [1, 1, 1, 4, 4]);
}
console.log(`general graardor takeover: ok (${seen.compared} ticks)`);
