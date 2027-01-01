// Vorkath's combat achievements (client/encounters/vorkath/combatAchievements.js): her own judges, on her
// scripted fights (tools/determinism/scenarios/vorkath.mjs) and on made-up ticks.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment(); // its module hooks resolve the client's web-root imports
const { createCombatAchievementsTracker, getCombatAchievements } = await import("../client/combatAchievements/tracker.js");
const { createCombatAchievementsStore } = await import("../client/combatAchievements/store.js");
const { newRun } = await import("../client/combatAchievements/runs.js");
const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
};

// Runs a scenario with a tracker reading each tick; its last run, and the tasks it completed and failed.
async function trackScenario(script, storage = memoryStorage()) {
  const store = createCombatAchievementsStore(storage);
  const completed = [];
  const failed = [];
  const aids = [];
  const tracker = createCombatAchievementsTracker({
    store,
    onComplete: (kind, tasks) => completed.push(...tasks.map((task) => task.id)),
    onFail: (kind, failures, tick) => failed.push(...failures.map(({ task, reason, repeat }) => [task.id, tick, reason, repeat])),
    onAssisted: (reasons, tick) => aids.push([reasons, tick]),
  });
  await runScenario(script, {
    onTick(tick, engine) {
      tracker.observe(engine, engine.getLastTickEvents());
    },
  });
  return { run: tracker.currentRun(), store, completed, failed, aids };
}

