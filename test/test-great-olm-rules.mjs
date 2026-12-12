// The Great Olm's rules, run in the engine without a browser (the harness's
// runScenario): what each facing of the head sees and where it turns, on its
// 4-tick beat; a sphere not prayed against takes half his hitpoints; both
// claws of a phase dead, it rises on the other wall 38 ticks after; in the
// last phase a claw grows back while the other lives; the flame wall's fires
// block their tiles until a water spell douses one; a death sends the player
// back outside the barrier, whole, and the fight goes on, after the kill too;
// the barrier is passed only by clicking it, and from outside it no part can
// be attacked; lightning strikes the first tile of its column; the Olm rises
// only as he first comes in.
// (client/encounters/great-olm/; the recorded numbers are named there.)
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, magicGear, meleeGear } from "../tools/determinism/scenarios/common.mjs";

const KIND = "great_olm";
const LEFT = "great-olm-left-claw";
const RIGHT = "great-olm-right-claw";
const HEAD = "great-olm-head";
const state = (engine) => engine.getEncounterSnapshot().state;
// A tile on the other side of the barrier is reached as a player reaches it: a click on the barrier ("Pass"), then
// on the tile once through. A script's moveTo names only the tile.
const throughBarrier = (script) => {
  if (!script) return script;
  let wanted = null;
  return (tick, api) => {
    const moveTo = api.moveTo;
    const steer = () => {
      if (!wanted) return;
      const [x, y] = api.player().position;
      const across = (y < 34) !== (wanted[1] < 34);
      if (across) return moveTo(Math.min(34, Math.max(31, x)), 33);
      moveTo(...wanted);
      wanted = null; // through: the tile itself, once
    };
    const result = script(tick, { ...api, player: api.player, moveTo: (x, y) => { wanted = [x, y]; steer(); } });
    steer();
    return result;
  };
};
const run = (scenario, onTick) => runScenario({ kind: KIND, seed: 4, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true }, ...scenario, script: throughBarrier(scenario.script) }, { onTick });
// A part brought to 1 hitpoint with no defence, so that the next hit on it kills it.
const weaken = (npc) => {
  npc.vitals.hp = 1;
  npc.formulaStats.levels.defence = 1;
  npc.formulaStats.defensive = Object.fromEntries(Object.keys(npc.formulaStats.defensive).map((key) => [key, -64]));
};
// The head's standard attacks and spheres on the player, by tick.
const shotsOf = (engine) => engine.getLastTickEvents().filter((event) => event.type === "zuk_attack" && String(event.attack).startsWith("great_olm_"));

// --- outside the barrier it waits: it rises 7 ticks after the player first comes in ---
{
  let rose = null;
  let entered = null;
  await run({ ticks: 60, script: (tick, api) => tick === 30 && api.moveTo(32, 36) }, (tick, engine) => {
    if (entered === null && engine.player().position[1] >= 34) entered = tick;
    if (rose === null && engine.getLastTickEvents().some((event) => event.type === "game_message" && /rises with the power/.test(event.segments[0].text))) rose = tick;
  });
  assert.ok(entered >= 30, "he stays outside until he walks in");
  assert.equal(rose - entered, 7, "it rises 7 ticks after he comes in");
}

// --- the zones: north of the head's row it faces its left (the west wall's north), and shoots only there ---
{
  const facings = new Map();
  const shots = [];
  await run({ ticks: 80, script: (tick, api) => tick % 4 === 1 && api.moveTo(31, 50) }, (tick, engine) => { // back to row 50 if a portal moves him
    facings.set(tick, state(engine).facing);
    if (shotsOf(engine).length) shots.push(tick);
  });
  assert.equal(facings.get(60), "left", "a player at row 50 has the head face its left (north on the west wall)");
  assert.ok(shots.length >= 4, `the head shoots a player who stays in its third: ${shots}`);
  for (let i = 1; i < shots.length; i++) assert.equal((shots[i] - shots[i - 1]) % 4, 0, `on its 4-tick beat: ${shots}`);
}

