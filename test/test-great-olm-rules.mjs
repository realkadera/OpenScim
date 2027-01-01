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

// Practice starts use the normal barrier, rising and head clock.
for (const start of ["first", "second", "melee", "head", "halfHead"]) {
  const headOnly = start === "head" || start === "halfHead";
  const mechanics = {
    greatOlmStartPhase: start, greatOlmFirstWall: "east", greatOlmElement: "acid",
    greatOlmAutos: false, greatOlmPowers: false, greatOlmSpecials: false, infiniteHealth: true,
  };
  let firstBeat, firstShadow, regenAt;
  await run({ ticks: 130, mechanics, script: (tick, api) => tick === 1 && api.moveTo(32, 44) }, (tick, engine) => {
    const view = state(engine);
    if (view.phase !== "active") return;
    const world = engine.worldState;
    const head = world.getNpc(HEAD);
    assert.equal(view.startPhase, start);
    assert.equal(view.finalStand, headOnly);
    assert.equal(view.side, start === "second" ? "west" : "east");
    assert.equal(view.phaseName, headOnly ? "final" : "acid");
    assert.equal(new Set(view.phasePowers).size, 2);
    assert.equal(Boolean(world.getNpc(LEFT)), !headOnly);
    assert.equal(Boolean(world.getNpc(RIGHT)), !headOnly && start !== "melee");
    assert.equal(view.practice, true);
    assert.equal(view.cycle.special, null);
    assert.equal(shotsOf(engine).length, 0);
    if (!firstBeat) {
      firstBeat = view.nextStepAt;
      regenAt = head.hitpointRegenNextTick;
      if (!headOnly) world.getNpc(LEFT).vitals.hp -= 2;
    }
    if (view.shadows.length) firstShadow ??= tick;
    const max = head.vitals.maxHp;
    assert.equal(head.vitals.hp, start === "halfHead" ? max / 2 + Number(tick >= regenAt) : max);
    if (!headOnly) {
      const claw = world.getNpc(LEFT);
      assert.equal(claw.vitals.hp, claw.vitals.maxHp - 2 + Number(tick >= regenAt));
    }
  });
  assert.ok(firstBeat && regenAt < 130);
  assert.equal(firstShadow, headOnly ? firstBeat : undefined);
}

// Only the visible band is marked. User markers stay hidden when disabled.
{
  const { visionMarkers, cycleText } = await import("../client/encounters/great-olm/presentation.js");
  const { greatOlmCombatAchievements } = await import("../client/encounters/great-olm/combatAchievements.js");
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const own = { x: 32, y: 44, color: "#FFFFFF" };
  const input = { options: { showTileMarkers: false }, tileMarkers: [own] };
  assert.equal(visionMarkers(input), input);
  for (const side of ["west", "east"]) for (const facing of ["left", "mid", "right"]) {
    const view = { phase: "active", side, facing, nextStepAt: 44, cycle: { step: "X", special: "lightning", autos: true, catchUp: true } };
    input.simulationState = { currentTick: 41, playerPosition: [32, 44], encounter: { state: view },
      mechanicsConfig: { greatOlmCycle: true, greatOlmVision: true } };
    const marked = visionMarkers(input);
    olm.side = side;
    assert.equal(marked.tileMarkers.includes(own), false);
    for (let y = 35; y <= 52; y++) {
      assert.equal(marked.tileMarkers.filter(tile => tile.y === y).length, olm.sees(facing, [32, y]) ? 10 : 0);
    }
    assert.equal(cycleText(input.simulationState), "Catch-up + Lightning in 3t\nIn sight");
    view.cycle.autos = false;
    view.cycle.powers = true;
    assert.match(cycleText(input.simulationState), /^Power roll/);
    assert.equal(cycleText({ ...input.simulationState, playerPosition: [32, 23] }), "");
    assert.equal(visionMarkers({ ...input, options: { showTileMarkers: true } }).tileMarkers.at(-1), own);
  }
  for (const key of ["greatOlmAutos", "greatOlmPowers", "greatOlmSpecials", "greatOlmElement"]) {
    olm.configureRunStart({ [key]: key === "greatOlmElement" ? "flame" : false });
    const facts = {};
    greatOlmCombatAchievements.observe(olm.getSnapshot().state, facts);
    assert.equal(facts.practice, true, key);
  }
}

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

// OBS: Outside cEhyuva1WCW_xiAkqWPluA, east wall, row 38 at activation,
// row 42 before the shot at 2817. Mirror the boundary and cross out of
// the opening facing to check that a second turn spends the catch-up.
for (const side of ["east", "west"]) {
  const row = (y) => side === "east" ? y : 88 - y;
  for (const [opening, destination, facing, fires] of [
    [38, 42, "left", true],
    [39, 42, "mid", false],
    [49, 46, "mid", false],
    [50, 46, "right", true],
    [38, 45, "mid", false],
  ]) {
    await run({
      ticks: 24, mechanics: { greatOlmFirstWall: side, infiniteHealth: true },
      script(tick, api) {
        if (tick === 1) api.moveTo(32, row(opening));
        if (tick === 20) api.moveTo(32, row(destination));
      },
    }, (tick, engine) => {
      const olm = engine.encounter;
      if (tick === 19) assert.equal(engine.player().position[1], row(opening));
      if (tick === 20) {
        assert.equal(olm.facing, opening === 38 ? "left" : opening === 50 ? "right" : "mid");
        assert.equal(olm.catchUp, opening === 38 || opening === 50);
        assert.equal(olm.looks.head.seqId, olm.headSeqs().stance[olm.facing]);
      }
      if (tick === 23) assert.equal(engine.player().position[1], row(destination));
      if (tick === 24) {
        assert.equal(olm.facing, facing);
        assert.equal(olm.catchUp, false);
        assert.equal(olm.stepIndex, 1);
        assert.equal(engine.getLastTickEvents().some(e => e.type === "attack_started" && e.sourceId === HEAD), fires);
      }
    });
  }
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
  assert.equal(olm.turnTowards([37, 43], [{ ...cast, accuracySucceeded: false }]), "mid");
  assert.equal(olm.turnTowards([37, 43], [{ ...cast, accuracySucceeded: true, rolledDamage: 0 }]), "right");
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

// OBS: cEhyuva1WCW_xiAkqWPluA, death 2988, stance 2993 on an empty beat,
// teleport 3009 instead of 3001. NnQw7JNV-3FisxDYpBM2fA changed after three
// ticks. Use the death animation to tell which half step opens the claw.
// The fixture's first special is at 32 and its next empty beat at 40.
for (const death of [34, 35, 36, 37, 38]) {
  const casts = [];
  const shots = [];
  await run({ ticks: 57, script: (tick, api) => tick === 1 && api.moveTo(31, 44) }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 31) {
      olm.clawIndex = 1;
      olm.attack = () => { shots.push(olm.now); return { environmentalDamages: [] }; };
      olm.lightning = () => casts.push(["lightning", olm.now]);
      olm.teleport = () => casts.push(["teleport", olm.now]);
    }
    if (tick === death) olm.onNpcDefeated({ npcId: RIGHT, tick }, olm.context, "encounter-owned");
  });
  assert.deepEqual(shots, [36, 44, 52]);
  assert.deepEqual(casts, [["lightning", 32], ["teleport", death === 35 || death === 36 ? 56 : 48]], `death at ${death}`);
}

// OBS: EoxO6hOlK6iPQ5Zk121ncw, the room emptied just before teleport.
// Returning out of sight skips it, leaving burst for the next special.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const player = { alive: true, position: [32, 23] };
  const world = { getPlayer: () => player, getNpc: () => null, pendingHits: [] };
  const casts = [];
  Object.assign(olm, {
    side: "west", phase: "active", inRoom: false, facing: "mid",
    stepIndex: 2, clawIndex: 2, nextStepAt: 9017, claws: { leftClaw: "up", rightClaw: "up" },
    sound() {}, attack() {}, teleport() { casts.push("teleport"); },
    crystalBurst() { casts.push(this.now); },
  });
  const step = (tick) => olm.headTurn({ alive: true }, { tick, world });
  for (let tick = 9017; tick < 10241; tick += 4) step(tick);
  assert.deepEqual([olm.nextStepAt, olm.stepIndex, olm.clawIndex], [10241, 2, 2]);
  olm.inRoom = true;
  player.position = [32, 51];
  step(10241);
  assert.equal(olm.clawIndex, 0);
  player.position = [32, 44];
  for (let tick = 10245; tick <= 10257; tick += 4) step(tick);
  assert.deepEqual(casts, [10257]);
}

// OBS: compare the animation timestamps directly, including a death and
// animation on the same tick (5UJYZEdA) and one tick apart (AkqWPluA).
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  for (const [deathAnim, empty, change, hold] of [[4067, 4072, 4070, false], [2989, 2993, 2993, true]]) {
    olm.nextStepAt = empty;
    olm.aloneAt = olm.clawChangeAt(deathAnim);
    olm.now = empty;
    olm.claws.leftClaw = "up";
    assert.equal(olm.aloneAt, change);
    assert.equal(olm.holdClawBeat("E"), hold);
  }
}

// OBS: 2w8tgpdA 3475 and fR7ONEKA 2429. When both claws took damage,
// only the left could see the players. Mirror the situation on both walls.
{
  const { registry } = await loadEnvironment();
  for (const side of ["west", "east"]) for (const [offset, expected] of [[2, "left"], [-2, "right"], [0, "right"]]) {
    const olm = registry.factories.get(KIND)();
    const player = { alive: true, position: [32, 44 + (side === "west" ? offset : -offset)] };
    const world = { getPlayer: () => player, getNpc: () => null, pendingHits: [] };
    Object.assign(olm, { side, phase: "active", inRoom: true, facing: "mid", stepIndex: 0, nextStepAt: 100,
      claws: { leftClaw: "up", rightClaw: "up" }, clawHurtAt: { leftClaw: 99, rightClaw: 99 } });
    olm.headTurn({ alive: true }, { tick: 100, world });
    assert.equal(olm.facing, expected);
  }
}

// OBS: EoxO6hOlK6iPQ5Zk121ncw 12467-12471. Test a one-HP loss
// outside the player damage hook, then a second hit on a separate timer.
await run({
  ticks: 34, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west", infiniteHealth: true },
  script(tick, api) {
    if (tick === 1) api.moveTo(31, 44);
    if (tick < 24) return;
    const olm = api.engine.encounter;
    olm.nextStepAt = Infinity;
    const head = api.engine.worldState.getNpc(HEAD);
    if (tick === 24 || tick === 30 || tick === 32) head.vitals.hp--;
    if (tick === 25) head.vitals.hp -= olm.playerDamage(7, head, { style: "range" });
  },
}, (tick, engine) => {
  if (tick < 24) return;
  const head = engine.worldState.getNpc(HEAD);
  if (tick === 31) engine.encounter.startFinalStand(engine.encounter.context);
  const missing = [1, 8, 8, 8, 7, 0, 1, 0, 1, 1, 1];
  assert.equal(head.vitals.maxHp - head.vitals.hp, missing[tick - 24], `head at tick ${tick}`);
});

