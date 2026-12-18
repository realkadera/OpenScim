// Xarth's rules (client/encounters/xarth/), each fought out in the engine on the
// trimmed cache: his script to the tick as the recording has it (a bolt every 4
// ticks from the 6th, the bombs after five, the charge 3 ticks on and the blast 3
// after that, the second phase after the third blast); the burn his bolts set (2 a
// stack every 4 ticks, at most 5, each group out 6 burns after its last stack); the fire's stack a tick; the bombs on the
// player's tile; the blast's quarter of the room and the pillars' shadows (fitted to
// the recording's blasts), a pillar broken by each blast; the second phase's shot,
// blocked by Protect from Missiles, and beside him now and then the swipe, with its bleed; the fire;
// the corpses that rise at the room's edge, walk to him and heal him twice what they
// have left, two heals bringing the blast; a water spell douses and binds one; his
// death; his setups are the wiki's (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { xarthDefinition, startAtSecondPhaseKey, blastNowCommand } = await import("../client/encounters/xarth/encounter.js");
const { inShadow, pillars } = await import("../client/encounters/xarth/ids.js");
const { isArenaTileWalkable } = await import("../client/engine/arena.js");

// --- the setups ----------------------------------------------------------------
const loadouts = xarthDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.equipment.weapon, 34715); // WIKI: the Obligator first
assert.ok(loadouts.max.inventory.includes(27610)); // WIKI: the Venator bow, for the corpses
assert.equal(loadouts.max.supplies.spellbook, "ancient"); // Ice Barrage, to freeze the corpses
assert.equal(loadouts.recorded.equipment.weapon, 29591); // OBS (REC): the recorder's Scorching bow

// --- the pillars' shadows, as the recording's blasts drew them ------------------------
// OBS (REC): the first blast, behind the south pillar (33,26): the tiles south of it that it did not reach, and
// those beside them that it did (its tile 35,26, in its shadow, is one of the fit's 5 misses: ids.js).
const south = pillars.find(({ id }) => id === "south").position;
for (const tile of [[33, 25], [34, 25], [35, 25], [34, 24], [35, 24], [36, 24], [34, 23], [35, 23], [36, 23]]) assert.ok(inShadow(south, tile), `shadowed ${tile}`);
for (const tile of [[32, 25], [36, 25], [37, 24], [32, 24], [37, 23], [36, 26], [35, 27]]) assert.ok(!inShadow(south, tile), `reached ${tile}`);

await prepareArena("xarth");
const BOSS = "xarth";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, mechanics = {}, equipment = { weapon: 20997 }, ammo = 11212, inventory = [], supplies = {} } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: "xarth", mechanics: { infiniteHealth: true, ...mechanics } },
      objTypeLoader,
      combatSeed: seed,
      inventory: inventory.map((id) => ({ id })),
      equipment,
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo }, ...supplies },
    });
  } finally {
    Math.random = random;
  }
};
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const clips = (engine, actorId = BOSS) =>
  engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations.filter((a) => a.actorId === actorId).map((a) => a.clipId));
const splats = (engine, type) => engine.getLastTickEvents().filter((event) => event.type === "hitsplat_spawned" && event.targetId === "player" && (!type || event.hitsplatType === type)).map((event) => event.amount);
// Ticks the engine to `until` (a world tick), noting the boss's clips by tick, the player standing on `tile`.
const record = (engine, until, { tile, each } = {}) => {
  const log = [];
  // Bounded: a fight that has ended ticks no more.
  for (let guard = 0; engine.worldState.tick < until && guard < 1000; guard++) {
    each?.(engine);
    tick(engine, tile);
    for (const clip of clips(engine)) log.push([engine.worldState.tick, clip]);
  }
  return log;
};

// --- his water weakness (WIKI: 85%) and demonbane vulnerability (WIKI: 80%), the engine's ---------
assert.deepEqual(boss(fight()).formulaStats.elementalWeakness, { element: "water", percent: 85 });
assert.equal(boss(fight()).formulaStats.demonbaneVulnerability, 0.8);

