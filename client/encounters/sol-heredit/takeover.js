// Taking over a recording of Sol Heredit's fight, the last of the Fortis Colosseum (../colosseum/takeover.js finds it
// in a recorded run and has its modifiers): the fight as it stood at a tick, each part read from its own lines.
// OBS: 6 recorded runs that reached him; ticks counted from the one he lands on, where the simulator's fight begins.
//
//   his phase        the lines he says as it changes (phases.js has them)
//   his attacks      by their sequences, or by where a spear or shield lands 3 ticks later: a sequence that follows
//                    itself before it has ended is not sent again. What the next may be is counted from all of them
//                    so far: the variant of a spear or shield, how long since a special one, the tick of the next
//   his hitpoints    his hitsplats, kept to what his health bar shows
//   the grapple      the slot by what he says; the game's line of a parry ends it before its fourth tick
//   the crystals     NPCs on the arena's edges: a step every second tick, held while they charge. Their charge and
//                    their beam are sequences of theirs, the charge 3 ticks after the attack that began the round
//   the sand         OBS, the 6 changes to the last phase: its first single strike 6 to 8 ticks after, then every third.
//                    A strike is a spot animation on its tile, the pool a loc 5 ticks later
//   Solarflare       its orbs go round their corners from the fourth tick on, nothing drawn
//
// A round of beams that has begun, the wait for the next and the wait for the first strike of the last phase were
// settled by the tick taken over, so they are read from the lines after it where the recording has them.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";
import { solPhases } from "./phases.js";
import { grappleTargets } from "./grapple.js";
import { beamCrystalEdges } from "./lightBeams.js";
import { grappleWindowTicks, tripleLongHitTickOffsets, tripleShortHitTickOffsets, tripleLongHitDamages, tripleShortHitDamages, colosseumSeqIds, colosseumSpotAnimIds, solHereditNpcTypeId } from "./constants.js";

const solSequences = {
  [colosseumSeqIds.sol.spearTelegraph]: "spear",
  [colosseumSeqIds.sol.shieldTelegraph]: "shield",
  [colosseumSeqIds.sol.tripleShort]: "tripleShort",
  [colosseumSeqIds.sol.tripleLong]: "tripleLong",
  [colosseumSeqIds.sol.grappleTelegraph]: "grapple",
};
const parryLine = /(perfectly parry|successfully defend your) .*grapple/i;
const same = (tile, other) => tile !== undefined && other !== undefined && tile[0] === other[0] && tile[1] === other[1];

