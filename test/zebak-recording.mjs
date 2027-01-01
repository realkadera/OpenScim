// Zebak's fight written as the Outside plugin records one (Encounter Recorder's format 6), for test-zebak-takeover.mjs.
// The simulator plays the fight, uninterrupted, and each tick is written down as the plugin would have, so that a run
// taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { mapSquare } from "../client/toa/zebak/rules.js";

const plane = 1;
const world = ([x, y]) => ({ x: Math.floor(x) + mapSquare.x * 64, y: Math.floor(y) + mapSquare.y * 64, p: plane });
const visualsOf = (engine) => engine.getLastTickEvents().filter(({ projectiles, animations }) => projectiles || animations);
const pots = [2176, 2177, 2178, 2179], hands = 377, roar = 9628, spat = 9624;
const startedBefore = 6; // his first spit is 10 ticks after the challenge starts, and the simulator's on its 4th

/**
 * How the fight goes, for the fight and for the runs that take it over alike: Zebak's hitpoints are the plan's on every
 * tick (`hitpoints(tick)`, of a hundred), the player goes round its stops, pushes the first jug on each of `pushes`, and
 * he dies on `death`. The draws of chance of a tick go through `drawn(tick, draw)`, in their order. `from` is the run's
 * tick 0 in the fight's ticks. Returns the function that plays the fight's tick `t`.
 */
export function follow(engine, plan, drawn, from = 0) {
  const { encounter } = engine;
  const { phases, random } = encounter;
  let now = from;
  encounter.random = phases.random = () => drawn(now, random);
  const boss = () => engine.worldState.getNpc("zebak");
  const processPostTick = encounter.processPostTick.bind(encounter);
  encounter.processPostTick = (context) => {
    const { maxHp } = boss().vitals;
    if (boss().alive) boss().vitals = { maxHp, hp: Math.ceil(plan.hitpoints(context.tick + from) / 100 * maxHp) };
    return processPostTick(context);
  };
  return (t) => {
    now = t;
    const [jug] = phases.of("jug");
    if (plan.pushes.includes(t) && jug) {
      Object.assign(jug, { step: [1, 0], remaining: 6 });
      jug.actor.npcTypeId = 11736;
      jug.actor.combat.animations.walk = 6;
    }
    if (t === plan.death) engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), boss(), 5000, "ranged", t - from, {}));
    engine.advanceTick([...plan.stops[Math.floor(t / 9) % plan.stops.length]]);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  const { encounter } = engine;
  const { phases } = encounter;
  const boss = engine.worldState.getNpc("zebak");
  const due = (ticks) => [...ticks].map((tick) => tick + from).join();
  return {
    me: engine.player().position.join(),
    boss: boss?.alive ? `${boss.npcTypeId} ${boss.vitals.hp}/${boss.vitals.maxHp} attacks ${encounter.attackTick + from}` : "gone",
    special: phases.active && `${phases.active.kind} ${phases.active.start + from} ${phases.active.direction} ${phases.active.secondRoar}`,
    due: `clouds ${due(encounter.pendingBloodClouds)} barrages ${due(encounter.pendingBarrages)}`,
    acid: [...phases.acid.keys()].sort().join(" "),
    npcs: [...phases.actors.values()].filter(({ actor }) => actor.alive).map(({ kind, actor }) => `${kind} ${actor.npcTypeId} ${actor.position} ${actor.vitals.hp}`).sort().join("; "),
    water: phases.water && `${phases.water.direction} ${phases.water.entered + from}`,
    launches: visualsOf(engine).flatMap(({ animations = [] }) => animations).filter(({ actorId }) => actorId === "zebak").map(({ clipId }) => clipId).sort().join(),
    // (When poison next hurts is the player's own clock, which a recording does not show.)
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === engine.currentTick && hit.source !== "Poison").map(({ source }) => source ?? "Zebak").sort().join(),
  };
}