// --- his script ------------------------------------------------------------------------
{
  const engine = fight();
  assert.deepEqual(boss(engine).vitals, { hp: 2450, maxHp: 2450 }); // WIKI: team sizes 1 and 2
  const log = record(engine, 120, { tile: [24, 31] });
  // OBS (REC): bolts at +6, +10 ... +22 from the start (tick 1), the bombs +26, the charge +29, (the blast +32), bolts
  // from +37; the second round's bombs +57, the third's +88; the second phase's first shot +101.
  const at = (clip) => log.filter(([, c]) => c === clip).map(([t]) => t - 1);
  assert.deepEqual(at("magic").slice(0, 7), [6, 10, 14, 18, 22, 37, 41]);
  assert.deepEqual(at("bomb"), [26, 57, 88]);
  assert.deepEqual(at("charge"), [29, 60, 91]);
  assert.deepEqual(at("ranged").slice(0, 2), [101, 105]);
  assert.equal(at("spit")[0], 109); // OBS (REC): after two shots, the flame
  assert.equal(state(engine).phase, "two");
  assert.deepEqual(state(engine).pillars.map(({ state }) => state), ["scorched", "scorched", "scorched"]); // a pillar a blast
  assert.ok(state(engine).fires.length >= 7); // OBS (REC): 7 fires as the third blast goes off
}

// --- the burn --------------------------------------------------------------------------
{
  const engine = fight({ seed: 4 });
  const burns = [];
  while (engine.worldState.tick < 27) {
    tick(engine, [24, 31]);
    for (const amount of splats(engine, "burn")) burns.push([engine.worldState.tick, amount]);
  }
  assert.ok(burns.length >= 2, JSON.stringify(burns));
  assert.equal(burns[0][1], 1); // OBS (REC, the raids of three): a stack a bolt, 1 a stack
  assert.ok(burns.every(([, amount]) => amount >= 1 && amount <= 5), JSON.stringify(burns));
  for (let i = 1; i < burns.length; i++) assert.equal(burns[i][0] - burns[i - 1][0], 4); // OBS (REC): every 4 ticks
  for (let i = 1; i < burns.length; i++) assert.ok(burns[i][1] - burns[i - 1][1] <= 1); // a stack more at most a bolt
}

// --- the fire: a stack each tick on it, of its own -------------------------------------------
{
  const engine = fight({ seed: 6, mechanics: { [startAtSecondPhaseKey]: true } });
  tick(engine, [24, 31]);
  const [fire] = state(engine).fires;
  for (let i = 0; i < 12 && engine.getState().playerPosition.join() !== fire.join(); i++) tick(engine, fire);
  assert.deepEqual(engine.getState().playerPosition, fire);
  const before = state(engine).burnStacks;
  tick(engine, fire);
  tick(engine, fire);
  assert.ok(state(engine).burnStacks >= before + 2, JSON.stringify({ before, after: state(engine).burnStacks })); // OBS (REC, 3 of 3)
}