// The fight's own lines from `landed` on, those after `tick` too: { boss, crystals, minions, says, launches, parries,
// charges, fires, strikes, deathTick, playerTiles, warbandLandings: [{ from, to }], hits: Map(tick -> [amount]) }.
export function readSolFight(recording, landed, toLocal, rules) {
  const fight = { boss: null, crystals: new Map(), minions: [], says: [], launches: [], parries: [], charges: [], fires: [], strikes: [], deathTick: null, playerTiles: new Map(), warbandLandings: [], hits: new Map() };
  const byIndex = new Map();
  const landings = new Set();
  for (const line of recording.lines) {
    const { t } = line;
    if (t < landed) continue;
    const actor = line.who?.k === "npc" ? byIndex.get(line.who.i) : undefined;
    if (line.e === "npc_spawn" && line.tile) {
      const spawned = { id: line.who.id, spawnTick: t, tiles: new Map([[t, toLocal(line.tile)]]), bars: new Map(), hits: [], goneTick: null };
      byIndex.set(line.who.i, spawned);
      if (spawned.id === solHereditNpcTypeId) fight.boss ??= spawned;
      else if (spawned.id === rules.crystalNpcTypeId) fight.crystals.set(line.who.i, spawned);
      else if (rules.warbanderRoleOfNpc[spawned.id] || spawned.id === rules.totemNpcTypeId || spawned.id === rules.beesNpcTypeId) fight.minions.push(spawned);
    } else if (line.e === "npc_gone" && actor) {
      actor.goneTick = t;
    } else if (line.e === "death" && actor) {
      if (actor === fight.boss) fight.deathTick ??= t;
      actor.goneTick ??= t;
    } else if (line.e === "hit" && actor) {
      actor.hits.push([t, line.type === healHitsplatType ? -line.amount : line.amount]);
    } else if (line.e === "anim" && actor === fight.boss && actor) {
      if (solSequences[line.a]) fight.launches.push({ t, action: solSequences[line.a] });
      else if (line.a === colosseumSeqIds.sol.death) fight.deathTick ??= t;
    } else if (line.e === "anim" && actor?.id === rules.crystalNpcTypeId) {
      const rounds = { [colosseumSeqIds.crystal.charge]: fight.charges, [colosseumSeqIds.crystal.attack]: fight.fires }[line.a];
      if (rounds && rounds.at(-1) !== t) rounds.push(t);
    } else if (line.e === "anim" && line.a === rules.berserkerAttackSequence && rules.warbanderRoleOfNpc[actor?.id]) {
      fight.warbandLandings.push({ from: t, to: t + rules.berserkerLandsAfter });
    } else if (line.e === "proj" && line.to?.k === "me" && rules.isWarbandProjectile(line)) {
      fight.warbandLandings.push({ from: t, to: t + rules.landsAfter(line) });
    } else if (line.e === "hit" && line.who?.k === "me" && rules.attackHitsplatTypes.includes(line.type)) {
      (fight.hits.get(t) ?? fight.hits.set(t, []).get(t)).push(line.amount);
    } else if (line.e === "say" && actor === fight.boss && actor) {
      fight.says.push({ t, text: line.text });
    } else if (line.e === "chat" && parryLine.test(line.text)) {
      fight.parries.push(t);
    } else if (line.e === "gfx" && line.id === colosseumSpotAnimIds.sunfireLightning) {
      fight.strikes.push({ t, tile: toLocal(line) });
    } else if (line.e === "gfx" && colosseumSpotAnimIds.solMelee.includes(line.id)) {
      landings.add(t);
    } else if (line.e === "tick") {
      fight.playerTiles.set(t, toLocal(line.me.tile));
      for (const npc of line.npcs ?? []) {
        const seen = byIndex.get(npc.who?.i);
        if (!seen) continue;
        seen.tiles.set(t, toLocal(npc.tile));
        if (npc.hp) seen.bars.set(t, npc.hp);
      }
    }
  }
  for (const landing of landings) {
    const t = landing - rules.groundAttackTicks;
    const before = fight.launches.findLastIndex((launch) => launch.t <= t);
    if (before >= 0 && fight.launches[before].t < t) fight.launches.splice(before + 1, 0, { t, action: fight.launches[before].action });
  }
  return fight;
}

const lastUpTo = (ticks, at) => ticks.filter((t) => t <= at).at(-1);

// A crystal at `at`: where it is on its edge, where it goes next and when.
function readCrystal({ tiles, spawnTick }, at, lastFire, resumeAfterFireTicks) {
  const position = tiles.get(at);
  const index = beamCrystalEdges.findIndex(({ edge, fixed }) => position[edge === "north" || edge === "south" ? 1 : 0] === fixed);
  const { edge, from } = beamCrystalEdges[index];
  const along = ([x, y]) => (edge === "north" || edge === "south" ? x : y);
  const steps = [];
  let previous = tiles.get(spawnTick);
  for (let t = spawnTick + 1; t <= at; t++) {
    const tile = tiles.get(t) ?? previous;
    if (!same(tile, previous)) steps.push({ t, direction: Math.sign(along(tile) - along(previous)) });
    previous = tile;
  }
  const last = steps.at(-1);
  let nextStepTick = last ? last.t + 2 : spawnTick + (along(tiles.get(spawnTick)) === from ? 4 : 3);
  if (lastFire !== undefined && lastFire >= (last?.t ?? spawnTick)) nextStepTick = lastFire + resumeAfterFireTicks;
  // The first step is to the west or south (from the corner, the only way there is); every crystal turns after it.
  return { index, position, spawnTick, firstStepTaken: steps.length > 0, direction: steps.length === 0 ? -1 : steps.length === 1 ? 1 : last.direction, nextStepTick };
}

