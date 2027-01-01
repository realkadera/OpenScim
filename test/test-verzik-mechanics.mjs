// Edge cases for Verzik that the scripted kills don't guarantee.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { registry } = await loadEnvironment();
const { isArenaTileWalkable } = await import("../client/engine/arena.js");
const { computePlayerStepToTile } = await import("../client/engine/playerMovement.js");
const { runThrallTurn } = await import("../client/engine/thralls.js");
const { CombatSystem } = await import("../client/engine/CombatSystem.js");
const { applyPrayerReduction, resolveRolledDamage } = await import("../client/engine/damage.js");
const { Prayer } = await import("../client/engine/prayerTables.js");

function room(phase, encounterSeed = 7) {
  const fight = registry.factories.get("verzik")();
  fight.startPhase = phase;
  fight.reset({ encounterSeed });
  const boss = fight.boss(phase);
  const npcs = new Map([[boss.id, boss]]);
  const players = ["player", "player:1"].map((id) => ({ id, alive: true, equipment: {}, position: [32, 19] }));
  const events = [];
  const context = {
    players,
    world: { getNpc: (id) => npcs.get(id), pendingHits: [] },
    tickEvents: { emit: (event) => events.push(event) },
    spawnNpc: (actor) => npcs.set(actor.id, actor),
    despawnNpc: (id) => npcs.delete(id),
    teleportPlayer: (position, facing, id) => { players.find((player) => player.id === id).position = [...position]; },
  };
  fight.context = context;
  return { fight, boss, context, players, npcs, events };
}

// OBS: Molgoatkirby and Horselord, https://www.youtube.com/watch?v=-93cSJgLZn0&t=1163s
// through 20:13. The same pillar survives 373 damage. The bars are estimates from video.
{
  const { fight, context, players, npcs } = room("p1");
  for (const [id, pillar] of fight.pillars) context.spawnNpc(fight.pillarActor(id, pillar));
  fight.resolveHazards({ ...context, tick: 1 });
  const id = "verzik-pillar-2";
  const pillar = fight.pillars.get(id);
  const actor = npcs.get(id);
  const bars = [];
  for (const hit of [50, 51, 49, 51, 54, 58, 60]) {
    fight.damagePillar(context, id, hit);
    assert.ok(pillar.standing);
    const { hp, maxHp } = actor.vitals;
    // RuneLite OpponentInfoOverlay: server ratio on a 30-unit health bar.
    bars.push(1 + Math.floor(29 * hp / maxHp));
  }
  assert.deepEqual(bars, [26, 22, 18, 14, 10, 6, 1]);
  players[1].alive = false;
  fight.resolveHazards({ ...context, tick: 2 });
  assert.deepEqual(actor.vitals, { hp: 10, maxHp: 383 }); // inferred duo HP stays fixed
  fight.damagePillar(context, id, 40); // synthetic follow-up, after the recorded sequence
  assert.equal(pillar.standing, false);
  assert.ok(!npcs.has(id) && npcs.has(id + "-falling"));
}

// OBS: Outside madman45678 JzLipjpQlXR_GInT0Qqi7A, 2088 and 2184: three nylocas for four living players, two of them
// after the same one. Inferred: a duo's wave is one or two, each with a target of its own. A lone player's is one.
for (const phase of ["p2", "p3"]) {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const { fight, context, players } = room(phase, seed);
    players[1].position = [28, 19];
    fight.spawnNylocas(context);
    const wave = [...fight.nylocas];
    const spots = wave.map(([id]) => String(context.world.getNpc(id).position));
    assert.equal(new Set(spots).size, wave.length, "no two on one tile");
    seen.add(wave.map(([, state]) => state.targetId).sort().join());
  }
  assert.deepEqual([...seen].sort(), ["player", "player,player", "player,player:1", "player:1", "player:1,player:1"]);
  const { fight, context, players } = room(phase);
  players[0].alive = false;
  fight.spawnNylocas(context);
  assert.deepEqual([...fight.nylocas.values()].map((state) => state.targetId), ["player:1"]);
}

// OBS: Outside frog_ntoad fqqgQsCDUqnwO-ajNgSr9A, 2383 and 2397. The same
// 110-cycle pillar shot lands in three or four ticks. Inferred launch trigger.
for (const action of ["player", "thrall", "old attack", "other target", "click", "same tick"]) {
  const { fight, context, boss, players: [a, b], events } = room("p1");
  fight.arenaSet = true;
  fight.refreshArena();
  for (const [id, pillar] of fight.pillars) context.spawnNpc(fight.pillarActor(id, pillar));
  a.position = [26, 29];
  b.position = [27, 29]; // OBS: exposed, 125 cycles and four ticks even on an early pillar hit.
  const launch = fight.nextAttackAt;
  const tick = launch - 1;
  b.attackTarget = boss.id;
  if (action === "thrall") {
    b.thrall = { id: "ghost", spellName: "Resurrect Greater Ghost", position: [30, 34], nextAttackTick: tick, expiresTick: launch + 1 };
    runThrallTurn(b, {
      ...context, tick, random: () => 0,
      combatSystem: { queuePendingHit: (world, hit) => world.pendingHits.push(hit) },
    });
    assert.equal(context.world.pendingHits[0].rolledDamage, 0);
  } else if (action !== "click") {
    fight.onPlayerAttackStarted({
      sourceId: b.id, targetId: action === "other target" ? "other" : boss.id,
      tick: action === "old attack" ? tick - 1 : action === "same tick" ? launch : tick,
    });
  }
  fight.processPostTick({ ...context, tick });
  context.world.pendingHits.length = 0;
  fight.processNpcTick(boss, { ...context, tick: launch });
  const flights = events.flatMap((event) => event.projectiles ?? []).filter((p) => p.spotAnimId === 1580);
  assert.deepEqual(flights.map((p) => p.endDelayCycles), [125, 110], action);
  const early = action === "player" || action === "thrall";
  const pillar = context.world.getNpc("verzik-pillar-2");
  assert.deepEqual(fight.resolveHazards({ ...context, tick: launch + 3 }), []);
  assert.equal(pillar.vitals.hp < pillar.vitals.maxHp, early, action);
  const direct = fight.resolveHazards({ ...context, tick: launch + 4 });
  assert.equal(direct[0].targetPlayerId, b.id);
  assert.equal(events.filter((e) => e.type === "hitsplat_spawned" && e.targetId === pillar.id).length, 1);
}