// OBS: TD_ZTlJc323oXp2w8tgpdA opens at 3143 and teleports at 3151.
// WyrlE3PnDDh3BHUxIVThQg opens between beats at 7279 and teleports at 7285.
// Inferred: clenching holds the next special, including the early opening beat.
for (const [death, expected] of [[28, 40], [30, 40], [null, 72]]) {
  const casts = [];
  await run({ ticks: expected + 1, script: (tick, api) => tick === 1 && api.moveTo(31, 44) }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 25) {
      olm.attack = () => ({ environmentalDamages: [] });
      olm.clawIndex = 2;
      olm.teleport = () => casts.push(olm.now);
      olm.clench(olm.context);
    }
    if (tick === death) olm.onNpcDefeated({ npcId: RIGHT, tick }, olm.context, "encounter-owned");
    if (death !== null && tick === death + 4) assert.equal(engine.worldState.getNpc(LEFT).untargetable, false);
  });
  assert.deepEqual(casts, [expected], `clench with right death at ${death}`);
}

// A thrall hit and natural regeneration can cancel in the HP bar.
await run({ ticks: 26, script: (tick, api) => tick === 1 && api.moveTo(32, 44) }, (tick, engine) => {
  if (tick < 24) return;
  const world = engine.worldState;
  const target = world.getNpc(RIGHT);
  if (tick === 24) {
    target.hitpointRegenNextTick = 25;
    engine.combatSystem.queuePendingHit(world, {
      sourceId: "player", targetId: RIGHT, style: "magic", attackKind: "magic_shadow",
      launchTick: tick, impactTick: 25, rolledDamage: 1, accuracySucceeded: true,
      ignoresFlatArmour: true, sourceDeathPolicy: "persist",
    }, { source: engine.player(), target });
  }
  if (tick === 26) {
    assert.equal(target.vitals.hp, target.vitals.maxHp);
    assert.equal(engine.encounter.clawHurtAt.rightClaw, 25);
  }
});

// Waiting outside holds the rotation, but old damage must expire.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  Object.assign(olm, { side: "west", facing: "left", now: 300, lastScan: 20 });
  olm.clawHurtAt.rightClaw = 21;
  assert.equal(olm.turnTowards([32, 43]), "mid");
}

// OBS: Outside cEhyuva1WCW_xiAkqWPluA, 2833 (magic) and 3409 (melee). On a special
// beat in view a successful roll can draw the head before damage, then it looks back
// on the empty beat if nothing else hit that claw (3193, 3337 and 3417).
{
  const { registry } = await loadEnvironment();
  for (const side of ["west", "east"]) for (const [targetId, style, facing, offset] of [
    [RIGHT, "magic", "right", -1], [LEFT, "melee", "left", 3],
  ]) {
    for (const damage of [0, 23]) {
      const olm = registry.factories.get(KIND)();
      const player = { alive: true, position: [32, 44 + (side === "west" ? offset : -offset)] };
      const hit = { sourceId: "player", targetId, style, launchTick: 99, impactTick: style === "magic" ? 102 : 100, rolledDamage: damage };
      const world = { getPlayer: () => player, getNpc: () => null, pendingHits: [hit] };
      let specials = 0;
      let shots = 0;
      Object.assign(olm, {
        side, phase: "active", inRoom: true, facing: "mid", stepIndex: 2, nextStepAt: 100,
        claws: { leftClaw: "up", rightClaw: "up" },
        clawSpecial(context, skipped) { if (!skipped) specials++; },
        attack() { shots++; },
      });
      const step = (tick) => olm.headTurn({ alive: true }, { tick, world });
      step(100);
      assert.equal(olm.facing, damage ? facing : "mid");
      assert.equal(specials, 1);
      world.pendingHits = [];
      if (hit.impactTick > 100) step(hit.impactTick);
      olm.playerDamage(damage, { id: targetId }, { ...hit, impactDelayTicks: hit.impactTick - hit.launchTick });
      step(104);
      assert.equal(shots, 1, "the intervening standard shot is still due");
      assert.equal(olm.facing, damage ? facing : "mid");
      step(108);
      assert.equal(olm.facing, "mid", "the impact cannot renew the launch already used to turn");
      assert.equal(shots, 1);
    }
  }
}

// OBS b23xFqmF, mirrored for west. A standard beat between launch and
// impact preserves the turn. An empty or special beat consumes it.
{
  const { registry } = await loadEnvironment();
  for (const side of ["east", "west"]) for (const index of [0, 1, 2, 3]) {
    const olm = registry.factories.get(KIND)();
    const player = { alive: true, position: [31, side === "east" ? 37 : 51] };
    const claw = { alive: true, id: RIGHT, vitals: { hp: 100 } };
    const hit = { sourceId: "player", targetId: RIGHT, style: "magic", launchTick: 2590, impactTick: 2593, rolledDamage: 12 };
    const world = { getPlayer: () => player, getNpc: id => id === RIGHT ? claw : null, pendingHits: [hit] };
    Object.assign(olm, {
      side, phase: "active", inRoom: true, facing: "mid", stepIndex: index, nextStepAt: 2592,
      claws: { leftClaw: "down", rightClaw: "up" },
    });
    const step = tick => olm.headTurn({ alive: true }, { tick, world });
    step(2592);
    assert.equal(olm.facing, "left");
    step(2593);
    claw.vitals.hp -= olm.playerDamage(12, claw, { ...hit, impactDelayTicks: 3 });
    world.pendingHits = [];
    player.position = [31, side === "east" ? 45 : 43];
    step(2594);
    step(2596);
    assert.equal(olm.facing, index % 2 ? "right" : "mid", side + " beat " + index);
  }
}

// Solo 3:0 with and without a ghost, and 4:1 with a lance. Mirror the inputs on the other wall.
for (const wall of ["west", "east"]) for (const route of ["trident", "ghost", "lance", "meleeStart"]) {
  const meleeStart = route === "meleeStart";
  const mage = !meleeStart && route !== "lance";
  const first = mage ? 24 : 21;
  const moves = mage ? { 1: 43, 5: 47, 9: 50 } : { 2: 47, 5: 43, 7: 48, 9: 50 };
  const swings = [];
  const shots = [];
  await runScenario({
    kind: KIND, seed: 1, ticks: 68,
    mechanics: { greatOlmStartPhase: meleeStart ? "melee" : "final", greatOlmFirstWall: wall,
      greatOlmPowers: !meleeStart, infiniteHealth: true },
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
    // With this seed the third 4:1 attack is Deep Burn. Powers do not
    // emit the standard attack_started event. Neither 3:0 route allows one.
    assert.equal(engine.encounter.lastPower, route === "lance" && tick === 68 ? "deepBurn" : null, wall);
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
  assert.deepEqual(shots, mage ? [] : meleeStart ? [36, 52, 68] : [36, 52], wall);
}

// OBS: Outside -25VcTB57JPaaJfR7ONEKA, head shot 2057, one crystal at 2065
// and three at 2067. Check both window starts and the ticks between volleys.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const drops = [];
  olm.dropCrystal = (ctx) => drops.push(ctx.tick);
  const world = { getPlayer: () => ({ alive: true, position: [32, 44] }) };
  for (let tick = 2065; tick <= 2070; tick++) olm.rainCrystals({ tick, world }, 2057);
  assert.deepEqual(drops, [2065, 2067, 2067, 2067, 2069]);
}

// OBS: a single shot follows the player's launch tile, including the doorway.
// The three random shots can also hit the player, but never repeat a tile.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const player = { alive: true, position: [34, 34] };
  const world = { getPlayer: () => player };
  const drops = [];
  const tiles = [[29, 40], [29, 40], [32, 44], [36, 49], [30, 40], [31, 40]];
  olm.randomFloorTile = () => tiles.shift();
  olm.dropCrystal = (_, tile) => drops.push(tile);
  olm.rainCrystals({ tick: 3384, world }, 3384);
  player.position.splice(0, 2, 32, 44);
  olm.rainCrystals({ tick: 3386, world }, 3384);
  olm.rainCrystals({ tick: 3388, world }, 3384);
  assert.deepEqual(drops, [[34, 34], [29, 40], [32, 44], [36, 49], [32, 44]]);
  player.alive = false;
  olm.rainCrystals({ tick: 3392, world }, 3384);
  player.alive = true;
  player.position = [32, 33];
  olm.rainCrystals({ tick: 3396, world }, 3384);
  assert.deepEqual(drops.slice(-2), [[30, 40], [31, 40]]);
}

// WIKI: solo caps. OBS: the launch prayer counts even after a switch in flight.
// Drive the real hit queue with guaranteed accurate rolls at the maximum.
for (const style of ["magic", "ranged"]) {
  const protect = style === "magic" ? "ProtectMagic" : "ProtectRange";
  const wrong = style === "magic" ? "ProtectRange" : "ProtectMagic";
  const caps = [27, 27, 28, 29];
  const hits = [];
  await run({
    ticks: 55,
    script(tick, api) {
      if (tick === 1) api.moveTo(32, 44);
      if (tick === 24 || tick === 39 || tick === 41) api.act({ type: "protectionPrayer", prayer: wrong });
      if (tick === 25 || tick === 40) api.act({ type: "protectionPrayer", prayer: protect });
    },
  }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 21) {
      olm.nextStepAt = 24;
      olm.stepIndex = 1;
      olm.clawSpecial = () => {};
      olm.rainCrystals = () => {};
      olm.attack = (head, player, ctx) => {
        const i = (ctx.tick - 24) / 4;
        olm.phaseIndex = Math.min(i % 4, 2);
        olm.finalStand = i % 4 === 3;
        olm.style = style;
        const random = olm.random;
        let draws = 0;
        olm.random = () => draws++ === 0 ? 0 : 0.999999;
        const attack = olm.standard(head, player, ctx);
        olm.random = random;
        assert.equal(attack.rolledDamage, caps[i % 4]);
        return { npcAttacks: [attack], environmentalDamages: [] };
      };
    }
    if (tick >= 21) olm.stepIndex = 1;
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "hit_applied" && event.targetId === "player") hits.push([tick, event.damage]);
    }
  });
  assert.deepEqual(hits, [[26, 27], [30, 6], [34, 7], [38, 7], [42, 6], [46, 27], [50, 28], [54, 29]]);
}