/** The fight as `engine` plays it by `plan`: { text, states: a stateOf per tick, draws: a tick's draws in their order }. The recording begins `landed` ticks before it. */
export function writeZebakFight(engine, plan, { lastTick, landed }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Tombs of Amascut", area: "Tombs of Amascut", revision: 243, recorder: "outside" }];
  const later = [];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]]) line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [6570, 1], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  const { encounter } = engine;
  const { settings, phases } = encounter;
  line(0, "var", { varp: 1, varbit: 14380, value: settings.raid });
  line(0, "var", { varp: 1, varbit: 14376, value: settings.path });
  const draws = {};
  const play = follow(engine, plan, (tick, draw) => {
    const drawn = draw();
    (draws[tick] ??= []).push(drawn);
    return drawn;
  });
  const boss = engine.worldState.getNpc("zebak");
  const me = { k: "me" };
  const him = () => ({ k: "npc", i: 700, id: boss.npcTypeId });
  const others = new Map(); // by actor: { who, position }
  const tickLine = (t) => line(t, "tick", {
    me: { who: me, ...world(engine.player().position), tile: world(engine.player().position), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
    ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
    npcs: [{ who: him(), at: boss.position }, ...[...others.values()].map(({ who, position }) => ({ who, at: position }))].map(({ who, at }) => ({ who, ...world(at), tile: world(at), o: 0, a: -1 })),
    players: [],
  });
  line(0, "npc_spawn", { who: him(), ...world(boss.position), tile: world(boss.position), o: 0, a: -1 });
  for (let t = 0; t < landed; t++) {
    if (t === landed - startedBefore) line(t, "chat", { type: "GAMEMESSAGE", text: "Challenge started: Zebak." });
    tickLine(t);
  }
  const states = [stateOf(engine)];
  let shownHp = null, pools = new Map(), form = boss.npcTypeId, isDead = false;
  for (let now = 0; now <= lastTick; now++) {
    const t = landed + now;
    if (now > 0) {
      play(now);
      states.push(stateOf(engine));
    }
    for (const each of later.filter((each) => each.t === t)) line(t, each.e, each.fields);
    const events = now > 0 ? engine.getLastTickEvents() : [];
    for (const { animations = [], projectiles = [], graphics = [], greatRoarStart, throwDelayCycles } of visualsOf(engine).filter(() => now > 0)) {
      if (greatRoarStart) line(t, "anim", { who: him(), a: roar, o: 0 });
      for (const { spotAnimId, sourcePosition, target, startDelayCycles, endDelayCycles, startHeight, endHeight } of projectiles) {
        // What he throws for a special is sent the tick after it starts, or the next.
        const isThrow = throwDelayCycles !== undefined;
        const sent = isThrow ? t + 1 + throwDelayCycles / 30 : t;
        const fields = { id: spotAnimId, start: world(sourcePosition), target: world(target.position), startCycle: t * 30 + startDelayCycles, endCycle: t * 30 + endDelayCycles, startHeight, endHeight };
        if (isThrow) later.push({ t: sent, e: "proj", fields });
        else line(t, "proj", fields);
        if (pots.includes(spotAnimId)) line(t, "anim", { who: him(), a: spat, o: 0 });
      }
      if (throwDelayCycles !== undefined && animations.length) later.push({ t: t + 1, e: "anim", fields: { who: him(), a: spat, o: 0 } });
      for (const { spotAnimId, target } of graphics) if (target.kind === "tile" && spotAnimId === hands) line(t, "gfx", { id: spotAnimId, start: t * 30, ...world(target.position) });
    }
    for (const { actor } of phases.actors.values()) {
      const known = others.get(actor.id);
      const position = [...actor.position];
      if (!known) {
        const who = { k: "npc", i: 800 + actor.id.split("-").at(-1) * 1, id: actor.npcTypeId };
        others.set(actor.id, { who, position });
        line(t, "npc_spawn", { who, ...world(position), tile: world(position), o: 0, a: -1 });
      } else {
        if (known.who.id !== actor.npcTypeId) line(t, "npc_changed", { who: { ...known.who, id: actor.npcTypeId } });
        others.set(actor.id, { who: { ...known.who, id: actor.npcTypeId }, position });
      }
    }
    for (const { type, targetId, amount, hitsplatType } of events) {
      const other = others.get(targetId);
      if (type !== "hitsplat_spawned" || !other) continue;
      line(t, "hit", { who: other.who, type: hitsplatType === "heal" ? 6 : 16, amount });
      if (phases.actors.get(targetId)?.kind === "broken-jug") line(t, "death", { who: other.who });
    }
    for (const [id, { who, position }] of others) {
      if (phases.actors.has(id)) continue;
      others.delete(id);
      line(t, "npc_gone", { who, ...world(position) });
    }
    const shown = new Map(phases.acid);
    for (const [id, { position }] of pools) if (!shown.has(id)) line(t, "obj_gone", { id: 45570, ...world(position), kind: "ground" });
    for (const [id, { position }] of shown) if (!pools.has(id)) line(t, "obj", { id: 45570, ...world(position), kind: "ground" });
    pools = shown;
    if (boss.npcTypeId !== form) line(t, "npc_changed", { who: him() });
    form = boss.npcTypeId;
    if (`${boss.vitals.hp}` !== shownHp) {
      shownHp = `${boss.vitals.hp}`;
      line(t, "var", { varp: 1682, varbit: 6099, value: boss.vitals.hp });
      line(t, "var", { varp: 1682, varbit: 6100, value: boss.vitals.maxHp });
    }
    for (const hit of engine.damageHistory) if (hit.tick === now && now > 0 && hit.targetId === "player") line(t, "hit", { who: me, type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
    if (!boss.alive && !isDead) line(t, "death", { who: him() });
    isDead = !boss.alive;
    if (isDead && !engine.worldState.getNpc("zebak")) break;
    tickLine(t);
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, draws };
}
