// Dreadnoth the Jellied's rules (client/encounters/dreadnoth/), each fought out in
// the engine on the trimmed cache: his hitpoints (the raid's minimum scale); he
// walks a tile every 2 ticks and swings at the player beside him every 4, up to
// 30 through Protect from Melee; below 85%, 65% and 45% his special of one, two
// and three slams 6 ticks apart, each a room-wide hit a tick on (Protect from
// Melee stops it), three pools by him and three projectiles (Protect from
// Missiles stops them), and six Jellies 8 ticks after the last slam, before he
// walks again 2 ticks later; a Jelly's blocked hit drains a prayer point, and it
// leaves a pool where it dies; a pool hurts 6 to 8 a tick; below 25%,
// "*glub glub*" and a jump every 8 ticks, up to 5 tiles, landing 3 ticks later:
// a player still under him crushed and he healed, a Jelly under him absorbed;
// dead, seven Jellies at 37 rise on his tiles and the room is won when they die;
// his offensive levels drained at most by half; his setups (loadouts.js).
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { dreadnothDefinition } = await import("../client/encounters/dreadnoth/encounter.js");

// --- the setups ----------------------------------------------------------------
const loadouts = dreadnothDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.equipment.weapon, 34681); // WIKI: the Ascension crossbows, his first weapon off melee
assert.equal(loadouts.max.inventory[0], 34715); // WIKI: the Obligator, for the enrage
assert.ok(loadouts.max.inventory.includes(29591)); // WIKI: the Scorching bow's bind
assert.equal(loadouts.recorded.equipment.weapon, 28922); // OBS: the Tonalztics of Ralos into the room
assert.equal(loadouts.budget.equipment.weapon, 12926); // WIKI: the Toxic blowpipe

await prepareArena("dreadnoth");
const BOSS = "dreadnoth";
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, mechanics = {}, equipment = { weapon: 20997 }, ammo = 11212 } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: "dreadnoth", mechanics: { infiniteHealth: true, ...mechanics } },
      objTypeLoader,
      combatSeed: seed,
      inventory: [],
      equipment,
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), equippedAmmo: ammo === null ? null : { id: ammo } },
    });
  } finally {
    Math.random = random;
  }
};
const state = (engine) => engine.getEncounterSnapshot().state;
const boss = (engine) => engine.worldState.actors.get(BOSS);
const jellies = (engine) => engine.worldState.getNpcs().filter((npc) => npc.archetypeId === "dreadnoth-jelly");
const now = (engine) => engine.worldState.tick;
// A tick as the application gives it: the player's clicked tile, or where he stands.
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const pray = (engine, prayer) => engine.player().activePrayer !== prayer && engine.injectAction({ type: "protectionPrayer", prayer });
const hits = (engine, source, from = 0) => engine.damageHistory.filter((entry) => entry.targetId === engine.player().id && entry.source === source && entry.tick >= from);
const animations = (engine, actorId) => engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations ?? []).filter((animation) => animation.actorId === actorId).map((animation) => animation.clipId);
const edge = (position, size, [x, y]) => Math.max(Math.max(position[0] - x, 0, x - (position[0] + size - 1)), Math.max(position[1] - y, 0, y - (position[1] + size - 1)));

// --- his hitpoints, his walk, his melee ---------------------------------------------------
{
  const engine = fight();
  assert.deepEqual(boss(engine).vitals, { hp: 2100, maxHp: 2100 }); // WIKI: team sizes 1 and 2
  assert.deepEqual(boss(engine).position, [29, 29]);
  const tiles = [];
  const crawls = [];
  run(engine, 9, (e) => {
    tiles.push([now(e), boss(e).position.join()]);
    if (boss(e).crawlMovement) crawls.push({ ...boss(e).crawlMovement, at: now(e) });
  });
  // A new tile every 2 ticks (WIKI, OBS), toward the player at 24,31.
  const moves = tiles.filter(([, tile], index) => index > 0 && tile !== tiles[index - 1][1]).map(([at]) => at);
  // Each step drawn over its 2 ticks, in his walk pose (OBS: 14778 the whole time he walks).
  const steps = new Set(crawls.map((crawl) => crawl.startTick));
  assert.ok(moves.every((at) => steps.has(at)), JSON.stringify({ moves, crawls }));
  assert.ok(moves.length >= 3, JSON.stringify(tiles));
  // His first new tile 3 ticks in (OBS: 3 ticks after "Challenge started", 4 of 4).
  assert.equal(moves[0], 3, JSON.stringify(tiles));
  for (let index = 1; index < moves.length; index++) assert.equal(moves[index] - moves[index - 1], 2, JSON.stringify(tiles));
  // Beside him, praying Protect from Melee: a swing every 4 ticks, up to 30.
  pray(engine, "ProtectMelee");
  run(engine, 200);
  const melee = hits(engine, "Dreadnoth the Jellied", 10);
  assert.ok(melee.length >= 40, melee.length);
  for (let index = 1; index < melee.length; index++) assert.ok(melee[index].tick - melee[index - 1].tick >= 4);
  assert.ok(melee.every((hit) => hit.effectiveDamage <= 30), JSON.stringify(melee.map((hit) => hit.effectiveDamage)));
  assert.ok(melee.some((hit) => hit.effectiveDamage >= 15)); // OBS: up to 29 through the prayer
  // Not praying: up to 45 (WIKI).
  const unprayed = fight({ seed: 4 });
  run(unprayed, 200);
  const unprayedHits = hits(unprayed, "Dreadnoth the Jellied").map((hit) => hit.effectiveDamage);
  assert.ok(unprayedHits.every((amount) => amount <= 45) && unprayedHits.some((amount) => amount > 30), JSON.stringify(unprayedHits));
}