// --- what each facing sees, and where it turns (OBS, recorded shots; WIKI's spots 1 to 8) ---
// On the west wall, rows from its own (44), towards its left (north): left sees 44 and up, the middle 39 to 49, the
// right 44 and down. A player it does not see turns it to the middle if the middle sees him, else to the side that
// does. Recent damage breaks a tie between the middle and a side.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.side = "west";
  olm.now = 100;
  const seenFrom = (facing) => [35, 38, 39, 40, 41, 43, 44, 45, 46, 48, 49, 52].filter((y) => olm.sees(facing, [30, y]));
  assert.deepEqual(seenFrom("left"), [44, 45, 46, 48, 49, 52]);
  assert.deepEqual(seenFrom("mid"), [39, 40, 41, 43, 44, 45, 46, 48, 49]);
  assert.deepEqual(seenFrom("right"), [35, 38, 39, 40, 41, 43, 44]);
  const turn = (facing, y, hurt = {}) => {
    olm.facing = facing;
    olm.clawHurtAt = { leftClaw: hurt.left ?? -Infinity, rightClaw: hurt.right ?? -Infinity };
    return olm.turnTowards([30, y]);
  };
  assert.equal(turn("left", 43), "mid", "from the left, row 43 is the middle's");
  assert.equal(turn("left", 36), "right", "row 36 only the right sees");
  assert.equal(turn("right", 47), "mid");
  assert.equal(turn("mid", 50), "left");
  assert.equal(turn("left", 43, { right: 98 }), "right", "the right claw hit 2 ticks before: forced right");
  assert.equal(turn("left", 43, { right: 96 }), "mid", "4 ticks before is too long ago");
  assert.equal(turn("mid", 38, { left: 99 }), "right", "only the right sees row 38");
  assert.equal(turn("mid", 50, { right: 99 }), "left", "only the left sees row 50");
  // OBS: the mage hand can draw the head before the hitsplat (Outside cEhyuva1WCW_xiAkqWPluA, 2921).
  const cast = { sourceId: "player", targetId: RIGHT, style: "magic", launchTick: 98, impactTick: 101, rolledDamage: 26 };
  olm.facing = "left";
  olm.claws.rightClaw = "up";
  olm.clawHurtAt = { leftClaw: -Infinity, rightClaw: -Infinity };
  assert.equal(olm.turnTowards([37, 43], [cast]), "right");
  assert.equal(olm.turnTowards([37, 43], [{ ...cast, rolledDamage: 0 }]), "mid");
  assert.equal(olm.turnTowards([37, 43], [{ ...cast, targetId: LEFT }]), "mid");
  assert.equal(olm.turnTowards([37, 43], [{ ...cast, launchTick: 95 }]), "mid");
  assert.equal(olm.clawHurtAt.rightClaw, -Infinity, "a cast does not record damage before impact");
  // The east wall mirrors it: its left is south.
  olm.side = "east";
  assert.deepEqual([38, 42, 43, 46, 47, 48].filter((y) => olm.sees("left", [32, y])), [38, 42, 43]);

  // Test both edges of the middle's view and their neighbours, with no claw damage.
  for (const [side, x, edge, outside, facing] of [
    ["west", 28, 49, 50, "left"], ["east", 37, 39, 38, "left"],
    ["west", 28, 39, 38, "right"], ["east", 37, 49, 50, "right"],
  ]) {
    olm.side = side;
    olm.facing = "mid";
    olm.clawHurtAt = { leftClaw: -Infinity, rightClaw: -Infinity };
    assert.equal(olm.sees("mid", [x, edge]), true, `${side} row ${edge} remains in view`);
    assert.equal(olm.sees("mid", [x, outside]), false, `${side} row ${outside} breaks sight`);
    assert.equal(olm.turnTowards([x, outside]), facing);
  }

  // The preset's spots 1 to 8 (with 1, 4, 5 and 8 at the observed boundary) turn it as the wiki says, with it on the far
  // wall: 1 and 8 "force the head to turn left when it is facing the middle or right", 4 and 5 right "when it is
  // facing the middle or left", 2 and 7 middle "if it is facing the right", 3 and 6 middle "if it is facing the left".
  const spots = Object.fromEntries(registry.descriptors.get(KIND).tileMarkerPresets[0].markers.map(([x, y, , label]) => [label, [x, y]]));
  const turnsFrom = (side, spot) => {
    olm.side = side;
    olm.clawHurtAt = { leftClaw: -Infinity, rightClaw: -Infinity };
    return Object.fromEntries(["left", "mid", "right"].map((facing) => {
      olm.facing = facing;
      return [facing, olm.sees(facing, spots[spot]) ? "stays" : olm.turnTowards(spots[spot])];
    }));
  };
  for (const [spot, side] of [["1", "east"], ["8", "west"]]) assert.deepEqual(turnsFrom(side, spot), { left: "stays", mid: "left", right: "left" }, `spot ${spot}`);
  for (const [spot, side] of [["4", "east"], ["5", "west"]]) assert.deepEqual(turnsFrom(side, spot), { left: "right", mid: "right", right: "stays" }, `spot ${spot}`);
  for (const [spot, side] of [["2", "east"], ["7", "west"]]) assert.equal(turnsFrom(side, spot).right, "mid", `spot ${spot}`);
  for (const [spot, side] of [["3", "east"], ["6", "west"]]) assert.equal(turnsFrom(side, spot).left, "mid", `spot ${spot}`);
}

// Draw the head right, then stop on the centre row or one tile beyond it without hitting either claw.
for (const [side, x, start, outside] of [["west", 28, 38, 45], ["east", 37, 50, 43]]) {
  for (const row of [44, outside]) {
    await run({
      seed: 1, ticks: 32,
      mechanics: { greatOlmFirstWall: side, greatOlmStartPhase: "final", infiniteHealth: true },
      script: (tick, api) => api.moveTo(x, tick <= 24 ? start : row),
    }, (tick, engine) => {
      if (tick === 24) assert.equal(engine.encounter.facing, "right");
      if (tick >= 29) assert.deepEqual(engine.player().position, [x, row]);
      if (tick === 32) assert.equal(engine.encounter.facing, row === 44 ? "right" : "mid", `${side} row ${row}`);
    });
  }
}

// OBS: Outside cEhyuva1WCW_xiAkqWPluA at 3185. Right claw dead, left hit five ticks ago,
// player on the centre row. The head turns and the left claw plays lightning on the same beat.
for (const catchUp of [false, true]) {
  await run({ ticks: 35, script: (tick, api) => tick === 1 && api.moveTo(31, 44) }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 31) {
      olm.claws.rightClaw = "dead";
      olm.clawHurtAt.leftClaw = 27;
      olm.clawIndex = 1;
      olm.catchUp = catchUp;
    }
    if (tick === 32) {
      assert.equal(olm.facing, catchUp ? "mid" : "left", "a catch-up shot takes priority over following the claw");
      assert.equal(olm.looks.leftClaw.seqId, 7368);
      assert.equal(olm.clawIndex, 2);
      assert.equal(olm.catchUp, false);
    }
    if (tick === 35) assert.equal(olm.looks.leftClaw.seqId, 7365);
  });
}

