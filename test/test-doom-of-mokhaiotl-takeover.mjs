// Taking over a recorded fight with the Doom of Mokhaiotl (encounters/doom-of-mokhaiotl/takeover.js,
// DoomEncounter.restore), on a made-up recording of a run (doom-of-mokhaiotl-recording.mjs): what is read back at each
// moment, and it playing on from there.
import assert from "node:assert/strict";
import { installHooks } from "../tools/determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, RecordingError } = await import("../client/engine/gameRecording.js");
const { takeOverRecording } = await import("../client/engine/recordingTakeover.js");
const { delveOfMessage } = await import("../client/encounters/doom-of-mokhaiotl/takeover.js");
const { writeDoomRun, writeDoomFirstDelve, ids, delve5 } = await import("./doom-of-mokhaiotl-recording.mjs");

const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const run = parseRecording(writeDoomRun().text);
const first = parseRecording(writeDoomFirstDelve().text);
// The run with delve 5's second eye and his surfacing a tick late (270, 279), as the game has them where a zoom runs
// long (OBS): the burrow goes on from the eyes the recording has shown.
function lateEye(text) {
  const lines = text.trim().split("\n").map((line) => JSON.parse(line));
  for (const line of lines) {
    const eye = line.e === "gfx" && line.id === 3416 && line.t === delve5.eyes[1];
    const surfacing = (line.e === "npc_changed" || (line.e === "anim" && line.a === 12418)) && line.t === delve5.surfaced;
    if (eye || surfacing) Object.assign(line, { t: line.t + 1, c: line.c + 30 });
  }
  lines.sort((a, b) => a.t - b.t || (a.e === "tick") - (b.e === "tick"));
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}
const late = parseRecording(lateEye(writeDoomRun().text));
// The run with his health bar on tick T's line.
function withBar(text, T, now) {
  return text.trim().split("\n").map((line) => {
    const parsed = JSON.parse(line);
    if (parsed.e !== "tick" || parsed.t !== T) return line;
    for (const npc of parsed.npcs ?? []) if (npc.who?.i === 500) npc.hp = [now, 120];
    return JSON.stringify(parsed);
  }).join("\n") + "\n";
}
const BOSS = "doom";
function playOn(T, count = 0, recording = run) {
  const taken = takeOverRecording(recording, T);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: 5 }, { encounterSeed: 7 });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const events = [];
  for (let n = 1; n <= count; n++) {
    engine.advanceTick(taken.config.startPosition);
    events.push(engine.getLastTickEvents());
  }
  return { taken, takeover: taken.config.encounterConfig.options.takeover, engine, encounter: engine.encounter, boss: () => engine.worldState.actors.get(BOSS), events };
}
const clipsOf = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual").flatMap((event) => (event.animations ?? []).filter((a) => a.actorId === BOSS).map((a) => a.clipId));
const firstClip = (events, clips) => {
  const n = events.findIndex((tickEvents) => clipsOf(tickEvents).some((clip) => clips.includes(clip)));
  return n < 0 ? null : n + 1;
};
const hitsFrom = (engine, source) => engine.damageHistory.filter((hit) => hit.source === source).map((hit) => hit.tick);
const actorsOf = (engine, prefix) => [...engine.worldState.actors.keys()].filter((id) => id.startsWith(prefix));

assert.equal(delveOfMessage("@mes_hl_red@Delve level: 4"), 4);
assert.equal(delveOfMessage("@mes_hl_red@Delve level: 8+ (9)"), 9);
assert.equal(delveOfMessage("Delve level: 4 duration: @mes_hl_red@1:49. Personal best: @mes_hl_red@1:02"), null);

{
  // 5: into delve 4 (2), before he surfaces (8): the delve from its start, the player where the recording has him.
  const { taken, takeover } = playOn(5);
  assert.equal(taken.kind, "doom_of_mokhaiotl_deep");
  assert.deepEqual([takeover.begun, takeover.delve, takeover.larvaCharge], [false, 4, 0]);
  assert.ok(taken.notes.includes("delve-not-begun"));
  assert.deepEqual(taken.config.startPosition, [31, 28]);
}