// --- the Jellies share tiles, and the far jump ------------------------------------------------
{
  // Standing still through his first special: the six Jellies come to the tiles beside the player, more than one to a
  // tile (OBS: two or more on a tile on 310 of 412 ticks), and every one of them attacks.
  const engine = fight({ seed: 3 });
  run(engine, 2);
  engine.setBossHp(1780);
  pray(engine, "ProtectMelee");
  run(engine, 40);
  const risen = jellies(engine).filter((jelly) => jelly.alive);
  assert.equal(risen.length, 6);
  assert.ok(new Set(risen.map((jelly) => jelly.position.join())).size < risen.length, JSON.stringify(risen.map((jelly) => jelly.position)));
  assert.ok(risen.every((jelly) => jelly.combat.lastAttackTick !== null), JSON.stringify(risen.map((jelly) => jelly.combat.lastAttackTick)));
  // A player more than 5 tiles off: 5 along the longer side alone (OBS: 7 of 7), or along both when the other side
  // is as far (OBS: 5 by 7, 1 of 1); 5 or less, onto him.
  const landing = (from, target) => engine.encounter.landingFor({ position: from }, target);
  assert.deepEqual(landing([26, 26], [34, 30]), [31, 26]);
  assert.deepEqual(landing([34, 29], [29, 36]), [29, 34]);
  assert.deepEqual(landing([31, 28], [30, 35]), [28, 33]);
}

