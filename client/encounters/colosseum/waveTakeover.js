// A wave of the Fortis Colosseum as a recording has it in the middle of its fight, for takeover.js: where each
// monster stands, its hitpoints, when it may attack next and what it keeps between its attacks. Read from:
//
//   the tiles        the "tick" lines: an NPC's south-west tile
//   the hitpoints    its hitsplats less its heals, kept to what its health bar shows on the tick
//   the attacks      OBS, 22 recorded runs: a shaman's, a colossus's and a manticore's by the projectile that leaves
//                    its footprint; a javelin thrown high by its sequence; a jaguar's and a minotaur's (its heal
//                    too) by their sequence, which the game sends again only once it has ended, so a frame that
//                    starts over counts as well
//   a manticore      OBS: its charge sequence starts 6 ticks before the first orb leaves, and the orbs it holds are
//                    spot animations on it, each at its place's height. The order is settled as the charge begins
//                    and shows 5 to 7 ticks later, so what shows in the ticks after is read too
//   the warband      attacks on fixed ticks from its spawn (OBS, 367 of 367: 3, 4 and 5 ticks, then every 6)
//   what is due      a dead monster leaves on the tick of its "npc_gone" line, and with Volatility explodes then
//
// What is on its way to the player was settled as it left him no time to answer: the hit it came to is the recording's,
// a few ticks on, and lands on its tick. A javelin thrown high comes down on its tile, for the player to leave.
import { healHitsplatType } from "../../engine/gameRecording.js";

/** The modifiers whose state of a wave under way is not read: with one of them a wave restarts. */
const unreadModifiers = ["bees", "totemic"];
export const canResumeWave = (modifiers) => unreadModifiers.every((id) => !modifiers[id]);

// How far past the tick taken over the recording is read for what the game had settled by then: a charge's sequence
// comes 4 ticks after the charge began, its last orb 3 ticks later; a dead monster is gone within 6 ticks, and the
// longest flight at 15 tiles is 6.
const settledWithinTicks = 7;

/**
 * The lines of the wave placed on `placeTick`, up to a few ticks past `tick`: { monsters, landings, hits, javelinTiles,
 * playerTiles }.
 * A monster: { index, kind, spawnTick, spawnTile, tiles: Map(tick -> { tile, bar }), hits, attacks, highs, charges, throws,
 * orbs: Map(place -> [tick, style]), freezes, deathTick, goneTick }; `landings` are { from, to, kind, isHigh }:
 * what left on `from` for the player and lands on `to`; `hits` his hitsplats, tick -> [amount]; `javelinTiles` where
 * javelins thrown high are drawn coming down, [tick, tile].
 */