{
  // Vorkath's own judges, on her scripted fights (tools/determinism/scenarios/vorkath.mjs).
  const { scenarios: vorkath } = await import("../tools/determinism/scenarios/vorkath.mjs");
  const { attack } = await import("../tools/determinism/scenarios/common.mjs");
  const fight = (name) => vorkath.find((s) => s.name === "vorkath/" + name);
  const { tasks } = getCombatAchievements("vorkath");
  assert.ok(tasks.every((task) => task.tracked), "all eleven judged");

  // The crossbow kill: Crumble Undead on each spawn, the acid walked without attacking, Protect from Missiles on
  // (its drain takes prayer points).
  const kill = await trackScenario(fight("crossbow-kill"));
  const reasons = Object.fromEntries(kill.failed.map(([id, , reason]) => [id, reason]));
  assert.equal(kill.run.ended, "kill");
  assert.equal(reasons.stick_em_with_the_pointy_end, "You attacked with a weapon other than a melee one.");
  assert.equal(reasons.the_fremennik_way, "You attacked with something other than your fists.");
  assert.equal(reasons.faithless_encounter, undefined, "Infinite Prayer keeps the points Protect from Missiles drains");
  const drained = await trackScenario({ ...fight("crossbow-kill"), name: "vorkath/crossbow-kill-drained", mechanics: { ...fight("crossbow-kill").mechanics, infinitePrayer: false } });
  assert.equal(Object.fromEntries(drained.failed.map(([id, , reason]) => [id, reason])).faithless_encounter, "You lost prayer points.");
  assert.equal(kill.run.facts.zombieDestroyed, undefined, "Crumble Undead: not Zombie Destroyer");
  assert.equal(kill.run.facts.walked, undefined, "no attack in the acid: not The Walk");
  assert.ok(kill.run.attacks > 0 && kill.run.spells.has("Crumble Undead"));

  // A real spawn killed by the player's hits: the crossbow kill's script with a Toxic blowpipe in hand and its cast
  // at a spawn made an attack on it. The third spawn takes 21 and 17, its 38 hitpoints, and the 17 lands on the tick
  // the snapshot has it gone already (encounter.js, onNpcDefeated): Zombie Destroyer.
  const crossbowKill = fight("crossbow-kill");
  const spawnHits = [];
  const destroyed = await trackScenario({
    ...crossbowKill,
    name: "vorkath/spawns-shot",
    ticks: 420,
    equipment: { ...crossbowKill.equipment, weapon: 12926, shield: undefined },
    supplies: { ...crossbowKill.supplies, equippedAmmo: undefined },
    script(tick, api) {
      const shooting = Object.create(api);
      shooting.act = (action) => api.act(action.type === "manualCast" && action.targetId === "vorkath-spawn" ? { type: "attackTarget", targetId: action.targetId } : action);
      const gone = !api.engine.getEncounterSnapshot().state.spawnAlive;
      for (const event of api.engine.getLastTickEvents()) if (event.type === "hit_applied" && event.targetId === "vorkath-spawn") spawnHits.push({ damage: event.damage, gone });
      return crossbowKill.script(tick, shooting);
    },
  });
  assert.ok(!destroyed.run.spells.has("Crumble Undead"), "the spawns were shot");
  assert.ok(spawnHits.some((hit) => hit.gone && hit.damage > 0), "a hit landed on a spawn the snapshot had gone: " + JSON.stringify(spawnHits));
  assert.equal(destroyed.run.facts.zombieDestroyed, true, JSON.stringify(spawnHits));
  assert.equal(tasks.find((task) => task.name === "Zombie Destroyer").check(destroyed.run), true);

  // The spawn left to explode: Dodging the Dragon fails, whatever the explosion dealt.
  const exploded = await trackScenario(fight("spawn-explodes"));
  assert.ok(exploded.failed.some(([id, , reason]) => id === "dodging_the_dragon" && reason === "You were hit by a special attack."));

  // The spawn and the acid, tick by tick (a crossbow lands one or two hits on a spawn before it explodes, so these
  // are made-up ticks): what Vorkath's judges keep of them.
  const { vorkathCombatAchievements } = await import("../client/encounters/vorkath/combatAchievements.js");
  const play = (ticks) => {
    const run = newRun("vorkath", 0);
    for (const [state, events = [], hits = {}] of ticks) {
      for (const [source, count] of Object.entries(hits)) run.hits[source] = { count, damage: 0 };
      vorkathCombatAchievements.observe(state, run.facts, { events, run });
    }
    return run.facts;
  };
  const hit = (damage) => ({ type: "hit_applied", targetId: "vorkath-spawn", damage });
  const cast = (spellId) => ({ type: "attack_started", sourceId: "player", targetId: "vorkath-spawn", spellId });
  const spawn = { spawnAlive: true };
  // 38 dealt by hits: destroyed; with Crumble Undead cast at it: not; 37: not.
  assert.equal(play([[spawn, [hit(20)]], [spawn, [hit(18)]], [{}]]).zombieDestroyed, true);
  assert.equal(play([[spawn, [cast("Crumble Undead")]], [spawn, [hit(38)]], [{}]]).zombieDestroyed, undefined);
  assert.equal(play([[spawn, [hit(37)]], [{}]]).zombieDestroyed, undefined);
  // The killing hit on the tick the snapshot has the spawn gone already, as in a real fight; and a spawn killed on
  // the tick it rose.
  assert.equal(play([[spawn, [hit(20)]], [{}, [hit(18)]]]).zombieDestroyed, true);
  assert.equal(play([[spawn, [cast("Crumble Undead")]], [{}, [hit(38)]]]).zombieDestroyed, undefined);
  assert.equal(play([[{}, [hit(38)]]]).zombieDestroyed, true);
  assert.equal(play([[spawn, [hit(20)]], [{}, [hit(17)]], [spawn, [hit(1)]], [{}]]).zombieDestroyed, undefined, "two spawns' hits are not one's");
  // The two weapon tasks. Fists are melee: a kill with them is both (WIKI: each can be completed along with the other).
  // Crumble Undead at the spawn fails neither with nothing in hand, and not the melee task with the melee weapon in
  // hand; with a staff in hand it fails both, and so does a spell at her.
  const judge = (name, events, ring) => {
    const run = newRun("vorkath", 0);
    vorkathCombatAchievements.observe({}, run.facts, { events, run, engine: { player: () => ({ equipment: { ring } }) } });
    const { check, failed } = vorkathCombatAchievements.judges[name];
    return [check(run), failed(run) || undefined];
  };
  const pointy = "Stick 'em With the Pointy End";
  const fremennik = "The Fremennik Way";
  const on = (targetId, rest) => ({ type: "attack_started", sourceId: "player", targetId, ...rest });
  const punch = on("vorkath", { style: "melee" });
  const lance = on("vorkath", { style: "melee", weaponId: 22978 });
  const crumble = (weaponId) => on("vorkath-spawn", { style: "magic", spellId: "Crumble Undead", weaponId });
  assert.deepEqual(judge(pointy, [punch]), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch]), [true, undefined]);
  assert.deepEqual(judge(pointy, [punch, crumble()]), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch, crumble()]), [true, undefined]);
  assert.deepEqual(judge(pointy, [lance, crumble(22978)]), [true, undefined]);
  assert.deepEqual(judge(fremennik, [lance]), [false, "You attacked with something other than your fists."]);
  assert.deepEqual(judge(pointy, [lance, crumble(4170)])[0], false, "a slayer's staff in hand at the cast");
  assert.deepEqual(judge(fremennik, [punch, crumble(4170)]), [false, "You attacked with something other than your fists."]);
  assert.deepEqual(judge(pointy, [lance, on("vorkath", { style: "magic", spellId: "Crumble Undead", weaponId: 22978 })]), [false, "You attacked with a weapon other than a melee one."]);
  assert.deepEqual(judge(fremennik, [punch, on("vorkath", { style: "magic", spellId: "Fire Surge" })]), [false, "You attacked with something other than your fists."]);
  assert.deepEqual(judge(pointy, [lance, on("vorkath-spawn", { style: "range", weaponId: 12926 })]), [false, "You attacked with a weapon other than a melee one."]);
  assert.deepEqual(judge(pointy, [crumble()]), [false, undefined], "no attack of a melee weapon");
  // A ring's recoil fails the fists task (WIKI), not the melee one: a hit that damages the player with a ring of
  // recoil or a charged ring of suffering on; not an uncharged one, nor a hit of no damage.
  const hurt = (damage) => ({ type: "hit_applied", targetId: "player", damage });
  assert.deepEqual(judge(fremennik, [punch, hurt(10)], 2550), [false, "Your ring recoiled."]);
  assert.deepEqual(judge(fremennik, [punch, hurt(10)], 20655), [false, "Your ring recoiled."]);
  assert.deepEqual(judge(fremennik, [punch, hurt(10)], 19550), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch, hurt(0)], 2550), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch, hurt(10)]), [true, undefined]);
  assert.deepEqual(judge(pointy, [punch, hurt(10)], 2550), [true, undefined]);
  // A pulse of venom or poison with the ring on is no hit of anyone's: it does not fail the task, a hit on the same
  // tick still does.
  const splat = (hitsplatType, amount = 6) => ({ type: "hitsplat_spawned", targetId: "player", amount, hitsplatType });
  assert.deepEqual(judge(fremennik, [punch, hurt(6), splat("venom")], 2550), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch, hurt(6), splat("poison")], 20655), [true, undefined]);
  assert.deepEqual(judge(fremennik, [punch, hurt(6), splat("damage")], 2550), [false, "Your ring recoiled."]);
  assert.deepEqual(judge(fremennik, [punch, hurt(6), splat("venom"), hurt(10), splat("damage", 10)], 2550), [false, "Your ring recoiled."]);
  // And in a real fight, through the tracker: the crossbow kill with a ring of recoil on.
  const ringed = await trackScenario({ ...crossbowKill, name: "vorkath/recoil-ring", ticks: 120, equipment: { ...crossbowKill.equipment, ring: 2550 } });
  assert.equal(ringed.run.facts.recoiled, true);
  assert.equal(kill.run.facts.recoiled, undefined);
  // The engine's own pulse: venom on a player with the ring on and nothing attacking him is the hit, then its hitsplat.
  const pulses = [];
  await runScenario({ ...crossbowKill, name: "vorkath/venom-pulse", ticks: 4 }, {
    onTick(tick, engine) {
      if (tick === 1) engine.player().poisonState = { ...engine.player().poisonState, poisonVarp: 1_000_000, poisonTickCounter: 1 };
      const events = engine.getLastTickEvents();
      const at = events.findIndex((event) => event.type === "hitsplat_spawned" && event.hitsplatType === "venom");
      if (at >= 0) pulses.push(events.slice(at - 1, at + 1));
    },
  });
  assert.equal(pulses.length, 1, "the venom pulsed once");
  assert.equal(pulses[0][0].type, "hit_applied");
  assert.ok(pulses[0][0].targetId === "player" && pulses[0][0].damage > 0);
  assert.deepEqual(judge(fremennik, [punch, ...pulses[0]], 2550), [true, undefined]);
  // The Walk: 12 attacks on her in one acid special, none hit by it; one hit, or 11 attacks, does not.
  const swing = { type: "attack_started", sourceId: "player", targetId: "vorkath" };
  const acid = { phase: "acid" };
  const walk = (attacks, hits) => play([...Array.from({ length: attacks }, (_, n) => [acid, [swing], n === 5 ? hits : {}]), [{ phase: "active" }]]).walked;
  assert.equal(walk(12, {}), true);
  assert.equal(walk(12, { "Rapid fire": 1 }), undefined);
  assert.equal(walk(11, {}), undefined);

  // Dodging the Dragon: kills in a row without a special's hit, counted by the tracker; a hit starts it again.
  const fakeFight = (specialHit) => {
    let tick = 0;
    const history = [];
    return {
      getEncounterKind: () => "vorkath",
      getState: () => ({ currentTick: tick }),
      player: () => ({ alive: true, equipment: {}, vitals: { hp: 99 } }),
      getEncounterOutcome: () => ({ phase: tick >= 3 ? "victory" : "active" }),
      getEncounterSnapshot: () => ({ state: {} }),
      get damageHistory() {
        return history;
      },
      step() {
        tick++;
        if (specialHit && tick === 2) history.push({ targetId: "player", source: "Zombified spawn", effectiveDamage: 0 });
      },
    };
  };
  const store = createCombatAchievementsStore(memoryStorage());
  const tracker = createCombatAchievementsTracker({ store });
  const fightOnce = (specialHit) => {
    const engine = fakeFight(specialHit);
    for (let n = 0; n < 4; n++) {
      engine.step();
      tracker.observe(engine, []);
    }
  };
  fightOnce(false);
  fightOnce(false);
  assert.equal(tracker.taskStreaks().dodging_the_dragon, 2);
  fightOnce(true);
  assert.equal(tracker.taskStreaks().dodging_the_dragon, 0);
  for (let n = 0; n < 5; n++) fightOnce(false);
  assert.ok(store.completedKeys().has("vorkath:dodging_the_dragon"), "five in a row");
}

