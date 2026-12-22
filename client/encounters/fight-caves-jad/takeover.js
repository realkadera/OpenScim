// Taking over a recording of TzTok-Jad's wave (engine/recordingTakeover.js): the fight as it stood at a tick, each
// part read from its own lines. A recording of the Fight Caves holds the 62 waves before him too: he is there from
// his spawn on.
// OBS: one public recording of the whole Fight Caves (game revision 243), his wave its last 198 ticks: 24 attacks,
// his healers called once.
//
//   his attacks      by their sequences, or by what is released 3 ticks later (the fireball's first projectile, the
//                    rocks on the player's tile): one that has not been released yet is still wound up
//   his hitpoints    the player's hits, and 5 back for each heal of a Yt-HurKot's, kept to what his health bar shows
//   his healers      whom each faces (Jad or the player) is whom it heals or fights; its next heal or swing 4 ticks
//                    after the last. A heal of its own kind on the tick of a swing shows no sequence and is not read
//                    A tile the player ran through blocks a Yt-HurKot no longer, whoever stands on it (occupancy.js):
//                    the run begins with every tile taken that one stands on
//   what is landing  the hit of an attack released already was settled as it was: 0 behind the right prayer, and
//                    otherwise the greatest hitsplat of the tick it lands on (inferred: a healer's are up to 14)
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";
import { npcTypeIds, seqIds, spotAnims, healerAreas, jadSpawns } from "./ids.js";

const styleOfSequence = { [seqIds.jadMagic]: "magic", [seqIds.jadRange]: "range", [seqIds.jadMelee]: "melee" };
const protections = { magic: "PROTECT_FROM_MAGIC", range: "PROTECT_FROM_MISSILES" };
const damageHitsplatTypes = [12, 16, 43]; // OBS: a block (0), damage, and a hit as high as it can be
const same = (tile, other) => tile[0] === other[0] && tile[1] === other[1];
const lastUpTo = (ticks, at) => ticks.filter((t) => t <= at).at(-1);

/** fight_caves_jad, for a recording that has him or was made in the Fight Caves; null for any other. */
export function jadKindOf({ header, npcHistory }, kind) {
  const isHis = Object.values(npcHistory).some(({ id }) => id === npcTypeIds.jad);
  return isHis || /fight cave/i.test(`${header.area ?? ""} ${header.label ?? ""}`) ? kind : null;
}

/**
 * The last of his waves that began by `tick`, its lines after `tick` too:
 *   { jad, healers, attacks: [{ t, style, lands (null until released) }], prayers: Map(tick -> [name]), playerTiles, playerHits: Map(tick -> [amount]), deathTick }
 * jad and each healer: { spawnTick, tiles, bars, targets (Map(tick -> "player" or "npc")), hits: [[tick, amount]],
 * swings, heals, goneTick }. null before he has come.
 */