// --- the bombs, and the blast in the open -------------------------------------------------
{
  const engine = fight({ seed: 5 });
  const alight = [];
  const burnsBefore = [];
  const said = (e) => e.type === "game_message" && e.segments[0].text === "You have been set alight!";
  record(engine, 27, { tile: [24, 31], each: (e) => { if (e.getLastTickEvents().some(said)) alight.push(e.worldState.tick); if (splats(e, "burn").length) burnsBefore.push(e.worldState.tick); } }); // the bombs at 27, on his tile
  assert.ok(state(engine).blast);
  assert.equal(state(engine).blast.quadrant, "west"); // he stands west of Xarth
  assert.ok(state(engine).blast.bombs.some(([x, y]) => x === 24 && y === 31));
  let bombHit = [];
  let blastHit = [];
  const burns = [];
  let blastAt = null;
  while (engine.worldState.tick < 60) {
    tick(engine, [24, 31]);
    const events = engine.getLastTickEvents();
    const now = engine.worldState.tick;
    if (now === 31) bombHit = splats(engine, "damage");
    if (events.some((e) => e.type === "xarth_blast") && blastAt === null) {
      blastAt = now;
      blastHit = events.filter((e) => e.type === "hitsplat_spawned" && e.targetId === "player" && e.hitsplatType !== "burn").map((e) => e.amount);
    }
    if (blastAt !== null && now - blastAt <= 24) for (const amount of splats(engine, "burn")) burns.push([now - blastAt, amount]);
    if (events.some(said)) alight.push(now);
    if (blastAt === null && splats(engine, "burn").length) burnsBefore.push(now);
  }
  // OBS (REC, 14 hits): a bomb's 16 to 19, 4 ticks on.
  assert.ok(bombHit.length === 1 && bombHit[0] >= 16 && bombHit[0] <= 19, JSON.stringify(bombHit));
  // OBS (REC, 7 of 8 caught): the blast's 40 to 48; "You have been set alight!" on its tick (if no burn was on him).
  assert.ok(blastHit.length === 1 && blastHit[0] >= 40 && blastHit[0] <= 48, JSON.stringify(blastHit));
  // OBS (REC, 39 of 39): the message as a burn begins, with its first hit, or on the blast's tick.
  assert.equal(alight[0], burnsBefore.length ? burnsBefore[0] : blastAt, JSON.stringify({ alight, burnsBefore, blastAt }));
  // OBS (REC, 7 of 7 caught): its burn 4 ticks after it and every 4 from then; of 3 or more (WIKI, OBS: 3 stacks).
  assert.ok(burns.some(([after]) => after === 4), JSON.stringify(burns));
  assert.ok(burns.filter(([after]) => after >= 4).every(([, amount]) => amount >= 3), JSON.stringify(burns));
}

// --- behind a pillar the blast misses, and breaks it ---------------------------------------
{
  const engine = fight({ seed: 5 });
  record(engine, 27, { tile: [33, 23] }); // south of the south pillar: the quadrant his, in its shadow
  assert.equal(state(engine).blast.quadrant, "south");
  const hurt = [];
  while (engine.worldState.tick < 34) {
    const here = engine.getState().playerPosition;
    // Off the bombs: one tile along the shadow if he stands on one.
    const onBomb = state(engine).blast?.bombs.some(([x, y]) => x === here[0] && y === here[1]);
    tick(engine, onBomb ? [here[0] + 1, 23] : here);
    if (engine.worldState.tick === 33) hurt.push(...engine.getLastTickEvents().filter((e) => e.type === "hit_applied" && e.targetId === "player"));
  }
  assert.deepEqual(hurt.filter((hit) => hit.damage > 0 && hit.attackKind === "typeless" && !hit.noBlockAnimation), []);
  assert.deepEqual(state(engine).pillars.map(({ id, state }) => [id, state]).filter(([, s]) => s !== "intact").map(([id]) => id), ["south"]);
  // Broken, its ground is open (OBS (REC): a player on it 4 ticks after): he walks onto it; the north one stands, closed.
  for (let i = 0; i < 6 && engine.getState().playerPosition.join() !== "34,27"; i++) tick(engine, [34, 27]);
  assert.deepEqual(engine.getState().playerPosition, [34, 27]);
  assert.equal(isArenaTileWalkable(33, 36), false);
}
// Standing, a pillar closes its ground (CACHE: the Rubble's collision).
{
  const engine = fight({ seed: 5 });
  tick(engine, [24, 31]);
  assert.equal(isArenaTileWalkable(33, 26), false);
  assert.equal(isArenaTileWalkable(32, 26), true);
}