{
  // Dodging the Dragon's streak (5 in a row, no special hit on the player) on a fake engine: a kill with an aid breaks
  // it, and so does a fight restarted part-way, as a death does, so a fight going badly cannot be restarted to keep it.
  let now = { tick: 1, phase: "active" };
  const engine = {
    getEncounterKind: () => "vorkath",
    getState: () => ({ currentTick: now.tick }),
    mechanicsConfig: {},
    damageHistory: [],
    player: () => ({ alive: true, equipment: { weapon: 4718 }, vitals: { hp: 10 } }),
    getEncounterSnapshot: () => ({ state: {} }),
    getEncounterOutcome: () => ({ phase: now.phase }),
    executeEncounterCommand: () => true,
  };
  const tracker = createCombatAchievementsTracker({ store: createCombatAchievementsStore(memoryStorage()) });
  const at = (tick, phase) => {
    now = { tick, phase };
    tracker.observe(engine, []);
  };
  const kill = () => (at(1, "active"), at(2, "resolving"));
  const dodging = () => tracker.taskStreaks().dodging_the_dragon ?? 0;
  kill();
  kill();
  assert.equal(dodging(), 2);
  at(1, "active");
  engine.executeEncounterCommand("anything");
  at(2, "resolving");
  assert.equal(dodging(), 0, "an aided kill");
  kill();
  kill();
  assert.equal(dodging(), 2);
  at(1, "active");
  at(1, "active");
  assert.equal(dodging(), 0, "restarted part-way");
  at(2, "resolving");
  kill();
  assert.equal(dodging(), 2, "the next fight after a kill keeps it");
}

console.log("vorkath combat achievements ok");
