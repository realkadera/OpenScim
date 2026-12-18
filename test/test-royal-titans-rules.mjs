// The Royal Titans' rules (client/encounters/royal-titans/), each fought out in the engine on the trimmed cache: the
// first phase's beat (Branda off on tick 4, Eldric on 6, a cast 3 ticks later, the walk along the side, the second
// cast, the way back to the player's rows and four or five stomps 7 ticks apart); which way a titan faces, standing and
// walking; the stomp on its three rows only, and nothing of it through Protect from Melee; a wall 4 ticks after its
// warning, none under the player, who is hurt instead; fire and icicles destroying each other; the spells that take a
// wall and its neighbours away, and the ones that do not; no elementals before 100 damage, three in a column after; the
// spells that always hit them for their most and strike the ones beside; their blowing up; a wall killing the other
// element's; the second phase at 35%: the leap, the landing and its throw, the rows it takes; the Elemental Blast's
// safe tile and its three bursts; the enraged survivor; the kneeling titan; the ranged defence of a titan that is away;
// the kill; the setups (loadouts.js); the practice actions, boss hitpoints presets and tile markers; and the judges of
// the combat achievements. Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { royalTitansDefinition, royalTitansLines } = await import("../client/encounters/royal-titans/encounter.js");
const { royalTitansCombatAchievements } = await import("../client/encounters/royal-titans/combatAchievements.js");

// --- the setups ----------------------------------------------------------------
const loadouts = royalTitansDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["low_melee", "low_ranged", "high_melee", "high_ranged"]);
for (const [key, { inventory }] of Object.entries(loadouts)) {
  assert.equal(inventory.length, 28, key);
  assert.equal(inventory[0], 30634, key); // WIKI: the Twinflame staff, the guide's first magic weapon
}

await prepareArena("royal_titans");
const KIND = "royal_titans";
const TWINFLAME_STAFF = 30634;
const FIRE = 14152;
const ICICLES = 14153;
const FIRE_ELEMENTAL = 14150;
const ICE_ELEMENTAL = 14151;
// More than +70 magic attack with the staff: the ancestral set, the occult necklace and the tormented bracelet.
const robes = { weapon: TWINFLAME_STAFF, head: 21018, body: 21021, legs: 21024, amulet: 12002, hands: 19544 };
const runes = { runePouch: { kind: "divine", slots: [{ id: 560 }, { id: 556 }, { id: 565 }, null] }, spellbook: "standard", selectedSpell: null };
// The encounter draws its own seed from Math.random as it is made: a seeded one for that, as the harness does.
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const fight = ({ seed = 2, equipment = {}, supplies = {}, mechanics = {} } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: KIND, mechanics: { infiniteHealth: true, infinitePrayer: true, ...mechanics } },
      objTypeLoader,
      combatSeed: seed,
      inventory: [],
      equipment,
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...supplies },
    });
  } finally {
    Math.random = random;
  }
};
const state = (engine) => engine.getEncounterSnapshot().state;
const actor = (engine, id) => engine.worldState.actors.get(id);
const npcs = (engine, typeId) => engine.worldState.getNpcs().filter((npc) => npc.npcTypeId === typeId && npc.alive);
const now = (engine) => engine.getState().currentTick;
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
// Ticks until `done(engine)`, at most `limit`: the tick it was true after.
const until = (engine, done, limit = 400, each = () => {}) => {
  for (let i = 0; i < limit; i++) {
    if (done(engine)) return now(engine);
    each(engine);
    tick(engine);
  }
  assert.fail("never happened in " + limit + " ticks");
};
const place = (engine, tile) => {
  const player = engine.player();
  player.position = [...tile];
  player.previousPosition = [...tile];
  player.movementPath = [];
};
const prayMelee = (engine) => engine.injectAction({ type: "protectionPrayer", prayer: "ProtectMelee" });
const cast = (engine, targetId, spellName) => engine.injectAction({ type: "manualCast", targetId, spellName });
const hitsFrom = (engine, source) => engine.damageHistory.filter((entry) => entry.source === source && entry.targetId === "player");
const said = (engine) => engine.getLastTickEvents().filter((event) => event.type === "overhead_text").map((event) => event.overheadText);
const setHp = (engine, id, hp) => {
  actor(engine, id).vitals.hp = hp;
};