export function readWave(recording, placeTick, tick, { toLocal }, rules) {
  const monsters = [];
  const byIndex = new Map();
  const landings = [];
  const playerTiles = new Map();
  const hits = new Map();
  const javelinTiles = [];
  let weapon;
  let projectiles = [];
  const isOn = ({ x, y }, tile, size) => x >= tile.x && x < tile.x + size && y >= tile.y && y < tile.y + size;
  const attackBySequence = (monster, sequence, t) => {
    const action = rules.sequences[sequence];
    if (!action || monster.attacks.at(-1) === t || monster.charges.at(-1) === t) return;
    if (action.charge) {
      monster.charges.push(t);
      return;
    }
    if (monster.kind === "manticore") return; // its orbs tell
    monster.attacks.push(t);
    if (action.landsAfter > 0) landings.push({ from: t, to: t + action.landsAfter, kind: monster.kind, isHigh: action.isHigh === true });
  };
  for (const line of recording.lines) {
    if (line.e === "items" && line.which === "worn") weapon = line.items[rules.weaponSlot]?.[0];
    if (line.t < placeTick - 1) continue;
    if (line.t > tick + settledWithinTicks) break;
    const { t } = line;
    const monster = line.who?.k === "npc" ? byIndex.get(line.who.i) : undefined;
    if (line.e === "npc_spawn") {
      byIndex.delete(line.who?.i);
      const kind = rules.kindOfNpc[line.who?.id];
      if (!kind || !line.tile || t > tick) continue;
      const spawned = { index: line.who.i, kind, spawnTick: t, spawnTile: toLocal(line.tile), tiles: new Map(), hits: [], attacks: [], charges: [], throws: [], orbs: new Map(), freezes: [], deathTick: null, goneTick: null, frame: null };
      byIndex.set(line.who.i, spawned);
      monsters.push(spawned);
    } else if (line.e === "npc_gone" && monster) {
      monster.goneTick = t;
      byIndex.delete(line.who.i);
    } else if (line.e === "death" && monster) {
      monster.deathTick ??= t;
    } else if (line.e === "hit" && monster) {
      monster.hits.push([t, line.type === healHitsplatType ? -line.amount : line.amount]);
    } else if (line.e === "anim" && monster) {
      attackBySequence(monster, line.a, t);
    } else if (line.e === "spot" && monster) {
      for (const spot of line.spot ?? []) {
        const style = rules.orbStyleOfSpot[spot.id];
        const place = rules.orbHeights.indexOf(spot.h);
        if (style && place >= 0 && !monster.orbs.has(place)) monster.orbs.set(place, [t, style]);
        // A spot animation still playing is sent again with the next: its start tells it is the same one.
        if (spot.id === rules.freezeSpot && !monster.freezes.some((freeze) => freeze.start === spot.start)) monster.freezes.push({ t, start: spot.start, ticks: rules.freezeTicks(weapon) });
      }
    } else if (line.e === "hit" && line.who?.k === "me" && rules.attackHitsplatTypes.includes(line.type)) {
      (hits.get(t) ?? hits.set(t, []).get(t)).push(line.amount);
    } else if (line.e === "gfx" && line.id === rules.fallingJavelinSpot) {
      javelinTiles.push([t, toLocal(line)]);
    } else if (line.e === "proj" && line.to?.k === "me") {
      projectiles.push(line);
    } else if (line.e === "tick") {
      if (line.me?.tile) playerTiles.set(t, toLocal(line.me.tile));
      for (const npc of line.npcs ?? []) {
        const seen = byIndex.get(npc.who?.i);
        if (!seen) continue;
        const world = npc.tile ?? npc;
        seen.tiles.set(t, { tile: toLocal(world), world, bar: npc.hp ?? null });
        if (seen.frame && npc.a === seen.frame.a && npc.af < seen.frame.af) attackBySequence(seen, npc.a, t);
        seen.frame = { a: npc.a, af: npc.af };
      }
      for (const projectile of projectiles) {
        const kind = rules.kindOfProjectile[projectile.id] ?? null;
        landings.push({ from: projectile.t, to: projectile.t + rules.landsAfter(projectile), kind, isHigh: false });
        const thrower = [...byIndex.values()].find((candidate) => candidate.kind === kind && candidate.tiles.has(t) && isOn(projectile.start, candidate.tiles.get(t).world, rules.sizeOf(kind)));
        if (!thrower) continue;
        if (kind !== "manticore") thrower.attacks.push(projectile.t);
        // The three orbs of a throw leave a tick apart: the first is the throw.
        else if (!(projectile.t - thrower.throws.at(-1) < rules.orbHeights.length)) thrower.throws.push(projectile.t);
      }
      projectiles = [];
    }
  }
  return { monsters, landings, hits, javelinTiles, playerTiles };
}

const lastUpTo = (ticks, tick) => ticks.filter((t) => t <= tick).at(-1);

