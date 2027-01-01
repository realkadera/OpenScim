// TzTok-Jad's wave written as the Outside plugin records one (Encounter Recorder's format 6), for
// test-fight-caves-jad-takeover.mjs. The simulator plays the fight, uninterrupted, and each tick is written down as the
// plugin would have, so that a run taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { mapSquare, seqIds, spotAnims } from "../client/encounters/fight-caves-jad/ids.js";
import { jadActorId } from "../client/encounters/fight-caves-jad/encounter.js";

const world = ([x, y]) => ({ x: x + mapSquare.x * 64, y: y + mapSquare.y * 64, p: 0 });
const visualsOf = (engine) => engine.getLastTickEvents().filter(({ type }) => type === "inferno_visual");
const sequences = {
  [jadActorId]: { magic: seqIds.jadMagic, range: seqIds.jadRange, melee: seqIds.jadMelee, defend: seqIds.jadDefend },
  healer: { heal: seqIds.healerHeal, attack: seqIds.healerAttack, defend: seqIds.healerDefend },
};
const prayerNames = { ProtectMagic: "PROTECT_FROM_MAGIC", ProtectRange: "PROTECT_FROM_MISSILES" };
const healerOf = (engine, area) => engine.worldState.getNpcs().find((npc) => npc.id === `yt-hurkot-1-${area}`);

/**
 * How the fight goes, for the fight and for the runs that take it over alike: the player goes round `stops`, a protection
 * prayer up by turns of `prayFor` ticks, and hits on `hits`: [[tick, "jad" or a healer's area, amount]]. The draws of
 * chance of a tick go through `drawn(tick, draw)`, in their order. `from` is the run's tick 0 in the fight's ticks.
 * Returns the function that plays the fight's tick `t`.
 */
export function follow(engine, plan, drawn, from = 0) {
  const { encounter } = engine;
  const { random } = encounter;
  let now = from;
  encounter.random = () => drawn(now, random);
  // Where his healers come is drawn from the engine's own generator.
  const spawnHealers = encounter.spawnHealers.bind(encounter);
  encounter.spawnHealers = (jad, context) => spawnHealers(jad, { ...context, random: () => drawn(now, context.random) });
  const processPostTick = encounter.processPostTick.bind(encounter);
  encounter.processPostTick = (context) => {
    for (const [tick, who, amount] of plan.hits) {
      if (tick !== context.tick + from) continue;
      const target = who === "jad" ? engine.worldState.getNpc(jadActorId) : healerOf(engine, who);
      engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), target, amount, "ranged", context.tick, {}));
      if (who === "jad" || !target.alive) continue;
      // What the engine does as a hit of the player's lands on it (npcRetaliation.js).
      if (target.combat.targetId === null) target.combat.nextActionTick = Math.max(target.combat.nextActionTick, context.tick + 2);
      target.combat.targetId = "player";
    }
    return processPostTick(context);
  };
  return (t) => {
    now = t;
    const prayer = Math.floor(t / plan.prayFor) % 2 ? "ProtectRange" : "ProtectMagic";
    if (engine.player().activePrayer !== prayer) engine.injectAction({ type: "protectionPrayer", prayer });
    engine.advanceTick([...plan.stops[Math.floor(t / 12) % plan.stops.length]]);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  const { encounter } = engine;
  const jad = engine.worldState.getNpc(jadActorId);
  const { pendingAttack, healersSpawned, healersSpawnedTick } = jad?.state ?? {};
  return {
    me: engine.player().position.join(),
    jad: jad?.alive ? `${jad.position} ${jad.vitals.hp} attacks ${jad.combat.nextActionTick + from}` : "gone",
    winding: pendingAttack ? `${pendingAttack.style} ${pendingAttack.releaseTick + from}` : null,
    called: healersSpawned ? healersSpawnedTick + from : null,
    healed: encounter.jadHealed,
    healers: encounter.healers(engine.worldState).filter((npc) => npc.alive).map(({ position, vitals, combat, state }) => {
      const fighting = combat.targetId && `on the player, ${state.reachedTarget} ${state.outOfReachTicks}, swings ${combat.nextActionTick + from}`;
      return `${state.area} at ${position} ${vitals.hp} heals ${state.nextHealTick + from} ${fighting}`;
    }).sort(),
    // Where one steps out to from under the player, the engine draws.
    stepsOut: encounter.healers(engine.worldState).some((npc) => npc.combat.startedTurnOverlappingTarget === true),
    clips: visualsOf(engine).flatMap(({ animations }) => animations).filter(({ clipId }) => clipId !== "defend").map(({ actorId, clipId }) => `${actorId} ${clipId}`).sort(),
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === engine.currentTick).map(({ effectiveDamage }) => effectiveDamage).sort(),
  };
}