{
  // 20: two orbs (14, 19), the second in the air (it lands on 25); a magic larva crawling in; his next turn on 24;
  // hit three times (540); the acid of the hit on 20 on its way, east.
  const { taken, takeover, encounter, engine, boss } = playOn(20);
  assert.ok(taken.notes.includes("larva-charge")); // the recording starts at delve 4: the charge before it unknown
  assert.deepEqual([takeover.delve, takeover.hp, takeover.phase, takeover.nextAt, takeover.orbsSinceRock, takeover.turnsSinceWave], [4, 540, "attacks", 4, 2, 2]);
  assert.deepEqual(takeover.shots, [{ style: "range", landsAt: 5, rock: false }]);
  assert.deepEqual(takeover.acid.direction, [1, 0]);
  assert.deepEqual([takeover.acid.pools.length, takeover.acid.onWay.length], [3, 3]);
  assert.deepEqual(takeover.larvae.map(({ npcTypeId, tile, hp, style, movedAt, spawnedAt }) => [npcTypeId, tile, hp, style, movedAt, spawnedAt]), [[ids.magicLarva, [31, 25], 2, "magic", 0, -1]]);
  assert.equal(boss().vitals.hp, 540);
  assert.equal(encounter.rules.delve, 4);
  assert.deepEqual(actorsOf(engine, "doom-larva-"), ["doom-larva-0"]);
  assert.deepEqual(engine.worldState.actors.get("doom-larva-0").overheadPrayers, ["melee", "range"]);
}

{
  // 29: a rock thrown (24), to burst on 31 and stand on 34 on the player's tile, its orbs landing 37 to 39; his melee
  // charge (26) fires on 39, the beam on the player on 40; his next orb 5 ticks after, on 44.
  const { takeover, engine, encounter, events } = playOn(29, 16);
  assert.deepEqual(takeover.charge, { firesAt: 10 });
  assert.deepEqual(takeover.throws, [{ burstAt: 2, style: "range", at: [31, 34], index: 0 }]);
  assert.equal(takeover.orbsLandAt, 10);
  assert.ok(encounter.rocks.has([31, 28]));
  assert.deepEqual(hitsFrom(engine, "Beam"), [11]);
  assert.equal(firstClip(events, ["beamFire"]), 10);
  assert.equal(firstClip(events, ["orb", "rockThrow", "tongue"]), 15);
  assert.equal(playOn(29, 4).encounter.rocks.standing.size, 0);
}

{
  // 32: the rock burst (31): it stands on 34 where the player was; 36: its three orbs in the air.
  const { takeover } = playOn(32);
  assert.deepEqual(takeover.landings.map(({ landAt, marked, pieces }) => [landAt, marked, pieces.length]), [[2, [31, 28], 4]]);
  const later = playOn(36, 3);
  assert.deepEqual(later.takeover.shots.map(({ landsAt, rock }) => [landsAt, rock]), [[1, true], [2, true], [3, true]]);
  assert.deepEqual(later.takeover.rocks, [[31, 28]]);
  assert.deepEqual(later.taken.config.startPosition, [32, 28]);
  assert.equal(later.engine.damageHistory.filter((hit) => hit.source === "Doom of Mokhaiotl").length, 3);
}

{
  // 39: the beam fired: it hits next tick.
  const { takeover, engine } = playOn(39, 1);
  assert.deepEqual([takeover.pending, takeover.charge, takeover.nextAt], [["beam"], null, 5]);
  assert.deepEqual(hitsFrom(engine, "Beam"), [1]);
}

{
  // 45: the shield raised (44), up on 46; the larva reached him on 45 (the charge 1, his heal).
  const { takeover, encounter } = playOn(45, 1);
  assert.deepEqual([takeover.phase, takeover.raiseAt, takeover.shieldUsed, takeover.turnsSinceWave, takeover.larvaCharge], ["raising", 1, true, 4, 1]);
  assert.deepEqual([encounter.phase, encounter.shield.up, encounter.shield.points], ["shield", true, 500]);
}