// OBS: the 185-cycle pillar shot takes seven ticks. An earlier attack must not shorten it.
{
  const { fight, context, boss, players: [a, b] } = room("p1");
  const id = "verzik-pillar-1";
  context.spawnNpc(fight.pillarActor(id, fight.pillars.get(id)));
  a.position = [26, 23];
  b.alive = false;
  fight.pillarHiding = () => id;
  const tick = fight.nextAttackAt;
  fight.onPlayerAttackStarted({ targetId: boss.id, tick: tick - 1 });
  fight.processNpcTick(boss, { ...context, tick });
  assert.deepEqual(fight.tasks.map((task) => task.tick), [tick + 7]);
}

// WIKI: Maximum damage cap. Rolls at or below the cap stand. Larger hits can
// reroll all the way down to zero. The Dawnbringer ignores both limits.
{
  const { fight, boss } = room("p1");
  for (const [style, cap] of [["melee", 10], ["range", 3], ["magic", 3]]) {
    const hit = (damage) => fight.playerHit(damage, {}, boss, { style });
    for (let n = 0; n <= cap; n++) assert.equal(hit(n), n);
    const rolls = Array.from({ length: 200 }, () => hit(cap + 1));
    assert.equal(Math.min(...rolls), 0);
    assert.equal(Math.max(...rolls), cap);
  }
  assert.equal(fight.playerHit(15, {}, boss, { style: "magic", weaponId: 22516 }), 15);
}

// OBS: a player's hit on her shield that is the most the attack could deal is the max-hit cyan hitsplat (type 44):
// the hook marks the attack. A lesser hit, a capped one and a hit of 0 are left to the shield's own hitsplat.
{
  const { fight, boss } = room("p1");
  const splat = (damage, attack) => (fight.playerHit(damage, {}, boss, attack), attack.hitsplatType);
  assert.equal(splat(9, { style: "magic", weaponId: 22516, maximumRolledDamage: 9 }), "shieldMax");
  assert.equal(splat(8, { style: "magic", weaponId: 22516, maximumRolledDamage: 9 }), undefined);
  assert.equal(splat(10, { style: "melee", maximumRolledDamage: 10 }), "shieldMax");
  assert.equal(splat(0, { style: "melee", maximumRolledDamage: 0 }), undefined);
  assert.equal(splat(3, { style: "magic" }), undefined);
  // A hit over the cap rerolls to the cap at most, below its own maximum: never the max-hit hitsplat.
  for (let n = 0; n < 200; n++) assert.equal(splat(48, { style: "melee", maximumRolledDamage: 48 }), undefined);
  // The special's own roll, 75 to 150: only a 150 is its maximum.
  let pulsates = 0;
  for (let n = 0; n < 2000; n++) {
    const attack = { style: "magic", weaponId: 22516, usingSpecialAttack: true, maximumRolledDamage: 75 };
    const dealt = fight.playerHit(75, {}, boss, attack);
    assert.equal(attack.hitsplatType, dealt === 150 ? "shieldMax" : undefined);
    if (dealt === 150) pulsates += 1;
  }
  assert.ok(pulsates > 0);
}

// OBS: a nylocas' burst deals by the tiles between its 2x2 and the player: 40, 24 and 7, nothing at four; inferred:
// 56 under it.
for (const [dx, damage] of [[0, 56], [2, 40], [3, 24], [4, 7], [5, undefined]]) {
  const { fight, context, players: [a, b] } = room("p2");
  b.alive = false;
  fight.spawnNylocas(context);
  const [[id, state]] = fight.nylocas;
  const [x, y] = context.world.getNpc(id).position;
  a.position = [x + dx, y];
  fight.now = state.dieAt;
  fight.tickNylocas(context);
  assert.equal(fight.flush()[0]?.baseDamage, damage);
}

// OBS: a nylocas beside its player arms from its 5th tick in the room, and so bursts on its 7th at the earliest.
{
  const { fight, context, players: [a, b] } = room("p2");
  b.alive = false;
  fight.now = 10;
  fight.spawnNylocas(context);
  const [[id, state]] = fight.nylocas;
  const [x, y] = context.world.getNpc(id).position;
  a.position = [x + 3, y];
  for (const [tick, fuseAt] of [[13, null], [14, null], [15, 17]]) {
    fight.now = tick;
    fight.tickNylocas(context);
    assert.equal(state.fuseAt, fuseAt);
  }
}

// OBS: a hit on her heals her through the 10th tick after the reds come, and is damage again on the 11th.
{
  const { fight, boss } = room("p2");
  boss.vitals.hp = 1000;
  fight.redsAt = 100;
  fight.now = 110;
  assert.equal(fight.playerHit(30, {}, boss, { style: "melee" }), 0);
  assert.equal(boss.vitals.hp, 1030);
  fight.now = 111;
  assert.equal(fight.playerHit(30, {}, boss, { style: "melee" }), 30);
}

// OBS: the purple projectile costs a player a tile from where it lands 8 to 12; WIKI: up to 78 on its tile.
{
  const { fight, context, boss, players: [a, b] } = room("p2");
  b.position = [33, 19];
  context.players.push({ ...a, id: "far", position: [35, 19] });
  fight.summon(boss, context);
  fight.now = Math.max(...fight.tasks.map((task) => task.tick));
  fight.runTasks(context);
  const hits = fight.flush();
  assert.deepEqual(hits.map((hit) => hit.baseDamage).sort(), [[0, 78], [8, 12]]);
  assert.ok(hits.every((hit) => hit.source === "Verzik Vitur's purple bomb" && hit.targetPlayerId !== "far"));
}

// OBS: her slam throws a player along the next of the 8 directions on from the line out of her middle (32,26).
{
  const { fight } = room("p2");
  fight.arenaSet = true;
  fight.refreshArena();
  for (const [from, to] of [[[30, 25], [27, 25]], [[34, 25], [37, 22]], [[34, 28], [37, 31]], [[32, 24], [32, 21]], [[30, 26], [27, 26]], [[30, 27], [27, 30]], [[33, 28], [36, 31]], [[32, 26], [32, 23]]]) {
    assert.deepEqual(fight.pushedFrom([32, 26], from, 3), to, "from " + from);
  }
}

// OBS: slammed, a player stands from the tick of her sequence and steps again 6 ticks after the throw; his input is
// not locked (he eats and prays), but his click on her waits until 4 ticks after the throw.
{
  const { fight, context, boss, players: [a] } = room("p2");
  a.kind = "player";
  a.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
  a.equipmentStats = { defenceCrush: 300 };
  a.position = [32, 24];
  fight.now = 10;
  fight.slam(boss, context, a);
  assert.equal(fight.getEngineRules().playerInputLocked, undefined);
  const still = () => fight.moveDisplacedPlayer(a, null, (position) => { a.position = [...position]; }) === false;
  assert.ok(still(), "on the tick of her sequence");
  for (let tick = 11; tick <= 17; tick++) {
    a.attackTarget ??= boss.id; // he clicks her every tick until the click holds
    fight.resolveHazards({ ...context, tick });
    assert.equal(a.attackTarget, tick < 15 ? null : boss.id, "his click on tick " + tick);
    if (tick === 11) assert.equal(fight.moveDisplacedPlayer(a, null, (position) => { a.position = [...position]; }), true, "thrown");
    else assert.equal(still(), tick < 17, "his step on tick " + tick);
  }
  assert.deepEqual(a.position, [32, 21]);
}