// --- the special: one slam at 85% -------------------------------------------------------------
{
  const engine = fight({ seed: 3 });
  run(engine, 2);
  engine.setBossHp(1780);
  let slamAt = null;
  for (let i = 0; i < 6 && slamAt === null; i++) {
    tick(engine);
    if (animations(engine, BOSS).includes("slam")) slamAt = now(engine);
  }
  assert.ok(slamAt !== null, "a slam below 85%");
  assert.equal(state(engine).phase, "special");
  const where = [...boss(engine).position];
  pray(engine, "ProtectMelee");
  tick(engine);
  // A tick on: the slam's hit, blocked; three pools under him or beside him.
  const slam = hits(engine, "Slam", slamAt);
  assert.equal(slam.length, 1);
  assert.equal(slam[0].tick, slamAt + 1);
  assert.equal(slam[0].effectiveDamage, 0);
  assert.ok(state(engine).pools.length >= 1 && state(engine).pools.length <= 3);
  for (const pool of state(engine).pools) assert.ok(edge(where, 5, pool) <= 1, JSON.stringify(pool));
  pray(engine, "ProtectRange");
  // The first projectile lands 4 ticks after the slam: its blob on the player's tile, and the next hops off it (OBS:
  // projectile 4210, flat, 30 cycles), landing 30 cycles in.
  while (now(engine) < slamAt + 4) tick(engine);
  const visuals = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
  const blobGraphics = visuals.flatMap((event) => event.graphics ?? []).filter((graphic) => graphic.spotAnimId === 4210);
  const hops = visuals.flatMap((event) => event.projectiles ?? []).filter((projectile) => projectile.spotAnimId === 4210);
  assert.equal(blobGraphics.length, 2);
  assert.deepEqual(blobGraphics[0].target.position, engine.player().position);
  assert.equal(blobGraphics[0].delayCycles, 0);
  assert.equal(hops.length, 1);
  assert.deepEqual(hops[0].target.position, blobGraphics[1].target.position);
  assert.equal(blobGraphics[1].delayCycles, 30);
  run(engine, 2);
  // The three projectiles, 4, 5 and 6 ticks after the slam, blocked by Protect from Missiles.
  const projectiles = hits(engine, "Gelatinous projectile", slamAt);
  assert.deepEqual(projectiles.map((hit) => hit.tick - slamAt), [4, 5, 6]);
  assert.ok(projectiles.every((hit) => hit.effectiveDamage === 0));
  // Their blobs (graphic 4210 each tick) beside the player, six of them; the Jellies 8 ticks after the slam.
  while (now(engine) < slamAt + 7) tick(engine);
  assert.equal(state(engine).blobs.length, 6);
  assert.equal(jellies(engine).length, 0);
  tick(engine);
  assert.equal(now(engine), slamAt + 8);
  assert.equal(jellies(engine).length, 6);
  assert.ok(jellies(engine).every((jelly) => jelly.vitals.hp === 75 && jelly.npcTypeId === 16666)); // CACHE, OBS: 75
  assert.equal(state(engine).phase, "special");
  // A Jelly holds still while it rises (OBS: its first step 2 ticks on, 67 of 125).
  const risenAt = new Map(jellies(engine).map((jelly) => [jelly.id, jelly.position.join()]));
  tick(engine);
  assert.ok(jellies(engine).every((jelly) => jelly.position.join() === risenAt.get(jelly.id)));
  tick(engine);
  assert.equal(state(engine).phase, "walking"); // 10 ticks after the slam
  assert.equal(state(engine).specialsDone, 1);

  // A Jelly's hit through Protect from Melee: none, and a prayer point.
  pray(engine, "ProtectMelee");
  const before = engine.damageHistory.length;
  run(engine, 30);
  const jellyHits = engine.damageHistory.slice(before).filter((entry) => entry.sourceNpcTypeId === 16666);
  assert.ok(jellyHits.length > 0);
  assert.ok(jellyHits.every((hit) => hit.effectiveDamage === 0));

  // A Jelly killed: its death animation a tick or more after the killing hit (OBS: most often 2).
  // Its pool on the tick of the killing hit, before the animation (OBS: on the tick its bar shows 0, 68 of 110).
  const victim = jellies(engine).find((jelly) => jelly.alive && !state(engine).pools.some((pool) => pool.join() === jelly.position.join()));
  victim.vitals = { ...victim.vitals, hp: 1 };
  let pooledAt = null;
  run(engine, 20, (e) => {
    if (victim.alive && e.player().attackTarget !== victim.id) e.injectAction({ type: "attackTarget", targetId: victim.id });
    if (pooledAt === null && !victim.alive && state(e).pools.some((pool) => pool.join() === victim.position.join())) pooledAt = now(e);
  });
  assert.equal(victim.alive, false);
  assert.ok(victim.deathAnimationTick > victim.death.killTick, JSON.stringify(victim.death));
  assert.equal(pooledAt, victim.death.killTick);
}

// --- two slams at 65%, three at 45% -------------------------------------------------------------
for (const [hp, slams] of [[1360, 2], [940, 3]]) {
  const engine = fight({ seed: 5 });
  run(engine, 2);
  // Past the earlier thresholds: their specials are taken as done (inferred), the deepest's comes.
  engine.setBossHp(hp);
  const slamTicks = [];
  let jelliesAt = null;
  for (let i = 0; i < 30; i++) {
    tick(engine);
    if (animations(engine, BOSS).includes("slam")) slamTicks.push(now(engine));
    if (jelliesAt === null && jellies(engine).length > 0) jelliesAt = now(engine);
  }
  assert.equal(slamTicks.length, slams, String(slamTicks));
  for (let index = 1; index < slamTicks.length; index++) assert.equal(slamTicks[index] - slamTicks[index - 1], 6);
  assert.equal(jelliesAt, slamTicks.at(-1) + 8);
  assert.equal(jellies(engine).length, 6);
}

// --- pools ------------------------------------------------------------------------------------------
{
  // A pool on the player's tile: 6 to 8 every tick he stands in it.
  const engine = fight({ seed: 6, mechanics: { dreadnothStartEnraged: true } });
  run(engine, 80);
  const pools = hits(engine, "Pool");
  assert.ok(pools.length > 10, pools.length);
  assert.ok(pools.every((hit) => hit.effectiveDamage >= 6 && hit.effectiveDamage <= 8));
}

