// Taking over a recording of General Graardor (engine/recordingTakeover.js): the fight as it stood at a tick, each part
// read from its own lines. A recording can hold more than one kill, and the wait before one: the fight is the last that
// had begun by the tick.
// OBS: one public recording of a kill by three players (game revision 243), 25 ticks from his coming to his death.
//
//   his attacks      his melee by its sequence, his shockwave by its projectile or its sequence
//   the bodyguards'  Strongstack's by his sequence, the others' by their projectiles. They come 4 ticks after him
//                    (inferred, of one coming), and attack from the tick after
//   hitpoints        everyone's hits on him, kept to what his health bar shows (the run's player goes on alone)
//   whom they are on is the player: a team's others are not in the run
//   his freeze       by the ice barrage's spot animation on him, which a Zamorak godsword's special shows too; one while
//                    he is held, or just after, does nothing
//   what is landing  a shot at the player lands on the tick its flight ends in, with the hitsplat of that tick; magic
//                    that misses shows none, nor does a shot whose sender died first. Of several on one tick the
//                    greatest is of the shot that can hit highest (inferred)
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const attackHitsplatTypes = [12, 16, 43]; // OBS: a block (0), damage, and a hit as high as it can be
const lastUpTo = (ticks, at) => ticks.filter((t) => t <= at).at(-1);

/** `kind`, for a recording that has him or was made in his room; null for any other. */
export function graardorKindOf({ header, npcHistory }, kind, { npcTypeIds }) {
  const isHis = Object.values(npcHistory).some(({ id }) => id === npcTypeIds.graardor);
  return isHis || /graardor/i.test(`${header.area ?? ""} ${header.label ?? ""}`) ? kind : null;
}

/**
 * The last of his fights that began by `tick`, its lines after `tick` too:
 *   { actors: { graardor, strongstack, steelwill, grimspike }, shots: [{ t, by, lands }] at the player,
 *     playerHits: Map(tick -> [amount]) }
 * Each actor, null where it was never seen: { spawnTick, seenFromStart, tiles, bars, hits: [[tick, amount, ofThePlayer]],
 * attacks: [tick], freezes: [{ t, start }], deathTick, goneTick }. null before he has come.
 */
export function readGraardorFight(recording, tick, toLocal, { npcTypeIds, attackSequences, projectiles, freezeSpot }) {
  const roleOf = Object.fromEntries(Object.entries(npcTypeIds).map(([role, id]) => [id, role]));
  const byOfProjectile = Object.fromEntries(Object.entries(projectiles).map(([role, id]) => [id, role]));
  const spawns = recording.lines.filter((line) => line.e === "npc_spawn" && line.who?.id === npcTypeIds.graardor && line.t <= tick);
  if (spawns.length === 0) return null;
  const from = spawns.at(-1).t;
  const fight = { actors: { graardor: null, strongstack: null, steelwill: null, grimspike: null }, shots: [], playerHits: new Map() };
  const byIndex = new Map();
  const attack = (role, t) => {
    const attacks = fight.actors[role]?.attacks;
    if (attacks && attacks.at(-1) !== t) attacks.push(t);
  };
  for (const line of recording.lines) {
    const { t } = line;
    const actor = line.who?.k === "npc" ? byIndex.get(line.who.i) : undefined;
    // His bodyguards may have come before the recording joined him, or be left over from the fight before.
    if (line.e === "npc_spawn" && roleOf[line.who?.id]) {
      const role = roleOf[line.who.id];
      if (role === "graardor" && t > from) break;
      const spawned = { role, spawnTick: t, seenFromStart: line.init === true, tiles: new Map([[t, toLocal(line.tile)]]), bars: new Map(), hits: [], attacks: [], freezes: [], deathTick: null, goneTick: null };
      byIndex.set(line.who.i, spawned);
      fight.actors[role] = spawned;
    } else if ((line.e === "npc_gone" || line.e === "death") && actor) {
      actor.goneTick ??= t;
      if (line.e === "death" || line.dead) actor.deathTick ??= t;
    } else if (line.e === "hit" && actor) {
      actor.hits.push([t, line.type === healHitsplatType ? -line.amount : line.amount, line.mine === true]);
    } else if (line.e === "anim" && actor && attackSequences[actor.role]?.includes(line.a)) {
      attack(actor.role, t);
    } else if (line.e === "spot" && actor) {
      // A spot animation still playing comes again with the next one: it is known by its start.
      for (const spot of line.spot ?? []) if (spot.id === freezeSpot && !actor.freezes.some(({ start }) => start === spot.start)) actor.freezes.push({ t, start: spot.start });
    } else if (line.e === "proj" && byOfProjectile[line.id]) {
      attack(byOfProjectile[line.id], t);
      if (line.to?.k === "me") fight.shots.push({ t, by: byOfProjectile[line.id], lands: t + Math.floor((line.endCycle - line.c) / 30) });
    } else if (line.e === "hit" && line.who?.k === "me" && attackHitsplatTypes.includes(line.type)) {
      (fight.playerHits.get(t) ?? fight.playerHits.set(t, []).get(t)).push(line.amount);
    } else if (line.e === "tick") {
      for (const npc of line.npcs ?? []) {
        const seen = byIndex.get(npc.who?.i);
        if (!seen) continue;
        seen.tiles.set(t, toLocal(npc.tile));
        if (npc.hp) seen.bars.set(t, npc.hp);
      }
    }
  }
  return fight;
}