// --- the first phase's beat ------------------------------------------------------
{
  const engine = fight();
  place(engine, [31, 31]);
  assert.deepEqual(actor(engine, "branda").position, [26, 30]);
  assert.deepEqual(actor(engine, "eldric").position, [34, 30]);
  assert.equal(actor(engine, "branda").vitals.hp, 600); // TABLE
  run(engine, 3);
  assert.deepEqual(actor(engine, "branda").position, [26, 30]);
  tick(engine); // tick 4: Branda's first step away
  assert.deepEqual(actor(engine, "branda").position, [25, 30]);
  assert.deepEqual(actor(engine, "eldric").position, [34, 30]);
  run(engine, 2); // tick 6: Eldric's
  assert.deepEqual(actor(engine, "branda").position, [24, 30]);
  assert.deepEqual(actor(engine, "eldric").position, [35, 30]);
  assert.deepEqual(state(engine).warnings, []);
  tick(engine); // tick 7: her first cast, 3 ticks after her first step: a wall, as no titan has taken 100 damage
  const [warning] = state(engine).warnings;
  assert.equal(warning.kind, "fire");
  assert.equal(warning.formsAt, 11);
  assert.ok((warning.row >= 26 && warning.row <= 36) || warning.row === 31, "row " + warning.row); // any, or the player's
  run(engine, 2); // tick 9: his
  assert.equal(state(engine).warnings[1].kind, "ice");
  assert.equal(state(engine).warnings[1].formsAt, 13);
  // She walks along her side from tick 16, 2, 4 or 5 tiles from row 30, casts again 2 ticks after her last step, and walks back 9
  // ticks after that to the rows the player stands in: her middle row on his.
  run(engine, 6);
  assert.deepEqual(actor(engine, "branda").position, [24, 30]);
  tick(engine); // tick 16
  assert.equal(Math.abs(actor(engine, "branda").position[1] - 30), 1);
  const secondCast = until(engine, (each) => state(each).branda.state === "away", 20);
  const walked = Math.abs(actor(engine, "branda").position[1] - 30);
  assert.ok([2, 4, 5].includes(walked), "walked " + walked);
  assert.equal(secondCast, 16 + walked + 1); // the cast was on the tick before: 2 ticks after her last step
  assert.equal(state(engine).elementals.length, 0);
  until(engine, (each) => state(each).branda.state === "stomping", 30);
  assert.deepEqual(actor(engine, "branda").position, [26, 30]);
  // Four or five stomps (OBS), 7 ticks apart, the first 2 ticks after her last step; then off again 9 ticks after the last.
  const first = state(engine).branda.at;
  const stomps = [];
  until(engine, (each) => state(each).branda.state === "leaving", 60, (each) => {
    if (each.getLastTickEvents().some((event) => event.type === "inferno_visual" && event.animations?.some((animation) => animation.actorId === "branda" && animation.clipId === "stomp"))) stomps.push(now(each));
  });
  assert.ok(stomps.length === 4 || stomps.length === 5, "stomps: " + stomps.length);
  assert.deepEqual(stomps, stomps.map((_, n) => first + 7 * n));
  assert.equal(now(engine), stomps.at(-1) + 9); // her first step away, 9 ticks after her last stomp
}

// --- facing -------------------------------------------------------------------------
// OBS: standing, a titan faces the strip (Branda east), never the player; it turns away 2 ticks before its first step
// off; walking, it faces its steps; arrived, its last step, until it casts or stomps.
{
  const engine = fight();
  place(engine, [33, 36]); // up the strip to her north-east: a titan turning to him would face neither way
  const branda = actor(engine, "branda");
  const seen = {};
  for (let i = 0; i < 16; i++) {
    tick(engine);
    seen[now(engine)] = { at: [...branda.position], moving: branda.isMoving, action: branda.actionFacing, facing: branda.facing };
  }
  const look = (t) => seen[t] ?? assert.fail("tick " + t);
  assert.equal(look(1).action, 1536);
  for (const t of [2, 3]) {
    assert.deepEqual(look(t).at, [26, 30]);
    assert.equal(look(t).action, 512, "tick " + t); // turned away, not yet walking
  }
  for (const t of [4, 5]) {
    assert.equal(look(t).moving, true);
    assert.equal(look(t).action, undefined); // its steps
    assert.equal(look(t).facing, 512);
  }
  assert.equal(look(6).action, 512); // there: its last step's way
  for (const t of [7, 8, 14]) assert.equal(look(t).action, 1536, "tick " + t); // the cast turns her to the strip
  // Back by the strip: her last step's way until her first stomp, then the strip's.
  let lastStep = null;
  until(engine, () => state(engine).branda.state === "stomping", 60, () => {
    if (branda.isMoving) lastStep = branda.facing;
  });
  assert.notEqual(lastStep, null);
  assert.equal(branda.actionFacing, lastStep);
  const stompAt = state(engine).branda.at;
  until(engine, () => now(engine) === stompAt, 3);
  assert.equal(branda.actionFacing, 1536); // turned by the stomp
}