// Solo 3:0 with and without a ghost, and 4:1 with a lance. Mirror the inputs on the other wall.
for (const wall of ["west", "east"]) for (const route of ["trident", "ghost", "lance"]) {
  const mage = route !== "lance";
  const first = mage ? 24 : 21;
  const moves = mage ? { 1: 43, 5: 47, 9: 50 } : { 2: 47, 5: 43, 7: 48, 9: 50 };
  const swings = [];
  const shots = [];
  await runScenario({
    kind: KIND, seed: 1, ticks: 68,
    mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: wall, infiniteHealth: true },
    ...route === "ghost" ? {
      equipment: { ...magicGear.equipment, weapon: 12899, shield: 25818 },
      attackStyles: { powered_staff: 0 }, inventory: [27281],
      supplies: { spellbook: "arceuus", runePouch: { kind: "divine", slots: [{ id: 554 }, { id: 565 }, { id: 30843 }, { id: 560 }] } },
    } : mage ? {
      equipment: { ...magicGear.equipment, weapon: 12899 }, attackStyles: { powered_staff: 0 },
    } : { equipment: { ...meleeGear.equipment, weapon: 22978 } },
    script(tick, api) {
      const move = (row) => wall === "west" ? api.moveTo(28, row) : api.moveTo(37, 88 - row);
      if (api.player().position[1] < 34) return api.moveTo(32, 33);
      if (route === "ghost" && tick === 16) api.act({ type: "castThrall", spell: "Resurrect Greater Ghost" });
      if (tick < first) return move(50);
      const offset = (tick - first) % (mage ? 12 : 16);
      if (offset % 4 === 0) attack(api, mage ? RIGHT : LEFT);
      if (moves[offset]) {
        attack(api, null);
        move(moves[offset]);
      }
    },
  }, { onTick(tick, engine) {
    if (route === "trident" && tick >= 24 && tick % 4 === 0) {
      assert.equal(engine.encounter.facing, ["left", "right", "mid"][(tick / 4) % 3], `${wall} tick ${tick}`);
    }
    for (const event of engine.getLastTickEvents()) {
      if (event.type !== "attack_started") continue;
      if (event.sourceId === "player") swings.push(tick);
      if (event.sourceId === HEAD) shots.push(tick);
    }
  } });
  assert.deepEqual(swings, Array.from({ length: 12 }, (_, i) => first + 4 * i));
  assert.deepEqual(shots, mage ? [] : [36, 52, 68], wall);
}

// --- a sphere not prayed against takes half the player's hitpoints ---
{
  let sphereAt = null;
  let hpBefore = null;
  let hpAfter = null;
  await run({ ticks: 600, mechanics: { greatOlmFirstWall: "west" }, script: (tick, api) => tick % 4 === 1 && api.moveTo(31, 43) }, (tick, engine) => {
    const text = engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")).join("|");
    if (sphereAt === null && /fires a sphere/.test(text)) {
      sphereAt = tick;
      hpBefore = engine.player().vitals.hp;
    }
    if (sphereAt !== null && tick === sphereAt + 7) hpAfter = engine.player().vitals.hp; // OBS: the tick after it lands
  });
  assert.ok(sphereAt !== null, "a sphere within 600 ticks");
  assert.ok(hpAfter <= Math.ceil(hpBefore / 2) + 1, `half his hitpoints: ${hpBefore} to ${hpAfter}`);
}

// --- both claws dead: it sinks, and rises on the east wall 38 ticks after the last ---
{
  let lastDeath = null;
  let rose = null;
  await run({
    ticks: 160,
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 41);
      // 1 hitpoint and no defence: the bow kills each with its first shot.
      if (tick === 25) for (const id of [LEFT, RIGHT]) weaken(api.engine.worldState.getNpc(id));
      if (tick >= 25 && tick < 80) {
        const target = [RIGHT, LEFT].find((id) => api.npcs().some((npc) => npc.id === id && !npc.untargetable));
        if (target && api.player().attackTarget !== target) api.act({ type: "attackTarget", targetId: target });
      }
    },
    equipment: { weapon: 20997 }, supplies: { equippedAmmo: { id: 11212 } },
  }, (tick, engine) => {
    for (const event of engine.getLastTickEvents()) if (event.type === "actor_died" && [LEFT, RIGHT].includes(event.actorId)) lastDeath = tick;
    if (rose === null && lastDeath !== null && state(engine).side === "east") rose = tick;
  });
  assert.ok(lastDeath !== null, "both claws died");
  assert.equal(rose - lastDeath, 38, "it rises 38 ticks after the last claw");
}

// --- the last phase: a claw killed while the other lives grows back ---
{
  let regrown = null;
  let died = null;
  await run({
    ticks: 110,
    mechanics: { greatOlmFirstWall: "west", infiniteHealth: true, greatOlmStartPhase: "final" },
    equipment: { weapon: 20997 }, supplies: { equippedAmmo: { id: 11212 } },
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 41);
      if (tick === 25) weaken(api.engine.worldState.getNpc(RIGHT));
      if (tick >= 25 && died === null && api.player().attackTarget !== RIGHT) api.act({ type: "attackTarget", targetId: RIGHT });
    },
  }, (tick, engine) => {
    if (died === null && engine.getLastTickEvents().some((event) => event.type === "actor_died" && event.actorId === RIGHT)) died = tick;
    if (regrown === null && state(engine).regrowths > 0) regrown = tick;
  });
  assert.ok(died !== null, "the right claw died");
  assert.equal(regrown - died, 34, "it regains control 34 ticks after");
}

// --- the flame wall: its fires block their tiles; a water spell puts one out ---
{
  let blocked = null;
  let doused = null;
  await run({
    ticks: 80,
    mechanics: { greatOlmFirstWall: "west", infiniteHealth: true, greatOlmStartPhase: "final" },
    equipment: { weapon: 1381 }, // Staff of air
    supplies: { runePouch: { kind: "standard", slots: [{ id: 555 }, { id: 556 }, { id: 565 }] }, spellbook: "standard" }, // water, air, blood
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 43);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "flameWall" } });
      const fire = api.npcs().find((npc) => npc.id.startsWith("great-olm-fire") && npc.position[0] === 31 && npc.position[1] === 44);
      if (fire && doused === null && tick >= 31 && api.player().attackTarget !== fire.id) api.act({ type: "manualCast", targetId: fire.id, spellName: "Water Wave" });
    },
  }, (tick, engine) => {
    const fires = engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("great-olm-fire") && npc.alive);
    if (blocked === null && fires.length) blocked = fires.length;
    if (blocked && doused === null && engine.getLastTickEvents().some((event) => event.type === "actor_died" && event.actorId.startsWith("great-olm-fire"))) doused = tick;
  });
  assert.equal(blocked, 20, "two walls of 10 fires across the floor");
  assert.ok(doused !== null, "a Water Wave puts a fire out");
}

