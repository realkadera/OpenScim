// A wave of the Fortis Colosseum in the middle of its fight, written as the Outside plugin records one (Encounter
// Recorder's format 6), for test-colosseum-wave-takeover.mjs. The simulator plays the wave, uninterrupted, and each
// tick is written down as the plugin would have, so that a run taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { colosseumMapSquare, colosseumMonsters, highJavelinSpotAnimIds, manticoreOrbSpotAnimIds, modifierNpcTypeIds, shockwaveProjectileSpotAnimId, venomFromPoisonVarp } from "../client/encounters/colosseum/constants.js";
import { orbHeights } from "../client/encounters/colosseum/manticore.js";
import { warbanderRoleConfigs } from "../client/encounters/sol-heredit/minions.js";

const varbits = { solarflare: 9797, volatility: 9799, doom: 10681, relentless: 9798, mantimayhem: 4588 };
const world = ([x, y]) => ({ x: x + colosseumMapSquare.x * 64, y: y + colosseumMapSquare.y * 64, p: 0 });
const stops = [[22, 40], [30, 40], [26, 33], [35, 36], [22, 44], [31, 30]];
/** The tile the player is told to walk to on `t`: out of sight of some behind a pillar, and back. */
export const targetAt = (t) => stops[Math.floor(t / 9) % stops.length];
const visualsOf = (engine) => engine.getLastTickEvents().filter((event) => event.type === "inferno_visual" || event.type === "colosseum_visual");
/** The monsters of the wave in the world, in the order of their turns. */
export const monstersOf = (engine) => engine.worldState.getNpcs().filter((npc) => engine.encounter.monsters.has(npc.id));
const livingOf = (engine) => monstersOf(engine).filter((npc) => npc.alive);

/**
 * Has the monsters lose hitpoints as the wave is fought: `hurts` is [[tick, nth monster, amount]], the tick and the
 * monster as the wave of the recording counts them; `from` is the run's tick 0 there and `nthOf(npcId)` its monster.
 */
export function hurtMonsters(engine, hurts, nthOf, from = 0) {
  const { encounter } = engine;
  const completeNpcBand = encounter.completeNpcBand.bind(encounter);
  encounter.completeNpcBand = (context) => {
    for (const [tick, nth, amount] of hurts) {
      const npc = tick === context.tick + from ? monstersOf(engine).find(({ id }) => nthOf(id) === nth) : undefined;
      if (npc?.alive) engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), npc, amount, "magic", context.tick, {}));
    }
    return completeNpcBand(context);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, nthOf, from = 0) {
  const now = engine.currentTick;
  const { encounter } = engine;
  return {
    // What comes after a wave is the set-up's: Minimus's offer, or the next wave at once.
    phase: encounter.phase === "active" || encounter.phase === "cleared" ? encounter.phase : "over",
    steppedOut: livingOf(engine).some((npc) => npc.combat.startedTurnOverlappingTarget),
    me: [...engine.player().position],
    monsters: livingOf(engine).map((npc) => [nthOf(npc.id), encounter.monsters.get(npc.id), npc.position.join(","), npc.vitals.hp, npc.state?.attacks ?? null, npc.state?.orbOrder?.join(",") ?? null].join(" ")),
    acts: visualsOf(engine).flatMap(({ animations }) => animations ?? []).filter(({ actorId, clipId }) => encounter.monsters.has(actorId) && clipId !== "defend" && clipId !== "spawn").map(({ actorId, clipId }) => `${nthOf(actorId)} ${clipId}`).sort(),
    orbs: encounter.effects.getOrbTiles(engine.worldState).map(String),
    javelins: encounter.highJavelins.map(({ tile, landTick }) => `${tile} ${landTick + from}`),
    // The venom of an orb is the player's from the hit on; when it strikes next, a recording does not show.
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === now && hit.source !== "Venom").length,
    venomed: engine.player().poisonState.poisonVarp >= venomFromPoisonVarp,
    explosions: visualsOf(engine).flatMap(({ graphics }) => graphics ?? []).filter(({ spotAnimId }) => [2713, 2721, 2722, 2723].includes(spotAnimId)).map(({ target }) => target.position.join(",")),
  };
}

/**
 * The wave as `engine` plays it (a run begun at `wave`, no offers of Minimus): { text, states: a stateOf per tick,
 * placeTick, damages: tick -> [amount] on the player }. `hurts` as hurtMonsters takes them.
 */