// --- the stomp ---------------------------------------------------------------------
// The titan's own three rows, a tick after the stomp: up to 26, and nothing through Protect from Melee.
{
  const stompsOf = (prayed, row) => {
    const engine = fight({ seed: 3 });
    place(engine, [31, 31]);
    if (prayed) prayMelee(engine);
    until(engine, (each) => state(each).branda.state === "stomping" && state(each).eldric.state === "stomping", 80);
    place(engine, [31, row(actor(engine, "branda").position[1])]);
    const before = engine.damageHistory.length;
    run(engine, 24);
    return engine.damageHistory.slice(before).filter((entry) => entry.targetId === "player" && /Queen|King/.test(entry.source));
  };
  const open = stompsOf(false, (y) => y + 1);
  assert.ok(open.length >= 4, "stomps landed: " + open.length);
  assert.ok(open.every((hit) => hit.attackType === "melee" && hit.effectiveDamage <= 26));
  assert.ok(open.some((hit) => hit.effectiveDamage > 0));
  const prayed = stompsOf(true, (y) => y + 1);
  assert.ok(prayed.length >= 4);
  assert.ok(prayed.every((hit) => hit.effectiveDamage === 0));
  // Out of both titans' rows (they came back to the same ones): no hit at all.
  assert.equal(stompsOf(false, (y) => (y + 4 <= 37 ? y + 4 : y - 2)).length, 0);
}

// Out of her rows after a stomp: at her next turn she makes a wall instead and goes (OBS: at any stomp of a visit).
{
  const engine = fight({ seed: 3 });
  place(engine, [31, 31]);
  prayMelee(engine);
  until(engine, (each) => state(each).branda.state === "stomping", 80);
  const y = actor(engine, "branda").position[1];
  place(engine, [31, y + 1]);
  const firstStomp = state(engine).branda.at;
  until(engine, () => now(engine) > firstStomp, 10);
  place(engine, [31, y + 4 <= 37 ? y + 4 : y - 2]);
  until(engine, () => now(engine) > firstStomp + 7, 10);
  assert.equal(state(engine).branda.state, "waiting");
  assert.ok(state(engine).warnings.some((warning) => warning.kind === "fire" && warning.formsAt === firstStomp + 7 + 4), "a wall instead of her second stomp");
}