// --- a fire gone at with no water spell: the game says so, and the fire stays (OBS: 9 times in 4 raids) ---
{
  let told = 0;
  let put = false;
  let fires = 0;
  await run({
    ticks: 60,
    mechanics: { greatOlmFirstWall: "west", infiniteHealth: true, greatOlmStartPhase: "final" },
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 43);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "flameWall" } });
      const fire = api.npcs().find((npc) => npc.id.startsWith("great-olm-fire") && npc.position[0] === 31 && npc.position[1] === 44);
      if (fire && tick >= 31 && api.player().attackTarget !== fire.id) api.act({ type: "attackTarget", targetId: fire.id });
    },
  }, (tick, engine) => {
    if (engine.getLastTickEvents().some((event) => event.type === "game_message" && /magical fire doesn.t seem likely to be affected by anything you.re carrying/.test(event.segments[0].text))) told++;
    fires = Math.max(fires, engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("great-olm-fire") && npc.alive).length);
    if (engine.getLastTickEvents().some((event) => event.type === "actor_died" && event.actorId.startsWith("great-olm-fire"))) put = true;
  });
  assert.equal(fires, 20, "the walls came");
  assert.ok(told > 0, "a weapon on a fire: the game says it does nothing");
  assert.equal(put, false, "and no fire is put out");
}

// --- a death is not the end: he comes back down the rope outside the barrier, whole, and the Olm fights on ---
// --- he is gone the 12 ticks of the death and the climb (OBS 24 of 24), and steps the tick after ---
{
  let respawned = null;
  let after = null;
  let movedAt = null;
  const result = await run({ ticks: 110, mechanics: { greatOlmFirstWall: "west" }, startHp: 1, script: (tick, api) => (tick === 1 || (respawned !== null && tick > respawned)) && api.moveTo(31, 43) }, (tick, engine) => {
    const at = engine.player().position;
    if (respawned !== null && movedAt === null && (at[0] !== 32 || at[1] !== 23)) movedAt = tick;
    const event = engine.getLastTickEvents().find((each) => each.type === "player_respawned");
    if (respawned === null && event) {
      respawned = tick;
      const player = engine.player();
      // (the harness walks him on toward the clicked tile: the event tells where he stood up)
      after = { alive: player.alive, hp: player.vitals.hp, position: event.position, deaths: state(engine).deaths };
    }
  });
  assert.ok(respawned !== null, "the first hit on 1 hitpoint kills him");
  assert.deepEqual(after, { alive: true, hp: 99, position: [32, 23], deaths: 1 });
  assert.equal(movedAt - respawned, 13, "held through the 12 ticks after the death, clicking all along");
  assert.notEqual(result.outcome?.phase ?? result.outcome, "failed", "the run goes on");
}

// --- what was coming at him dies with him: a portal called before his death does not take him after it ---
{
  let respawnedAt = null;
  let taken = false;
  let hitAfter = 0;
  await run({
    ticks: 70, mechanics: { greatOlmFirstWall: "west" },
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 43);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "teleport" } });
      // Two ticks into the portal, a blow that kills him (the encounter's own hazard list, as its powers use it).
      if (tick === 28) api.engine.encounter.pending.push({ source: "Test", baseDamage: 99, attackType: "typeless", playerPosition: [...api.player().position] });
      if (tick === 29) api.moveTo(32, 23); // and he waits outside
    },
  }, (tick, engine) => {
    const events = engine.getLastTickEvents();
    if (respawnedAt === null && events.some((event) => event.type === "player_respawned")) respawnedAt = tick;
    if (events.some((event) => event.type === "game_message" && /taken to a random spot|no effect/.test(event.segments[0].text))) taken = true;
    if (respawnedAt !== null && tick > respawnedAt) hitAfter += events.filter((event) => event.type === "hit_applied" && event.targetId === "player").length;
  });
  assert.ok(respawnedAt !== null, "he died and stood up outside");
  assert.equal(taken, false, "the portal of his last life does not take him");
  assert.equal(hitAfter, 0, "nothing of the Olm's reaches him outside");
}

// --- the barrier is solid: a click past it does not go through; a click on it ("Pass") takes him through from the ---
// --- tile in front, two tiles in a tick, and out again the same way (OBS: [32, 32] at 2102, [32, 34] at 2103) ---
{
  const at = {};
  await runScenario({ kind: KIND, seed: 4, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true }, ticks: 34, script: (tick, api) => {
    if (tick === 1) api.moveTo(32, 36); // a tile past it, three rows in
    if (tick === 10) api.moveTo(32, 33); // the barrier
    if (tick === 16) api.moveTo(33, 37);
    if (tick === 20) api.moveTo(33, 33); // the barrier, from inside
  } }, { onTick: (tick, engine) => { at[tick] = engine.player().position.join(","); } });
  assert.equal(at[9], "32,32", "walking to a tile past it stops in front of it");
  assert.equal(at[10], "32,34", "the barrier clicked from in front: through it");
  assert.equal(at[19], "33,37");
  assert.equal(at[21], "33,34", "walked up to it from inside");
  assert.equal(at[22], "33,32", "and back out");
  assert.equal(at[30], "33,32", "the same tile, still handed in, does not take him back");
}