// --- the second phase: his shot, and the swipe beside him -----------------------------------
{
  const engine = fight({ seed: 6, mechanics: { [startAtSecondPhaseKey]: true } });
  engine.injectAction({ type: "protectionPrayer", prayer: "ProtectRange" });
  let shots = 0;
  const damage = [];
  while (engine.worldState.tick < 40) {
    tick(engine, [24, 31]);
    shots += clips(engine).filter((clip) => clip === "ranged").length;
    damage.push(...engine.getLastTickEvents().filter((e) => e.type === "hit_applied" && e.targetId === "player" && e.attackKind === "range_arrow").map((e) => e.damage));
  }
  assert.ok(shots >= 4);
  assert.ok(damage.length >= 3 && damage.every((amount) => amount === 0), JSON.stringify(damage)); // OBS (REC, 22 of 22)
  assert.ok(state(engine).fires.length >= 7);
}
{
  const engine = fight({ seed: 7, mechanics: { [startAtSecondPhaseKey]: true }, equipment: { weapon: 22325 }, ammo: null });
  engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
  let swipes = 0;
  let shots = 0;
  const bleeds = [];
  while (engine.worldState.tick < 160) {
    tick(engine, [29, 31]); // beside his west edge
    swipes += clips(engine).filter((clip) => clip === "melee").length;
    shots += clips(engine).filter((clip) => clip === "ranged").length;
    bleeds.push(...splats(engine, "bleed"));
  }
  // OBS (REC): beside him in his second phase, his shot too; a swipe one turn in two (22 of 41 recorded).
  assert.ok(swipes >= 3 && shots >= 3, JSON.stringify({ swipes, shots }));
  assert.ok(bleeds.length > 0 && bleeds.every((amount) => amount === 2)); // OBS (REC): a bleed of 2
}
// OBS (REC, 4 swipes and 3 shots): at his corner as beside him. And a swipe that hurts bleeds one time in three (7 of 21).
{
  const engine = fight({ seed: 8, mechanics: { [startAtSecondPhaseKey]: true }, equipment: { weapon: 22325 }, ammo: null });
  let swipes = 0;
  let shots = 0;
  let hurt = 0;
  let began = 0;
  while (engine.worldState.tick < 600) {
    tick(engine, [33, 29]); // off his south-east corner
    swipes += clips(engine).filter((clip) => clip === "melee").length;
    shots += clips(engine).filter((clip) => clip === "ranged").length;
    const events = engine.getLastTickEvents();
    hurt += events.filter((e) => e.type === "hit_applied" && e.targetId === "player" && e.attackKind === "melee_slash" && e.damage > 0).length;
    began += events.filter((e) => e.type === "game_message" && e.segments[0].text === "You have started bleeding!").length;
  }
  assert.ok(swipes >= 10 && shots >= 10, JSON.stringify({ swipes, shots }));
  assert.ok(began > 0 && began < hurt * 0.6, JSON.stringify({ began, hurt }));
}
// OBS (REC, 1 swipe and 1 bolt): beside him in the first phase a swipe is not sure either.
{
  let swipes = 0;
  let bolts = 0;
  for (const seed of [11, 12, 13, 14]) {
    const engine = fight({ seed });
    const log = record(engine, 24, { tile: [29, 31] });
    swipes += log.filter(([, clip]) => clip === "melee").length;
    bolts += log.filter(([, clip]) => clip === "magic").length;
  }
  assert.ok(swipes >= 3 && bolts >= 3, JSON.stringify({ swipes, bolts }));
}