// --- walls ---------------------------------------------------------------------------
{
  const engine = fight({ seed: 4, equipment: robes, supplies: runes });
  // The player on the row a wall is coming on: no wall on his tile, and he is hurt (up to 12).
  until(engine, (each) => state(each).warnings.length > 0, 20);
  const { row, kind, formsAt } = state(engine).warnings[0];
  place(engine, [31, row]);
  until(engine, (each) => now(each) >= formsAt, 10);
  const standing = state(engine).walls.filter((wall) => wall.kind === kind && wall.tile[1] === row);
  assert.deepEqual(standing.map((wall) => wall.tile[0]).sort(), [29, 30, 32, 33]);
  const [burn] = hitsFrom(engine, kind === "fire" ? "Fire" : "Icicles");
  assert.ok(burn && burn.effectiveDamage >= 6 && burn.effectiveDamage <= 12 && burn.attackType === "typeless");
  assert.equal(npcs(engine, kind === "fire" ? FIRE : ICICLES).length, 4);
  // A wall's tile is closed, the tile beside the row open.
  assert.equal(engine.encounter.blocked([29, row]), true);
  assert.equal(engine.encounter.blocked([31, row]), false);
  // It goes on its own 39 ticks after it stood. (No other wall on its row meanwhile: icicles there would take it.)
  const keepRowClear = (each) => (each.encounter.warnings = each.encounter.warnings.filter((warning) => warning.row !== row));
  assert.equal(standing[0].goneAt, formsAt + 39);
  until(engine, (each) => !state(each).walls.some((wall) => wall.tile[1] === row && wall.goneAt === formsAt + 39), 45, keepRowClear);
  assert.equal(now(engine), formsAt + 39);
  assert.ok(state(engine).wallsFaded >= 4);
}
{
  // The spells: a wind spell does nothing to fire; Water Blast takes the tile and its two neighbours; Fire Blast the
  // same of icicles; and the cast costs the weapon no time.
  const engine = fight({ seed: 6, equipment: robes, supplies: runes });
  place(engine, [31, 37]);
  const wallsOf = (typeId) => npcs(engine, typeId).filter((npc) => npc.position[1] < 37);
  until(engine, () => wallsOf(FIRE).length === 5, 200);
  const row = wallsOf(FIRE)[0].position[1];
  const middle = wallsOf(FIRE).find((npc) => npc.position[0] === 31);
  cast(engine, middle.id, "Wind Blast");
  run(engine, 5);
  assert.equal(wallsOf(FIRE).filter((npc) => npc.position[1] === row).length, 5, "a wind spell leaves the fire");
  until(engine, () => (engine.combatSystem.getNextAttackTick("player") ?? 0) <= now(engine), 10);
  cast(engine, middle.id, "Water Blast");
  until(engine, () => wallsOf(FIRE).filter((npc) => npc.position[1] === row).length < 5, 8);
  assert.deepEqual(state(engine).walls.filter((wall) => wall.tile[1] === row && wall.kind === "fire").map((wall) => wall.tile[0]).sort(), [29, 33]);
  assert.equal(engine.encounter.blocked([31, row]), false);
  assert.equal(engine.encounter.blocked([29, row]), true);
  // WIKI: no delay to the next attack: the weapon is ready the tick after the cast.
  assert.ok((engine.combatSystem.getNextAttackTick("player") ?? 0) <= now(engine), "the cast cost no time");
  assert.equal(state(engine).wallsFaded, 0);
  until(engine, () => wallsOf(ICICLES).length >= 3, 200);
  const ice = wallsOf(ICICLES)[0];
  const iceRow = ice.position[1];
  const count = wallsOf(ICICLES).filter((npc) => npc.position[1] === iceRow).length;
  cast(engine, ice.id, "Water Blast");
  run(engine, 5);
  if (wallsOf(ICICLES).some((npc) => npc.id === ice.id)) {
    assert.equal(wallsOf(ICICLES).filter((npc) => npc.position[1] === iceRow).length, count, "a water spell leaves the icicles");
    cast(engine, ice.id, "Fire Blast");
    until(engine, () => !wallsOf(ICICLES).some((npc) => npc.id === ice.id), 8);
  }
}
{
  // Fire and icicles on one tile destroy each other (OBS): the encounter's own walls, one row for both.
  const engine = fight({ seed: 2 });
  place(engine, [31, 37]);
  run(engine, 6);
  const encounter = engine.encounter;
  encounter.warnings = [{ kind: "fire", row: 30, formsAt: now(engine) + 1, by: "branda" }, { kind: "ice", row: 30, formsAt: now(engine) + 2, by: "eldric" }];
  tick(engine);
  assert.equal(state(engine).walls.filter((wall) => wall.tile[1] === 30 && wall.kind === "fire").length, 5);
  tick(engine);
  assert.equal(state(engine).walls.filter((wall) => wall.tile[1] === 30).length, 0);
  assert.equal(engine.encounter.blocked([31, 30]), false);
}