// --- the flame wall: a step out on the tick after the throw escapes it; one tried as the flames land is held, and ---
// --- the player between the walls is scorched (OBS: the leap the tick after the throw, the rows held from the flames) ---
for (const [stepAt, escapes] of [[41, true], [43, false]]) {
  let scorched = false;
  let at50 = null;
  await run({ ticks: 52, script: (tick, api) => {
    if (tick === 1) api.moveTo(31, 43);
    if (tick === 40) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "flameWall" } });
    if (tick === stepAt) api.moveTo(31, 39);
  } }, (tick, engine) => {
    if (engine.getLastTickEvents().some((event) => event.type === "game_message" && /scorched by the imbued/.test(event.segments[0].text))) scorched = true;
    if (tick === 50) at50 = engine.player().position[1];
  });
  assert.equal(scorched, !escapes, `a step at ${stepAt - 40} ticks after the throw ${escapes ? "escapes" : "is held"}`);
  if (!escapes) assert.equal(at50, 43, "held in the middle row");
}

// --- the clench: a hit of 30 or more on the left claw with the right claw up clenches it (WIKI; OBS 1 of 1) ---
// --- and a style other than a part's own does a third: the bow on the left claw ---
{
  const melee = { weapon: 22978, shield: 22322, head: 26382, body: 26384, legs: 26386, hands: 22981, boots: 13239, amulet: 29801, cape: 21295, ring: 28307 };
  let clenched = null;
  let biggest = 0;
  await run({
    ticks: 160, equipment: melee,
    script: (tick, api) => {
      if (tick === 1) api.moveTo(28, 48);
      if (tick >= 22 && clenched === null && api.player().attackTarget !== LEFT) api.act({ type: "attackTarget", targetId: LEFT });
    },
  }, (tick, engine) => {
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "hit_applied" && event.targetId === LEFT) biggest = Math.max(biggest, event.damage ?? 0);
      if (clenched === null && event.type === "game_message" && /clenches to protect itself/.test(event.segments[0].text)) clenched = { tick, untargetable: engine.worldState.getNpc(LEFT).untargetable, biggest };
    }
  });
  assert.ok(clenched, "the lance clenches it");
  assert.ok(clenched.untargetable && clenched.biggest >= 30, JSON.stringify(clenched));
  let most = 0;
  await run({
    ticks: 160, ...{ equipment: { weapon: 20997, head: 27235, body: 27238, legs: 27241, hands: 26235, amulet: 19547, cape: 28951, ring: 28310 }, supplies: { equippedAmmo: { id: 11212 } } },
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 44);
      if (tick >= 22 && api.player().attackTarget !== LEFT) api.act({ type: "attackTarget", targetId: LEFT });
    },
  }, (tick, engine) => {
    for (const event of engine.getLastTickEvents()) if (event.type === "hit_applied" && event.targetId === LEFT) most = Math.max(most, event.damage ?? 0);
  });
  assert.ok(most > 0 && most <= 30, `the bow does a third on the left claw: at most ${most}`);
}

// --- moved by the Olm, he stays moved: a crystal burst shunts him off the tile he clicked, and he does not walk back ---
{
  let shuntedAt = null;
  let later = null;
  await run({
    ticks: 40,
    script: (tick, api) => {
      if (tick === 1) api.moveTo(32, 41);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "crystalBurst" } });
    },
  }, (tick, engine) => {
    if (shuntedAt === null && engine.getLastTickEvents().some((event) => event.type === "game_message" && /shunts you/.test(event.segments[0].text))) shuntedAt = tick;
    if (shuntedAt !== null && tick === shuntedAt + 4) later = [...engine.player().position];
  });
  assert.ok(shuntedAt !== null, "the burst shunts him");
  assert.notDeepEqual(later, [32, 41], "he stays off the crystal");
}

// --- a thrall's hit on a claw counts for a forced turn (WIKI: "all damage, such as thralls and burns") ---
// The player raises a ghost, casts once at the right claw to give it its target, and walks off: from then on the hits
// on the claw are the thrall's, and each is the damage the head turns by (the claw's hitpoints, read every tick).
{
  const arceuus = {
    equipment: { weapon: 24425, shield: 25818, head: 21018, body: 21021, legs: 21024, amulet: 12002 }, // Eldritch nightmare staff, Book of the Dead, Ancestral, Occult
    inventory: [27281], // Divine rune pouch
    supplies: { spellbook: "arceuus", runePouch: { kind: "divine", slots: [{ id: 554 }, { id: 565 }, { id: 30843 }, { id: 560 }] } }, // fire, blood, aether, death
  };
  let thrallHits = 0;
  let missed = 0;
  let pending = null;
  await run({
    ticks: 110, ...arceuus,
    script: (tick, api) => {
      if (tick === 1) api.moveTo(31, 43);
      if (tick === 24) api.act({ type: "castThrall", spell: "Resurrect Greater Ghost" });
      if (tick === 30) api.act({ type: "manualCast", targetId: RIGHT, spellName: "Ghostly Grasp" });
      if (tick === 36) api.moveTo(32, 44); // and leaves the claw to the thrall
    },
  }, (tick, engine) => {
    if (pending !== null) {
      if (engine.encounter.clawHurtAt.rightClaw < pending) missed++;
      pending = null;
    }
    if (tick > 42 && engine.getLastTickEvents().some((event) => event.type === "hit_applied" && event.targetId === RIGHT && event.damage > 0)) {
      thrallHits++;
      pending = tick;
    }
  });
  assert.ok(thrallHits > 0, "the thrall hits the claw on its own");
  assert.equal(missed, 0, "each of its hits is damage the head can be forced by");
}

// --- from outside the barrier no part can be attacked; back in the room they can ---
{
  const open = (engine) => engine.getState().npcs.filter((npc) => [HEAD, LEFT, RIGHT].includes(npc.id) && !npc.untargetable).length;
  let inside = null;
  let outside = null;
  let back = null;
  await runScenario({ kind: KIND, seed: 3, ticks: 110, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true },
    script(tick, api) {
      const y = api.player().position[1];
      if (tick < 40) api.moveTo(33, y < 34 ? 33 : 36);
      else if (tick < 80) api.moveTo(34, y >= 34 ? 33 : 32); // "Pass" again, back out
      else api.moveTo(33, y < 34 ? 33 : 36);
    } }, { onTick(tick, engine) {
    if (tick === 38) inside = open(engine);
    if (tick === 78) outside = [engine.player().position[1], open(engine)];
    if (tick === 108) back = [engine.player().position[1], open(engine)];
  } });
  assert.equal(inside, 3, "in the room, the head and both claws can be attacked");
  assert.ok(outside[0] < 34, "he is back outside the barrier");
  assert.equal(outside[1], 0, "from outside, none of them can");
  assert.ok(back[0] >= 34 && back[1] === 3, "and all three again once he is back in");
}