/**
 * The fight at `tick`, as GeneralGraardorEncounter.restoreActors takes it:
 *   { takeover: { graardor: { position, hp, nextAttackTick, lastAttackTick, lastHitTick, bound:
 *     { fromTick, untilTick } or null }, bodyguards: [{ role, position, hp, nextAttackTick, lastAttackTick, bound }], arriving: [{ role, tick }] (still to come), landing: [{ tick,
 *     damage, by }] }, notes }
 * Every tick in it is the run's (0 is `tick`).
 */
export function readGraardorTakeover({ tick }, { recording, toLocal }, rules) {
  const fight = readGraardorFight(recording, tick, toLocal, rules);
  const { graardor, ...guards } = fight?.actors ?? {};
  if (graardor && graardor.deathTick !== null && graardor.deathTick <= tick) throw new RecordingError("boss-dead", { tick });
  if (!graardor?.tiles.has(tick)) throw new RecordingError("boss-not-seen", { tick });
  const own = (t) => (t === undefined ? null : t - tick);
  const notes = [];

  const standing = (actor) => {
    const last = lastUpTo(actor.attacks, tick);
    let bound = null;
    for (const { t } of actor.freezes) if (t <= tick && !(bound && t < bound.untilTick + rules.bindImmunityTicks)) bound = { fromTick: t + 1, untilTick: t + 1 + rules.freezeTicks };
    const isHeld = bound && bound.untilTick + rules.bindImmunityTicks > tick;
    return {
      position: actor.tiles.get(tick),
      hp: hitpointsAt(actor, tick, rules.hitpoints[actor.role]),
      lastAttackTick: own(last),
      bound: isHeld ? { fromTick: own(bound.fromTick), untilTick: own(bound.untilTick) } : null,
    };
  };
  // Until he has attacked, he waits half his attack speed from the first hit on him.
  const firstHit = graardor.hits.find(([t]) => t <= tick)?.[0];
  const last = lastUpTo(graardor.attacks, tick);
  const nextAttackTick = last !== undefined ? last + rules.attackSpeed.graardor : firstHit !== undefined ? firstHit + rules.flinchTicks : tick + 1;

  const bodyguards = [], arriving = [];
  for (const [role, guard] of Object.entries(guards)) {
    if (!guard || (guard.goneTick !== null && guard.goneTick <= graardor.spawnTick)) {
      // The recording ends before they come (those of the fight before are gone).
      if (!graardor.seenFromStart) arriving.push({ role, tick: Math.max(1, own(graardor.spawnTick + rules.bodyguardsAfterTicks)) });
    } else if (guard.spawnTick > tick) {
      arriving.push({ role, tick: own(guard.spawnTick) });
    } else if (guard.tiles.has(tick) && (guard.goneTick === null || guard.goneTick > tick)) {
      const lastOfIts = lastUpTo(guard.attacks, tick);
      bodyguards.push({ role, ...standing(guard), nextAttackTick: own(lastOfIts === undefined ? guard.spawnTick + 1 : lastOfIts + rules.attackSpeed.bodyguards) });
    }
  }

  const landing = [];
  const flying = fight.shots.filter(({ t, lands }) => t <= tick && lands > tick);
  for (const lands of new Set(flying.map((shot) => shot.lands))) {
    if (lands > recording.lastTick) {
      notes.push("attack-in-flight");
      continue;
    }
    const splats = [...(fight.playerHits.get(lands) ?? [])].sort((one, other) => other - one);
    const shots = fight.shots.filter((shot) => shot.lands === lands).sort((one, other) => rules.maxHits[other.by] - rules.maxHits[one.by]);
    shots.forEach((shot, n) => {
      if (shot.t <= tick && n < splats.length) landing.push({ tick: own(lands), damage: splats[n], by: shot.by });
    });
  }
  return {
    takeover: {
      graardor: { ...standing(graardor), nextAttackTick: own(nextAttackTick), lastHitTick: own(lastUpTo(graardor.hits.filter(([, , mine]) => mine).map(([t]) => t), tick)) },
      bodyguards,
      arriving,
      landing,
    },
    notes: [...new Set(notes)],
  };
}

// Hitpoints from the hits up to `tick`, kept to what the health bar can stand for (a hitpoint comes back now and then).
// OBS: a bar of width w shows 1 + (w - 1) x hitpoints / most, rounded down.
function hitpointsAt({ hits, bars }, tick, most) {
  let left = most;
  for (const [t, amount] of hits) if (t <= tick) left = Math.min(most, left - amount);
  const [shown, width] = bars.get(tick) ?? [];
  if (shown > 0 && width > 1) {
    const least = Math.ceil(((shown - 1) * most) / (width - 1));
    left = Math.min(Math.max(left, least), Math.max(least, Math.ceil((shown * most) / (width - 1)) - 1));
  }
  return Math.min(most, Math.max(1, left));
}
