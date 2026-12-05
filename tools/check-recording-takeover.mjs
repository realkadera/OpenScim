// Checks a takeover (client/engine/recordingTakeover.js) against real game recordings: at every tick of each
// recording it takes the fight over, plays on with the player walking where the recording has them, unhurt, and
// compares what the run does next with what the game did. Recordings are the Outside plugin's or Encounter
// Recorder's .jsonl.gz files (format 6); they are game data and never committed, so this runs on your own.
//
//   node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...
//
// For Vardorvis, per tick taken over, the first of each within 12 ticks:
//   slot    his next slash, strangle or dart
//   set     the next axe set's tendrils (not counted where either the game or the run had a strangle instead)
//   bleed   the bleed's hits within 5 ticks
//   spikes  the spikes within 5 ticks of the cracks under way, on a player standing where the game's stood
//   heads   the heads' gazes within 5 ticks
// A difference is not always the takeover's: where the game does what the simulator does not model, every tick
// before it differs (his slot after darts, an axe set due on his slot). Refusals are counted by reason.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { installHooks } from "./determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording } = await import("../client/engine/gameRecording.js");
const { takeOverRecording, localTileOf } = await import("../client/engine/recordingTakeover.js");
const { encounterRegistry } = await import("../client/encounters/registry.js");

const verbose = process.argv.includes("--verbose");
const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!files.length) {
  console.error("usage: node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...");
  process.exit(2);
}
const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const window = 12, shortWindow = 5;
const ids = { boss: 12223, tendril: 12225 };
const anims = { slash: 10340, dart: 10341, strangleStart: 10342 };
const totals = {};
const count = (name, same, detail) => {
  totals[name] ??= { same: 0, all: 0, differ: [] };
  totals[name].all++;
  if (same) totals[name].same++;
  else totals[name].differ.push(detail);
};
const refused = {};

for (const file of files) {
  const text = file.endsWith(".gz") ? gunzipSync(readFileSync(file)).toString("utf8") : readFileSync(file, "utf8");
  const recording = parseRecording(text);
  const name = file.split(/[\\/]/).at(-1);
  const lines = recording.lines;
  const ticks = new Map(lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const bossAnims = lines.filter((line) => line.e === "anim" && line.who?.id === ids.boss).map((line) => [line.t, line.a]);
  const sets = [...new Set(lines.filter((line) => line.e === "npc_spawn" && line.who?.id === ids.tendril).map((line) => line.t))];
  const meHits = lines.filter((line) => line.e === "hit" && line.who?.k === "me");
  for (let T = recording.firstTick; T <= recording.lastTick - window; T++) {
    let taken;
    try {
      taken = takeOverRecording(recording, T);
    } catch (error) {
      refused[error.reason ?? error.message] = (refused[error.reason ?? error.message] ?? 0) + 1;
      continue;
    }
    const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
    const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
    const takeover = taken.config.encounterConfig.options.takeover;
    const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    const run = { slot: null, set: null, strangle: false, bleed: [], spikes: [], heads: [] };
    for (let n = 1; n <= window; n++) {
      engine.advanceTick(meAt(T + n) ?? engine.player().position);
      const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations.map((a) => a.actorId + " " + a.clipId));
      if (run.slot === null && clips.some((clip) => ["vardorvis attack", "vardorvis strangleStart", "vardorvis dash"].includes(clip))) run.slot = T + n;
      if (run.set === null && clips.some((clip) => clip.endsWith(" rise"))) run.set = T + n;
      if (engine.encounter.strangleDue || engine.encounter.held) run.strangle = true;
      if (n <= shortWindow)
        for (const hit of engine.damageHistory.filter((hit) => hit.tick === n)) {
          if (hit.source === "Vardorvis' bleed") run.bleed.push(T + n);
          if (hit.source === "Vardorvis' spikes") run.spikes.push(T + n);
          if (hit.source === "Vardorvis' head") run.heads.push(T + n);
        }
    }
    const within = (t) => (t !== null && t !== undefined && t <= T + window ? t : null);
    const at = `${name} ${T}`;
    if (takeover.fightStart !== null) {
      const slot = within(bossAnims.find(([t, a]) => t > T && Object.values(anims).includes(a))?.[0]);
      count("slot", slot === run.slot, `${at}: game ${slot}, run ${run.slot}`);
      const strangled = bossAnims.some(([t, a]) => t > T && t <= T + window && a === anims.strangleStart) || run.strangle;
      const set = within(sets.find((t) => t > T));
      if (!strangled) count("set", set === run.set, `${at}: game ${set}, run ${run.set}`);
    }
    const game = (type) => meHits.filter((hit) => hit.t > T && hit.t <= T + shortWindow && hit.type === type).map((hit) => hit.t);
    if (takeover.bleed) count("bleed", String(game(67)) === String(run.bleed), `${at}: game ${game(67)}, run ${run.bleed}`);
    if (takeover.cracks.length) {
      const due = takeover.cracks.filter((crack) => crack.tick <= shortWindow && crack.tiles.some((tile) => String(tile) === String(meAt(T + crack.tick - 1)))).map((crack) => T + crack.tick);
      count("spikes", String(due) === String(run.spikes), `${at}: due ${due}, run ${run.spikes}`);
    }
    if (takeover.heads.length) {
      const due = takeover.heads.flatMap((head) => head.impacts.map((impact) => T + impact.impactTick)).filter((t) => t <= T + shortWindow).sort((a, b) => a - b);
      count("heads", String(due) === String([...run.heads].sort((a, b) => a - b)), `${at}: due ${due}, run ${run.heads}`);
    }
  }
}
for (const [name, { same, all, differ }] of Object.entries(totals)) {
  console.log(`${name.padEnd(7)} ${same} of ${all} the same`);
  if (verbose) for (const line of differ) console.log("        " + line);
}
console.log("refused " + (Object.entries(refused).map(([reason, n]) => `${reason} ${n}`).join(", ") || "none"));