// OBS: a lone player's nylocas of phase 3 comes in north, or at 41,31 with her within 2 tiles of that tile.
for (const [her, spawn] of [[[29, 21], [31, 32]], [[29, 23], [31, 32]], [[29, 24], [41, 31]], [[26, 26], [41, 31]]]) {
  const { fight, context, boss, players: [, b] } = room("p3");
  b.alive = false;
  boss.position = her;
  fight.spawnNylocas(context);
  assert.deepEqual(context.world.getNpc([...fight.nylocas.keys()][0]).position, spawn);
}

// OBS: her blood spell can splash (a 0, and no heal for her). Protected, it deals nothing, heals her by a quarter of
// its roll and drains a Prayer point for every 10 of it, rounded up.
{
  const seen = { splash: 0, drained: 0, hurt: 0 };
  for (let seed = 1; seed <= 80; seed++) {
    const prays = seed % 2 === 0;
    const { fight, context, boss, events, players: [a, b] } = room("p2", seed);
    b.alive = false;
    a.kind = "player";
    a.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
    a.equipmentStats = { defenceMagic: 150 };
    a.activePrayer = prays ? Prayer.ProtectMagic : null;
    boss.vitals.hp = 1000;
    fight.blood(boss, context, a);
    fight.now = fight.tasks.at(-1).tick;
    fight.runTasks(context);
    const [hit] = fight.flush();
    const healed = boss.vitals.hp - 1000;
    const drain = Math.abs(fight.getEngineRules().onPlayerDamageTaken({ source: hit.source, effectiveDamage: hit.baseDamage }, { player: a })?.prayerPointsDelta ?? 0);
    const struck = events.some((event) => event.graphics?.some((graphic) => graphic.spotAnimId === 1592));
    if (!struck) {
      assert.deepEqual([hit.baseDamage, healed, drain], [0, 0, 0], "a splash");
      seen.splash++;
    } else if (prays) {
      assert.equal(hit.baseDamage, 0);
      // Some roll of 0 to 45 gives both her heal and his drain.
      assert.ok(Array.from({ length: 46 }, (_, roll) => roll).some((roll) => Math.floor(Math.floor(roll / 2) / 2) === healed && Math.ceil(roll / 10) === drain), healed + " healed, " + drain + " drained");
      seen.drained += drain > 0;
    } else {
      assert.deepEqual([healed, drain], [Math.floor(hit.baseDamage / 2), 0]);
      seen.hurt += hit.baseDamage > 0;
    }
    assert.equal(fight.bloodDrains.size, 0);
  }
  assert.ok(seen.splash > 0 && seen.drained > 0 && seen.hurt > 0, JSON.stringify(seen));
}

// OBS: lightning can bounce 9 tiles. The upper bound is inferred.
for (const [distance, bounces] of [[9, true], [10, false]]) {
  const { fight, context, players: [a, b], events } = room("p2");
  b.position = [a.position[0] + distance, a.position[1]];
  fight.lightningLands(context, a.id, 1);
  assert.equal(events.some((event) => event.projectiles?.some((p) => p.target.actorId === b.id)), bounces);
  assert.deepEqual(fight.flush()[0].baseDamage, bounces ? [3, 7] : [45, 50]); // inferred terminal range
}

// WIKI: insulated boots cap both early stops and fourth hits at 25.
for (const [slot, bounce] of [["feet", 1], ["boots", 4]]) {
  const { fight, context, players: [a, b] } = room("p2");
  a.equipment[slot] = 7159; // CACHE: insulated boots
  b.position = [42, 19]; // Out of range, but still alive.
  fight.lightningLands(context, a.id, bounce);
  assert.deepEqual(fight.flush()[0].baseDamage, [0, 25]);
  assert.equal(fight.tasks.length, 0);
}

// WIKI: a Normal team's last survivor loses the cap. OBS (Blert, solo): a lone player's ball is 10 to 14; inferred:
// 6 to 8 in insulated boots.
for (const [solo, boots, hit] of [[true, true, [6, 8]], [true, false, [10, 14]], [false, true, [45, 50]]]) {
  const { fight, context, players: [a, b] } = room("p2");
  if (boots) a.equipment.boots = 7159; // CACHE: insulated boots
  if (solo) {
    delete context.players;
    context.world.getPlayer = () => a;
  } else b.alive = false;
  fight.lightningLands(context, a.id, 1);
  assert.deepEqual(fight.flush()[0].baseDamage, hit);
}

// OBS: Outside vaerric 7C85Sw_r89sClSngCsxwUw 2166. Inferred: skip only the
// immediate sender, even when that leaves no other player in a duo.
for (const distance of [null, 9, 10]) {
  const { fight, context, players: [a, b], events } = room("p2");
  a.position = [22, 19];
  b.position = [25, 19];
  fight.lightningLands(context, a.id, 1);
  const advance = () => {
    fight.now = fight.tasks[0].tick;
    fight.runTasks(context);
  };
  const targets = () => events.flatMap((e) => e.projectiles ?? []).map((p) => p.target.actorId);
  assert.deepEqual(targets(), [b.id]);
  fight.flush();
  if (distance !== null) context.players.push({ ...a, id: "third", position: [25 + distance, 19] });
  advance();
  if (distance === 9) {
    assert.deepEqual(targets(), [b.id, "third"]);
    a.position = [33, 19];
    advance();
    assert.deepEqual(targets(), [b.id, "third", a.id]);
    advance();
    assert.equal(targets().length, 3);
  } else {
    assert.deepEqual(targets(), [b.id]);
  }
  assert.deepEqual(fight.flush().at(-1).baseDamage, [45, 50]); // inferred for both stop reasons
  assert.equal(fight.tasks.length, 0);
}