// --- lightning: a bolt strikes the first tile of its column, on the claw's own tick ---
{
  let firstTiles = 0;
  let struck = 0;
  await runScenario({ kind: KIND, seed: 9, ticks: 700, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true },
    script(tick, api) {
      const y = api.player().position[1];
      if (y < 34) api.moveTo(32, 33);
      else if (tick % 3 === 0) api.moveTo(32, 52);
      if (tick > 60 && tick % 12 === 0) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "lightning" } });
    } }, { onTick(tick, engine) {
    const [x, y] = engine.player().position;
    // A bolt thrown this tick down his column from the floor's last row has stepped on to row 51.
    const born = engine.encounter.floor.bolts.some((bolt) => bolt.bornAt === tick && bolt.x === 32 && bolt.y === 51);
    // (Not while a bind still holds him, its last tick included: a bound player is not struck again.)
    if (!born || x !== 32 || y !== 52 || engine.encounter.floor.boundUntil >= tick && !engine.getLastTickEvents().some((event) => event.type === "game_message" && /electrocuted/.test(event.segments[0].text))) return;
    firstTiles++;
    if (engine.getLastTickEvents().some((event) => event.type === "game_message" && /electrocuted/.test(event.segments[0].text))) struck++;
  } });
  assert.ok(firstTiles >= 3, `bolts began on his tile: ${firstTiles}`);
  assert.equal(struck, firstTiles, "each struck him there");
}

// --- lightning reaches the doorway's row (34) in its columns (31 to 34), and never the tile (37, 52) ---
{
  const drawn = new Set();
  let struckInDoorway = 0;
  await runScenario({ kind: KIND, seed: 9, ticks: 900, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true },
    script(tick, api) {
      const y = api.player().position[1];
      if (y < 34) api.moveTo(32, 33);
      else if (tick % 3 === 0) api.moveTo(32, 34);
      if (tick > 60 && tick % 12 === 0) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "lightning" } });
    } }, { onTick(tick, engine) {
    const events = engine.getLastTickEvents();
    for (const event of events) if (event.type === "inferno_visual" && event.olm) for (const graphic of event.graphics) if (graphic.spotAnimId === 1356) drawn.add(graphic.target.position.join(","));
    const [x, y] = engine.player().position;
    if (x === 32 && y === 34 && events.some((event) => event.type === "game_message" && /electrocuted/.test(event.segments[0].text))) struckInDoorway++;
  } });
  const rowsOf = (x) => [...drawn].map((tile) => tile.split(",").map(Number)).filter((tile) => tile[0] === x).map((tile) => tile[1]);
  for (const x of [31, 32, 33, 34]) assert.equal(Math.min(...rowsOf(x)), 34, `column ${x}'s bolts run into the doorway's row`);
  for (const x of [28, 30, 35, 37]) assert.equal(Math.min(...rowsOf(x)), 35, `column ${x}'s bolts stop at the floor's first row`);
  assert.equal(Math.max(...rowsOf(37)), 51, "no bolt on (37, 52)");
  assert.equal(Math.max(...rowsOf(36)), 52);
  assert.ok(struckInDoorway >= 3, `a player in the doorway is struck: ${struckInDoorway}`);
}

// OBS: the facing is Olm's own. Switching walls reverses the rows but keeps the launch heights.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const player = { id: "player", position: [32, 44], size: 1 };
  for (const side of ["west", "east"]) {
    olm.side = side;
    for (const [facing, height] of [["mid", 340], ["left", 355], ["right", 360]]) {
      olm.facing = facing;
      assert.equal(olm.shotVisual(1339, player, 71).startHeight, height, `${side} wall, facing ${facing}`);
    }
  }
}

// OBS: player-targeted acid and Deep Burn have a different slope from the orbs and spheres.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.side = "west";
  olm.facing = "mid";
  const player = { id: "player", position: [31, 44], size: 1 };
  for (const [id, slope] of [[1354, 0], [1349, 0], [1339, 5], [1340, 5], [1341, 5], [1343, 5], [1345, 5]]) {
    assert.equal(olm.shotVisual(id, player, 66).slope, slope, `slope of shot ${id}`);
  }

  // OBS: the two pools of one cast can arrive at different times (136 and 86 cycles).
  const tiles = [[36, 44], [30, 48]];
  olm.randomFloorTile = () => tiles.shift();
  olm.floor = olm.newFloor();
  const events = [];
  olm.lifeSiphon({ tick: 10, tickEvents: { emit: (event) => events.push(event) } });
  const visual = events.find((event) => event.type === "inferno_visual");
  assert.deepEqual(visual.projectiles.map((shot) => shot.endDelayCycles), [136, 86]);
  assert.deepEqual(visual.graphics.map((pool) => pool.delayCycles), [136, 86]);
  assert.equal(olm.floor.siphon.at, 18, "the eight-tick damage check stays fixed");
}