// --- the enrage: his jumps ------------------------------------------------------------------------------
{
  const engine = fight({ seed: 7, mechanics: { dreadnothStartEnraged: true } });
  tick(engine);
  assert.equal(state(engine).phase, "enraged");
  assert.ok(engine.getLastTickEvents().some((event) => event.type === "overhead_text" && event.overheadText === "*glub glub*"));
  const enragedAt = now(engine);
  assert.equal(state(engine).nextJumpAt, enragedAt + 5);
  // He jumps at the player, wherever he walks, every 8 ticks, at most 5 tiles.
  const corners = [[37, 37], [25, 25], [37, 25], [25, 37]];
  const jumps = [];
  for (let i = 0; i < 60; i++) {
    const from = [...boss(engine).position];
    tick(engine, corners[Math.floor(i / 10) % corners.length]);
    if (animations(engine, BOSS).includes("jump")) jumps.push({ at: now(engine), from, path: [[...boss(engine).position]] });
    else if (jumps.length && now(engine) - jumps.at(-1).at <= 2) jumps.at(-1).path.push([...boss(engine).position]);
  }
  assert.ok(jumps.length >= 6, JSON.stringify(jumps));
  assert.equal(jumps[0].at, enragedAt + 5);
  for (let index = 1; index < jumps.length; index++) assert.equal(jumps[index].at - jumps[index - 1].at, 8);
  // He glides there a third of the way a tick (OBS: over 3 ticks), there on the tick before the slam.
  for (const { from, path } of jumps.slice(0, -1)) {
    const to = path.at(-1);
    assert.equal(path.length, 3, JSON.stringify(path));
    assert.ok(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) <= 5, JSON.stringify({ from, path }));
    path.forEach((at, index) => {
      const share = (index + 1) / 3;
      assert.deepEqual(at, [Math.round(from[0] + (to[0] - from[0]) * share), Math.round(from[1] + (to[1] - from[1]) * share)], JSON.stringify({ from, path }));
    });
  }
  // Each landing's slam 3 ticks after the jump (or its crush, the player under him), its projectile 3 after that.
  const landings = [...hits(engine, "Slam"), ...hits(engine, "Crushed")].map((hit) => hit.tick);
  for (const { at } of jumps.slice(0, -1)) assert.ok(landings.includes(at + 3), `${at}: ${landings}`);
  const shots = hits(engine, "Gelatinous projectile").map((hit) => hit.tick);
  for (const { at } of jumps.slice(0, -1)) assert.ok(shots.includes(at + 6), `${at}: ${shots}`);
}
{
  // His enrage on the tick of the hit that takes him below 25% (OBS: 3 of 3), his specials done.
  const engine = fight({ seed: 11 });
  run(engine, 2);
  engine.setBossHp(560); // below 45%: his third special, then he walks again above 25%
  let enragedAt = null;
  for (let i = 0; i < 200 && enragedAt === null; i++) {
    if (engine.player().attackTarget !== BOSS) engine.injectAction({ type: "attackTarget", targetId: BOSS });
    tick(engine);
    if (engine.getLastTickEvents().some((event) => event.type === "overhead_text" && event.overheadText === "*glub glub*")) enragedAt = now(engine);
  }
  assert.ok(enragedAt !== null);
  const crossing = engine.damageHistory.filter((entry) => entry.targetId === BOSS && entry.hpAfter < 525 && entry.hpBefore >= 525);
  assert.equal(crossing.length, 1, JSON.stringify(crossing));
  assert.equal(crossing[0].tick, enragedAt);
  assert.equal(state(engine).nextJumpAt, enragedAt + 5);
}
{
  // Standing still under him as he lands: crushed for 29 or 30, and he heals 30 to 40.
  const engine = fight({ seed: 8, mechanics: { dreadnothStartEnraged: true } });
  tick(engine);
  const hpBefore = boss(engine).vitals.hp;
  run(engine, 9);
  const crushed = hits(engine, "Crushed");
  assert.equal(crushed.length, 1);
  assert.ok([29, 30].includes(crushed[0].effectiveDamage), String(crushed[0].effectiveDamage));
  // In place of the slam, not with it (OBS: one hit of 30, and of 29).
  assert.equal(hits(engine, "Slam").filter((hit) => hit.tick === crushed[0].tick).length, 0);
  const healed = boss(engine).vitals.hp - hpBefore;
  assert.ok(healed >= 30 && healed <= 40, String(healed));
}
{
  // A Jelly under him as he lands is absorbed: he heals its hitpoints.
  const engine = fight({ seed: 9 });
  run(engine, 2);
  engine.setBossHp(1780);
  run(engine, 14);
  assert.equal(jellies(engine).filter((jelly) => jelly.alive).length, 6);
  const count = jellies(engine).filter((jelly) => jelly.alive).length;
  engine.setBossHp(400);
  // Past every threshold at once: the third special first, then the enrage (its first landing 8 ticks on).
  let landed = false;
  for (let i = 0; i < 60 && !landed; i++) {
    const hpBefore = boss(engine).vitals.hp;
    const alive = new Map(jellies(engine).filter((jelly) => jelly.alive).map((jelly) => [jelly.id, jelly.vitals.hp]));
    tick(engine);
    const absorbed = [...alive].filter(([id]) => !engine.worldState.actors.get(id));
    if (state(engine).phase === "enraged" && absorbed.length > 0) {
      const held = absorbed.reduce((sum, [, hp]) => sum + hp, 0);
      assert.ok(boss(engine).vitals.hp - hpBefore >= held, `absorbed ${held}, healed ${boss(engine).vitals.hp - hpBefore}`);
      landed = true;
    }
  }
  assert.ok(count > 0);
  assert.ok(landed, "he landed on a Jelly");
}