// OBS: the south and west pushes, and re-entry before her next attack.
{
  const { fight, context, boss, events, players: [a, b] } = room("p3");
  fight.arenaSet = true;
  boss.position = [29, 21];
  a.position = [34, 21];
  b.position = [30, 22];
  fight.throwWebsSpecial(boss, context);
  // She throws them at their own step of the tick (moveDisplacedPlayer, through the engine's place).
  for (const player of [a, b]) assert.equal(fight.moveDisplacedPlayer(player, null, (position) => { player.position = [...position]; }), true);
  // OBS (3 of 3): the message to a player under her as she throws him out.
  assert.ok(events.some((event) => event.type === "game_message" && event.segments[0].text === "Verzik Vitur forces you out from beneath her."));
  assert.deepEqual(a.position, [32, 20]);
  assert.deepEqual(b.position, [28, 24]);
  assert.equal(boss.untargetable, false);
  fight.now = 30;
  fight.tickPhase3(context);
  assert.equal(isArenaTileWalkable(32, 24), false);
  assert.ok(computePlayerStepToTile(a.position, [32, 28]).stepTiles.every(([x, y]) => y < 21 || x < 29 || x > 35));
  fight.now = 31;
  fight.tickPhase3(context);
  assert.equal(isArenaTileWalkable(32, 24), true);
  assert.deepEqual(computePlayerStepToTile(a.position, [32, 28]).stepTiles[0], [32, 21]);
  fight.throwWebsSpecial(boss, context);
  fight.onNpcDefeated({ npcId: boss.id, tick: fight.now }, context, "encounter-owned");
  assert.equal(isArenaTileWalkable(32, 24), true);
}

// OBS: a player under her as near two sides goes east.
{
  const { fight, context, boss, players: [a, b] } = room("p3");
  fight.arenaSet = true;
  boss.position = [29, 21];
  a.position = [34, 22]; // 2 tiles from the east side's middle and from the south side's
  b.position = [32, 24]; // her very middle
  fight.throwWebsSpecial(boss, context);
  for (const player of [a, b]) fight.moveDisplacedPlayer(player, null, (position) => { player.position = [...position]; });
  assert.deepEqual([a.position, b.position], [[36, 24], [36, 24]]);
  fight.onNpcDefeated({ npcId: boss.id, tick: fight.now }, context, "encounter-owned");
}

// OBS: first Normal casts 2296 east, 2832 west, 2157 diagonal and 4016 one step.
// Inferred side centres. A skipped +3 must still queue the +4 player.
for (const [start, column] of [[[26, 22], 45], [[32, 21], 20], [[31, 23], null], [[28, 21], null], [[29, 24], null]]) {
  const { fight, context, boss, players: [a, b], events } = room("p3");
  boss.position = start;
  b.alive = false;
  fight.throwWebsSpecial(boss, context);
  while (!fight.special.castAt && fight.now < 10) {
    fight.now++;
    const [step] = fight.moveNpc(boss, context);
    if (step) boss.position = step.path[0];
    fight.websTurn(boss, context);
  }
  const cast = fight.special.castAt;
  assert.ok(cast);
  const volleys = () => events.flatMap((e) => e.projectiles ?? []);
  fight.now = cast + 3;
  fight.runTasks(context);
  assert.equal(volleys().length, column ? 3 : 0);
  if (column) {
    assert.ok([21, 24, 27].some((y) => volleys().every(({ target: { position: [u, v] } }) =>
      u >= column - 3 && u <= column + 2 && v >= y - 3 && v <= y + 2 && isArenaTileWalkable(u, v))));
  }
  a.position = [32, 30];
  fight.now++;
  fight.runTasks(context);
  assert.equal(volleys().length, column ? 6 : 3);
  assert.ok(volleys().slice(-3).every((p) => p.target.position[1] >= 27 && p.target.position[1] <= 32));
}

// OBS: regular webs have a target event one tick early. The centred opener picks at
// launch. Inferred: replace a dead target with a survivor.
for (const dies of [false, true]) {
  const { fight, context, boss, players: [a, b], events } = room("p3");
  boss.position = [29, 21];
  a.position = [23, 24];
  b.position = [32, 18];
  const picks = [];
  fight.pickWebPlayer = (living) => {
    picks.push(fight.now);
    return picks.length === 2 ? b : living.find((p) => p.id === a.id);
  };
  fight.throwWebsSpecial(boss, context);
  const advance = (tick) => {
    fight.now = context.tick = tick;
    fight.runTasks(context);
  };
  const checkVolley = ([x, y]) => {
    const shots = events.at(-1).projectiles;
    assert.equal(shots.length, 3);
    for (const { target: { position: [tx, ty] } } of shots) {
      assert.ok(tx >= x - 3 && tx <= x + 2 && ty >= y - 3 && ty <= y + 2);
    }
  };
  advance(2);
  assert.deepEqual(picks, []);
  advance(3);
  assert.deepEqual(picks, [3, 3]);
  checkVolley(a.position);
  // Replace the player object so a cached object or tile would both fail.
  const moved = { ...b, alive: !dies, position: [42, 24] };
  context.players = [moved, a];
  advance(4);
  checkVolley(dies ? a.position : moved.position);
  assert.deepEqual(picks, dies ? [3, 3, 4, 4] : [3, 3, 4]);
  advance(5);
  checkVolley(a.position);
}

// OBS: Outside madman45678, 2026-12-21, 2151: an urn hits an unprotected player for 49. Over 21 recordings, 30 to 50,
// and 15 to 25 through Protect from Missiles. A player off the tile takes nothing.
{
  const seen = new Set();
  const prayed = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const { fight, boss, context, players: [a, b] } = room("p2", seed);
    fight.throwBombs(boss, context, [a]);
    b.position = [28, 19];
    const hits = [];
    for (let tick = 1; tick <= 6; tick++) hits.push(...fight.resolveHazards({ ...context, tick }));
    assert.deepEqual(hits.map((hit) => hit.targetPlayerId), [a.id]);
    const [{ baseDamage, attackType, prayerReduction }] = hits;
    const damage = resolveRolledDamage(baseDamage, fight.random);
    seen.add(damage);
    prayed.add(applyPrayerReduction(damage, attackType, Prayer.ProtectRange, prayerReduction));
  }
  assert.deepEqual([Math.min(...seen), Math.max(...seen)], [30, 50]);
  assert.deepEqual([Math.min(...prayed), Math.max(...prayed)], [15, 25]);
}

// OBS: Outside madman45678, 2026-12-22, 2155 and 2159: webs snap on two bound players for 56 and 58. Over all the
// recordings, 30 to 60. A player on another tile takes nothing.
{
  const seen = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const { fight, context, players: [a, b] } = room("p3", seed);
    b.position = [33, 19];
    fight.now = 14;
    fight.webs.set("32,19", { id: "web", position: [32, 19], until: 14 });
    fight.tickWebs(context);
    const hits = fight.flush();
    assert.deepEqual(hits.map((hit) => hit.targetPlayerId), [a.id]);
    seen.add(resolveRolledDamage(hits[0].baseDamage, fight.random));
  }
  assert.deepEqual([Math.min(...seen), Math.max(...seen)], [30, 60]);
}