// OBS: two launches, followed by nine projectiles from each far edge towards the head.
{
  const { registry } = await loadEnvironment();
  for (const side of ["west", "east"]) {
    const olm = registry.factories.get(KIND)();
    olm.side = side;
    const shots = [];
    const player = { alive: true, position: [32, 44] };
    const ctx = { tick: 0, world: { getPlayer: () => player }, tickEvents: { emit: (event) => shots.push(...(event.projectiles ?? [])) } };
    olm.flameWall(ctx);
    assert.equal(shots.length, 20);
    const far = side === "west" ? 37 : 28;
    for (const row of [43, 45]) {
      const spread = shots.filter((shot) => shot.spotAnimId === 1348 && shot.target.position[1] === row);
      assert.deepEqual(spread.map((shot) => shot.slope), [50, 44, 38, 33, 27, 22, 16, 11, 5]);
      spread.forEach((shot, i) => {
        assert.deepEqual(shot.sourcePosition, [far + 0.5, row + 0.5]);
        assert.equal(shot.target.position[0], side === "west" ? 36 - i : 29 + i);
        assert.deepEqual([shot.startDelayCycles, shot.endDelayCycles], [60, 90]);
      });
    }
  }
}

// OBS: both crystal types start 64 units towards the target from a neighbouring tile.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 42 });
  olm.inRoom = true;
  olm.phase = "active";
  const shots = [];
  const player = { alive: true, position: [32, 44] };
  const ctx = { tick: 0, world: { getPlayer: () => player }, tickEvents: { emit: (event) => shots.push(...(event.projectiles ?? [])) } };
  olm.fallingCrystals(ctx);
  for (const { task, tick } of [...olm.tasks]) task({ ...ctx, tick });
  assert.ok(new Set(shots.map((shot) => shot.sourcePosition.join(","))).size > 1);
  olm.dropCrystal(ctx, player.position);
  assert.deepEqual([...new Set(shots.map((shot) => shot.spotAnimId))], [1352, 1357]);
  for (const shot of shots) {
    assert.equal(shot.startOffset, 64);
    assert.equal(shot.endDelayCycles, shot.spotAnimId === 1352 ? 60 : 120);
    assert.deepEqual(shot.target.position, player.position);
    const [x, y] = shot.sourcePosition;
    assert.equal(Math.max(Math.abs(x - 32.5), Math.abs(y - 44.5)), 1);
  }
}

// --- what the head throws leaves its mouth as it faces: on the west wall row 44, or 46 facing its left, 42 its right ---
{
  const thrown = [];
  let facing = null;
  await runScenario({ kind: KIND, seed: 4, ticks: 140, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true },
    script(tick, api) {
      const y = api.player().position[1];
      if (y < 34) api.moveTo(32, 33);
      else if (tick % 4 === 1) api.moveTo(31, 50);
      for (const [at, power] of [[90, "crystalBombs"], [100, "acidSpray"], [110, "flameWall"], [125, "lifeSiphon"]]) {
        if (tick === at) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power } });
      }
    } }, { onTick(tick, engine) {
    // A power thrown by a command comes with the tick's hazards, before the head's own step: it faces as it did a tick ago.
    const faced = facing;
    facing = state(engine).facing;
    if (tick < 90) return;
    for (const event of engine.getLastTickEvents()) {
      if (event.type !== "inferno_visual" || !event.olm) continue;
      for (const shot of event.projectiles) {
        if (![1357, 1354, 1347, 1355].includes(shot.spotAnimId) || shot.startDelayCycles !== 32) continue;
        if (shot.spotAnimId === 1354 && shot.target.kind === "tile") assert.equal(shot.slope, 5, "acid spray keeps its arc");
        assert.equal(shot.startHeight, { mid: 340, left: 355, right: 360 }[faced]);
        thrown.push({ id: shot.spotAnimId, from: shot.sourcePosition, faced });
      }
    }
  } });
  const row = { left: 46.5, mid: 44.5, right: 42.5 };
  assert.deepEqual([...new Set(thrown.map((shot) => shot.id))].sort(), [1347, 1354, 1355, 1357], "bombs, acid, the flame wall and Life Siphon were thrown");
  for (const shot of thrown) assert.deepEqual(shot.from, [27.5, row[shot.faced]], `${shot.id} leaves the mouth as it faces (${shot.faced})`);
  assert.ok(thrown.some((shot) => shot.faced === "left"), "some of them with the head turned to its left");
}

// --- acid poisons: a pool's hit brings a poison that starts at 2 (a severity of 10); not through a serpentine helm ---
{
  const poisoned = async (equipment) => {
    let severity = 0;
    let said = 0;
    const pulses = [];
    await runScenario({ kind: KIND, seed: 4, ticks: 260, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true }, ...(equipment ? { equipment } : {}),
      script(tick, api) {
        const y = api.player().position[1];
        if (y < 34) api.moveTo(32, 33);
        else if (tick === 30) api.moveTo(33, 40);
        if (tick === 60) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "acidDrip" } });
        // Out of the acid once it has dripped: only the poison's own hits after that.
        if (tick === 90) api.moveTo(33, 48);
        if (tick > 95 && tick % 5 === 0) api.moveTo(33, 48);
      } }, { onTick(tick, engine) {
      severity = Math.max(severity, engine.player().poisonState.poisonVarp);
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message" && event.segments[0].text === "You have been poisoned!") said++;
        if (tick > 100 && event.type === "hitsplat_spawned" && event.targetId === "player" && event.hitsplatType === "poison") pulses.push(event.amount);
      }
    } });
    return { severity, said, pulses };
  };
  const bare = await poisoned();
  assert.equal(bare.severity, 10, "a pool's hit poisons him, at a severity of 10");
  assert.equal(bare.said, 1, "and the game says so, once");
  assert.deepEqual(bare.pulses.slice(0, 3), [2, 2, 2], `its hits start at 2: ${bare.pulses}`);
  assert.ok(bare.pulses.every((amount, index) => amount <= (bare.pulses[index - 1] ?? 2) && amount >= 1), `and run down from there: ${bare.pulses}`);
  const helmed = await poisoned({ head: 13197 }); // Tanzanite helm
  assert.deepEqual([helmed.severity, helmed.said], [0, 0], "a serpentine helm keeps the poison off");
}