// When each manticore may throw next, at `at`, and whether its charge has begun: replayed as manticore.js plays it,
// a throw holding back every other that was ready, the charge's own sequence settling its tick where it was seen.
function readCharges(manticores, at, rules) {
  const next = new Map(manticores.map((manticore) => [manticore, null]));
  const events = manticores
    .flatMap((manticore) => [
      ...manticore.throws.filter((t) => t <= at).map((t) => ({ t, manticore, isThrow: true })),
      // A charge seen after `at` had begun by then if its first tick is no later.
      ...manticore.charges.filter((t) => t + rules.chargeSequenceTicksLeft - rules.chargeTicks <= at).map((t) => ({ t, manticore, isThrow: false })),
    ])
    .sort((event, other) => event.t - other.t);
  for (const { t, manticore, isThrow } of events) {
    next.set(manticore, t + (isThrow ? rules.chargeTicks : rules.chargeSequenceTicksLeft));
    if (!isThrow) continue;
    for (const [other, due] of next) if (other !== manticore && due !== null && t >= due && !(other.deathTick <= t && other.deathTick !== null)) next.set(other, t + rules.heldBackTicks);
  }
  return next;
}

// Its hitpoints: the damage it took, kept between the least and the most its bar can stand for.
// OBS: a bar of width w shows 1 + (w - 1) x hitpoints / most, rounded down.
function hitpointsAt(monster, at, most) {
  let left = most;
  for (const [t, amount] of monster.hits) if (t <= at) left = Math.min(most, left - amount);
  const [shown, width] = monster.tiles.get(at)?.bar ?? [];
  if (shown > 0 && width > 1) {
    const least = Math.ceil(((shown - 1) * most) / (width - 1));
    left = Math.min(Math.max(left, least), Math.max(least, Math.ceil((shown * most) / (width - 1)) - 1));
  }
  return Math.min(most, Math.max(1, left));
}

// The hits on their way to the player at `at`: { tick, damage, kind }, each the hitsplat it came to. Of the hitsplats of
// a tick the first are what left first (inferred); a hit that no hitsplat shows never came, as of a warbander that died.
// Null for one that lands after the recording ends. OBS: with Mantimayhem two projectiles leave for each orb, a hit each.
function readHitsInFlight({ landings, hits }, at, lastTick) {
  const inFlight = [];
  for (const to of new Set(landings.filter((landing) => landing.from <= at && landing.to > at && !landing.isHigh).map((landing) => landing.to))) {
    const dealt = [...(hits.get(to) ?? [])];
    for (const { from, kind } of landings.filter((landing) => landing.to === to && !landing.isHigh).sort((one, other) => one.from - other.from)) {
      const damage = dealt.shift();
      if (from > at) continue;
      if (to > lastTick) inFlight.push(null);
      else if (damage !== undefined) inFlight.push({ tick: to - at, damage, kind });
    }
  }
  return inFlight;
}

/**
 * The wave placed on `placeTick` as it stood at `tick`: { notes, fight }. Every tick in `fight` is the run's (0 is
 * `tick`):
 *   { placeTick, playerTileBeforePlacing,
 *     monsters: [{ kind, position, hp, spawnTick, spawnTile, isReinforcement, nextActionTick, attacks?, orbOrder?,
 *       charging?, volleyTick?, bound? }], and { kind, spawnTile, isReinforcement, isDead } for the dead, in no order yet
 *       (rules.orderMonsters),
 *     reinforcementsPlacedTick, hits: [{ tick, damage, kind }], highJavelins: [{ tile, landTick }] (on their way),
 *     explosions: [{ tick, position, kind }], clearedTick (the wave's completion, with none left to fight) }
 */