// OBS: Outside madman45678, 2026-12-23, 1854 and 1962: the second wave 27 attacks after the first. Over 21 raids, 21 to
// 24 attacks but for that one. It is a chance at each attack from the 21st, so there is no last one.
{
  const gaps = [];
  for (let seed = 1; seed <= 400; seed++) {
    const { fight, boss, context } = room("p2", seed);
    fight.now = 3;
    fight.summon(boss, context);
    fight.nextAttackAt = fight.now + 4;
    let came = false;
    fight.summon = () => { came = true; };
    let attacks = 0;
    while (!came && attacks < 100) {
      attacks++;
      fight.now += 4;
      fight.turnPhase2(boss, context);
    }
    gaps.push(attacks);
  }
  const share = (test) => gaps.filter(test).length / gaps.length;
  assert.equal(Math.min(...gaps), 21);
  assert.ok(gaps.includes(27));
  assert.ok(Math.abs(share((gap) => gap === 21) - 0.36) < 0.08);
  assert.ok(Math.abs(share((gap) => gap <= 24) - 0.83) < 0.08); // 1 - 0.64 ** 4
}

// WIKI: Aranea boots protect against a snap once every 8 ticks, individually.
{
  const { fight, context, players: [a, b] } = room("p3");
  a.equipment.boots = 29806;
  b.equipment.feet = 33202; // CACHE: alternate Aranea boots id
  const snap = (tick) => {
    fight.now = tick;
    fight.held.clear();
    fight.webs.set("32,19", { id: "web", position: [32, 19], until: tick });
    fight.tickWebs(context);
    assert.equal(fight.moveDisplacedPlayer(a), false);
    return fight.flush().map((hit) => hit.targetPlayerId);
  };
  b.position = [33, 19];
  assert.deepEqual(snap(1), []);
  b.position = [32, 19];
  assert.deepEqual(snap(8), [a.id]);
  assert.deepEqual(snap(9), [b.id]);
  a.equipment.boots = null;
  assert.deepEqual(snap(17), [a.id]);
}

// Initial tornadoes can move immediately. Test both sides
// of the inferred 2:1 boundary and its ties in all four quadrants.
{
  const { fight, context, players: [a], npcs } = room("p3");
  fight.spawnTornado(context, a.id, [32, 24]);
  const [id] = fight.tornadoes.keys();
  const tornado = npcs.get(id);
  for (const [dx, dy, sx, sy] of [
    [4, 1, 1, 0], [3, 2, 1, 1], [1, -4, 0, -1], [-2, -3, -1, -1],
    [2, 1, 1, 0], [-2, 1, -1, 1], [-2, -1, -1, 0], [2, -1, 1, -1],
    [1, 2, 1, 1], [-1, 2, 0, 1], [-1, -2, -1, -1], [1, -2, 0, -1],
  ]) {
    a.position = [32 + dx, 24 + dy];
    assert.deepEqual(fight.moveNpc(tornado, context), [{ npcId: id, path: [[32 + sx, 24 + sy]] }]);
  }
  a.position = [...tornado.position];
  assert.deepEqual(fight.moveNpc(tornado, context), []);
}

// OBS: later tornadoes appeared 3–5 tiles from the owner's pre-movement tile.
// Move the owner during the 16-tick wait and leave a teammate in the spawn area.
for (const survives of [true, false]) {
  const { fight, context, players: [a, b], npcs } = room("p3");
  fight.arenaSet = true;
  fight.refreshArena();
  b.vitals = { hp: 80 };
  fight.spawnTornado(context, b.id, [...b.position]);
  fight.tickTornadoes(context);
  fight.now = 15;
  fight.runTasks(context);
  assert.equal(fight.tornadoes.size, 0);
  b.position = [46, 34];
  a.position = [41, 29];
  b.alive = survives;
  fight.now = 16;
  fight.runTasks(context);
  assert.equal(fight.tornadoes.size, survives ? 1 : 0);
  if (survives) {
    const [[id, state]] = fight.tornadoes;
    assert.equal(state.playerId, b.id);
    const tile = npcs.get(id).position;
    assert.ok(isArenaTileWalkable(...tile));
    assert.notDeepEqual(tile, a.position);
    const distance = Math.max(Math.abs(tile[0] - 46), Math.abs(tile[1] - 34));
    assert.ok(distance >= 3 && distance <= 5);
    // OBS: respawns wait one tick, then chase the owner's updated tile.
    fight.now++;
    assert.deepEqual(fight.moveNpc(npcs.get(id), context), []);
    b.position = [tile[0] - 3, tile[1]];
    fight.now++;
    assert.deepEqual(fight.moveNpc(npcs.get(id), context), [{ npcId: id, path: [[tile[0] - 1, tile[1]]] }]);
  }
}

// OBS: a tornado stops on its owner's death and disappears 9 ticks later.
{
  const { fight, context, boss, players: [a], npcs } = room("p3");
  boss.vitals.hp = 500;
  fight.spawnTornado(context, a.id, [32, 20]);
  const [id] = fight.tornadoes.keys();
  a.alive = false;
  fight.processPostTick({ ...context, tick: 10 });
  assert.deepEqual(fight.moveNpc(npcs.get(id), context), []);
  fight.now = 18;
  fight.tickTornadoes(context);
  assert.ok(npcs.has(id));
  fight.now = 19;
  fight.tickTornadoes(context);
  assert.equal(npcs.has(id), false);
  assert.equal(boss.vitals.hp, 500);
  assert.equal(fight.tasks.length, 0);
}

// OBS: Outside frog_ntoad 80I7v8t4ijOzU-2DWOKsnQ 3115 and 3187.
// A rounded half-step would clip her footprint on both passes.
for (const [from, to] of [
  [[35, 28], [33, 24]],
  [[27, 28], [34, 27]],
]) {
  const { fight, context, players: [a, b], events } = room("p2");
  a.position = from;
  b.position = to;
  fight.lightningLands(context, a.id, 1);
  const bolt = events.flatMap((event) => event.projectiles ?? [])[0];
  assert.equal(bolt.target.actorId, b.id);
  assert.ok(!events.some((event) => event.verzikSounds?.some((sound) => sound.id === 1583)));
}