// --- elementals ----------------------------------------------------------------------
{
  // WIKI: none until a titan has taken 100 damage.
  const engine = fight({ seed: 5 });
  place(engine, [31, 37]);
  run(engine, 130);
  assert.equal(engine.worldState.getNpcs().filter((npc) => [FIRE_ELEMENTAL, ICE_ELEMENTAL].includes(npc.npcTypeId)).length, 0);
}
{
  const engine = fight({ seed: 11, equipment: robes, supplies: runes });
  place(engine, [31, 31]);
  prayMelee(engine);
  setHp(engine, "branda", 500);
  // Three in a column, 2 ticks into the call; they stand 2 ticks, then walk in on the player.
  until(engine, () => npcs(engine, FIRE_ELEMENTAL).length > 0, 120);
  const came = npcs(engine, FIRE_ELEMENTAL);
  assert.equal(came.length, 3);
  assert.equal(new Set(came.map((npc) => npc.position[0])).size, 1);
  const rows = came.map((npc) => npc.position[1]).sort();
  assert.ok([33, 34, 35].includes(rows[0]) && rows[1] === rows[0] + 1 && rows[2] === rows[0] + 2, "rows " + rows); // OBS: from 33, 34 or 35
  assert.ok(came.every((npc) => npc.vitals.hp === 40)); // TABLE
  // Her next call: not for 30 to 61 ticks after this one, and never while any of these stand (OBS).
  const branda = engine.encounter.titans.branda;
  const wait = branda.nextCallAt - (now(engine) - 2);
  assert.ok(wait >= 30 && wait <= 61, "wait " + wait);
  const nextCallAt = branda.nextCallAt;
  branda.nextCallAt = -Infinity;
  assert.equal(engine.encounter.calls(branda, engine.worldState), false);
  branda.nextCallAt = nextCallAt;
  const places = came.map((npc) => [...npc.position]);
  run(engine, 2);
  assert.deepEqual(npcs(engine, FIRE_ELEMENTAL).map((npc) => npc.position), places);
  // Water Blast on the middle one, with more than +70 magic attack: its most every time (WIKI), and the ones beside
  // it struck for as much the tick after.
  assert.ok(engine.player().equipmentStats.attackMagic >= 70);
  const target = came.find((npc) => npc.position[1] === rows[1]);
  // A fire spell on a fire elemental is an ordinary cast: no such rule.
  const rules = engine.encounter.getEngineRules();
  assert.equal(rules.playerMinimumHit(20, { player: { ...engine.player(), manualCastSpell: "Fire Blast" } }, { style: "magic", target }), 0);
  assert.equal(rules.playerMinimumHit(20, { player: { ...engine.player(), manualCastSpell: "Water Blast" } }, { style: "magic", target }), 20);
  assert.equal(rules.playerAlwaysAccurate({ player: { ...engine.player(), manualCastSpell: "Water Blast" } }, { style: "magic", target }), true);
  assert.equal(rules.playerAlwaysAccurate({ player: { ...engine.player(), manualCastSpell: "Water Blast", equipmentStats: { attackMagic: 69 } } }, { style: "magic", target }), false);
  cast(engine, target.id, "Water Blast");
  until(engine, () => target.vitals.hp < 40, 8);
  const dealt = 40 - target.vitals.hp;
  assert.ok(dealt >= 20, "its most: " + dealt);
  const others = came.filter((npc) => npc !== target);
  tick(engine);
  assert.ok(others.every((npc) => 40 - npc.vitals.hp >= dealt || !npc.alive), "the ones beside it were struck");
}
{
  // Left alone they blow up 16 to 41 ticks after they came: a tick into it a player beside one is hurt (3 to 10),
  // and a tick later it is gone.
  const engine = fight({ seed: 13 });
  place(engine, [31, 31]);
  prayMelee(engine);
  setHp(engine, "eldric", 500);
  until(engine, () => state(engine).elementals.length > 0, 120);
  const cameAt = now(engine);
  const ids = state(engine).elementals.map((each) => each.id);
  until(engine, () => ids.every((id) => !actor(engine, id)), 47);
  assert.ok(now(engine) - cameAt >= 18 && now(engine) - cameAt <= 44, "gone after " + (now(engine) - cameAt));
  const blasts = [...hitsFrom(engine, "Ice elemental"), ...hitsFrom(engine, "Fire elemental")].filter((hit) => hit.attackType === "typeless");
  assert.ok(blasts.length > 0, "one blew up beside the player");
  assert.ok(blasts.every((hit) => hit.effectiveDamage >= 3 && hit.effectiveDamage <= 10));
}
{
  // A wall forming on an elemental of the other element kills it (WIKI, OBS), and the kill is the titans'.
  const engine = fight({ seed: 13 });
  place(engine, [31, 37]);
  prayMelee(engine);
  setHp(engine, "eldric", 500);
  until(engine, () => npcs(engine, ICE_ELEMENTAL).length > 0, 120);
  const [elemental] = npcs(engine, ICE_ELEMENTAL);
  elemental.position = [30, 31];
  engine.encounter.elementals.forEach((each) => (each.blowsAt = Infinity));
  engine.encounter.warnings = [{ kind: "fire", row: 31, formsAt: now(engine) + 1, by: "branda" }];
  for (const other of npcs(engine, ICE_ELEMENTAL)) if (other !== elemental) other.position = [30, 26];
  run(engine, 2);
  assert.equal(elemental.alive, false);
  assert.equal(state(engine).elementalsKilledByWalls, 1);
}