// --- the corpses ---------------------------------------------------------------------------
{
  const engine = fight({ seed: 8, mechanics: { [startAtSecondPhaseKey]: true } });
  engine.setBossHp(1000);
  let spitAt = null;
  let risen = null;
  let healed = 0;
  let blast = false;
  let bombs = false;
  const walked = new Map();
  let absorbs = 0;
  while (engine.worldState.tick < 130) {
    tick(engine, [24, 31]);
    if (spitAt === null && clips(engine).includes("spit")) spitAt = engine.worldState.tick;
    const corpse = [...engine.worldState.actors.values()].find((actor) => actor.id.startsWith("xarth-corpse"));
    if (corpse && risen === null) {
      risen = { tick: engine.worldState.tick, position: [...corpse.position] };
    } else if (corpse && risen.tick === engine.worldState.tick - 1) {
      // A tile a tick, taken in its own turn: the scene sees it walk (its previous tile is the one it left).
      assert.equal(Math.max(Math.abs(corpse.position[0] - risen.position[0]), Math.abs(corpse.position[1] - risen.position[1])), 1);
      assert.deepEqual(corpse.previousPosition, risen.position);
    }
    for (const actor of engine.worldState.actors.values()) {
      if (!actor.id.startsWith("xarth-corpse") || !actor.alive) continue;
      const path = walked.get(actor.id) ?? [];
      if (!path.length || path.at(-1).join() !== actor.position.join()) path.push([...actor.position]);
      walked.set(actor.id, path);
    }
    healed += engine.getLastTickEvents().filter((e) => e.type === "hitsplat_spawned" && e.targetId === BOSS && e.hitsplatType === "heal").map((e) => e.amount).reduce((a, b) => a + b, 0);
    if (clips(engine).includes("charge")) blast = true;
    if (clips(engine).includes("bomb")) bombs = true;
    absorbs += engine.getLastTickEvents().filter((e) => e.type === "inferno_visual").flatMap((e) => e.animations).filter((a) => a.actorId.startsWith("xarth-corpse") && a.clipId === "absorb").length;
  }
  assert.equal(risen.tick - spitAt, 3); // OBS (REC, 12 of 12)
  // OBS (REC, 10 of 10): each stops beside a side of him, not at a corner, and its last steps are the diagonal ones.
  for (const [id, path] of walked) {
    const [x, y] = path.at(-1);
    assert.ok((x >= 30 && x <= 32) || (y >= 30 && y <= 32), `${id} stopped at ${x},${y}`);
    const diagonal = path.slice(1).map((tile, i) => tile[0] !== path[i][0] && tile[1] !== path[i][1]);
    assert.ok(diagonal.indexOf(true) < 0 || diagonal.slice(diagonal.indexOf(true)).every(Boolean), `${id}: ${JSON.stringify(path)}`);
  }
  assert.ok([23, 39].includes(risen.position[0]) || [23, 39].includes(risen.position[1]), JSON.stringify(risen)); // the room's edge
  assert.ok(healed >= 2 * 124 && healed % 124 === 0, String(healed)); // WIKI: twice what each has left (62), each that reached him
  assert.ok(blast, "two heals bring the blast on (WIKI)");
  assert.ok(!bombs, "his charge, no bombs before it (OBS)");
  assert.equal(absorbs * 124, healed); // OBS (REC): each heal with its animation (15005)
}
{
  // A water spell on a corpse: doused (16688), "Argh!", bound; it stands where it was struck.
  const engine = fight({ seed: 9, mechanics: { [startAtSecondPhaseKey]: true }, equipment: { weapon: 21006 }, ammo: null, inventory: [555, 556, 21880], supplies: { spellbook: "standard" } });
  let corpse = null;
  while (!corpse && engine.worldState.tick < 40) {
    tick(engine, [24, 31]);
    corpse = [...engine.worldState.actors.values()].find((actor) => actor.id.startsWith("xarth-corpse") && actor.alive);
  }
  assert.ok(corpse);
  engine.injectAction({ type: "manualCast", targetId: corpse.id, spellName: "Water Surge" });
  let said = false;
  for (let i = 0; i < 6 && corpse.npcTypeId !== 16688; i++) {
    tick(engine, [24, 31]);
    said ||= engine.getLastTickEvents().some((e) => e.type === "overhead_text" && e.overheadText === "Argh!");
  }
  assert.equal(corpse.npcTypeId, 16688);
  assert.ok(said);
  const there = [...corpse.position];
  tick(engine, [24, 31]);
  tick(engine, [24, 31]);
  assert.deepEqual(corpse.position, there); // bound
}

// --- the debug action, and his death ---------------------------------------------------------
{
  const engine = fight({ seed: 10, mechanics: { [startAtSecondPhaseKey]: true } });
  record(engine, 12, { tile: [24, 31] });
  engine.injectAction({ type: "encounterCommand", command: blastNowCommand });
  const log = record(engine, 40, { tile: [24, 31] });
  // As two heals bring it on: his charge, no bombs.
  assert.ok(log.some(([, clip]) => clip === "charge") && !log.some(([, clip]) => clip === "bomb"));
  // OBS (REC, 2 of 2): his next attack 10 ticks after the charge (7 after the blast).
  const chargeAt = log.find(([, clip]) => clip === "charge")[0];
  assert.equal(log.find(([at, clip]) => at > chargeAt && clip !== "charge")[0], chargeAt + 10);
  engine.setBossHp(0);
  for (let i = 0; i < 12; i++) tick(engine, [24, 31]);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
}
console.log("xarth rules: ok");