// OBS: Outside vaerric AAOXjw1zqyps-L3U742qag 2018 and frog_ntoad KAUvfhCgGPOTTbe9FE8i0Q
// 2537. Teammate positions are fixtures chosen to cross the recorded intercept tiles.
for (const [from, to, tile, delay] of [
  [[28, 26], [36, 26], [31, 26], 2],
  [[39, 23], [31, 27], [33, 26], 4],
  // OBS: Outside vaerric 0ks3rsjcUn9A4HBXk3-XKw 3632 and OnFhNXJHV2QEK7RJzsyhzQ 2245.
  [[30, 26], [34, 22], [31, 25], 1],
  [[26, 22], [35, 27], [32, 25], 4],
]) {
  const { fight, context, boss, players: [a, b], events } = room("p2");
  a.position = from;
  b.position = to;
  boss.vitals.hp = 100;
  fight.lightningLands(context, a.id, 1);
  const bolt = events.flatMap((e) => e.projectiles ?? [])[0];
  assert.deepEqual(bolt.target, { kind: "tile", position: tile });
  assert.equal(bolt.endDelayCycles, delay * 30);
  const sound = events.flatMap((e) => e.verzikSounds ?? []).find((s) => s.id === 1583);
  assert.deepEqual(sound.position, tile);
  assert.equal(sound.delayCycles, delay * 30);
  fight.now = delay - 1;
  fight.runTasks(context);
  assert.equal(boss.vitals.hp, 100);
  fight.now++;
  fight.runTasks(context);
  assert.ok(boss.vitals.hp >= 80 && boss.vitals.hp <= 85);
}

// OBS: https://www.youtube.com/watch?v=-93cSJgLZn0&t=1493s, Verzik dies during flight.
// The end of P3 cancels the impact, even with both players together.
{
  const { fight, boss, context, players: [a], events } = room("p3");
  fight.throwGreenBall(context, [37, 25], a, [a.id]);
  fight.onNpcDefeated({ npcId: boss.id, tick: 6 }, context, "encounter-owned");
  fight.now = 8;
  fight.runTasks(context);
  assert.equal(events.flatMap((e) => e.projectiles ?? []).length, 1);
  assert.deepEqual(events.flatMap((e) => e.graphics ?? []), []);
  assert.deepEqual(fight.flush(), []);
  assert.equal(fight.tasks.length, 0);
}

// OBS: Outside vaerric o5v2UdneiSgAXW_7x4J0_g 2410, 2418 and 2425.
// The pass uses the positions at impact. Inferred: the ball ends after both players receive it.
{
  const { fight, context, players: [a, b], events } = room("p3");
  a.position = [38, 30];
  b.position = [41, 26];
  fight.throwGreenBall(context, [37, 25], a, [a.id]);
  const shots = () => events.flatMap((e) => e.projectiles ?? []);
  assert.equal(shots()[0].endDelayCycles, 242);
  a.position = [39, 28];
  fight.now = 8;
  fight.runTasks(context);
  const pass = shots()[1];
  assert.deepEqual(events.flatMap((e) => e.graphics ?? []), [fight.onActor(1599, a, 0, 100)]);
  assert.equal(pass.target.actorId, b.id);
  assert.deepEqual([pass.startDelayCycles, pass.endDelayCycles, pass.startHeight, pass.endHeight, pass.slope], [0, 205, 100, 100, 50]);
  assert.equal(fight.tasks[0].tick, 15);
  const hits = fight.flush();
  assert.deepEqual(hits.map((hit) => hit.targetPlayerId), [a.id]);
  assert.ok(hits[0].baseDamage >= 5 && hits[0].baseDamage <= 10); // inferred
  fight.now = 15;
  fight.runTasks(context);
  assert.equal(shots().length, 2);
  assert.equal(events.flatMap((e) => e.graphics ?? []).length, 1);
  assert.deepEqual(fight.flush(), []);
}

// OBS: Outside vaerric 7C85Sw_r89sClSngCsxwUw 2496 and -vXSjf7SwfFTpto44Hv37A
// 2774. Inferred: one shared 5-10 roll also hits adjacent bystanders.
{
  const rolls = new Set();
  for (let seed = 1; seed <= 64; seed++) {
    const { fight, context, players: [a, b] } = room("p3", seed);
    a.position = [36, 29];
    b.position = [40, 29];
    fight.throwGreenBall(context, [37, 25], a, [a.id]);
    b.position = [37, 29];
    context.players.push(
      { ...a, id: "diagonal", position: [35, 28] },
      { ...a, id: "outside", position: [38, 29] },
      { ...a, id: "dead", alive: false },
    );
    fight.now = 8;
    fight.runTasks(context);
    const hits = fight.flush();
    assert.deepEqual(hits.map((hit) => hit.targetPlayerId), [a.id, b.id, "diagonal"]);
    for (const hit of hits) {
      assert.equal(hit.source, "Verzik Vitur's green ball");
      assert.equal(hit.attackType, "typeless");
      assert.equal(hit.baseDamage, hits[0].baseDamage);
    }
    rolls.add(hits[0].baseDamage);
  }
  assert.deepEqual(rolls, new Set([5, 6, 7, 8, 9, 10]));
}

// Inferred: losing a teammate before the first impact still causes an explosion.
// After a pass, the ball dissipates if every survivor has received it.
for (const passed of [false, true]) {
  const { fight, context, players: [a, b] } = room("p3");
  a.vitals = b.vitals = { maxHp: 99 };
  fight.throwGreenBall(context, [37, 25], a, [a.id]);
  if (passed) {
    fight.now = 8;
    fight.runTasks(context);
    assert.equal(fight.flush().length, 2);
    a.alive = false;
  } else b.alive = false;
  fight.now = passed ? 15 : 8;
  fight.runTasks(context);
  assert.deepEqual(fight.flush().map((hit) => hit.baseDamage), passed ? [] : [74]);
  assert.equal(fight.tasks.length, 0);
}

// Inferred: three tiles is outside the passing range. The opening hit still resolves at tick eight.
{
  const { fight, context, players: [a, b], events } = room("p3");
  a.position = [38, 30];
  a.vitals = { maxHp: 99 };
  b.position = [41, 30];
  fight.throwGreenBall(context, [37, 25], a, [a.id]);
  fight.now = 8;
  fight.runTasks(context);
  assert.equal(events.flatMap((e) => e.projectiles ?? []).length, 1);
  assert.deepEqual(events.flatMap((e) => e.graphics ?? []), [fight.onActor(1600, a)]); // OBS: explosion only
  assert.deepEqual(fight.flush().map((hit) => hit.baseDamage), [74]); // WIKI: 75% of 99
}

// OBS: Outside vaerric -vXSjf7SwfFTpto44Hv37A 2725. This seed draws both eastern pools.
{
  const { fight, context, boss } = room("p3", 60490);
  fight.yellows(boss, context);
  assert.deepEqual(fight.pools, [[42, 32], [43, 33]]);
}

// OBS: Outside vaerric Wn6fybKKdTByz_shIQruCg 2213, inside her footprint.
// This seed selects west for the first owner and east for the second.
{
  const { fight, context, boss, players: [a, b], npcs } = room("p3", 633);
  fight.arenaSet = true;
  fight.refreshArena();
  boss.position = [26, 23];
  a.position = [32, 22];
  b.position = [37, 27];
  fight.enrage(boss, context);
  const positions = new Map([...fight.tornadoes].map(([id, state]) => [state.playerId, npcs.get(id).position]));
  assert.deepEqual(positions.get(a.id), [28, 29]);
  assert.ok(positions.get(b.id)[0] > b.position[0]);
}