/**
 * The fight at `tick`, as SolHereditEncounter takes it, he having landed on `landed`:
 *   { takeover: { landedTick, boss: { position, hp }, phase, events, grapple, guaranteedMaxHitUntilTick, crystals,
 *     beams: { round?, prepared?, readyTick, firedTick }, playerTiles: [a tick before, now], strikes, pools,
 *     enrageSandTick, warbander, warbandHits: [{ tick, damage }] (on their way), totem }, notes }
 * Every tick in it is the run's (0 is `tick`). `events` are his attacks and changes of phase in order, for the
 * scheduler to count (bossAttacks.js, restoreSolAttackScheduler). A readyTick or an enrageSandTick of null, where the
 * recording ends before it shows, is the run's to draw.
 */
export function readSolTakeover({ tick }, { recording, toLocal, landed, pools, modifiers }, rules) {
  const fight = readSolFight(recording, landed, toLocal, rules);
  const { boss } = fight;
  if (fight.deathTick !== null && fight.deathTick <= tick) throw new RecordingError("boss-dead", { tick });
  const position = boss?.tiles.get(tick);
  if (!position) throw new RecordingError("boss-not-seen", { tick });
  const own = (t) => t - tick;
  const notes = [];

  const changes = fight.says.filter(({ text }) => solPhases.some(({ taunt }) => taunt === text)).map(({ t }) => t);
  const phaseAt = (t) => changes.filter((change) => change <= t).length;
  const isEnragedAt = (t) => phaseAt(t) >= solPhases.length;
  const phase = phaseAt(tick);
  const launches = fight.launches.filter(({ t }) => t <= tick);
  const events = [...changes.filter((t) => t <= tick).map((t) => ({ t, action: "phase" })), ...launches].sort((one, other) => one.t - other.t).map(({ t, action }) => ({ tick: own(t), action, phase: phaseAt(t) }));

  const grab = launches.filter(({ action }) => action === "grapple").at(-1);
  const isHeld = grab && tick < grab.t + grappleWindowTicks && !fight.parries.some((t) => t >= grab.t && t <= tick);
  const slot = isHeld ? grappleTargets.find(({ taunt }) => fight.says.some(({ t, text }) => t === grab.t && text === taunt))?.slot : undefined;
  // A parry on the very last tick makes the player's next hit his highest, if it comes in time.
  const parry = lastUpTo(fight.parries, tick);
  const isPerfect = parry !== undefined && launches.some(({ t, action }) => action === "grapple" && t + grappleWindowTicks === parry);
  const isOwed = isPerfect && !boss.hits.some(([t]) => t > parry && t <= tick);

  // The beams. A round is of the attack 3 ticks before its charge.
  const charged = lastUpTo(fight.charges, tick);
  const chargeTicksOf = (charge) => (isEnragedAt(charge - rules.beamPrepareLeadTicks) ? rules.beamChargeTicks.enraged : rules.beamChargeTicks.normal);
  const fireOf = (charge) => charge + chargeTicksOf(charge);
  const fired = fight.charges.map(fireOf).filter((t) => t <= tick).at(-1);
  // The next round, or, where the recording ends before it charges, the one his last phase begins on time.
  const ready = fired !== undefined && isEnragedAt(fired) ? fired + rules.enragedBeamCooldownTicks : undefined;
  const begun = ready === undefined ? undefined : fight.launches.find(({ t }) => t >= ready)?.t;
  const following = fight.charges.find((t) => t > tick) ?? (begun === undefined ? undefined : begun + rules.beamPrepareLeadTicks);
  const resumeTicks = fired === undefined ? 0 : rules.resumeAfterFireTicks(chargeTicksOf(fight.charges.find((charge) => fireOf(charge) === fired)));
  const alive = [...fight.crystals.values()].filter(({ spawnTick, goneTick }) => spawnTick <= tick && (goneTick === null || goneTick > tick));
  const crystals = alive.map((crystal) => readCrystal(crystal, tick, fired, resumeTicks)).sort((one, other) => one.index - other.index).map((crystal) => ({ ...crystal, spawnTick: own(crystal.spawnTick), nextStepTick: own(crystal.nextStepTick) }));
  const beams = { round: null, prepared: null, readyTick: null, firedTick: fired === undefined ? null : own(fired) };
  if (charged !== undefined && fireOf(charged) > tick) beams.round = { chargeTick: own(charged), chargeTicks: chargeTicksOf(charged) };
  else if (following !== undefined && following - rules.beamPrepareLeadTicks <= tick) beams.prepared = { chargeTick: own(following), chargeTicks: chargeTicksOf(following) };
  else if (following !== undefined) beams.readyTick = own(following - rules.beamPrepareLeadTicks);

  // The sand: the bursts of a new phase and the last phase's single strikes, pools 5 ticks after.
  const strikes = fight.strikes.filter(({ t }) => t <= tick && t > tick - rules.sandPoolTicks).map(({ t, tile }) => ({ tick: own(t), tile }));
  let enrageSandTick = null;
  if (phase >= solPhases.length) {
    // They come at a steady beat, but one on sand that burns already or outside the arena shows nothing: any that shows
    // tells the beat, before it back to the first.
    const seen = fight.strikes.find(({ t }) => t > changes.at(-1) + 1)?.t;
    const every = rules.enrageSandIntervalTicks;
    if (seen !== undefined) {
      const first = seen - every * Math.max(0, Math.floor((seen - changes.at(-1) - rules.enrageSandFirstTicks) / every));
      enrageSandTick = own(first + every * Math.max(0, Math.floor((tick - first) / every) + 1));
    }
  }

  const has = (minion) => minion.spawnTick <= tick && (minion.goneTick === null || minion.goneTick > tick) && minion.tiles.has(tick);
  const warbander = fight.minions.filter((minion) => rules.warbanderRoleOfNpc[minion.id] && has(minion)).at(-1);
  const totems = fight.minions.filter((minion) => minion.id === rules.totemNpcTypeId && minion.spawnTick <= tick);
  if (modifiers.bees && tick - landed >= rules.beesSpawnTick) notes.push("bees-restarted");
  if (totems.some(has)) notes.push("totem-restarted");
  return {
    takeover: {
      landedTick: own(landed),
      boss: { position, hp: hitpointsAt(boss, tick, landed, rules.maxHp) },
      phase,
      events,
      grapple: slot ? { slot, startTick: own(grab.t) } : null,
      guaranteedMaxHitUntilTick: isOwed ? own(parry) + rules.guaranteedMaxHitTicks : null,
      crystals,
      beams,
      playerTiles: [fight.playerTiles.get(tick - 1) ?? null, fight.playerTiles.get(tick)],
      strikes,
      pools,
      enrageSandTick,
      warbander: warbander ? { role: rules.warbanderRoleOfNpc[warbander.id], position: warbander.tiles.get(tick), spawnTick: own(warbander.spawnTick), hp: hitpointsAt(warbander, tick, tick, rules.warbanderHitpoints(rules.warbanderRoleOfNpc[warbander.id])) } : null,
      // The hit a warbander's attack came to; of two hitsplats on the tick the lesser, Sol's being the greater (inferred).
      warbandHits: fight.warbandLandings.filter(({ from, to }) => from <= tick && to > tick && fight.hits.has(to)).map(({ to }) => ({ tick: own(to), damage: Math.min(...fight.hits.get(to)) })),
      // One that stands is placed anew; one destroyed comes back in its time.
      totem: totems.length === 0 ? null : totems.some(has) ? { count: totems.length - 1, dueTick: 1 } : { count: totems.length, dueTick: own(totems.at(-1).goneTick) + rules.totemRespawnTicks },
    },
    notes,
  };
}

// His hitpoints: the damage he took, less a hitpoint back every 100 ticks, kept to what his bar can stand for.
// OBS: a bar of width w shows 1 + (w - 1) x hitpoints / most, rounded down.
function hitpointsAt({ hits, bars }, tick, from, most) {
  let left = most;
  for (const [t, amount] of hits) if (t <= tick) left = Math.min(most, left - amount);
  left = Math.min(most, left + Math.floor(Math.max(0, tick - from - 1) / 100));
  const [shown, width] = bars.get(tick) ?? [];
  if (shown > 0 && width > 1) {
    const least = Math.ceil(((shown - 1) * most) / (width - 1));
    left = Math.min(Math.max(left, least), Math.max(least, Math.ceil((shown * most) / (width - 1)) - 1));
  }
  return Math.min(most, Math.max(1, left));
}