export function readJadFight(recording, tick, toLocal, { windupTicks, rangeHitAfterRelease }) {
  const spawn = recording.lines.findLastIndex((line) => line.t <= tick && line.e === "npc_spawn" && line.who?.id === npcTypeIds.jad);
  if (spawn < 0) return null;
  const fight = { jad: null, healers: [], attacks: [], prayers: new Map(), playerTiles: new Map(), playerHits: new Map(), deathTick: null };
  const byIndex = new Map();
  const attack = (t, style, lands = null) => {
    const known = fight.attacks.find((each) => each.t === t) ?? { t, style, lands };
    known.lands ??= lands;
    if (!fight.attacks.includes(known)) fight.attacks.push(known);
  };
  const from = recording.lines[spawn].t;
  for (const line of recording.lines) {
    const { t } = line;
    if (t < from) continue;
    const actor = line.who?.k === "npc" ? byIndex.get(line.who.i) : undefined;
    if (line.e === "npc_spawn" && [npcTypeIds.jad, npcTypeIds.healer].includes(line.who?.id)) {
      if (line.who.id === npcTypeIds.jad && fight.jad) break; // another go at him
      const spawned = { spawnTick: t, tiles: new Map([[t, toLocal(line.tile)]]), bars: new Map(), targets: new Map(), hits: [], swings: [], heals: [], goneTick: null };
      byIndex.set(line.who.i, spawned);
      if (line.who.id === npcTypeIds.jad) fight.jad = spawned;
      else fight.healers.push(spawned);
    } else if ((line.e === "npc_gone" || line.e === "death") && actor) {
      actor.goneTick ??= t;
      if (actor === fight.jad) fight.deathTick ??= t;
    } else if (line.e === "hit" && actor) {
      actor.hits.push([t, line.type === healHitsplatType ? -line.amount : line.amount]);
    } else if (line.e === "anim" && actor) {
      if (actor === fight.jad && styleOfSequence[line.a]) attack(t, styleOfSequence[line.a]);
      else if (actor !== fight.jad && line.a === seqIds.healerAttack) actor.swings.push(t);
      else if (actor !== fight.jad && line.a === seqIds.healerHeal && actor.heals.at(-1) !== t) actor.heals.push(t);
    } else if (line.e === "proj" && line.id === spotAnims.magicTravel) {
      attack(t - windupTicks, "magic", t + Math.floor((line.endCycle - line.c) / 30));
    } else if (line.e === "gfx" && line.id === spotAnims.rockSmash) {
      attack(t - windupTicks, "range", t + rangeHitAfterRelease);
    } else if (line.e === "hit" && line.who?.k === "me" && damageHitsplatTypes.includes(line.type)) {
      (fight.playerHits.get(t) ?? fight.playerHits.set(t, []).get(t)).push(line.amount);
    } else if (line.e === "tick") {
      fight.playerTiles.set(t, toLocal(line.me.tile));
      fight.prayers.set(t, line.me.prayers ?? []);
      for (const npc of line.npcs ?? []) {
        const seen = byIndex.get(npc.who?.i);
        if (!seen) continue;
        seen.tiles.set(t, toLocal(npc.tile));
        if (npc.hp) seen.bars.set(t, npc.hp);
        if (npc.int) seen.targets.set(t, npc.int.k === "me" ? "player" : "npc");
      }
    }
  }
  fight.attacks.sort((one, other) => one.t - other.t);
  return fight;
}

/**
 * The fight at `tick`, as FightCavesJadEncounter.restore takes it:
 *   { takeover: { spawnName, jad: { position, hp, nextAttackTick, lastAttackTick, style, pendingAttack: { style,
 *     releaseTick } or null }, landing: [{ tick, damage }], healersSpawned, healersSpawnedTick, jadHealed, healers: [{ area,
 *     position, hp, spawnTick, fighting: { nextSwingTick, lastSwingTick, reachedTarget, outOfReachTicks } or null,
 *     nextHealTick }] }, notes }
 * Every tick in it is the run's (0 is `tick`).
 */
export function readJadTakeover({ tick }, { recording, toLocal }, rules) {
  const fight = readJadFight(recording, tick, toLocal, rules);
  const position = fight?.jad.tiles.get(tick);
  if (fight && fight.deathTick !== null && fight.deathTick <= tick) throw new RecordingError("boss-dead", { tick });
  if (!position) throw new RecordingError("boss-not-seen", { tick });
  const { jad, healers } = fight;
  const own = (t) => t - tick;
  const notes = [];

  const last = fight.attacks.filter(({ t }) => t <= tick).at(-1);
  const isWoundUp = last !== undefined && last.style !== "melee" && last.t + rules.windupTicks > tick;
  const landing = [];
  // (OBS: the fireball lands on the tick its first projectile ends in, 14 of 14.)
  if (last?.lands > tick && !isWoundUp) {
    const { style, lands } = last;
    if (fight.prayers.get(last.t + rules.windupTicks).includes(protections[style])) landing.push({ tick: own(lands), damage: 0 });
    else if (fight.playerHits.has(lands)) landing.push({ tick: own(lands), damage: Math.max(...fight.playerHits.get(lands)) });
    else notes.push("attack-in-flight");
  }

  const facedBy = (healer, t) => healer.targets.get(t) ?? "npc";
  const called = healers.filter(({ spawnTick }) => spawnTick <= tick);
  // Its heal goes to him unless it was on the player already as the tick began.
  const heals = called.flatMap((healer) => healer.heals.filter((t) => t <= tick && (facedBy(healer, t) === "npc" || facedBy(healer, t - 1) === "npc")));
  const stats = { damaged: jad.hits, heals, bars: jad.bars };
  const calledTick = called.at(-1)?.spawnTick;
  // Healed back to full since, he calls them again (jad.js).
  const course = hitpointsByTick(stats, rules.hitpoints.jad, rules.healAmount).filter(({ t }) => t <= tick);
  const isHealedFull = course.some(({ t, left }) => t >= calledTick && t < tick && left >= rules.hitpoints.jad);
  return {
    takeover: {
      spawnName: Object.keys(jadSpawns).find((name) => same(jadSpawns[name], jad.tiles.get(jad.spawnTick))) ?? null,
      jad: {
        position,
        hp: hitpointsAt(stats, tick, rules.hitpoints.jad, rules.healAmount),
        nextAttackTick: own(last ? last.t + (last.style === "melee" ? rules.meleeSpeed : rules.attackSpeed) : jad.spawnTick + rules.firstAttackTicks),
        lastAttackTick: last ? own(last.t) : null,
        style: last?.style ?? null,
        pendingAttack: isWoundUp ? { style: last.style, releaseTick: own(last.t + rules.windupTicks) } : null,
      },
      landing,
      healersSpawned: calledTick !== undefined && !isHealedFull,
      healersSpawnedTick: calledTick === undefined ? null : own(calledTick),
      jadHealed: course.at(-1)?.healed ?? 0,
      healers: called.filter(({ goneTick, tiles }) => (goneTick === null || goneTick > tick) && tiles.has(tick)).map((healer) => readHealer(healer, fight, tick, facedBy, rules)),
    },
    notes,
  };
}