// Inferred: initial origins are 3–8 tiles away. A blocked side must still
// yield a legal tile. This seed draws a delayed first turn for the whole wave.
for (const [x, y] of [[18, 15], [46, 34], [32, 24]]) {
  const { fight, context, boss, players: [a, b], npcs } = room("p3");
  fight.arenaSet = true;
  fight.refreshArena();
  a.position = [x, y];
  b.position = [x === 18 ? x + 4 : x - 4, y];
  const candidates = fight.tornadoTiles(context.players, a.position, 3, 8);
  assert.ok(!candidates.some(([u, v]) => u === b.position[0] && v === b.position[1]));
  fight.enrage(boss, context);
  assert.equal(fight.tornadoes.size, 2);
  for (const [id, state] of fight.tornadoes) {
    const tornado = npcs.get(id);
    const [u, v] = tornado.position;
    const owner = fight.player(state.playerId, context);
    const distance = Math.max(Math.abs(u - owner.position[0]), Math.abs(v - owner.position[1]));
    assert.ok(distance >= 3 && distance <= 8);
    assert.ok(isArenaTileWalkable(u, v));
    assert.equal(state.firstMoveAt, fight.now + 1);
    assert.deepEqual(fight.moveNpc(tornado, context), []);
    fight.now++;
    assert.equal(fight.moveNpc(tornado, context).length, 1);
    fight.now--;
  }
}

// OBS: an attack due as she enrages goes ahead. Otherwise her next is 5 ticks on, also after her pools' blast and
// once her webs are thrown; while her pools charge or she throws her webs, the special keeps its time.
for (const [special, nextAttackAt, expected] of [
  [null, 50, 50],
  [null, 53, 55],
  [{ name: "greenBall", startedAt: 45 }, 57, 55],
  [{ name: "yellows", startedAt: 40 }, 61, 61],
  [{ name: "yellows", startedAt: 33 }, 54, 55],
  [{ name: "webs", castAt: null }, Infinity, Infinity],
  [{ name: "webs", castAt: 40, solidUntil: 71 }, 80, 80],
  [{ name: "webs", castAt: 14, solidUntil: 45 }, 54, 55],
]) {
  const { fight, context, boss } = room("p3");
  fight.now = 50;
  fight.special = special;
  fight.nextAttackAt = nextAttackAt;
  fight.enrage(boss, context);
  assert.equal(fight.nextAttackAt, expected);
}

// OBS: she leaves her tank on his 10th tick in a row out of reach, under her and at her corners included, and not
// before; the ticks she stands still for her webs are not counted.
for (const [spot, still, changes] of [[[32, 20], false, null], [[32, 19], false, 10], [[32, 24], false, 10], [[28, 20], false, 10], [[32, 19], true, null]]) {
  const { fight, context, boss, players: [a, b] } = room("p3");
  boss.position = [29, 21];
  a.position = spot;
  b.position = [36, 24];
  fight.tankId = a.id;
  if (still) fight.special = { name: "webs", castAt: null };
  let changedOn = null;
  for (let tick = 1; tick <= 12 && changedOn === null; tick++) {
    fight.now = tick;
    if (fight.chooseTank(boss, context).id === b.id) changedOn = tick;
  }
  assert.equal(changedOn, changes);
}

// Both seeds roll accurate attacks at the top of the damage range.
// OBS: no swings on the first attack, or when moving from under or out of range.
for (const [previousY, opening, swing] of [[21, false, true], [21, true, false], [20, false, false], [22, false, false]]) {
  const { fight, context, boss, players: [a, b], events } = room("p3");
  b.alive = false;
  a.position = [32, 20];
  a.kind = "player";
  a.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
  a.equipmentStats = { defenceMagic: 0, defenceRanged: 0 };
  boss.previousPosition = [29, previousY];
  boss.position = [29, 21];
  fight.lastStyle = opening ? null : "magic";
  fight.tankId = a.id;
  fight.now = fight.nextAttackAt;
  fight.turnPhase3(boss, context);
  assert.equal(events.some(e => e.animations?.some(clip => clip.clipId === "melee")), swing);
}

// OBS: 14 Normal raids, 31 swings: the hitsplats 2 ticks after the swing, on everyone beside or under her as she swings
// (68 of 68) and nobody farther off (0 of 29), wherever they go next. Many are a 0; no prayer stops the others.
{
  let zeros = 0;
  let hits = 0;
  for (const [spot, struck] of [[[33, 20], true], [[32, 24], true], [[32, 19], false]]) {
    for (let seed = 1; seed <= 100; seed++) {
      const { fight, context, boss, players, events } = room("p3", seed);
      const [a, b] = players;
      for (const player of players) {
        player.kind = "player";
        player.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
        player.equipmentStats = { defenceMagic: 0, defenceRanged: 0, defenceCrush: 300 };
      }
      a.position = [32, 20];
      b.position = spot;
      boss.previousPosition = boss.position = [29, 21];
      fight.lastStyle = "magic";
      fight.tankId = a.id;
      const swing = fight.now = fight.nextAttackAt;
      fight.turnPhase3(boss, context);
      if (!events.some((e) => e.animations?.some((clip) => clip.clipId === "melee"))) continue;
      assert.deepEqual(fight.flush(), [], "nothing on the swing's own tick");
      a.position = [20, 16];
      b.position = [44, 16];
      const melee = (tick) => fight.resolveHazards({ ...context, tick }).filter((hit) => hit.source === "Verzik Vitur's melee");
      assert.deepEqual(melee(swing + 1), []);
      const landed = melee(swing + 2);
      assert.deepEqual(landed.map((hit) => hit.targetPlayerId), struck ? [a.id, b.id] : [a.id]);
      for (const { baseDamage, attackType } of landed) {
        assert.ok(baseDamage >= 0 && baseDamage <= 63);
        assert.equal(attackType, "typeless");
        hits++;
        if (baseDamage === 0) zeros++;
      }
    }
  }
  assert.ok(hits > 100 && zeros > hits * 0.1 && zeros < hits * 0.9, `${zeros} of ${hits} hits a 0`);
}