// --- the second phase ------------------------------------------------------------------
{
  const engine = fight({ seed: 4 });
  place(engine, [31, 36]);
  prayMelee(engine);
  run(engine, 2);
  setHp(engine, "branda", 211);
  tick(engine);
  assert.equal(state(engine).phase, "one"); // WIKI: at 35%, 210 of 600
  setHp(engine, "branda", 210);
  tick(engine);
  assert.equal(state(engine).phase, "leaping");
  const leapAt = now(engine) + 1;
  tick(engine); // they leap the tick after, with a line each
  assert.equal(said(engine).length, 2);
  assert.equal(state(engine).branda.state, "air");
  run(engine, 2); // and land 2 ticks later
  assert.equal(now(engine), leapAt + 2);
  assert.deepEqual(actor(engine, "branda").position, [30, 35]);
  assert.deepEqual(actor(engine, "eldric").position, [30, 25]);
  assert.equal(state(engine).phase, "two");
  // The player where Branda landed: 15 to 30, and thrown clear of her rows.
  const [landing] = hitsFrom(engine, "Branda the Fire Queen");
  assert.ok(landing.effectiveDamage >= 15 && landing.effectiveDamage <= 30);
  assert.deepEqual(engine.player().position, [31, 34]);
  // The three rows at each end are theirs now.
  for (const y of [25, 26, 27, 35, 36, 37]) assert.equal(engine.encounter.blocked([31, y]), true, "row " + y);
  for (const y of [28, 31, 34]) assert.equal(engine.encounter.blocked([31, y]), false, "row " + y);
  // The first blast is charged 8 ticks after they land: its safe tile in a middle row.
  assert.deepEqual(state(engine).nextTurn, { at: leapAt + 2 + 8, kind: "blast" });
  until(engine, () => state(engine).blast !== null, 10);
  const { safe, chargedAt, hitsAt } = state(engine).blast;
  assert.equal(chargedAt, leapAt + 10);
  assert.ok(safe[0] >= 29 && safe[0] <= 33 && safe[1] >= 30 && safe[1] <= 32);
  assert.deepEqual(hitsAt, [chargedAt + 7, chargedAt + 9, chargedAt + 11]);
  assert.deepEqual(state(engine).nextTurn, { at: chargedAt + 14, kind: "turn" });
  // Off the safe tile for the first burst, on it for the other two.
  place(engine, [safe[0] === 29 ? 30 : 29, safe[1]]);
  until(engine, () => now(engine) === hitsAt[0], 10);
  const bursts = hitsFrom(engine, "Elemental Blast");
  assert.equal(bursts.length, 1);
  assert.ok(bursts[0].effectiveDamage >= 15 && bursts[0].effectiveDamage <= 30 && bursts[0].attackType === "typeless");
  place(engine, safe);
  until(engine, () => state(engine).blast === null, 10);
  assert.equal(now(engine), chargedAt + 13);
  assert.equal(hitsFrom(engine, "Elemental Blast").length, 1);
  // Their turns after it: together, 7 ticks apart, one to three of them, then the next blast 8 ticks after the last.
  const turns = [];
  until(engine, () => state(engine).blast !== null, 40, () => {
    if (state(engine).nextTurn.at === now(engine) + 1) turns.push([now(engine) + 1, state(engine).nextTurn.kind]);
  });
  const actions = turns.filter(([, kind]) => kind === "turn").map(([at]) => at);
  assert.ok(actions.length >= 1 && actions.length <= 3);
  assert.equal(actions[0], chargedAt + 14);
  for (let n = 1; n < actions.length; n++) assert.equal(actions[n] - actions[n - 1], 7);
  assert.equal(state(engine).blast.chargedAt, actions[actions.length - 1] + 8);
  // No wall is made in the second phase.
  assert.equal(state(engine).warnings.length, 0);
}