/** The wave as `engine` plays it by `plan`: { text, states: a stateOf per tick, draws: a tick's draws in their order,
 * flags: the tiles that block at each tick's end }. He comes on `landed`. */
export function writeJadFight(engine, plan, { lastTick, landed }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Tzhaar Fight Caves", area: "Tzhaar Fight Caves", revision: 243, recorder: "outside" }];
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
  const whos = new Map();
  const whoOf = (npc) => whos.get(npc.id) ?? whos.set(npc.id, { k: "npc", i: 700 + whos.size, id: npc.npcTypeId }).get(npc.id);
  const me = { k: "me" };
  const barOf = ({ hp, maxHp }) => (hp <= 0 ? 0 : 1 + Math.floor((29 * hp) / maxHp));
  const tickLine = (t, npcs) => line(t, "tick", {
    me: { who: me, ...world(engine.player().position), tile: world(engine.player().position), o: 0, a: -1, hpNow: 99, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [prayerNames[engine.player().activePrayer]].filter(Boolean) },
    ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
    npcs: npcs.map((npc) => ({
      who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1,
      int: npc.id === jadActorId || npc.combat.targetId ? me : whos.get(jadActorId),
      ...(npc.vitals.hp < npc.vitals.maxHp ? { hp: [barOf(npc.vitals), 30] } : {}),
    })),
    players: [],
  });
  for (let t = 0; t < landed; t++) tickLine(t, []);
  const states = [stateOf(engine)], flags = [[...engine.worldState.occupancy.flags]];
  const known = new Map(), dead = new Set();
  for (let now = 0; now <= lastTick; now++) {
    const t = landed + now;
    if (now > 0) {
      play(now);
      states.push(stateOf(engine));
      flags.push([...engine.worldState.occupancy.flags]);
    }
    const npcs = engine.worldState.getNpcs();
    for (const npc of npcs) if (!known.has(npc.id)) line(t, "npc_spawn", { who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1 });
    for (const [id, position] of known) if (!npcs.some((npc) => npc.id === id)) line(t, "npc_gone", { who: whos.get(id), ...world(position) });
    known.clear();
    for (const npc of npcs) known.set(npc.id, npc.position);
    for (const { animations, projectiles, graphics } of now > 0 ? visualsOf(engine) : []) {
      for (const { actorId, clipId } of animations) {
        const sequence = (sequences[actorId] ?? sequences.healer)[clipId];
        if (sequence && whos.has(actorId)) line(t, "anim", { who: whos.get(actorId), a: sequence, o: 0 });
      }
      for (const { spotAnimId, endDelayCycles } of projectiles) line(t, "proj", { id: spotAnimId, to: me, startCycle: t * 30, endCycle: t * 30 + endDelayCycles });
      for (const { spotAnimId, target } of graphics) if (spotAnimId === spotAnims.rockSmash) line(t, "gfx", { id: spotAnimId, start: t * 30, ...world(target.position) });
    }
    for (const npc of npcs) {
      if (npc.alive || dead.has(npc.id)) continue;
      dead.add(npc.id);
      line(t, "death", { who: whos.get(npc.id) });
    }
    // A Yt-HurKot's heal of its own kind shows a splat (6 is the game's of a heal), one of Jad none.
    for (const event of now > 0 ? engine.getLastTickEvents() : []) if (event.type === "hitsplat_spawned" && event.hitsplatType === "heal" && whos.has(event.targetId)) line(t, "hit", { who: whos.get(event.targetId), type: 6, amount: event.amount });
    for (const hit of now > 0 ? engine.damageHistory.filter((each) => each.tick === now) : []) {
      if (hit.targetId === "player") line(t, "hit", { who: me, type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
      else if (whos.has(hit.targetId)) line(t, "hit", { who: whos.get(hit.targetId), type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
    }
    tickLine(t, npcs);
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, draws, flags };
}