// OBS: 34 entry shots and 99 post-transition shots without a power.
// Force a power whenever possible. Spheres count, elapsed ticks do not.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const ctx = { tick: 100, world: { getNpc: () => null } };
  olm.look = olm.raiseClaw = olm.sound = olm.message = olm.attackLook = () => {};
  let result;
  olm.standard = () => result = "standard";
  olm.sphere = () => result = "sphere";
  olm.usePower = name => result = name;
  function shot(tick, ...rolls) {
    ctx.tick = olm.now = tick;
    olm.random = () => rolls.shift() ?? .99;
    olm.attack({}, {}, ctx);
    return result;
  }
  for (const transition of [false, true]) {
    olm.reset({ encounterSeed: 4 });
    olm.phase = transition ? "sinking" : "rising";
    olm.phaseIndex = transition ? 2 : 0;
    olm.phasePowers[0] = "crystal";
    olm.rise(ctx);
    assert.equal(shot(120, 0), "sphere");
    assert.equal(shot(152, .2), "standard");
    if (transition) assert.equal(shot(160, 0), "sphere");
    assert.equal(shot(168, 0, 0), "fallingCrystals");
  }
  // OBS: uuHn1a_w 5883, falling crystals at +80, Siphon again at +88.
  // Inferred: its own timer blocks +80 even when the shared cooldown is over.
  olm.finalStand = true;
  assert.equal(shot(176, 0, .99), "lifeSiphon");
  shot(184, .99);
  shot(192, .99);
  assert.equal(shot(200, 0, 0), "crystalBombs");
  shot(208, .99);
  shot(216, .99);
  assert.notEqual(shot(248, 0, .99), "lifeSiphon");
  assert.notEqual(shot(256, 0, .99), "lifeSiphon");
  assert.equal(shot(264, 0, .99), "lifeSiphon");
}

// Inferred Outside weights: Siphon has half a share, late Drip three.
// Sweep the midpoints of equal-sized shares through the actual selector.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.message = olm.attackLook = olm.standard = olm.sphere = () => {};
  function distribution(elapsed, samples, cooldown = 0, blocked = {}) {
    const counts = {};
    olm.usePower = name => { counts[name] = (counts[name] ?? 0) + 1; };
    for (let i = 0; i < samples; i++) {
      olm.reset({ encounterSeed: 4 });
      olm.phaseIndex = 2;
      olm.startFinalStand({ tick: 100, world: { getNpc: () => null } });
      olm.powerCooldown = cooldown;
      olm.powerReadyAt = { ...blocked };
      const rolls = [0, (i + .5) / samples];
      olm.random = () => rolls.shift() ?? .99;
      olm.attack({}, {}, { tick: 100 + elapsed });
    }
    return counts;
  }
  const early = { fallingCrystals: 2, crystalBombs: 2, acidSpray: 2, acidDrip: 2, flameWall: 2, deepBurn: 2, lifeSiphon: 1 };
  assert.deepEqual(distribution(55, 13), early);
  assert.deepEqual(distribution(56, 17), { ...early, acidDrip: 6 });
  const { acidDrip, ...withoutDrip } = early;
  assert.deepEqual(distribution(56, 11, 0, { acidDrip: 157 }), withoutDrip);
  assert.deepEqual(distribution(56, 7, 1), { lifeSiphon: 1 });
  assert.deepEqual(distribution(56, 7, 1, { lifeSiphon: 157 }), {});
}

// Exercise the real power selector with seeded rolls, suppressing downstream effects.
// OBS: cEhyuva1WCW_xiAkqWPluA sprayed at 3133, 3189 and 3261. Cd7I0k8VVNrSzDj0KXx8Ew
// repeated drip at 7070 and 7206. bjNXGuNOT-6ao4RxdC03KQ repeated bombs at 2754 and 2802.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.attackLook = () => {};
  olm.standard = () => ({});
  olm.sphere = () => {};
  function possible(previous, cooldown, stand) {
    const choices = new Set();
    for (let seed = 1; seed <= 256; seed++) {
      olm.reset({ encounterSeed: seed });
      olm.phasePowers[0] = ({ crystalBombs: "crystal", deepBurn: "flame" })[previous] ?? "acid";
      if (stand) olm.phaseIndex = 2;
      olm.finalStand = stand;
      olm.lastPower = previous;
      olm.powerCooldown = cooldown;
      olm.usePower = (name) => choices.add(name);
      olm.attack({}, {}, { tick: 1 });
    }
    return choices;
  }
  for (const name of ["acidSpray", "acidDrip", "crystalBombs", "deepBurn"]) {
    assert.ok(possible(name, 0, false).has(name), name);
    assert.equal(possible(name, 1, false).size, 0);
  }
  // OBS: bjNXGuNOT-6ao4RxdC03KQ, drip 3396 to siphon 3404, then again
  // 3564 to 3580 with one intervening attack. Only siphon bypasses the lock.
  for (const remaining of [2, 1]) {
    assert.deepEqual([...possible("acidDrip", remaining, true)], ["lifeSiphon"]);
    assert.equal(possible("lifeSiphon", remaining, true).size, 0);
  }
}

// OBS: minimum launch gaps across Outside raids, including the 48-tick
// bomb repeat at 2802. A different power must not erase an earlier timer.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const original = olm.usePower;
  olm.attackLook = olm.animate = olm.sphere = () => {};
  olm.standard = () => ({});
  const player = { position: [32, 44], alive: true };
  const ctx = { world: { getPlayer: () => player } };
  const attack = (tick, roll) => {
    olm.now = ctx.tick = tick;
    const rolls = [0, roll];
    olm.random = () => rolls.shift() ?? .99;
    return olm.attack({}, player, ctx);
  };
  const periods = { acidSpray: 48, crystalBombs: 48, acidDrip: 80, deepBurn: 80, fallingCrystals: 80, flameWall: 80 };
  for (const [name, duration] of Object.entries(periods)) {
    for (const offset of [-1, 0]) {
      const possible = new Set();
      for (let i = 0; i < 60; i++) {
        olm.reset({ encounterSeed: 4 });
        olm.phaseIndex = 2;
        const powers = olm.phaseAt(2).powers;
        olm.usePower = () => {};
        attack(100, (powers.indexOf(name) + .5) / powers.length);
        assert.equal(olm.lastPower, name);
        olm.powerCooldown = 0;
        attack(124, 0);
        assert.notEqual(olm.lastPower, name);
        olm.powerCooldown = 0;
        olm.usePower = power => possible.add(power);
        attack(100 + duration + offset, (i + .5) / 60);
      }
      assert.equal(possible.has(name), offset === 0, name);
    }
  }
  olm.reset({ encounterSeed: 4 });
  olm.phasePowers[0] = "acid";
  olm.powerReadyAt = { acidSpray: 148, acidDrip: 180 };
  assert.equal(attack(140, .99).npcAttacks.length, 1, "both powers cooling down");
  olm.reset({ encounterSeed: 4 });
  assert.deepEqual(olm.powerReadyAt, {});
  olm.usePower = original;
  olm.phasePowers[0] = "flame";
  player.position = [32, 35];
  attack(4847, 0);
  assert.deepEqual([olm.powerCooldown, olm.lastPower, olm.powerReadyAt], [0, null, {}]);
  player.position = [32, 44];
  attack(4855, 0);
  assert.equal(olm.powerReadyAt.flameWall, 4935);
}

// OBS: UxIVThQg 7205–7225 had three attacks in 20 ticks. RxdC03KQ
// 3212/3236 repeated a sphere at +24. Force a sphere whenever eligible.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.attackLook = () => {};
  const spheres = [];
  const standards = [];
  olm.sphere = (_, ctx) => spheres.push(ctx.tick);
  olm.standard = (_, player, ctx) => standards.push(ctx.tick);
  function shot(tick) {
    const rolls = [.99, 0, .99];
    olm.random = () => rolls.shift();
    olm.attack({}, {}, { tick });
  }
  olm.reset({ encounterSeed: 4 });
  for (const tick of [7205, 7209, 7217, 7225, 7229, 7281]) shot(tick);
  assert.deepEqual(standards, [7209, 7217, 7225]);
  assert.deepEqual(spheres, [7205, 7229, 7281]);
  olm.reset({ encounterSeed: 4 });
  shot(1);
  assert.equal(spheres.at(-1), 1);
}

// OBS: 204/1021 direct switches. Inferred: with one hidden roll, exactly
// one flip in two changes the visible style (2 * .2 * .8 = .32).
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.attackLook = olm.sphere = olm.usePower = () => {};
  olm.standard = () => ({});
  function shot(...rolls) {
    olm.random = () => {
      assert.ok(rolls.length);
      return rolls.shift();
    };
    olm.attack({}, {}, { tick: ++olm.now });
    assert.equal(rolls.length, 0);
    return olm.style;
  }
  for (const special of ["none", "sphere", "power"]) {
    for (const flips of [false, true]) {
      olm.reset({ encounterSeed: 4 });
      assert.equal(shot(.9, .9, .6), "magic");
      if (special === "sphere") shot(.9, 0);
      if (special === "power") shot(0, 0);
      const chance = special === "none" ? .2 : .32;
      const roll = chance + (flips ? -.001 : .001);
      const style = special === "none" ? shot(.9, .9, roll) : shot(.9, roll);
      assert.equal(style, flips ? "ranged" : "magic", special);
    }
  }
}

// OBS: combine the first drip at cEhyuva1WCW_xiAkqWPluA 3022 with the
// two-step route at bjNXGuNOT-6ao4RxdC03KQ 3498. The origin stays clear.
await run({
  ticks: 22,
  script(tick, api) {
    if (tick === 1) api.moveTo(34, 37);
    if (tick === 21) api.moveTo(36, 38);
  },
}, (tick, engine) => {
  const olm = engine.encounter;
  if (tick === 21) {
    assert.deepEqual(engine.player().movementPath, [[35, 37], [36, 38]]);
    olm.message = () => {};
    olm.acidDrip(olm.context, 1);
  }
  if (tick === 22) assert.deepEqual(olm.floor.pools.map(pool => pool.tile), [[35, 37], [36, 38]]);
});

// OBS: Outside cEhyuva1WCW_xiAkqWPluA 3109 and bjNXGuNOT-6ao4RxdC03KQ
// 3316 and 3484. The last deposit still lasts its own 15 ticks.
for (const [phaseIndex, finalStand, duration] of [[0, false, 20], [1, false, 20], [2, false, 23], [2, true, 24]]) {
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  Object.assign(olm, { phaseIndex, finalStand });
  const player = { alive: true, position: [32, 44] };
  const ctx = { tick: 0, world: { getPlayer: () => player } };
  olm.message = olm.hurt = () => {};
  olm.acidDrip(ctx, 1);
  for (let t = 1; t <= duration + 1; t++) {
    ctx.tick = olm.now = t;
    for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
    if (t === duration) player.position = [33, 44];
    if (t === duration + 1) player.position = [34, 44];
    olm.tickAcid(ctx);
  }
  assert.equal(olm.floor.pools.find(p => p.tile[0] === 33)?.until, duration + 15);
  assert.ok(!olm.floor.pools.some(p => p.tile[0] === 34));
}