{
  // 50: the shield up (46), a demonbane hit on 48: 400 points, the beam's charge restarted (it fires on 65 if no
  // demonbane hit comes); its first larva on 51.
  const { takeover, encounter, events } = playOn(50, 16);
  assert.deepEqual(takeover.shield, { points: 400, stored: 0, raisedAt: -4, firesAt: 15, cancelledAt: -2, lastLarvaAt: null });
  assert.equal(firstClip(events, ["beamFire"]), 15);
  assert.equal(encounter.phase, "attacks");
  assert.deepEqual(actorsOf(playOn(50, 1).engine, "doom-larva-"), ["doom-larva-0"]);
  // 60: 100 points left; a larva killed meanwhile (57) stored for him.
  const late = playOn(60).takeover.shield;
  assert.deepEqual([late.points, late.stored, late.lastLarvaAt], [100, 3, -1]);
}

{
  // 66: the shield gone (65) and his free orb: it does not count towards the earth; his next on 70.
  const { takeover } = playOn(66);
  assert.deepEqual([takeover.phase, takeover.orbsSinceRock, takeover.attacksMade, takeover.turnsSinceWave, takeover.nextAt], ["attacks", 1, 4, 4, 4]);
}

{
  // 113: his eleventh turn done (110): his next (115) brings the earth, up on 116.
  const { takeover } = playOn(113);
  assert.deepEqual([takeover.turnsSinceWave, takeover.nextAt], [11, 2]);
  assert.equal(actorsOf(playOn(113, 2).engine, "doom-earth-").length, 0);
  assert.ok(actorsOf(playOn(113, 3).engine, "doom-earth-").length >= 19);
}

{
  // 124: the earth up (116), two destroyed (121, 123): the earthen shield walking to the first; the rest goes on 125;
  // the shockwaves land on 137 and 139, his attacks held from 131 to 140.
  const { takeover, engine, events } = playOn(124, 17);
  const wave = takeover.shockwave;
  assert.deepEqual([wave.at, wave.active, wave.earth.length, wave.shieldSpawned], [-8, true, 23, true]);
  assert.deepEqual(wave.earthenShield, { tile: [28, 26], movedAt: 0, to: [26, 28], spawnedAt: -1 });
  assert.deepEqual(hitsFrom(engine, "Shockwave").filter((tick) => tick > 0), [13, 15]);
  assert.equal(actorsOf(engine, "doom-earth-").length, 0);
  assert.equal(actorsOf(playOn(124).engine, "doom-earth-").length, 23);
  assert.equal(firstClip(events, ["areaCharge"]), 7);
}

// Dead (176): nothing to take over until the next delve.
{
  // 20 (540 by the hitsplats) with his bar: one that agrees (108) changes nothing; one short of the hitsplats (105:
  // 525 to 529) wins, as where a larva's burst broke his shield with more than it had left; one of 0 never does.
  const hpWith = (now) => takeOverRecording(parseRecording(withBar(writeDoomRun().text, 20, now)), 20).config.encounterConfig.options.takeover.hp;
  assert.deepEqual([hpWith(108), hpWith(105), hpWith(0)], [540, 529, 540]);
}

assert.throws(() => takeOverRecording(run, 180), (error) => error instanceof RecordingError && error.reason === "boss-dead");

{
  // 190: into delve 5 (189), before he surfaces: the larva charge of the run carried.
  const { takeover } = playOn(190);
  assert.deepEqual([takeover.begun, takeover.delve, takeover.larvaCharge], [false, 5, 1]);
}