// WIKI: 33 before enrage, 34 enraged. Inferred ranged exception from
// Outside vaerric JaO3N3mzb0D-8fwLP5zF_g 2646.
for (const [seed, style, enragedCap] of [[2086, "magic", 34], [3821, "range", 35]]) {
  for (const enraged of [false, true]) {
    const { fight, context, boss, players: [a, b] } = room("p3", seed);
    b.alive = false;
    a.kind = "player";
    a.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
    a.equipmentStats = { defenceMagic: 0, defenceRanged: 0 };
    fight.tankId = a.id;
    fight.enraged = enraged;
    fight.now = fight.nextAttackAt;
    fight.turnPhase3(boss, context);
    assert.equal(fight.lastStyle, style);
    fight.now = fight.tasks.at(-1).tick;
    fight.runTasks(context);
    assert.equal(fight.flush()[0].baseDamage, enraged ? enragedCap : 33);
    assert.equal(fight.getSnapshot().state.unprayedAutos, 1);
  }
}

// OBS: the prayer against her magic or ranged attack is judged the tick before the hitsplat: up then, it halves the
// hit whatever is up as it lands; first up on the hitsplat's own tick, it does nothing. WIKI: Perfect Verzik permits
// the correctly protected ones.
for (const [before, landing, damage, unprayed] of [[true, false, 16, 0], [false, true, 33, 1], [true, true, 16, 0]]) {
  const { fight, context, boss, players: [a, b] } = room("p3", 2086); // the seed above: magic, an accurate 33
  b.alive = false;
  a.kind = "player";
  a.stats = Object.fromEntries(["attack", "strength", "defence", "ranged", "magic"].map((key) => [key, { current: 99 }]));
  a.equipmentStats = { defenceMagic: 0, defenceRanged: 0 };
  fight.tankId = a.id;
  fight.now = fight.nextAttackAt;
  fight.turnPhase3(boss, context);
  const lands = fight.tasks.at(-1).tick;
  for (const [tick, up] of [[lands - 1, before], [lands, landing]]) {
    a.activePrayer = up ? Prayer.ProtectMagic : null;
    fight.now = tick;
    fight.runTasks(context);
  }
  const [hit] = fight.flush();
  assert.deepEqual([hit.baseDamage, hit.attackType, hit.prayerReduction], [damage, "magic", { type: "bypass" }]);
  assert.equal(fight.getSnapshot().state.unprayedAutos, unprayed);
}

// OBS: Outside frog_ntoad fqqgQsCDUqnwO-ajNgSr9A 3081-3082. Separated players
// make each volley unambiguous. Both players can be targeted, including consecutive repeats.
{
  const { fight, context, boss, players: [a, b], events } = room("p3");
  boss.position = [29, 21];
  a.position = [42, 22];
  b.position = [28, 24];
  const targets = [];
  for (let i = 0; i < 12; i++) {
    fight.throwWebs(context);
    const shots = events.at(-1).projectiles;
    assert.equal(shots.length, 3);
    const sides = new Set(shots.map((p) => p.target.position[0] > 35));
    assert.equal(sides.size, 1);
    targets.push([...sides][0]);
  }
  assert.equal(new Set(targets).size, 2);
  assert.ok(targets.some((target, i) => i > 0 && target === targets[i - 1]));
}

// The damage that fails Pop It and Perfect Verzik; a zero hitsplat is none. (Her magic and ranged attacks off the
// prayer are counted as they land: the test of their prayer, above.)
{
  const { fight } = room("p3");
  const { onPlayerDamageTaken } = fight.getEngineRules();
  onPlayerDamageTaken({ source: "Nylocas explosion", effectiveDamage: 0 });
  onPlayerDamageTaken({ source: "Verzik Vitur's magic attack", effectiveDamage: 5 });
  assert.deepEqual([fight.nylocasDamage, fight.verzikDamage], [false, false]);
  fight.unprayedAutos = 1;
  onPlayerDamageTaken({ source: "Nylocas explosion", effectiveDamage: 5 });
  assert.deepEqual([fight.nylocasDamage, fight.verzikDamage], [true, true]);
  fight.reset({ encounterSeed: 7 });
  const { unprayedAutos, nylocasDamage, verzikDamage } = fight.getSnapshot().state;
  assert.deepEqual([unprayedAutos, nylocasDamage, verzikDamage], [0, false, false]);
}

// WIKI: a poisoned weapon's hit bursts the Athanatos. The weapon is the one the hit was launched with: a thrall's
// hit (queued with the player as its source, and no weapon) does not poison it when a poisoned dagger is equipped
// before it lands, and the player's own hit from that dagger still does when it is swapped away before landing.
for (const launcher of ["thrall", "player"]) {
  const { fight } = room("p2");
  const crab = {
    id: "verzik-athanatos-1", kind: "npc", npcTypeId: 8384, alive: true, position: [30, 30], size: 3,
    vitals: { hp: 50, maxHp: 50 }, formulaStats: { levels: { defence: 1, magic: 1 }, defensive: {} },
  };
  const whip = 4151, poisonedDagger = 5698; // Abyssal whip, Dragon dagger(p++)
  const player = {
    id: "player", kind: "player", alive: true, position: [30, 26], vitals: { hp: 99, maxHp: 99 },
    equipment: { weapon: launcher === "thrall" ? whip : poisonedDagger }, attackTarget: crab.id,
  };
  const world = { tick: 10, actors: new Map([[player.id, player], [crab.id, crab]]), pendingHits: [], nextHitSequence: 0, getNpc: (id) => (id === crab.id ? crab : undefined) };
  fight.athanatos = { id: crab.id, nextHealAt: Infinity };
  fight.context = { world, tickEvents: { emit() {} } };
  const combat = new CombatSystem();
  if (launcher === "thrall") {
    player.thrall = { id: "ghost", spellName: "Resurrect Greater Ghost", position: [30, 28], nextAttackTick: 10, expiresTick: 100 };
    runThrallTurn(player, { world, tick: 10, random: () => 0.5, combatSystem: combat, tickEvents: { emit() {} } });
  } else {
    combat.queuePendingHit(world, {
      sourceId: player.id, targetId: crab.id, style: "melee", attackKind: "melee_stab", launchTick: 10, impactTick: 11,
      rolledDamage: 2, accuracySucceeded: true, weaponId: poisonedDagger,
    }, { source: player, target: crab });
  }
  assert.equal(world.pendingHits.length, 1, launcher);
  player.equipment.weapon = launcher === "thrall" ? poisonedDagger : whip; // swapped before the hit lands
  world.tick = world.pendingHits[0].impactTick;
  const landed = [];
  combat.resolvePendingHits(world, {
    events: { setCurrentTick() {}, emit: (event) => event.type === "hit_applied" && landed.push(event.damage) },
    playerDamageOnNpc: (damage, { attacker, target, attack }) => fight.playerHit(damage, attacker, target, attack),
  }, "npc");
  assert.equal(fight.athanatos.poisoned === true, launcher === "player", launcher);
  assert.deepEqual(landed, launcher === "thrall" ? [2] : [0], launcher);
}