// --- his offensive levels: drained at most by half ---------------------------------------------------
{
  const engine = fight();
  boss(engine).formulaStats.levels.attack = 10;
  boss(engine).formulaStats.levels.defence = 0;
  tick(engine);
  assert.equal(boss(engine).formulaStats.levels.attack, 140); // WIKI: 50% of 280
  assert.equal(boss(engine).formulaStats.levels.defence, 0); // WIKI: his Defence to 0
}

// --- his death: seven Jellies, and the room won when they die -----------------------------------------
{
  const engine = fight({ seed: 10, mechanics: { dreadnothStartEnraged: true } });
  run(engine, 2);
  engine.setBossHp(0);
  tick(engine);
  const diedAt = now(engine);
  assert.equal(boss(engine).alive, false);
  while (now(engine) < diedAt + 3) tick(engine);
  const risen = jellies(engine);
  assert.equal(risen.length, 7); // WIKI, OBS: always 7
  const footprint = boss(engine).position;
  for (const jelly of risen) {
    assert.equal(jelly.vitals.hp, 37); // OBS: 37 (WIKI: half)
    assert.ok(edge(footprint, 5, jelly.position) === 0, JSON.stringify(jelly.position));
  }
  assert.equal(new Set(risen.map((jelly) => jelly.position.join())).size, 7);
  tick(engine);
  assert.equal(engine.worldState.actors.get(BOSS), undefined); // OBS: gone 4 ticks after his death
  assert.equal(engine.getEncounterOutcome().phase, "active");
  for (const jelly of risen) engine.worldState.actors.get(jelly.id).vitals.hp = 1;
  run(engine, 200, (e) => {
    const next = jellies(e).find((jelly) => jelly.alive);
    if (next && e.player().attackTarget !== next.id) e.injectAction({ type: "attackTarget", targetId: next.id });
  });
  assert.equal(engine.getEncounterOutcome().phase, "victory");
  assert.deepEqual(state(engine).pools, []); // OBS: every pool gone as the room is won
}

// --- his hurt sound: once a tick (OBS: 53 of 53 ticks with only the recorder's hits) ------------------------------------
{
  const { dreadnothAudio } = await import("../client/encounters/dreadnoth/audio.js");
  const rule = dreadnothAudio.rules.hit_applied;
  const heard = (tick) => rule.resolve({ type: "hit_applied", targetId: BOSS, targetPosition: [30, 30], damage: 5, accurate: true, attackKind: "range_arrow", tick });
  const ids = (answer) => (answer.kind === "play" ? answer.sound.map((sound) => sound.id) : []);
  assert.deepEqual(ids(heard(500)), [12370]);
  assert.deepEqual(ids(heard(500)), []);
  assert.deepEqual(ids(heard(501)), [12370]);
  // A Jelly's, every hit.
  const jelly = { type: "hit_applied", targetId: "dreadnoth-jelly-1", targetPosition: [30, 30], damage: 5, accurate: true, attackKind: "range_arrow", tick: 501 };
  assert.deepEqual(ids(rule.resolve(jelly)), [12384]);
  assert.deepEqual(ids(rule.resolve(jelly)), [12384]);
}

console.log("dreadnoth rules: ok");
process.exit(0);