// OBS: Outside Zk121ncw 11195 ran off an expiring pool. Re-entered
// tiles can receive fresh acid on expiry (fR7ONEKA 2439, AkqWPluA 3335).
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { alive: true, previousPosition: [30, 52], position: [28, 51],
    movementPath: [[29, 52], [28, 51]] };
  const ctx = { tick: 11195, world: { getPlayer: () => player } };
  olm.context = ctx;
  olm.floor.dripStart = 11176;
  olm.floor.dripUntil = 11196;
  for (const tile of [player.previousPosition, ...player.movementPath]) olm.addPool(tile, 11180);
  olm.tickAcid(ctx);
  assert.deepEqual(olm.floor.pools.map(pool => pool.tile), player.movementPath);
  assert.equal(olm.pending.length, 1);
}

// OBS: Outside UxIVThQg 7513, swapped at +22. Only [30,45] received
// acid, not the pre-swap [30,46]. Replay the displacement with a solo portal.
await run({
  ticks: 48, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west", infiniteHealth: true },
  script: (tick, api) => tick === 1 && api.moveTo(31, 44),
}, (tick, engine) => {
  const olm = engine.encounter;
  if (tick === 24) {
    olm.nextStepAt = Infinity;
    olm.acidDrip(olm.context, 1);
  }
  if (tick === 38) {
    const randomTile = olm.randomFloorTile;
    olm.randomFloorTile = () => [30, 45];
    olm.teleport(olm.context);
    olm.randomFloorTile = randomTile;
  }
  if (tick === 45) {
    Object.assign(engine.player(), {
      previousPosition: [30, 44], movementPath: [[30, 45], [30, 46]], position: [30, 46],
    });
  }
  if (tick >= 46) {
    assert.deepEqual(olm.floor.pools.filter(p => p.tile[0] === 30).map(p => p.tile), [[30, 45]]);
    assert.equal(state(engine).dripping, tick <= 47);
  }
});

// OBS: Outside -25VcTB57JPaaJfR7ONEKA 2337 and hUTG_Aqw 3543.
// Opposite prayer changes between the landing graphic and the hitsplat.
for (const protectedOnLanding of [true, false]) {
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { id: "player", alive: true, position: [32, 44], vitals: { hp: 63 } };
  const ctx = { tick: 0, world: { getPlayer: () => player } };
  const hits = [];
  olm.random = () => .4; // ranged
  olm.message = olm.animate = () => {};
  olm.hurt = (source, damage) => hits.push([ctx.tick, source, damage]);
  olm.sphere(player, ctx);
  for (let t = 1; t <= 7; t++) {
    ctx.tick = olm.now = t;
    const protectedNow = t === 6 ? protectedOnLanding : !protectedOnLanding;
    player.activePrayer = protectedNow ? "ProtectRange" : null;
    for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
  }
  assert.deepEqual(hits, protectedOnLanding ? [] : [[7, "Sphere of ranged", 31]]);
}

// OBS: Outside 2w8tgpdA 33 -> 17 prayer. Only an active protection
// prayer triggers the drain. The hit uses current HP one tick after landing.
for (const prayer of ["ProtectMagic", "ProtectMelee", "ProtectRange", null]) {
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { id: "player", activePrayer: prayer, prayerState: { points: 33 },
    alive: true, position: [32, 44], vitals: { hp: 75 } };
  const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null },
    setProtectionPrayer: value => { player.activePrayer = value; } };
  olm.message = olm.animate = () => {};
  olm.context = ctx;
  olm.now = 0;
  olm.sphere(player, ctx);
  assert.equal(player.activePrayer, null);
  assert.equal(olm.takeRuleOutcome()?.prayerPointsDelta ?? 0, prayer ? -16 : 0);
  assert.equal(olm.takeRuleOutcome(), null);
  for (let tick = 1; tick <= 7; tick++) {
    if (tick === 7) player.vitals.hp = 51;
    ctx.tick = olm.now = tick;
    for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
    assert.deepEqual(olm.pending.map(hit => hit.baseDamage), tick === 7 ? [25] : []);
  }
}

// OBS: Outside 2KxqFaAg 4659, lightning on (31,36) removed melee
// protection after the sphere checked it. No sphere hit followed at 4660.
for (const protect of [true, false]) {
  await run({
    ticks: 31, mechanics: { greatOlmFirstWall: "west" },
    script(tick, api) {
      if (tick === 1) api.moveTo(31, 36);
      if (tick === 29 && protect) api.act({ type: "protectionPrayer", prayer: "ProtectMelee" });
    },
  }, (tick, engine) => {
    const olm = engine.encounter;
    const player = engine.player();
    if (tick === 24) {
      olm.nextStepAt = Infinity;
      const random = olm.random;
      olm.random = () => .8; // melee
      olm.sphere(player, olm.context);
      olm.random = random;
    }
    if (tick === 28) {
      player.vitals.hp = 86;
      olm.floor.bolts.push({ x: 31, y: 35, dy: 1, rows: [34, 52], bornAt: tick });
    }
    if (tick === 29) assert.equal(player.activePrayer, protect ? "ProtectMelee" : null);
    if (tick === 30) {
      assert.equal(player.activePrayer, null);
      assert.equal(engine.getDamageHistory().at(-1).source, "Lightning");
    }
    if (tick === 31) {
      const hits = engine.getDamageHistory().filter(hit => hit.tick === tick);
      assert.deepEqual(hits.map(hit => hit.source), protect ? [] : ["Sphere of melee"]);
    }
  });
}

// --- a sphere not prayed against takes half the player's hitpoints ---
{
  let sphereAt = null;
  let hpBefore = null;
  let hpAfter = null;
  // Isolate the sphere so a simultaneous hazard cannot kill and respawn the player.
  await run({
    ticks: 40, mechanics: { greatOlmFirstWall: "west" },
    script(tick, api) {
      if (tick === 1) api.moveTo(31, 43);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "sphere" } });
    },
  }, (tick, engine) => {
    if (tick === 23) engine.encounter.nextStepAt = Infinity;
    const text = engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")).join("|");
    if (sphereAt === null && /fires a sphere/.test(text)) {
      sphereAt = tick;
      hpBefore = engine.player().vitals.hp;
    }
    if (sphereAt !== null && tick === sphereAt + 7) hpAfter = engine.player().vitals.hp; // OBS: the tick after it lands
  });
  assert.ok(sphereAt !== null && hpAfter !== null, "the sphere fired and resolved");
  assert.ok(Math.abs(hpAfter - hpBefore / 2) <= 1, `half his hitpoints: ${hpBefore} to ${hpAfter}`);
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

// OBS: bjNXGuNOT-6ao4RxdC03KQ sinks at 2542 and 2928. Rise animations
// start 36 and 35 ticks later respectively. Both head clocks resume at +44.
{
  const { registry } = await loadEnvironment();
  for (const fast of [false, true]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: 4 });
    const player = { alive: true, position: [31, 44] };
    const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null }, spawnNpc() {} };
    Object.assign(olm, { context: ctx, phase: "active", inRoom: true, now: 0, nextStepAt: 10 });
    olm.sound = olm.message = () => {};
    const rain = new Set(), shots = [], specials = [];
    olm.dropCrystal = () => rain.add(ctx.tick);
    olm.attack = () => shots.push(ctx.tick);
    olm.clawSpecial = () => specials.push(ctx.tick);
    olm.fastStance = !fast;
    olm.stanceRandom = () => ctx.tick === 30 ? 0 : 1; // Switch during the rain.
    olm.sink(0);
    for (ctx.tick = 1; ctx.tick <= 60; ctx.tick++) {
      olm.resolveHazards(ctx);
      if (ctx.tick === 38) assert.equal(olm.phase, "rising");
      if (ctx.tick === 40) {
        for (const part of ["head", "leftClaw", "rightClaw"]) {
          assert.equal(olm.looks[part].start, fast ? 39 : 40, part);
          assert.notEqual(olm.looks[part].seqId, -1);
        }
      }
      olm.headTurn({ alive: true }, ctx);
    }
    assert.deepEqual([...rain], Array.from({ length: 15 }, (_, i) => 10 + i * 2));
    assert.deepEqual(shots, [48, 56]);
    assert.deepEqual(specials, [60]);
  }
}

// OBS: Outside 5UJYZEdA 4804, j0KXx8Ew 7798, MBd3Q6gA 2733 and
// 2w8tgpdA 3703. Life Siphon checks current HP and protection at resolution.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  for (const [hp, expected, protectedAtImpact] of [
    [46, 10], [55, 12], [59, 12], [65, 14], [69, 14], [70, 15],
    [79, 16], [80, 17], [91, 20], [92, 20], [99, 21], [99, 0, true],
  ]) {
    olm.reset({ encounterSeed: 4 });
    // OBS: frog_ntoad 6724-6732 regenerated from 79 to 80 during the cast.
    const player = { alive: true, position: [31, 44], vitals: { hp: 79 } };
    const ctx = { tick: 10, world: { getPlayer: () => player, getNpc: () => null } };
    Object.assign(olm, { now: ctx.tick, phase: "active", inRoom: true, side: "west", facing: "mid" });
    const tiles = [[36, 44], [30, 48]];
    olm.randomFloorTile = () => tiles.shift();
    olm.message = olm.animate = () => {};
    let healed = 0;
    olm.healHead = (_, amount) => { healed += amount; };
    olm.lifeSiphon(ctx);
    for (ctx.tick++; ctx.tick < 18; ctx.tick++) assert.deepEqual(olm.resolveHazards(ctx), []);
    player.vitals.hp = hp;
    if (protectedAtImpact) player.position = [30, 48];
    const hits = olm.resolveHazards(ctx);
    assert.deepEqual(hits.map(({ source, baseDamage }) => [source, baseDamage]),
      protectedAtImpact ? [] : [["Life Siphon", expected]], `Siphon at ${hp} HP`);
    assert.equal(healed, expected * 5);
    assert.equal(olm.floor.siphon, null);
  }
}

// A lethal burst over an acid pool must not carry the next hit through
// respawn. With enough HP both hits still land on the same tick.
for (const hp of [1, 99]) {
  await run({
    ticks: 25, mechanics: { greatOlmFirstWall: "west", infiniteHealth: false },
    script: (tick, api) => { if (tick === 1) api.moveTo(32, 44); },
  }, (tick, engine) => {
    if (tick === 24) {
      engine.encounter.nextStepAt = Infinity;
      engine.player().vitals.hp = hp;
      engine.syncVitalsToStats();
      engine.encounter.hurt("Crystal burst", 25);
      engine.encounter.hurt("Acid", 5);
    }
    if (tick === 25) {
      assert.equal(engine.player().vitals.hp, hp === 1 ? 99 : 69);
      assert.equal(engine.getLastTickEvents().some((event) => event.type === "player_respawned"), hp === 1);
    }
  });
}