export function writeColosseumWave(engine, { wave, modifiers = {}, hurts, lastTick }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Fortis Colosseum", area: "Fortis Colosseum", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  const { encounter } = engine;
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]]) line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [12926, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  for (const [id, level] of Object.entries(modifiers)) line(0, "var", { varp: 4128, varbit: varbits[id], value: level, init: true });

  const nths = new Map(); // actor id -> its place among the monsters placed
  const nthOf = (id) => nths.get(id);
  hurtMonsters(engine, hurts, nthOf);
  const known = new Map(); // nth -> { who, tile, dead }
  const orbs = new Map();
  const falling = [];
  const states = [stateOf(engine, nthOf)];
  const damages = new Map();
  let placeTick = null, stacks = 0, venom = 0, splitsWritten = 0;
  const seqOf = (kind, clipId) => (kind === "berserker" ? warbanderRoleConfigs.berserker.seqs[clipId] : colosseumMonsters[kind]?.clips[clipId]);
  for (let t = 0; t <= lastTick; t++) {
    if (t > 0) {
      engine.advanceTick(targetAt(t));
      for (const id of encounter.placedIds) if (!nths.has(id)) nths.set(id, nths.size);
      states.push(stateOf(engine, nthOf));
      const present = new Map(monstersOf(engine).map((npc) => [nthOf(npc.id), npc]));
      for (const [nth, npc] of present) {
        if (known.has(nth)) continue;
        const who = { k: "npc", i: 900 - nth, id: npc.npcTypeId };
        known.set(nth, { who, tile: npc.position, dead: false });
        line(t, "npc_spawn", { who, ...world(npc.position), tile: world(npc.position), o: 0, a: -1 });
      }
      if (placeTick === null && present.size > 0) {
        placeTick = t;
        line(t, "chat", { type: "GAMEMESSAGE", text: `@mes_hl_red@Wave: ${wave}` });
      }
      for (const [nth, monster] of known) {
        const npc = present.get(nth);
        if (npc && !npc.alive && !monster.dead) line(t, "death", { who: monster.who });
        monster.dead ||= !npc?.alive;
        // The simulator takes a dead monster away at the end of a tick; the client first misses it on the next.
        if (monster.removed && !monster.gone) line(t, "npc_gone", { who: monster.who, dead: true, ...world(monster.tile) });
        monster.gone ||= monster.removed === true;
        monster.removed = !npc;
        monster.tile = npc?.position ?? monster.tile;
      }
      const lands = new Map(engine.getLastTickEvents().filter((event) => event.type === "zuk_attack").map((event) => [event.sourceId, event.impactTick - event.launchTick]));
      for (const { animations = [], projectiles = [] } of visualsOf(engine)) {
        for (const { actorId, clipId } of animations) {
          const seq = seqOf(encounter.monsters.get(actorId), clipId);
          if (seq !== undefined && nths.has(actorId)) line(t, "anim", { who: known.get(nthOf(actorId)).who, a: seq, o: 0 });
          if (clipId === "throwHigh") falling.push({ t: t + 3, tile: encounter.highJavelins.at(-1).tile });
        }
        for (const { spotAnimId, sourcePosition, endDelayCycles } of projectiles) {
          // A clap's flight as long as the simulator has its hit take, which the game's is a tick short of at 5 steps.
          const cycles = spotAnimId === shockwaveProjectileSpotAnimId ? 30 * lands.get(animations[0].actorId) : endDelayCycles;
          // Two for an orb with Mantimayhem, which the simulator draws as one.
          const count = modifiers.mantimayhem && Object.values(manticoreOrbSpotAnimIds).includes(spotAnimId) ? 2 : 1;
          for (let each = 0; each < count; each++) line(t, "proj", { id: spotAnimId, to: { k: "me" }, start: world(sourcePosition.map(Math.floor)), startCycle: t * 30, endCycle: t * 30 + cycles });
        }
      }
      for (const { tile } of falling.filter((javelin) => javelin.t === t)) line(t, "gfx", { id: highJavelinSpotAnimIds.falling, start: t * 30 + 30, ...world(tile) });
      for (const [nth, npc] of present) {
        const shown = npc.state?.orbShownTicks?.length ?? 0;
        if (shown > 0) line(t, "spot", { who: known.get(nth).who, spot: npc.state.orbOrder.slice(0, shown).map((style, place) => ({ id: manticoreOrbSpotAnimIds[style], h: orbHeights[place], start: t * 30, f: 0 })) });
      }
      for (const hit of engine.damageHistory.filter((each) => each.tick === t)) {
        if (hit.targetId === "player") {
          line(t, "hit", { who: { k: "me" }, type: hit.source === "Venom" ? 5 : hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
          (damages.get(t) ?? damages.set(t, []).get(t)).push(hit.effectiveDamage);
        } else if (nths.has(hit.targetId)) line(t, "hit", { who: known.get(nthOf(hit.targetId)).who, type: 16, amount: hit.effectiveDamage });
      }
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "hitsplat_spawned" && event.hitsplatType === "heal" && nths.has(event.targetId)) line(t, "hit", { who: known.get(nthOf(event.targetId)).who, type: 6, amount: event.amount });
      }
      if (encounter.modifierState.doomStacks !== stacks) line(t, "var", { varp: 4128, varbit: 9801, value: (stacks = encounter.modifierState.doomStacks) });
      if (engine.player().poisonState.poisonVarp !== venom) line(t, "var", { varp: 102, varbit: -1, value: (venom = engine.player().poisonState.poisonVarp) });
      for (const [index, tile] of states[t].orbs.entries()) {
        if (!orbs.has(index)) line(t, "npc_spawn", { who: { k: "npc", i: 800 + index, id: modifierNpcTypeIds.solarflare }, tile: world(tile.split(",").map(Number)) });
        orbs.set(index, tile);
      }
      if (encounter.splits.length > splitsWritten) line(t, "chat", { type: "GAMEMESSAGE", text: `Wave ${encounter.splits.at(-1).wave} completed! Wave duration: 1:00` });
    }
    splitsWritten = encounter.splits.length;
    const barOf = ({ hp, maxHp }) => (hp <= 0 ? 0 : 1 + Math.floor((59 * hp) / maxHp));
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(states[t].me), tile: world(states[t].me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [...known].filter(([, { gone }]) => !gone).map(([nth, { who, tile }]) => {
        const vitals = monstersOf(engine).find((npc) => nthOf(npc.id) === nth)?.vitals ?? { hp: 0, maxHp: 1 };
        return { who, ...world(tile), tile: world(tile), o: 0, a: -1, ...(vitals.hp < vitals.maxHp ? { hp: [barOf(vitals), 60] } : {}) };
      }),
      players: [],
    });
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, placeTick, damages };
}
