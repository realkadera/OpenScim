// A recording made while Yama's Forfeit Breath contract had its own Infinite
// Stamina toggle keeps that setting as the global Infinite Run Energy when it is
// rebuilt (Take Over, Practice), when its frames play, and when its run restarts
// (engine/bootstrap.js, engine/replay.js). The contract's drain and its
// StaminaDepleted failure stay off, and the kill is still an assisted one.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { applyReplayFrame } = await import("../client/engine/replay.js");
const { newRun, observeTick } = await import("../client/combatAchievements/runs.js");

const kind = "yama_p3_forfeit_breath";
const legacy = { infiniteHealth: true, infiniteStamina: true };
const halfEnergy = 5000;

await prepareArena(kind);
const engine = engineModule.createSimulationEngine({
  encounterConfig: { kind, mechanics: {} },
  objTypeLoader,
  combatSeed: 3,
  inventory: new Array(28).fill(null),
  equipment: {},
  combatSupplies: engineModule.createEmptyCombatSupplies(),
  attackStylePerCategory: {},
});
if (engine.getState().introActive) engine.completeIntro();

// As a recording of that time reads: the old key in its bootstrap and in every frame.
const recording = engine.getEngineRunConfig();
recording.bootstrap.mechanicsConfig = { ...legacy };
const frameOf = (input) => ({ input, actions: [], events: engine.getLastTickEvents(), state: { ...engine.getState(), mechanicsConfig: { ...legacy } } });
const here = (subject) => [...subject.player().position];
const frames = [frameOf(null)];
for (let tick = 0; tick < 5; tick++) {
  const input = here(engine);
  engine.advanceTick(input);
  frames.push(frameOf(input));
}

const assertMigrated = (mechanics, where) => {
  assert.equal(mechanics.infiniteRunEnergy, true, `${where}: Infinite Run Energy on`);
  assert.equal(Object.hasOwn(mechanics, "infiniteStamina"), false, `${where}: the old key gone`);
};
// Half energy and a few ticks of the contract: the drain and its failure stay off.
const assertEnergyKept = (subject, where) => {
  subject.player().runEnergy = { ...subject.player().runEnergy, energy: halfEnergy };
  const run = newRun(kind, subject.getState().currentTick);
  for (let tick = 0; tick < 10; tick++) {
    subject.advanceTick(here(subject));
    observeTick(run, subject, subject.getLastTickEvents(), null);
  }
  assert.equal(subject.failedCondition, null, `${where}: no StaminaDepleted`);
  assert.ok(subject.player().runEnergy.energy >= halfEnergy, `${where}: energy kept (${subject.player().runEnergy.energy})`);
  assert.ok(run.assisted.has("infinite run energy"), `${where}: assisted by Infinite Run Energy`);
};

// Rebuilt at its last frame: the bootstrap and every frame's update carry the new key.
const rebuilt = engineModule.rebuildEngineAtReplayFrame(recording, frames, frames.length - 1, objTypeLoader);
assert.ok(rebuilt, "the old recording rebuilds");
assertMigrated(rebuilt.mechanicsConfig, "rebuild");
assertEnergyKept(rebuilt, "rebuild");

// A frame of the old recording played on an engine whose toggle is off turns it back on.
rebuilt.setMechanicsConfig({});
assert.notEqual(rebuilt.mechanicsConfig.infiniteRunEnergy, true);
applyReplayFrame(rebuilt, frames.at(-1));
assertMigrated(rebuilt.mechanicsConfig, "frame update");

// Restarted from the recording (Practice's restart).
rebuilt.setMechanicsConfig({});
rebuilt.reset(undefined, recording);
if (rebuilt.getState().introActive) rebuilt.completeIntro();
assertMigrated(rebuilt.mechanicsConfig, "restart");
assertEnergyKept(rebuilt, "restart");

// Without the aid the same contract drains and fails: the old key alone no longer counts.
const bare = engineModule.rebuildEngineAtReplayFrame(
  { ...recording, bootstrap: { ...recording.bootstrap, mechanicsConfig: { infiniteHealth: true } } },
  frames.map((frame) => ({ ...frame, state: { ...frame.state, mechanicsConfig: { infiniteHealth: true } } })),
  frames.length - 1,
  objTypeLoader,
);
bare.player().runEnergy = { ...bare.player().runEnergy, energy: 50 };
bare.advanceTick(here(bare));
assert.equal(bare.failedCondition, "StaminaDepleted");

// A recording that already has the new key, or has the old one off, is left as it is.
const { migrateLegacyMechanics } = await import("../client/engine/bootstrap.js");
assert.deepEqual(migrateLegacyMechanics({ infiniteStamina: false }), {});
assert.deepEqual(migrateLegacyMechanics({ infiniteStamina: true, infiniteRunEnergy: false }), { infiniteRunEnergy: false });
const current = { infiniteRunEnergy: true };
assert.equal(migrateLegacyMechanics(current), current);

console.log("An old Forfeit Breath recording keeps Infinite Run Energy through rebuild, frames and restart");
process.exit(0);