// --- the last phase: a claw killed while the other lives grows back ---
{
  const { getCombatAchievements, newRun, observeTick } = await import("../client/combatAchievements/tracker.js");
  const achievements = getCombatAchievements(KIND);
  const perfect = achievements.tasks.find(task => task.name === "Perfect Olm (Solo)");
  const record = newRun(KIND, 0);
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
    if (regrown === null && state(engine).regrowths > 0) {
      regrown = tick;
      observeTick(record, engine, engine.getLastTickEvents(), achievements);
      assert.equal(record.facts.regrown, true);
      assert.equal(perfect.check(record), false);
    }
  });
  assert.ok(died !== null, "the right claw died");
  assert.equal(regrown - died, 34, "it regains control 34 ticks after");
}

// Exercise the two Olm judges with real tick events, damage history and snapshots.
{
  const { getCombatAchievements, newRun, observeTick } = await import("../client/combatAchievements/tracker.js");
  const achievements = getCombatAchievements(KIND);
  const perfect = achievements.tasks.find(task => task.name === "Perfect Olm (Solo)");
  const lizard = achievements.tasks.find(task => task.name === "A Not So Special Lizard");
  // The scenarios start at the last phase, which alone fails both tasks: the rest is judged without that fact.
  for (const scenario of ["sphere", "siphon", "acid", "special"]) {
    const record = newRun(KIND, 0);
    await run({
      ticks: 26, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west" },
      script: (tick, api) => tick === 1 && api.moveTo(32, 44),
    }, (tick, engine) => {
      if (tick < 24) return;
      const olm = engine.encounter;
      olm.nextStepAt = Infinity;
      if (scenario === "special" && tick < 26) olm.clawSpecial(olm.context, tick === 24);
      if (scenario === "acid" && tick === 24) olm.addPool(engine.player().position, tick);
      if (scenario === "sphere" && tick < 26) olm.hurt("Sphere of magic", tick === 24 ? 0 : 1);
      if (scenario === "siphon" && tick < 26) olm.hurt("Life Siphon", tick === 24 ? 0 : 1);
      observeTick(record, engine, engine.getLastTickEvents(), achievements);
      assert.equal(record.facts.startedLate, true, "a run started at the last phase");
      assert.equal(perfect.check(record), false, `${scenario}: started late`);
      assert.equal(lizard.check(record), false, `${scenario}: started late`);
      delete record.facts.startedLate;
      if (scenario === "sphere" && tick === 25) {
        assert.equal(record.hits["Sphere of magic"].count, 1);
        assert.equal(record.hits["Sphere of magic"].damaged, 0);
      }
      assert.equal(perfect.check(record), scenario === "special" || tick < 26, scenario);
      assert.equal(lizard.check(record), scenario !== "special" || tick === 24, scenario);
    });
  }
  // From the first phase, the start alone fails neither, even with "Start at" changed mid-fight (that applies to the
  // next run only).
  const record = newRun(KIND, 0);
  await run({
    ticks: 4, mechanics: { greatOlmStartPhase: "first", greatOlmFirstWall: "west" },
    script: (tick, api) => tick === 2 && api.mechanics({ greatOlmStartPhase: "final" }),
  }, (tick, engine) => {
    observeTick(record, engine, engine.getLastTickEvents(), achievements);
    assert.equal(engine.getEncounterSnapshot().state.startPhase, "first", "the run's own start");
    if (tick >= 3) assert.equal(engine.mechanicsConfig.greatOlmStartPhase, "final", "the setting has changed");
    assert.equal(record.facts.startedLate, undefined, "a run from the first phase");
    assert.equal(perfect.check(record), true);
    assert.equal(lizard.check(record), true);
  });
}

// OBS: frog_ntoad 6620 ended in a zero and animated immediately.
// Outside 5UJYZEdA 4687 had a single hit and animated one tick later.
// OBS: frog_ntoad 6202 had a splash due at +2, RxdC03KQ 2463 at +3.
for (const [mode, start] of [
  ["single", 26], ["trailing zero", 25], ["in flight", 25], ["other target", 26],
  ["splash +2", 25], ["splash +3", 26], ["accurate zero +3", 25], ["mixed", 25],
]) {
  const id = mode === "trailing zero" ? LEFT : RIGHT;
  const name = id === LEFT ? "leftClaw" : "rightClaw";
  await run({
    ticks: 30, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west", infiniteHealth: true },
    script: (tick, api) => tick === 1 && api.moveTo(31, 44),
  }, (tick, engine) => {
    const olm = engine.encounter;
    const world = engine.worldState;
    if (tick === 24) {
      olm.nextStepAt = Infinity;
      world.getNpc(id).vitals.hp = 1;
      const queue = (targetId, impactTick, rolledDamage, accuracySucceeded = true) => {
        engine.combatSystem.queuePendingHit(world, {
          sourceId: "player", targetId, style: id === LEFT ? "melee" : "magic",
          attackKind: id === LEFT ? "melee_stab" : "magic", launchTick: tick,
          impactTick, rolledDamage, accuracySucceeded, sourceDeathPolicy: "persist",
        }, { source: engine.player(), target: world.getNpc(targetId) });
      };
      queue(id, 25, 20);
      if (mode === "trailing zero") queue(id, 25, 0);
      if (mode === "in flight") queue(id, 27, 10);
      if (mode === "other target") queue(LEFT, 27, 10);
      if (mode === "splash +2") queue(id, 27, 0, false);
      if (mode === "splash +3" || mode === "mixed") queue(id, 28, 0, false);
      if (mode === "accurate zero +3") queue(id, 28, 0);
      if (mode === "mixed") queue(id, 28, 10);
    }
    if (tick < 25) return;
    const look = olm.looks[name];
    assert.equal(look.seqId === (id === LEFT ? 7370 : 7352), tick >= start && tick < start + 3, mode);
    assert.equal(look.stage === "socket", tick >= start + 3, mode);
    assert.equal(Boolean(world.getNpc(id)), tick < start + 3, mode);
  });
}

// OBS: regrowth starts at +34. Outside frog_ntoad 6620/6621, the second
// claw animates at 6622 and final stand starts on the half-step at 6626.
// Inferred: if both claws died before regrowth starts, neither can come back during that delay.
for (const first of [LEFT, RIGHT]) {
  for (const gap of [0, 1, 29, 30, 31, 32, 33, 34]) {
    const second = first === LEFT ? RIGHT : LEFT;
    const label = `${first} first, ${gap} ticks apart`;
    await run({
      ticks: 70, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west", infiniteHealth: true },
      script: (tick, api) => tick === 1 && api.moveTo(31, 44),
    }, (tick, engine) => {
      const olm = engine.encounter;
      const elapsed = tick - 24;
      if (elapsed === 0) olm.nextStepAt = 72; // keep an even head beat beyond the test
      // onTick runs after scheduled tasks, so at +34 the first claw is already rising.
      for (const [offset, npcId] of [[0, first], [gap, second]]) {
        if (elapsed !== offset) continue;
        const npc = engine.worldState.getNpc(npcId);
        npc.vitals.hp = 0;
        npc.alive = false;
        olm.onNpcDefeated({ npcId, tick }, olm.context, "encounter-owned");
      }
      if (elapsed < gap) return;
      const regrows = gap === 34;
      assert.equal(olm.regrowths, regrows ? 1 : 0, label);
      const standAt = gap + 4 + gap % 2;
      assert.equal(olm.finalStand, !regrows && elapsed >= standAt, label);
      if (regrows && elapsed >= 34 && elapsed <= 40) {
        const claw = engine.worldState.getNpc(first);
        assert.equal(claw.vitals.hp, claw.vitals.maxHp, label);
        assert.equal(claw.untargetable, elapsed < 40, label);
      }
      if (elapsed >= 40) {
        assert.ok(!engine.worldState.getNpc(second), label);
        const claw = engine.worldState.getNpc(first);
        if (regrows) assert.equal(claw.untargetable, false, label);
        else assert.ok(!claw, label);
      }
    });
  }
}

// OBS: bjNXGuNOT-6ao4RxdC03KQ moved at +4 (2759-2763), protection
// denied through +7 (3069-3076), first successful protection at +8.
await run({
  ticks: 38,
  script(tick, api) {
    if (tick === 1) api.moveTo(32, 44);
    if (tick >= 31 && tick <= 34) api.moveTo(34, 44);
    if (tick >= 31 && !api.player().activePrayer) api.act({ type: "protectionPrayer", prayer: "ProtectMagic" });
  },
}, (tick, engine) => {
  const olm = engine.encounter;
  if (tick === 24) olm.nextStepAt = Infinity;
  if (tick === 29) {
    const [x, y] = engine.player().position;
    olm.floor.bolts.push({ x, y, dy: 1, rows: olm.boltRows(x), bornAt: tick });
  }
  if (tick >= 30) {
    assert.equal(olm.getEngineRules().playerMovementLocked({ tick }), tick < 34);
    if (tick <= 34) assert.deepEqual(engine.player().position, tick < 34 ? [32, 44] : [34, 44]);
    assert.equal(engine.player().activePrayer, tick < 38 ? null : "ProtectMagic");
  }
});

// OBS: Cd7I0k8VVNrSzDj0KXx8Ew switches twice during final stand, and
// HLXV8xZaq6QvQfxrd753_g switches during transition rain.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const player = { alive: true, position: [32, 44] };
  const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null } };
  olm.tickPhase = olm.tickBolts = olm.tickAcid = olm.tickBurn = olm.syncTargets = () => {};
  olm.look = olm.animate = () => {};
  for (const phase of ["active", "sinking"]) {
    olm.reset({ encounterSeed: 3 });
    olm.phase = phase;
    let rolls = 0;
    olm.stanceRandom = () => (++rolls === 2 ? 0.99 : 0);
    for (const [tick, delay] of [[1, 4], [2, 4], [3, 3]]) {
      ctx.tick = tick;
      olm.resolveHazards(ctx);
      assert.equal(rolls, tick);
      assert.equal(olm.stanceTicks() + 1, delay);
      olm.dropCrystal(ctx, [28, 50]);
      if (phase === "active") {
        olm.attackLook();
        assert.equal(olm.tasks.at(-1).tick, tick + delay - 1);
      }
    }
    // A change affects only new launches. Two different delays can land together.
    assert.deepEqual(olm.floor.shadows.map((s) => s.landsAt), [5, 6, 6]);
  }
  const trace = () => {
    olm.reset({ encounterSeed: 42 });
    return Array.from({ length: 4000 }, () => {
      olm.tickStanceTiming();
      return olm.stanceTicks();
    });
  };
  const first = trace();
  assert.equal(new Set(first).size, 2);
  const combatRoll = olm.random();
  assert.deepEqual(trace(), first);
  olm.reset({ encounterSeed: 42 });
  assert.equal(olm.random(), combatRoll);
}