function readHealer(healer, { playerTiles }, tick, facedBy, rules) {
  const { tiles, spawnTick } = healer;
  const own = (t) => t - tick;
  // The area it came from, or the nearest.
  const [spawnX, spawnY] = tiles.get(spawnTick);
  const outside = ({ x0, x1, y0, y1 }) => Math.max(x0 - spawnX, spawnX - x1, 0) + Math.max(y0 - spawnY, spawnY - y1, 0);
  const lastHeal = lastUpTo(healer.heals, tick);
  let fighting = null;
  if (facedBy(healer, tick) === "player") {
    let turned = tick;
    while (turned > spawnTick && facedBy(healer, turned - 1) === "player") turned--;
    const lastSwing = lastUpTo(healer.swings, tick);
    let reachedTarget = false, outOfReachTicks = 0;
    // NPCs take their turn before the player: a tick's reach is to where the player was at the end of the one before.
    for (let t = turned + 1; t <= tick; t++) {
      const [dx, dy] = tiles.get(t).map((side, axis) => Math.abs(side - playerTiles.get(t - 1)[axis]));
      if (dx + dy === 1 || healer.swings.includes(t)) [reachedTarget, outOfReachTicks] = [true, 0];
      else if (reachedTarget) outOfReachTicks++;
    }
    fighting = {
      nextSwingTick: own(Math.max(turned + rules.healerRetaliationTicks, (lastSwing ?? -Infinity) + rules.healEvery)),
      lastSwingTick: lastSwing === undefined ? null : own(lastSwing),
      reachedTarget,
      outOfReachTicks,
    };
  }
  return {
    area: healerAreas.indexOf(healerAreas.reduce((best, area) => (outside(area) < outside(best) ? area : best))),
    position: tiles.get(tick),
    hp: hitpointsAt({ damaged: healer.hits, heals: [], bars: healer.bars }, tick, rules.hitpoints.healer, 0),
    spawnTick: own(spawnTick),
    fighting,
    nextHealTick: own(lastHeal === undefined ? spawnTick + 1 : lastHeal + rules.healEvery),
  };
}

// Hitpoints from the hits and heals: for each tick of a change, { t, left, healed (in all so far) } at its end.
function hitpointsByTick({ damaged, heals }, most, healAmount) {
  let left = most, healed = 0;
  const byTick = new Map();
  for (const [t, amount] of [...heals.map((t) => [t, -healAmount]), ...damaged].sort(([one], [other]) => one - other)) {
    const before = left;
    left = Math.min(most, left - amount);
    healed += Math.max(0, left - before);
    byTick.set(t, { t, left, healed });
  }
  return [...byTick.values()];
}
// What is left at `tick`, kept to what the health bar can stand for.
// OBS: a bar of width w shows 1 + (w - 1) x hitpoints / most, rounded down (all 21 of his).
function hitpointsAt(stats, tick, most, healAmount) {
  let left = hitpointsByTick(stats, most, healAmount).filter(({ t }) => t <= tick).at(-1)?.left ?? most;
  const [shown, width] = stats.bars.get(tick) ?? [];
  if (shown > 0 && width > 1) {
    const least = Math.ceil(((shown - 1) * most) / (width - 1));
    left = Math.min(Math.max(left, least), Math.max(least, Math.ceil((shown * most) / (width - 1)) - 1));
  }
  return Math.min(most, Math.max(1, left));
}