// --- the enraged survivor, the kneeling titan and the kill ------------------------------
{
  const engine = fight({ seed: 8, equipment: { weapon: 4587 } }); // a dragon scimitar
  place(engine, [31, 31]);
  prayMelee(engine);
  run(engine, 2);
  setHp(engine, "branda", 200);
  until(engine, () => state(engine).phase === "two", 12);
  // Eldric is killed: a tick later he is his kneeling self, and Branda is enraged.
  place(engine, [31, 28]);
  setHp(engine, "eldric", 1);
  engine.injectAction({ type: "attackTarget", targetId: "eldric" });
  until(engine, () => !actor(engine, "eldric").alive, 30);
  assert.equal(state(engine).eldric.state, "dead");
  assert.equal(state(engine).branda.enraged, true);
  assert.equal(engine.getEncounterOutcome().phase, "active");
  run(engine, 2);
  assert.equal(actor(engine, "eldric").npcTypeId, 14149);
  // Her next blast: the safe tile in the row furthest from her, and her own line.
  const lines = [];
  until(engine, () => state(engine).blast !== null && now(engine) > state(engine).blast.chargedAt + 1, 60, () => lines.push(...said(engine)));
  lines.push(...said(engine));
  assert.equal(state(engine).blast.safe[1], 28);
  // OBS: her enraged line, then one of her blast's lines, as before.
  assert.equal(lines.length, 2);
  assert.ok(royalTitansLines.enraged.branda.includes(lines[0]), lines[0]);
  assert.ok(royalTitansLines.blast.branda.includes(lines[1]), lines[1]);
  // Her bursts take every tile but the safe one: Eldric's side too.
  place(engine, [state(engine).blast.safe[0] === 29 ? 30 : 29, 28]);
  until(engine, () => state(engine).blast === null, 14);
  assert.equal(hitsFrom(engine, "Elemental Blast").length, 3);
  // Her stomp goes through Protect from Melee, for up to 13 (OBS: half of 26).
  place(engine, [31, 34]);
  const before = engine.damageHistory.length;
  run(engine, 180, () => {
    const { blast } = state(engine);
    place(engine, blast ? blast.safe : [31, 34]);
  });
  const stomps = engine.damageHistory.slice(before).filter((entry) => entry.source === "Branda the Fire Queen" && entry.targetId === "player");
  assert.ok(stomps.length >= 5, "stomps: " + stomps.length);
  assert.ok(stomps.every((hit) => hit.effectiveDamage <= 13));
  assert.ok(stomps.some((hit) => hit.effectiveDamage > 0), "some of it came through the prayer");
  // She is killed: the fight is won, and her elementals go with her.
  setHp(engine, "branda", 1);
  engine.injectAction({ type: "attackTarget", targetId: "branda" });
  until(engine, () => !actor(engine, "branda").alive, 40, () => {
    if (state(engine).blast) place(engine, [31, 34]);
  });
  assert.equal(engine.getEncounterOutcome().phase, "resolving");
  assert.equal(state(engine).phase, "done");
  assert.equal(state(engine).elementals.length, 0);
  run(engine, 6);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
  assert.equal(actor(engine, "branda").npcTypeId, 14148);
}

// --- ranged accuracy on a titan that is away ---------------------------------------------
{
  // WIKI: six times the ranged accuracy; here its ranged defence bonus, 700 beside the strip and 63 away.
  const engine = fight({ seed: 2 });
  place(engine, [31, 37]);
  const defence = () => actor(engine, "branda").formulaStats.defensive.rangedStandard;
  tick(engine);
  assert.equal(defence(), 700);
  until(engine, () => state(engine).branda.state === "first", 12);
  tick(engine);
  assert.equal(defence(), 63);
  assert.equal(Math.floor((700 + 64) / 6) - 64, 63);
  until(engine, () => state(engine).branda.state === "stomping", 60);
  tick(engine);
  assert.equal(defence(), 700);
  assert.equal(actor(engine, "branda").formulaStats.defensive.magic, 700);
}