// OBS: Outside, 15 siphon pairs, 70 acid sprays and 741 roof volleys.
// Check the actual projectile targets on both walls, including shared rows.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  const ctx = { tick: 100 };
  const tiles = [];
  olm.message = () => {};
  olm.animate = (_, a, g, shots) => tiles.push(...shots.map(s => s.target.position));
  for (const side of ["west", "east"]) for (const facing of ["mid", "left", "right"]) {
    const north = (side === "west") === (facing === "left");
    const bands = facing === "mid" ? [[39, 44], [45, 49]] : north ? [[44, 47], [48, 52]] : [[35, 39], [40, 44]];
    for (let seed = 1; seed <= 32; seed++) {
      olm.reset({ encounterSeed: seed });
      Object.assign(olm, { side, facing, now: ctx.tick });
      const check = ranges => {
        assert.equal(tiles.length, ranges.length);
        assert.equal(new Set(tiles.map(t => t.join())).size, tiles.length);
        ranges.forEach(([lo, hi], i) => assert.ok(tiles[i][1] >= lo && tiles[i][1] <= hi));
        tiles.length = 0;
      };
      olm.lifeSiphon(ctx);
      check(bands);
      olm.rainCrystals(ctx, 98);
      check([[35, 40], [40, 46], [46, 52]]);
      olm.acidSpray(ctx);
      assert.ok(tiles.length >= 7 && tiles.length <= 9);
      if (north && facing !== "mid" && tiles.length === 8) {
        assert.deepEqual(tiles.map(t => t[1]), [44, 45, 46, 47, 48, 49, 50, 51]);
      }
      check(tiles.map(() => [bands[0][0], Math.min(52, bands[1][1] + 1)]));
    }
  }
}

// OBS: RxdC03KQ 2626 and 2698, single bombs. Phase three splits
// the rows (3012 and 3220). Mirror the facing on the opposite wall.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  for (const side of ["west", "east"]) for (const facing of ["left", "right", "mid"]) {
    for (const phaseIndex of [0, 1, 2]) {
      olm.reset({ encounterSeed: 4 });
      Object.assign(olm, { side, facing, phaseIndex, now: 0 });
      olm.animate = () => {};
      const north = (side === "west") === (facing === "left");
      const rows = facing === "mid" ? [44, 45] : north ? [47, 48] : [39, 40];
      const rolls = [0.5, 0.999, 0.5, 0];
      olm.random = () => rolls.shift();
      olm.crystalBombs({ tick: 0 });
      const bombs = olm.floor.bombs;
      assert.ok(bombs.every(b => olm.sees(facing, b.tile)));
      if (phaseIndex === 2) assert.deepEqual(bombs.map(b => b.tile[1]), rows);
      else assert.equal(bombs.length, 1);
    }
  }
}

// OBS: Outside 29766, fast +10 and slow +11 from launch. Near and far
// bombs appear separately but detonate together, even after a stance flip.
{
  const { registry } = await loadEnvironment();
  for (const fast of [false, true]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: 4 });
    const player = { alive: true, position: [28, 44] };
    const ctx = { tick: 100, world: { getPlayer: () => player, getNpc: () => null } };
    Object.assign(olm, { now: ctx.tick, side: "west", facing: "mid", phase: "active", fastStance: fast });
    olm.phaseIndex = 2;
    const rolls = [0, .99, .85, .99];
    const hits = [];
    olm.random = () => rolls.shift() ?? .5;
    olm.animate = () => {};
    olm.hurt = (source, damage) => hits.push([ctx.tick, source, damage]);
    olm.crystalBombs(ctx);
    olm.fastStance = !fast;
    const near = [28, 44], far = [36, 49];
    const first = fast ? 101 : 102; // OBS: 56 cycles at one tile
    const second = fast ? 104 : 105; // OBS: 136 cycles at nine tiles
    const explosion = fast ? 110 : 111;
    for (let t = 101; t <= 112; t++) {
      ctx.tick = t;
      olm.resolveHazards(ctx);
      const visible = t < first || t >= explosion ? [] : t < second ? [near] : [near, far];
      assert.deepEqual(olm.getSnapshot().state.bombs, visible.map(tile => ({ tile, explodesAt: explosion })));
    }
    assert.deepEqual(hits, [[explosion, "Crystal bomb", 60]]);
  }
}

// OBS: uuHn1a_w 5886, two bombs three tiles away dealt 15 each.
// Inferred: a roof crystal landing alongside them can hit the same life.
for (const hp of [75, 15]) {
  await run({
    ticks: 35, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west" },
    script: (tick, api) => tick === 1 && api.moveTo(33, 40),
  }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 24) {
      olm.nextStepAt = Infinity;
      engine.player().vitals.hp = hp;
      assert.deepEqual(engine.player().position, [33, 40]);
      const tiles = [[36, 38], [31, 43]];
      olm.randomFloorTile = () => tiles.shift();
      olm.fastStance = false;
      olm.crystalBombs(olm.context);
    }
    if (tick === 31) {
      olm.fastStance = false;
      olm.dropCrystal(olm.context, [33, 40]);
    }
    if (tick !== 35) return;
    const hits = engine.getDamageHistory().filter(hit => hit.tick === tick);
    assert.deepEqual(hits.map(hit => hit.source), hp === 15
      ? ["Crystal bomb"] : ["Crystal bomb", "Crystal bomb", "Falling crystal"]);
    assert.equal(hits[0].baseDamage, 15);
    if (hp === 75) {
      assert.equal(hits[1].baseDamage, 15);
      assert.ok(hits[2].baseDamage >= 16 && hits[2].baseDamage <= 25);
    } else assert.equal(olm.deaths, 1);
  });
}

// OBS: spray lands one tick earlier on a fast beat, lasts 14 ticks, and
// hurts on landing. A drip refresh on the same tile lasts 15 ticks.
{
  const { registry } = await loadEnvironment();
  for (const [seed, stance] of [[3, 2], [4, 3]]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: seed });
    const player = { alive: true, position: [32, 44] };
    const claw = { alive: true };
    const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => claw } };
    const step = (tick) => {
      ctx.tick = olm.now = tick;
      for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
    };
    const hits = [];
    olm.context = ctx;
    olm.message = olm.animate = () => {};
    olm.hurt = () => hits.push(ctx.tick);
    olm.mouth = () => [27, 44];
    olm.randomFloorTile = () => [...player.position];
    olm.acidSpray(ctx);
    olm.fastStance = !olm.fastStance; // Do not retime shots already in the air.
    const lands = stance + 1; // OBS: 96 cycles at five tiles, impact at +3 or +4.
    for (let t = 1; t <= lands + 14; t++) {
      step(t);
      olm.tickAcid(ctx);
    }
    assert.deepEqual(hits, Array.from({ length: 14 }, (_, i) => lands + i));
    assert.equal(olm.floor.pools.length, 0);
    olm.floor.dripUntil = ctx.tick + 1;
    olm.tickAcid(ctx);
    assert.equal(olm.floor.pools[0].until, ctx.tick + 15);
    olm.addPool(player.position, ctx.tick, 14);
    assert.equal(olm.floor.pools[0].until, ctx.tick + 15);

    // OBS: both sets of specials and the clench use the same visual delay.
    olm.fastStance = stance === 2;
    olm.claws.leftClaw = "up";
    for (const right of ["up", "down"]) {
      olm.claws.rightClaw = right;
      const seqs = olm.leftSeqs();
      for (const id of [seqs.lightning, seqs.teleport]) {
        const start = ctx.tick;
        olm.leftClawAction(id);
        step(start + stance - 1);
        assert.equal(olm.looks.leftClaw.seqId, id);
        step(start + stance);
        assert.equal(olm.looks.leftClaw.seqId, seqs.idle);
      }
    }
    olm.claws.rightClaw = "up";
    const start = ctx.tick;
    olm.clench(ctx);
    step(start + stance - 1);
    assert.equal(olm.looks.leftClaw.seqId, 7360);
    step(start + stance);
    assert.equal(olm.looks.leftClaw.seqId, 7361);
    step(start + 43);
    assert.equal(claw.untargetable, true);
    step(start + 44);
    assert.equal(claw.untargetable, false);
    assert.equal(olm.looks.leftClaw.seqId, 7362);
    step(start + 44 + stance);
    assert.equal(olm.looks.leftClaw.seqId, 7355);
  }
}

// OBS: -25VcTB57JPaaJfR7ONEKA 2730–2748. The doorway holds acid for
// 15 ticks from its first deposit even if the player stays or doubles back.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { alive: true, position: [34, 34] };
  const ctx = { world: { getPlayer: () => player }, tick: 2730 };
  const hits = [];
  olm.hurt = (source) => hits.push([source, ctx.tick]);
  olm.floor.dripUntil = 2734;
  for (const x of [34, 33, 33, 32]) {
    player.previousPosition = player.position;
    player.position = [x, 34];
    olm.tickAcid(ctx);
    ctx.tick++;
  }
  assert.deepEqual(hits, [["Acid", 2732]]);
  for (const tile of [[30, 34], [35, 34], [32, 33], [32, 32]]) olm.addPool(tile, ctx.tick);
  assert.deepEqual(olm.floor.pools.map(({ tile, until }) => [tile, until]),
    [[[34, 34], 2745], [[33, 34], 2746], [[32, 34], 2748]]);
  // OBS: cEhyuva1WCW_xiAkqWPluA 3129–3144. Spray landing at +7
  // must not extend the trail, but a new deposit on expiry is valid.
  const tile = [36, 44];
  player.position = tile;
  olm.addPool(tile, 3129);
  olm.addPool(tile, 3136, 14);
  ctx.tick = 3144;
  olm.tickAcid(ctx);
  assert.deepEqual(hits.at(-1), ["Acid", 3144]);
  assert.equal(olm.floor.pools.length, 0);
  olm.addPool(tile, 3144);
  olm.addPool(tile, 3159, 14);
  ctx.tick = 3159;
  olm.tickAcid(ctx);
  assert.equal(hits.filter(([, tick]) => tick === 3159).length, 1);
  assert.deepEqual(olm.floor.pools, [{ tile, until: 3173, drip: false }]);
}

// OBS: the first targeted crystal follows the cry by one or two ticks,
// then ten more at two-tick intervals. A stance change cannot retime them.
{
  const { registry } = await loadEnvironment();
  for (const fast of [true, false]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: 4 });
    Object.assign(olm, { phase: "active", inRoom: true, fastStance: fast });
    const player = { alive: true, position: [32, 44] };
    const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null } };
    const shots = [], hits = [];
    olm.sound = olm.message = () => {};
    olm.animate = (_, actors, graphics, projectiles) => {
      if (projectiles?.length) shots.push(ctx.tick);
    };
    olm.hurt = () => hits.push(ctx.tick);
    olm.fallingCrystals(ctx);
    olm.fastStance = !fast;
    for (let tick = 1; tick <= 24; tick++) {
      ctx.tick = tick;
      olm.resolveHazards(ctx);
    }
    const expected = Array.from({ length: 11 }, (_, i) => (fast ? 1 : 2) + i * 2);
    assert.deepEqual(shots, expected);
    assert.deepEqual(hits, expected.map(tick => tick + 2));
  }
}