{
  // 249: the shield broken (247): the rocks fall (standing on 253), he burrows on 252, his eyes on 255 and 269 (the
  // simulator's), he surfaces on 278.
  const { takeover, encounter, boss, events } = playOn(249, 30);
  assert.deepEqual([takeover.phase, takeover.burrow.at, takeover.burrow.burrowed, takeover.burrow.fallingRocks.length], ["burrow", -2, false, 5]);
  assert.equal(firstClip(events, ["emerge"]), 29);
  assert.equal(encounter.phase, "attacks");
  assert.equal(boss().npcTypeId, ids.doom);
  const before = playOn(249, 3);
  assert.equal(before.boss().npcTypeId, ids.burrowed);
  assert.equal(before.encounter.rocks.standing.size, 1);
  assert.equal(playOn(249, 4).encounter.rocks.standing.size, 6);
}

{
  // 257: burrowed, the eye on 37,31 (255): he zooms there on 258 and 259; hit on 254, his beam's charge from then.
  const { takeover, boss } = playOn(257, 2);
  assert.deepEqual(takeover.burrow.zoom, { to: [35, 29], setsOff: 1, arrivedAt: null, trampled: false, orbs: [], maybeOrbAt: null });
  assert.deepEqual([takeover.burrow.chargeFrom, takeover.hp, takeover.boss.burrowed], [-3, 413, true]);
  assert.deepEqual(boss().position, [35, 29]);
  assert.deepEqual(playOn(257, 1).boss().position, [33, 31]);
}

{
  // A second eye a tick after the simulator's (270, not 269): taken over on 269 the eye still comes, on 270, and he
  // surfaces 9 after it; taken over on 278, past the simulator's surfacing, he still surfaces, on 279.
  const eye = playOn(269, 12, late);
  assert.deepEqual(eye.takeover.burrow.eyes, [-14]);
  assert.equal(firstClip(eye.events, ["emerge"]), 10);
  const surfacing = playOn(278, 2, late);
  assert.deepEqual(surfacing.takeover.burrow.eyes, [-23, -8]);
  assert.equal(firstClip(surfacing.events, ["emerge"]), 1);
}

{
  // 280: surfaced (278): his attack on 283, the earth on 284.
  const { takeover, engine, events } = playOn(280, 4);
  assert.deepEqual([takeover.phase, takeover.nextAt, takeover.earthAt, takeover.orbsSinceRock], ["attacks", 3, 4, null]);
  assert.deepEqual(takeover.boss.tile, [35, 29]);
  assert.equal(firstClip(events, ["orb", "rockThrow", "tongue"]), 3);
  assert.ok(actorsOf(engine, "doom-earth-").length >= 19); // the simulator's own earth, 19 to 28
  assert.equal(actorsOf(playOn(280, 3).engine, "doom-earth-").length, 0);
}

{
  // 300: the shockwaves (284) to land on 305, 307 and 309; the rock of 293 to stand on 302 on 40,30, where the player
  // stood before stepping onto a piece of it (39,29) as it burst.
  const { takeover, engine } = playOn(300, 10);
  assert.deepEqual([takeover.shockwave.at, takeover.shockwave.active], [-16, true]);
  assert.deepEqual(takeover.landings.map(({ landAt, marked }) => [landAt, marked]), [[2, [40, 30]]]);
  assert.deepEqual(hitsFrom(engine, "Shockwave").filter((tick) => tick > 0), [5, 7, 9]);
}

assert.throws(() => takeOverRecording(run, 320), (error) => error instanceof RecordingError && error.reason === "boss-dead");

{
  // Delve 1's room: its own kind. 16: his charge (14) after the rock (12); 19: cut short by the player (18), his next
  // attack 8 - 1 ticks after it, on 25.
  const { taken, takeover } = playOn(16, 0, first);
  assert.equal(taken.kind, "doom_of_mokhaiotl");
  assert.deepEqual([takeover.delve, takeover.charge, takeover.throws[0].burstAt], [1, { firesAt: 11 }, 3]);
  const cut = playOn(19, 6, first);
  assert.deepEqual([cut.takeover.charge, cut.takeover.nextAt], [null, 6]);
  assert.ok(cut.taken.notes.includes("punish"));
  assert.equal(firstClip(cut.events, ["orb", "rockThrow", "tongue"]), 6);
}

console.log("Doom of Mokhaiotl takeover: ok");