// --- practice: the debug actions and the presets ---------------------------------------------
{
  const { debugActions, bossHpPresets } = royalTitansDefinition.controls;
  const command = (label) => debugActions.find((action) => action.label === label).command;
  // Presets about the second phase's threshold (35% of 600 is 210).
  assert.deepEqual(bossHpPresets.map(({ hp }) => hp), [600, 215, 204]);

  // A wall on the player's row, warned of at once, and the icicles' on his row too.
  const engine = fight({ seed: 4 });
  tick(engine);
  place(engine, [31, 33]);
  assert.equal(engine.queueEncounterCommand(command("Branda's wall now")), true);
  tick(engine);
  assert.deepEqual(state(engine).warnings.map(({ kind, row }) => [kind, row]).filter(([, row]) => row === 33), [["fire", 33]]);
  engine.queueEncounterCommand(command("Eldric's icicles now"));
  tick(engine);
  assert.ok(state(engine).warnings.some(({ kind, row }) => kind === "ice" && row === 33));
  // No blast in the first phase.
  engine.queueEncounterCommand(command("Elemental Blast now"));
  tick(engine);
  assert.equal(state(engine).blast, null);

  // Elementals now: three from each titan, 2 ticks on.
  engine.queueEncounterCommand(command("Elementals now"));
  run(engine, 3);
  assert.equal(npcs(engine, FIRE_ELEMENTAL).length, 3);
  assert.equal(npcs(engine, ICE_ELEMENTAL).length, 3);

  // The second phase: the blast now, between blasts; walls no more.
  const late = fight({ seed: 5 });
  setHp(late, "branda", 204);
  until(late, (each) => state(each).phase === "two" && !state(each).blast && state(each).nextTurn?.kind === "turn");
  late.queueEncounterCommand(command("Elemental Blast now"));
  run(late, 2);
  assert.ok(state(late).blast);
  const walls = state(late).warnings.length;
  late.queueEncounterCommand(command("Branda's wall now"));
  tick(late);
  assert.equal(state(late).warnings.length, walls);
}

// --- the tile markers -------------------------------------------------------------------------
{
  const [safeRows, enragedRows] = royalTitansDefinition.descriptor.tileMarkerPresets;
  assert.deepEqual([...new Set(safeRows.markers.map(([, y]) => y))], [30, 31, 32]);
  assert.equal(safeRows.markers.length, 15);
  assert.deepEqual([...new Set(enragedRows.markers.map(([, y]) => y))], [28, 34]);
}

// --- the judges of the combat achievements --------------------------------------------------
{
  const { judges, observe } = royalTitansCombatAchievements;
  const clean = { hits: {}, prayerLost: false, facts: { wallsFaded: 0, elementalsKilledByWalls: 10, diedIn: { branda: 90, eldric: 90 } } };
  for (const name of ["Perfect Royal Titans", "One by one", "Elemental Company", "I need room", "No time to pray", "Let them fight", "It takes too long"]) {
    assert.equal(judges[name].check(clean), true, name);
  }
  assert.equal(judges["Perfect Royal Titans"].check({ ...clean, hits: { "Elemental Blast": { damaged: 1 } } }), false);
  assert.equal(judges["Perfect Royal Titans"].check({ ...clean, hits: { "Elemental Blast": { damaged: 0 } } }), true);
  assert.equal(judges["One by one"].check({ ...clean, facts: { attackedBoth: true } }), false);
  assert.equal(judges["Elemental Company"].check({ ...clean, facts: { attackedElemental: true } }), false);
  assert.equal(judges["I need room"].check({ ...clean, facts: { wallsFaded: 1 } }), false);
  assert.equal(judges["No time to pray"].check({ ...clean, prayerLost: true }), false);
  assert.equal(judges["Let them fight"].check({ ...clean, facts: { elementalsKilledByWalls: 9 } }), false);
  assert.equal(judges["It takes too long"].check({ ...clean, facts: { diedIn: { branda: 90, eldric: null } } }), false);
  assert.equal(judges["It takes too long"].check({ ...clean, facts: { diedIn: { branda: 90, eldric: 119 } } }), false);
  // What it reads of a fight: attacks on both titans while both live, and on an elemental.
  const engine = fight({ seed: 2 });
  const facts = {};
  const attack = (targetId) => [{ type: "attack_started", sourceId: "player", targetId }];
  observe(state(engine), facts, { events: attack("branda"), engine });
  assert.equal(facts.attackedBoth, undefined);
  observe(state(engine), facts, { events: attack("eldric"), engine });
  assert.equal(facts.attackedBoth, true);
  assert.equal(facts.attackedElemental, undefined);
  observe(state(engine), facts, { events: attack("royal-titans-fire-elemental-1"), engine });
  assert.equal(facts.attackedElemental, true);
}

console.log("royal titans rules: the first phase's beat, stomps, walls, elementals, the second phase, the blast, the enraged survivor, the kill, ranged defence, the practice actions and the judges");