// OBS: Outside EoxO6hOlK6iPQ5Zk121ncw 10349 and 12321. Check the
// edge of sight and the blocked corner using the real chamber collision map.
await run({ ticks: 2 }, (tick, engine) => {
  if (tick !== 1) return;
  const olm = engine.encounter;
  for (const side of ["west", "east"]) {
    const north = side === "west" ? "left" : "right";
    for (const [facing, y, casts] of [
      [north, 44, false], [north, 45, true], [north, 50, true], [north, 51, false],
      ["mid", 44, true], ["mid", 48, true], ["mid", 49, false],
    ]) {
      const ctx = { tick, world: { getPlayer: () => ({ position: [32, y] }) } };
      const test = Object.create(olm);
      Object.assign(test, { side, facing, tasks: [], floor: olm.newFloor(), animate() {} });
      test.flameWall(ctx);
      assert.equal(!!test.floor.wall, casts, `${side} ${facing} row ${y}`);
      if (!casts) assert.equal(test.tasks.length, 0);
    }
  }
});

// OBS: bjNXGuNOT-6ao4RxdC03KQ 3340–3342. Only the two flame rows clear.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { alive: true, position: [32, 50] };
  const ctx = { tick: 3340, world: { getPlayer: () => player } };
  olm.side = "west";
  olm.facing = "left";
  olm.now = ctx.tick;
  olm.animate = olm.updateArena = () => {};
  for (const y of [49, 50, 51, 52]) olm.addPool([33, y], 3332);
  olm.flameWall(ctx);
  assert.equal(olm.floor.pools.length, 4);
  olm.now = ctx.tick = 3342;
  for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
  assert.deepEqual(olm.floor.pools.map(({ tile }) => tile), [[33, 50], [33, 52]]);
}

// OBS: a single leap at +2, fires at +3 or +4, then the burn seven ticks
// later. Crystal growth shares the fire timing. Cover both seeded timings.
{
  const { registry } = await loadEnvironment();
  for (const [seed, delay] of [[3, 3], [4, 4]]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: seed });
    const player = { alive: true, position: [32, 44] };
    const ctx = { world: { getPlayer: () => player, getNpc: () => null }, tick: 0 };
    const burns = [];
    const fires = [];
    const leaps = [];
    olm.animate = olm.message = olm.updateArena = () => {};
    olm.shovePlayer = (context, tile) => leaps.push([context.tick, tile]);
    olm.spawnFire = () => fires.push(ctx.tick);
    olm.hurt = (source, damage) => burns.push([source, ctx.tick, damage]);
    olm.crystalBurst(ctx);
    olm.flameWall(ctx);
    // Change timing while both casts are pending. Their original deadlines stand.
    olm.stanceRandom = () => 0;
    olm.tickStanceTiming();
    assert.notEqual(olm.stanceTicks() + 1, delay);
    player.position = [32, 45];
    for (let tick = 1; tick <= delay + 7; tick++) {
      ctx.tick = olm.now = tick;
      if (tick === delay + 1) player.position = [32, 44];
      for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
      if (tick <= delay) assert.equal(olm.floor.crystals[0].large, tick === delay);
    }
    assert.deepEqual(fires, Array(20).fill(delay));
    assert.deepEqual(leaps, [[3, [32, 46]]]);
    // OBS: mMv5E4-0B-rd_huuHn1a_w tick 5790, 41 damage with 103 HP.
    assert.deepEqual(burns, [["Flame wall", 2, [7, 10]], ["Flame wall", delay + 7, [41, 65]]]);
  }
  const olm = registry.factories.get(KIND)();
  const destinations = new Set();
  for (let seed = 1; seed <= 128; seed++) {
    olm.reset({ encounterSeed: seed });
    const tile = olm.shuntTile([28, 50]);
    assert.ok([28, 29].includes(tile[0]) && Math.abs(tile[1] - 50) <= 1);
    assert.notDeepEqual(tile, [28, 50]);
    destinations.add(tile.join(","));
    olm.reset({ encounterSeed: seed });
    assert.deepEqual(olm.shuntTile([28, 50]), tile);
  }
  assert.ok(destinations.has("29,50") && destinations.has("28,49"));
}

// --- the flame wall: its fires block their tiles; a water spell puts one out ---
{
  let blocked = null;
  let doused = null;
  let launched = null;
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
    if (launched === null && tick >= 31 && engine.getLastTickEvents().some((event) => event.type === "attack_started")) launched = tick;
    if (launched !== null && tick <= launched + 2) {
      // OBS: all 22 targeted fires disappeared two ticks after the douse message.
      assert.equal(engine.encounter.blockedTiles().has("31,44"), tick < launched + 2);
    }
    if (blocked === null && fires.length) blocked = fires.length;
    if (blocked && doused === null && engine.getLastTickEvents().some((event) => event.type === "actor_died" && event.actorId.startsWith("great-olm-fire"))) doused = tick;
  });
  assert.ok(launched !== null);
  assert.equal(doused, launched + 2);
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
// --- the player between the walls is scorched. Isolate the wall from the earlier crystal burst. ---
for (const [stepAt, escapes] of [[41, true], [43, false]]) {
  let scorched = false;
  let at50 = null;
  await run({ ticks: 52, script: (tick, api) => {
    if (tick === 1) api.moveTo(31, 43);
    if (tick === 40) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "power", power: "flameWall" } });
    if (tick === stepAt) api.moveTo(31, 39);
  } }, (tick, engine) => {
    if (tick === 23) engine.encounter.nextStepAt = Infinity;
    if (engine.getLastTickEvents().some((event) => event.type === "game_message" && /scorched by the imbued/.test(event.segments[0].text))) scorched = true;
    if (tick === 50) at50 = engine.player().position[1];
  });
  assert.equal(scorched, !escapes, `a step at ${stepAt - 40} ticks after the throw ${escapes ? "escapes" : "is held"}`);
  if (!escapes) assert.equal(at50, 43, "held in the middle row");
}

// OBS: the clench lasted 24 and 34 ticks when the other claw died 20 and 30 ticks in.
// With both claws alive the normal 44-tick timer still applies.
for (const death of [20, 30, null]) {
  const release = death === null ? 44 : death + 4;
  await run({ ticks: 71, script: (tick, api) => tick === 1 && api.moveTo(31, 44) }, (tick, engine) => {
    const elapsed = tick - 24;
    if (elapsed < 0) return;
    const olm = engine.encounter;
    const left = engine.worldState.getNpc(LEFT);
    if (elapsed === 0) {
      olm.nextStepAt = Infinity;
      olm.clench(olm.context);
    }
    if (elapsed === death) olm.onNpcDefeated({ npcId: RIGHT, tick }, olm.context, "encounter-owned");
    assert.equal(left.untargetable, elapsed < release, `claw targetability at +${elapsed}, death at ${death}`);
    if (elapsed === release - 1) assert.equal(olm.playerDamage(3, left, { style: "melee" }), 0);
    if (elapsed === release) {
      assert.equal(olm.looks.leftClaw.seqId, death === null ? 7362 : 7364);
      assert.equal(olm.playerDamage(3, left, { style: "melee" }), 3);
    }
    if (elapsed >= release + 3) assert.equal(olm.looks.leftClaw.seqId, death === null ? 7355 : 7365);
  });
}

// OBS: TD_ZTlJc323oXp2w8tgpdA 3379–3399. Healing ends even if the burst is skipped.
// If it fires, its animation must survive the end of healing on that same tick.
for (const [skip, recovery] of [[true, 0], [false, 2], [false, 3]]) {
  await run({
    ticks: 44, mechanics: { greatOlmStartPhase: "final", greatOlmFirstWall: "west", infiniteHealth: true },
    script: (tick, api) => tick === 1 && api.moveTo(31, 44),
  }, (tick, engine) => {
    const elapsed = tick - 24;
    if (elapsed < 0) return;
    const olm = engine.encounter;
    const left = engine.worldState.getNpc(LEFT);
    if (elapsed === 0) {
      olm.nextStepAt = Infinity;
      olm.clawIndex = 3;
      olm.clawSpecial(olm.context);
      left.vitals.hp = 400;
    }
    if (elapsed === 16) {
      olm.fastStance = recovery === 2;
      olm.clawSpecial(olm.context, skip);
    }
    assert.equal(state(engine).healingHand, elapsed < 16);
    const look = olm.looks.leftClaw;
    if (elapsed < 16) {
      assert.equal(look.seqId, 7357);
      assert.equal(look.start, 24);
    } else {
      assert.equal(look.seqId, elapsed < 16 + recovery ? 7356 : 7355);
    }
    // OBS: ordinary damage at cast (m9riGYjA 3656), healing through
    // the next special (2w8tgpdA 3443 to 3459, fR7ONEKA 2397 to 2413).
    if (elapsed === 0) assert.equal(olm.playerDamage(3, left, { style: "melee" }), 3);
    if (elapsed === 15) {
      assert.equal(olm.playerDamage(5, left, { style: "melee" }), 0);
      assert.equal(left.vitals.hp, 405);
    }
    if (elapsed === 16) {
      assert.equal(olm.playerDamage(3, left, { style: "melee" }), 0);
      assert.equal(left.vitals.hp, 408);
    }
    if (elapsed === 17 || elapsed === 20) {
      assert.equal(olm.playerDamage(3, left, { style: "melee" }), 3);
      assert.equal(left.vitals.hp, 408);
    }
  });
}

// OBS: several smaller hits can clench the hand. Test the 5% threshold
// at solo scale and at 2w8tgpdA's recorded scale, with both hands up.
for (const [maxHp, hits] of [[600, [12, 18]], [2100, [19, 58, 28]]]) {
  await run({
    ticks: 34,
    script: (tick, api) => { if (tick === 1) api.moveTo(31, 44); },
  }, (tick, engine) => {
    if (tick < 24) return;
    const olm = engine.encounter;
    const left = engine.worldState.getNpc(LEFT);
    if (tick === 24) {
      olm.nextStepAt = 26;
      olm.stepIndex = 0;
      olm.clenchCheckpointHp = left.vitals.maxHp = maxHp;
      left.vitals.hp = maxHp - (maxHp / 20 - 1);
    }
    if (tick >= 27 && tick < 27 + hits.length) left.vitals.hp -= hits[tick - 27];
    assert.equal(left.untargetable, tick === 34, `clench at ${maxHp} HP, tick ${tick}`);
  });
}
// --- a lance clench, and a style other than a part's own doing a third ---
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
  assert.ok(clenched.untargetable && clenched.biggest > 0, JSON.stringify(clenched));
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

