// General Graardor's fight written as the Outside plugin records one (Encounter Recorder's format 6), for
// test-general-graardor-takeover.mjs. The simulator plays the fight, uninterrupted, and each tick is written down as the
// plugin would have, so that a run taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { generalGraardorMapSquare as mapSquare, graardorActorId, graardorTakeoverRules as rules } from "../client/encounters/general-graardor/encounter.js";

const world = ([x, y]) => ({ x: x + mapSquare.x * 64, y: y + mapSquare.y * 64, p: 2 });
const visualsOf = (engine) => engine.getLastTickEvents().filter(({ type }) => type === "inferno_visual");
const sequences = { [graardorActorId]: { melee: 7018, ranged: 7021 }, sergeant_strongstack: { attack: 6154 } };

/**
 * How the fight goes, for the fight and for the runs that take it over alike: the player goes round `stops`, hits on
 * `hits` ([[tick, actor id, amount]]) and freezes him on `freezes`. The draws of chance of a tick go through `drawn(tick,
 * draw)`, in their order. `from` is the run's tick 0 in the fight's ticks. Returns the function that plays the fight's
 * tick `t`.
 */
export function follow(engine, plan, drawn, from = 0) {
  const { encounter } = engine;
  const { random } = encounter;
  let now = from;
  encounter.random = () => drawn(now, random);
  const processPostTick = encounter.processPostTick.bind(encounter);
  encounter.processPostTick = (context) => {
    const t = context.tick + from;
    for (const [tick, id, amount] of plan.hits) {
      if (tick !== t) continue;
      const target = engine.worldState.getNpc(id);
      engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), target, amount, "ranged", context.tick, {}));
      if (id === graardorActorId) {
        // What the engine does as a hit of the player's lands on him (npcRetaliation.js).
        const { combat } = target;
        if (combat.lastAttackTick === null && combat.retaliation.lastIncomingAttackTick === null) combat.nextActionTick = Math.max(combat.nextActionTick, context.tick + 3);
        combat.retaliation.lastIncomingAttackTick = context.tick;
      }
    }
    if (plan.freezes.includes(t)) engine.worldState.getNpc(graardorActorId).debuffs = { boundFromTick: context.tick + 1, boundUntilTick: context.tick + 33 };
    return processPostTick(context);
  };
  return (t) => {
    now = t;
    engine.advanceTick([...plan.stops[Math.floor(t / 14) % plan.stops.length]]);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  return {
    me: engine.player().position.join(),
    npcs: engine.worldState.getNpcs().filter((npc) => npc.alive).map(({ id, position, vitals, combat, debuffs }) => {
      const held = debuffs?.boundUntilTick + from > engine.currentTick + from ? `held to ${debuffs.boundUntilTick + from}` : "free";
      return `${id} at ${position} ${vitals.hp} attacks ${Math.max(combat.nextActionTick, engine.currentTick + 1) + from} ${held}`;
    }),
    // Where one steps out to from under the player, the engine draws.
    stepsOut: engine.worldState.getNpcs().some((npc) => npc.combat.startedTurnOverlappingTarget === true),
    outcome: engine.encounter.getOutcome().phase,
    clips: visualsOf(engine).flatMap(({ animations }) => animations).map(({ actorId, clipId }) => `${actorId} ${clipId}`).sort(),
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === engine.currentTick).map(({ effectiveDamage }) => effectiveDamage).sort(),
  };
}

/** The fight as `engine` plays it by `plan`: { text, states: a stateOf per tick, draws: a tick's draws in their order }. He comes on `landed`. */
export function writeGraardorFight(engine, plan, { lastTick, landed }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "General Graardor", area: "General Graardor", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]]) line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [6570, 1], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  const draws = {};
  const play = follow(engine, plan, (tick, draw) => {
    const drawn = draw();
    (draws[tick] ??= []).push(drawn);
    return drawn;
  });
  const me = { k: "me" };
  const whos = new Map();
  const whoOf = (npc) => whos.get(npc.id) ?? whos.set(npc.id, { k: "npc", i: 700 + whos.size, id: npc.npcTypeId }).get(npc.id);
  const barOf = ({ hp, maxHp }) => (hp <= 0 ? 0 : 1 + Math.floor((29 * hp) / maxHp));
  const tickLine = (t, npcs) => line(t, "tick", {
    me: { who: me, ...world(engine.player().position), tile: world(engine.player().position), o: 0, a: -1, hpNow: 99, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
    ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
    npcs: npcs.map((npc) => ({ who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1, int: me, ...(npc.vitals.hp < npc.vitals.maxHp ? { hp: [barOf(npc.vitals), 30] } : {}) })),
    players: [],
  });
  for (let t = 0; t < landed; t++) tickLine(t, []);
  const states = [stateOf(engine)];
  const known = new Map(), dead = new Set();
  for (let now = 0; now <= lastTick; now++) {
    const t = landed + now;
    if (now > 0) {
      play(now);
      states.push(stateOf(engine));
    }
    const npcs = engine.worldState.getNpcs();
    for (const npc of npcs) if (!known.has(npc.id)) line(t, "npc_spawn", { who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1, init: false });
    for (const [id, position] of known) if (!npcs.some((npc) => npc.id === id)) line(t, "npc_gone", { who: whos.get(id), dead: true, ...world(position) });
    known.clear();
    for (const npc of npcs) known.set(npc.id, npc.position);
    for (const { animations, projectiles } of now > 0 ? visualsOf(engine) : []) {
      for (const { actorId, clipId } of animations) if (sequences[actorId]?.[clipId]) line(t, "anim", { who: whos.get(actorId), a: sequences[actorId][clipId], o: 0 });
      for (const { spotAnimId, endDelayCycles } of projectiles) line(t, "proj", { id: spotAnimId, to: me, startCycle: t * 30, endCycle: t * 30 + endDelayCycles });
    }
    if (plan.freezes.includes(now)) line(t, "spot", { who: whos.get(graardorActorId), spot: [{ id: rules.freezeSpot, start: t * 30, h: 0, f: 0 }] });
    for (const npc of npcs) {
      if (npc.alive || dead.has(npc.id)) continue;
      dead.add(npc.id);
      line(t, "death", { who: whos.get(npc.id) });
    }
    for (const hit of now > 0 ? engine.damageHistory.filter((each) => each.tick === now) : []) {
      if (hit.targetId === "player") line(t, "hit", { who: me, type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
      else if (whos.has(hit.targetId)) line(t, "hit", { who: whos.get(hit.targetId), type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage, mine: true });
    }
    tickLine(t, npcs);
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, draws };
}