export function readWaveFight(recording, placeTick, at, { toLocal }, rules) {
  const wave = readWave(recording, placeTick, at, { toLocal }, rules);
  const { monsters, landings, javelinTiles, playerTiles } = wave;
  const notes = [];
  const hits = readHitsInFlight(wave, at, recording.lastTick);
  if (hits.includes(null)) notes.push("attack-in-flight");
  // OBS, 491 thrown high: where it comes down is drawn 3 ticks after the throw, and is the tile the player stood on at the
  // end of the tick after it. A recording that ends before it shows leaves the tile he was last seen on.
  const highJavelins = landings
    .filter((landing) => landing.isHigh && landing.from <= at && landing.to > at)
    .map(({ from, to }) => ({ tile: javelinTiles.find(([t]) => t === from + rules.fallingJavelinDrawnAfter)?.[1] ?? playerTiles.get(from + 1) ?? playerTiles.get(from), landTick: to - at }));
  const here = monsters.filter((monster) => monster.spawnTick <= at);
  const isDead = (monster) => monster.deathTick !== null && monster.deathTick <= at;
  const goneTickOf = (monster) => monster.goneTick ?? monster.deathTick + rules.deathTicksOf(monster.kind) + 1;
  const living = here.filter((monster) => !isDead(monster) && monster.tiles.has(at));
  const nextThrow = readCharges(here.filter((monster) => monster.kind === "manticore"), at, rules);
  const state = living.map((monster) => {
    const { kind, spawnTick } = monster;
    const read = {
      kind,
      position: monster.tiles.get(at).tile,
      spawnTile: monster.spawnTile,
      hp: hitpointsAt(monster, at, rules.hitpointsOf(kind)),
      spawnTick: spawnTick - at,
      isReinforcement: spawnTick > placeTick,
    };
    if (kind === "manticore") {
      const due = nextThrow.get(monster);
      read.nextActionTick = (due ?? spawnTick + rules.firstAttackDelayTicks) - at;
      read.charging = due !== null;
      // Its second and third orb leave on the ticks after the first.
      const thrown = lastUpTo(monster.throws, at);
      if (at - thrown < rules.orbHeights.length - 1) read.volleyTick = thrown - at;
      const order = rules.orbHeights.map((_, place) => monster.orbs.get(place)?.[1] ?? null);
      // Two orbs tell the third.
      const unseen = order.indexOf(null);
      if (unseen >= 0 && order.filter(Boolean).length === order.length - 1) order[unseen] = Object.values(rules.orbStyleOfSpot).find((style) => !order.includes(style));
      read.orbOrder = read.charging && !order.includes(null) ? order : null;
      if (read.charging && !read.orbOrder) notes.push("orb-order-drawn");
    } else if (rules.monsterKinds.includes(kind)) {
      const last = lastUpTo(monster.attacks, at);
      read.nextActionTick = (last === undefined ? spawnTick + rules.firstAttackDelayTicks : last + rules.attackSpeedOf(kind)) - at;
      if (kind === "javelin") read.attacks = monster.attacks.filter((t) => t <= at).length;
    }
    // A cast on a monster already bound does nothing.
    let bound = null;
    for (const { t, ticks } of monster.freezes) if (t <= at && !(bound && t < bound.untilTick + rules.bindImmunityTicks)) bound = { fromTick: t + 1, untilTick: t + 1 + ticks };
    if (bound && bound.untilTick > at) read.bound = { fromTick: bound.fromTick - at, untilTick: bound.untilTick - at };
    return read;
  });
  const dying = here.filter((monster) => isDead(monster) && goneTickOf(monster) > at);
  const reinforcements = here.filter((monster) => monster.spawnTick > placeTick);
  return {
    notes: [...new Set(notes)],
    fight: {
      placeTick: placeTick - at,
      playerTileBeforePlacing: playerTiles.get(placeTick - 1) ?? null,
      monsters: [...state, ...here.filter((monster) => !living.includes(monster)).map(({ kind, spawnTile, spawnTick }) => ({ kind, spawnTile, isReinforcement: spawnTick > placeTick, isDead: true }))],
      reinforcementsPlacedTick: reinforcements.length > 0 ? reinforcements[0].spawnTick - at : null,
      hits: hits.filter(Boolean),
      highJavelins,
      explosions: dying.map((monster) => ({ tick: goneTickOf(monster) - at, position: monster.tiles.get(at)?.tile ?? monster.spawnTile, kind: monster.kind })),
      clearedTick: state.length === 0 ? Math.max(1, ...dying.map((monster) => goneTickOf(monster) - at)) : null,
    },
  };
}