// OBS: Cd7I0k8VVNrSzDj0KXx8Ew 6505-6506. A fresh click after
// the shunt takes effect on the next tick, including a diagonal step.
{
  let shuntedAt = null;
  let after = null;
  await run({
    ticks: 40,
    script: (tick, api) => {
      if (tick === 1) api.moveTo(32, 41);
      if (tick === 25) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "crystalBurst" } });
      if (shuntedAt !== null && tick === shuntedAt + 1) api.moveTo(32, 41);
    },
  }, (tick, engine) => {
    if (engine.getLastTickEvents().some((event) => event.type === "game_message" && /shunts you/.test(event.segments[0].text))) {
      shuntedAt = tick;
      assert.notDeepEqual(engine.player().position, [32, 41]);
      assert.deepEqual(engine.player().previousPosition, [32, 41]);
      assert.deepEqual(engine.player().movementPath, [engine.player().position]);
      assert.equal(state(engine).forcedMoveCycles, 30);
      assert.ok(engine.getLastTickEvents().some(e => e.type === "player_special_animation" && e.sequenceId === 1114));
    }
    if (shuntedAt !== null && tick === shuntedAt + 1) after = [...engine.player().position];
  });
  assert.deepEqual(after, [32, 41], "the shunt clears the old click but accepts a new one");
}

// A shove preserves the interaction and consumes only the current turn.
// A portal really does teleport, cancelling the interaction and path.
for (const portal of [false, true]) {
  const swings = [];
  await run({ ticks: 28, ...magicGear, equipment: { ...magicGear.equipment, weapon: 12899 },
    attackStyles: { powered_staff: 0 },
    script(tick, api) {
      if (tick === 1) api.moveTo(32, 43);
      if (tick === 25) attack(api, RIGHT);
    },
  }, (tick, engine) => {
    const olm = engine.encounter;
    if (tick === 24) olm.later(1, ctx => {
      if (portal) olm.teleportPlayer(ctx, [31, 42]);
      else olm.shovePlayer(ctx, [31, 42]);
    });
    if (tick === 25) {
      assert.deepEqual(engine.player().position, [31, 42]);
      assert.equal(engine.player().attackTarget, portal ? null : RIGHT);
      assert.deepEqual(engine.player().movementPath, portal ? [] : [[31, 42]]);
      assert.equal(state(engine).forcedMoveCycles, portal ? undefined : 30);
      assert.equal(engine.isWalkTargetDropped(), true);
    }
    if (tick === 26) assert.equal(state(engine).forcedMoveCycles, undefined);
    if (engine.getLastTickEvents().some(e => e.type === "attack_started" && e.sourceId === "player")) swings.push(tick);
  });
  assert.deepEqual(swings, portal ? [] : [26]);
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

// OBS: Outside cEhyuva1WCW_xiAkqWPluA 3249–3257. The player ran to
// the portal on the southern edge and did not get teleported or damaged.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { alive: true, id: "player", position: [36, 44] };
  const ctx = { tick: 3249, world: { getPlayer: () => player, getNpc: () => null } };
  const rolls = [.99, 0];
  const markers = [];
  olm.now = ctx.tick;
  olm.random = () => rolls.shift() ?? .5;
  olm.message = () => {};
  olm.teleportPlayer = olm.hurt = () => assert.fail("standing on the portal prevents teleport damage");
  olm.animate = (context, _, graphics) => {
    for (const g of graphics) if (g.target.kind === "tile") markers.push([context.tick, g.target.position]);
  };
  olm.teleport(ctx);
  assert.deepEqual(olm.floor.portal, { tile: [37, 35], at: 3257 });
  for (let t = 3250; t <= 3258; t++) {
    if (t === 3257) player.position = [37, 35];
    ctx.tick = t;
    olm.resolveHazards(ctx);
  }
  assert.equal(olm.floor.portal, null);
  assert.deepEqual(markers, [3251, 3253, 3255, 3257].map(t => [t, [37, 35]]));
}

// OBS: Outside bjNXGuNOT-6ao4RxdC03KQ 2312. A player on the second
// tile is struck immediately in fast stance and one tick later in slow.
{
  const { registry } = await loadEnvironment();
  for (const fast of [false, true]) {
    const olm = registry.factories.get(KIND)();
    olm.reset({ encounterSeed: 4 });
    olm.fastStance = fast;
    olm.random = () => 0; // first column, north to south
    const player = { alive: true, position: [28, 51] };
    const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null } };
    const drawn = [], hits = [];
    olm.animate = (context, _, graphics) => {
      for (const g of graphics) if (g.target.position[0] === 28) drawn.push([context.tick, g.target.position[1]]);
    };
    olm.message = () => {};
    olm.hurt = (source, range, effects) => {
      hits.push(ctx.tick);
      assert.equal(source, "Lightning");
      // OBS: cEhyuva1WCW_xiAkqWPluA 3051 and 9QVnHWI21O2QgM5UJYZEdA 4626.
      assert.deepEqual(range, [5, 16]);
      assert.equal(effects.disablesProtectionPrayersForTicks, 8);
    };
    olm.lightning(ctx);
    olm.fastStance = !fast;
    olm.tickBolts(ctx);
    ctx.tick = 1;
    olm.tickBolts(ctx);
    assert.deepEqual(drawn, fast ? [[0, 52], [0, 51], [1, 50]] : [[0, 52], [1, 51]]);
    assert.deepEqual(hits, [fast ? 0 : 1]);
    // OBS: Cd7I0k8VVNrSzDj0KXx8Ew moved at 6822 after lightning at 6818.
    const rules = olm.getEngineRules();
    for (let offset = 0; offset <= 4; offset++) {
      assert.equal(rules.playerMovementLocked({ tick: hits[0] + offset }), offset < 4);
    }
  }
}

// --- lightning: a bolt strikes the first tile of its column, on the claw's own tick ---
{
  let firstTiles = 0;
  let struck = 0;
  let exposed = false;
  await runScenario({ kind: KIND, seed: 9, ticks: 700, mechanics: { greatOlmFirstWall: "west", infiniteHealth: true },
    script(tick, api) {
      // Isolate the scripted launches from natural shunts and portals,
      // which can move the player between input and a bolt's launch.
      if (tick === 24) api.engine.encounter.nextStepAt = Infinity;
      // Read position and immunity before movement and the new strike.
      const [x, y] = api.player().position;
      exposed = x === 32 && y === 52 && api.engine.encounter.floor.boundUntil < tick;
      if (y < 34) api.moveTo(32, 33);
      else if (tick % 3 === 0) api.moveTo(32, 52);
      if (tick > 60 && tick % 12 === 0) api.act({ type: "encounterCommand", command: { encounter: KIND, type: "claw", special: "lightning" } });
    } }, { onTick(tick, engine) {
    const born = engine.encounter.floor.bolts.some((bolt) => bolt.bornAt === tick && bolt.x === 32 && bolt.dy === -1);
    if (!born || !exposed) return;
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

// OBS: Zk121ncw 13332/13333, burn during collapse. hUTG_Aqw 3742,
// acid damage after the kill. nUVpLsgA 6287/6289, targeted impacts.
{
  const { registry } = await loadEnvironment();
  const olm = registry.factories.get(KIND)();
  olm.reset({ encounterSeed: 4 });
  const player = { id: "player", alive: true, position: [32, 44] };
  const ctx = { tick: 100, world: { getPlayer: () => player, getNpc: () => null } };
  Object.assign(olm, { now: 100, context: ctx, phase: "active", finalStand: true, inRoom: true, fastStance: true });
  const effects = [];
  olm.animate = (c, a, graphics, shots) => {
    for (const effect of [...graphics, ...(shots ?? [])]) effects.push([c.tick, effect.spotAnimId]);
  };
  olm.message = olm.say = olm.sound = () => {};
  olm.rainCrystals = () => assert.fail("no new roof volleys after the kill");
  olm.fallingCrystals(ctx);
  olm.floor.burn = { next: 102, left: 2 };
  olm.addPool(player.position, ctx.tick);
  olm.later(1, () => assert.fail("unrelated scheduled work survived collapse"));
  olm.onNpcDefeated({ npcId: HEAD, tick: 100 }, ctx, "encounter-owned");
  for (let tick = 101; tick <= 104; tick++) {
    ctx.tick = tick;
    const hits = [...olm.resolveHazards(ctx)].map(hit => hit.source);
    assert.deepEqual(hits, tick === 104 ? [] : tick === 103 ? ["Deep Burn", "Acid"] : ["Acid"]);
    olm.processPostTick(ctx);
    assert.equal(olm.getOutcome().phase, tick < 103 ? "resolving" : "victory");
  }
  assert.ok(effects.some(([tick, id]) => tick === 103 && id === 1353));
  assert.equal(olm.tasks.length, 0);
  assert.equal(olm.floor.burn, null);
  assert.equal(olm.floor.pools.length, 0);
}

// OBS: roof crystals can land on either tick. Check the tile at impact, before movement.
{
  const { registry } = await loadEnvironment();
  for (const [seed, delay] of [[3, 3], [4, 4]]) {
    for (const path of ["enter", "leave", "beside", "victory"]) {
      const olm = registry.factories.get(KIND)();
      olm.reset({ encounterSeed: seed });
      const tile = [28, 50];
      const player = { alive: true, position: path === "enter" ? [30, 50] : tile };
      const ctx = { tick: 0, world: { getPlayer: () => player, getNpc: () => null } };
      const hits = [];
      const impacts = [];
      olm.animate = (c, a, graphics) => {
        if (graphics.some(g => g.spotAnimId === 1358)) impacts.push(c.tick);
      };
      olm.look = olm.message = () => {};
      olm.hurt = (source, range) => hits.push([ctx.tick, source, range]);
      olm.context = ctx;
      olm.now = 0;
      olm.dropCrystal(ctx, tile);
      assert.equal(olm.floor.shadows[0].landsAt, delay);
      for (let tick = 1; tick <= delay + 1; tick++) {
        olm.now = ctx.tick = tick;
        if (tick === delay - 1 && path === "victory") olm.headDefeated({ tick }, ctx, "encounter-owned");
        if (tick === delay) {
          if (path === "enter") player.position = tile;
          if (path === "leave") player.position = [30, 50];
          if (path === "beside") player.position = [29, 51];
        }
        for (let due = olm.takeDueTask(); due; due = olm.takeDueTask()) due.task(ctx);
        if (tick === delay) {
          assert.equal(olm.floor.shadows.length, 0);
          player.position = [30, 50];
        }
      }
      const range = path === "enter" ? [16, 25] : path === "beside" ? [10, 16] : null;
      assert.deepEqual(impacts, [delay], path);
      assert.deepEqual(hits, range ? [[delay, "Falling crystal", range]] : [], path);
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
    if (step < 3 && player.alive) {
      player.vitals.hp = player.vitals.maxHp;
      engine.syncVitalsToStats();
    }
    if (step === 0 && state(engine).phase === "active" && tick > 40) {
      for (const id of [LEFT, RIGHT]) olm.onNpcDefeated({ npcId: id, tick }, olm.context, "encounter-owned");
      step = 1;
    }
    if (step === 1 && state(engine).finalStand) step = 2;
    if (step === 2 && shotsOf(engine).some((shot) => shot.impactTick > tick + 1)) {
      player.vitals.hp = 1;
      engine.syncVitalsToStats();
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