// --- an orb in flight as the head dies: it may kill him, but he comes back down and the kill stands ---
{
  let step = 0;
  let respawned = false;
  let outcome = null;
  await runScenario({ kind: KIND, seed: 1, ticks: 120, mechanics: { greatOlmFirstWall: "west", greatOlmStartPhase: "final" },
    script: (tick, api) => (api.player().position[1] < 34 && tick < 5 ? api.moveTo(32, 33) : tick === 12 && api.moveTo(33, 44)) }, { onTick(tick, engine) {
    const olm = engine.encounter;
    const player = engine.player();
    const world = olm.context?.world;
    if (step < 3 && player.alive) player.vitals.hp = player.vitals.maxHp;
    if (step === 0 && state(engine).phase === "active" && tick > 40) {
      for (const id of [LEFT, RIGHT]) olm.onNpcDefeated({ npcId: id, tick }, olm.context, "encounter-owned");
      step = 1;
    }
    if (step === 1 && state(engine).finalStand) step = 2;
    if (step === 2 && shotsOf(engine).some((shot) => shot.impactTick > tick + 1)) {
      player.vitals.hp = 1;
      world.getNpc(HEAD).alive = false;
      olm.onNpcDefeated({ npcId: HEAD, tick }, olm.context, "encounter-owned");
      step = 3;
    }
    if (engine.getLastTickEvents().some((event) => event.type === "player_respawned")) respawned = true;
    outcome = olm.getOutcome().phase;
  } });
  assert.equal(step, 3, "the head died with an orb in flight");
  assert.ok(respawned, "the orb killed him, and he came back down the rope");
  assert.equal(outcome, "victory", "the kill stands");
}

// --- the wall of each phase: the first differs by run, then the other in turn (OBS) ---
{
  const { registry } = await loadEnvironment();
  const wallsOf = (seed, mechanics) => {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: seed });
    olm.configureRunStart(mechanics, null);
    return { walls: [0, 1, 2].map((index) => olm.sideOf(index)), side: olm.side };
  };
  const drawn = Array.from({ length: 40 }, (_, seed) => wallsOf(seed + 1, {}).walls);
  for (const walls of drawn) assert.ok(walls[0] !== walls[1] && walls[0] === walls[2], "the walls in turn: " + walls);
  assert.deepEqual([...new Set(drawn.map((walls) => walls[0]))].sort(), ["east", "west"], "either wall first, by the run's seed");
  assert.deepEqual(wallsOf(7, {}).walls, wallsOf(7, {}).walls, "the same seed, the same wall");
  assert.deepEqual(wallsOf(1, { greatOlmFirstWall: "east" }).walls, ["east", "west", "east"]);
  assert.deepEqual(wallsOf(1, { greatOlmFirstWall: "west" }).walls, ["west", "east", "west"]);
  assert.equal(wallsOf(1, { greatOlmFirstWall: "east", greatOlmStartPhase: "second" }).side, "west", "a run started at the second phase is on the other wall");
}

// --- its claws are his to attack 6 ticks after it rises, their fighting locs a tick after (OBS) ---
{
  let rose = null;
  let open = null;
  let drawn = null;
  await run({ ticks: 40, script: (tick, api) => tick === 1 && api.moveTo(31, 41) }, (tick, engine) => {
    if (rose === null && engine.getLastTickEvents().some((event) => event.type === "game_message" && /rises with the power/.test(event.segments[0].text))) rose = tick;
    if (open === null && engine.worldState.getNpc(LEFT)?.untargetable === false) open = tick;
    if (drawn === null && state(engine).looks.leftClaw?.stage === "active") drawn = tick;
  });
  assert.equal(open - rose, 6, "a claw can be attacked 6 ticks after it rises");
  assert.equal(drawn - rose, 7, "its fighting loc 7 ticks after");
}

// --- the left claw's special is skipped on a step where the head turns to find him, and the rotation moves on (OBS) ---
{
  const rotation = [7356, 7358, 7359]; // crystal burst, lightning, teleport (ids.js)
  let rose = null;
  let faced = null;
  const turned = new Set();
  const fired = new Map();
  await run({
    ticks: 700,
    // To and fro between the north and the south of the floor, so that the head keeps losing him.
    script: (tick, api) => tick % 22 === 1 && api.moveTo(31, Math.floor(tick / 22) % 2 === 0 ? 50 : 37),
  }, (tick, engine) => {
    if (rose === null && engine.getLastTickEvents().some((event) => event.type === "game_message" && /rises with the power/.test(event.segments[0].text))) rose = tick;
    const now = state(engine);
    if (faced !== null && now.facing !== faced) turned.add(tick);
    faced = now.facing;
    const look = now.looks.leftClaw;
    if (look && rotation.includes(look.seqId) && !fired.has(look.start)) fired.set(look.start, look.seqId);
  });
  // Its special steps: the first 19 ticks after it rises, then every 16.
  const steps = Array.from({ length: Math.floor((700 - rose - 19) / 16) + 1 }, (_, n) => rose + 19 + 16 * n);
  assert.deepEqual([...fired.keys()].filter((tick) => !steps.includes(tick)), [], "specials only on their steps");
  const skipped = steps.filter((tick) => !fired.has(tick));
  assert.ok(skipped.length >= 3 && fired.size >= 3, `some skipped, some not: ${skipped.length} and ${fired.size}`);
  for (const [n, tick] of steps.entries()) {
    assert.equal(fired.has(tick), !turned.has(tick), "without claw damage only a loss of sight skips the special: " + tick);
    if (fired.has(tick)) assert.equal(fired.get(tick), rotation[n % rotation.length], "the rotation moves on over a skipped step: " + tick);
  }
}

console.log("Great Olm: its views and turns, its beat, a sphere, the side it rises on, the claw that grows back, the flame wall and its escape, a death sent back outside the barrier, nothing of his last life following him, the barrier passed only by a click on it, the clench, the third of an off-style hit, a shunt that holds, a thrall's hit counted for a forced turn, the wall of each phase, the claws his to attack 6 ticks after it rises, and the special skipped as the head turns all hold");
process.exit(0);
