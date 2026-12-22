// Taking over a recording of Ocellus's fight (encounters/ocellus/takeover.js): at every tick of a fight played through
// (ocellus-recording.mjs), the ticks that follow the takeover against the same ticks uninterrupted, the run given the
// draws of chance the fight had. Needs no cache.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { writeColosseumRun } = await import("./colosseum-recording.mjs");
const { writeOcellusFight, stateOf, follow } = await import("./ocellus-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const engineOf = (config, encounterSeed) => {
  const engine = buildSimulationEngine({ ...config, objTypeLoader, combatSeed: 5 }, { encounterSeed });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, infiniteStamina: true });
  return engine;
};
const landed = 4, playedOn = 14;
const between = (points) => (tick) => {
  const next = points.findIndex(([at]) => at > tick);
  if (next < 0) return points.at(-1)[1];
  if (next === 0) return points[0][1];
  const [[from, a], [to, b]] = [points[next - 1], points[next]];
  return Math.max(1, Math.round(a + ((b - a) * (tick - from)) / (to - from)));
};
const player = takeOverRecording(parseRecording(writeColosseumRun().text), 10).config;
const plan = {
  broken: 262, censer: 300, bladeHit: 310, death: 790,
  hitpoints: between([[0, 2500], [30, 2500], [70, 1600], [160, 1500], [185, 600], [261, 300], [275, 300], [276, 5250], [392, 5000], [450, 3900], [530, 2600], [620, 1300], [790, 100]]),
};
const lastTick = plan.death + 15;
const own = engineOf({ ...player, startPosition: undefined, equipment: { cape: 6570, weapon: 4151 }, encounterConfig: { kind: "ocellus", options: {}, mechanics: {} } }, 3);
const { text, states, draws } = writeOcellusFight(own, plan, { lastTick, landed });
const recording = parseRecording(text);
assert.deepEqual([...new Set(states.map(({ phase }) => phase))].slice(0, 11), ["dormant", "waiting", "travel", "gather", "charge", "centre", "breaking", "broken", "blade", "void", "curses"]);
assert.equal(states[lastTick].destroyed.split(",").length, 3);
assert.equal(states[lastTick].boss, "gone");

const stages = new Set();
let held = 0;
for (let T = 0; T < plan.death; T++) {
  const taken = takeOverRecording(recording, landed + T);
  assert.deepEqual([taken.kind, taken.tick], ["ocellus", landed + T]);
  const engine = engineOf(taken.config, 11);
  const { stage, vine } = taken.config.encounterConfig.options.takeover;
  stages.add(stage);
  if (vine) held++;
  // When he charges is not drawn: it goes by his hitpoints.
  const play = follow(engine, plan, (what, tick, draw) => {
    const drawn = draw();
    return what === "charge" || what === "obliterate" ? drawn : (draws[what]?.[tick] ?? drawn);
  }, T);
  // What was drawn, played and hit on the tick itself is past.
  const still = ({ launches, tiles, hits, ...rest }) => rest;
  assert.deepEqual(still(stateOf(engine, T)), still(states[T]), `as taken over at ${T}`);
  for (let t = T + 1; t <= Math.min(T + playedOn, lastTick); t++) {
    play(t);
    assert.deepEqual(stateOf(engine, T), states[t], `taken over at ${T}: on ${t}`);
  }
}
assert.deepEqual([...stages], ["start", "travel", "blade", "void", "island"]);
assert.ok(held > 0, "taken over with the player held by a vine");

const refuses = (lines, tick, reason) => assert.throws(() => takeOverRecording(parseRecording(lines), tick), (error) => error instanceof RecordingError && error.reason === reason);
refuses(text, landed + plan.death, "boss-dead");
{
  // A player who died waits out the raid's fight in a corner of its map.
  const lines = text.split("\n").map((line) => {
    const each = JSON.parse(line);
    if (each.e !== "tick" || each.t < landed + 500) return line;
    const tile = { x: 64 * 64 + 1, y: 88 * 64 + 1, p: 1 };
    return JSON.stringify({ ...each, me: { ...each.me, ...tile, tile } });
  });
  refuses(lines.join("\n"), landed + 510, "player-dead");
}

console.log("ocellus takeover: ok");
