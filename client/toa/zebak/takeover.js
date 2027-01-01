// Zebak's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that takes it
// over there (engine/recordingTakeover.js): readZebakTakeover returns the state that ZebakEncounter.restore puts back.
// Every tick in it is the run's own: 0 is the tick taken over, those before it are negative.
//
// What the recording shows of him (OBS, 24 recordings of 18 raids of teams of 1 to 3, path levels 0 to 4, game revision 243):
//   the raid         varbits: the raid level, the path level, and his hitpoints with their most, which are the team's
//                    (the run has the solo's, the same share of them). The invocations show in what he does.
//   his spits        the pot's projectile (its animation is not sent again while it plays)
//   his specials     what he spits out: rocks and jugs for a roar, jugs alone for the waves. He is animated a tick after
//                    the special starts, and the throw leaves on that tick or the next.
//   his blood spells the hands' graphic; clouds or a barrage 3 ticks later
//   the arena        rocks, jugs, clouds and waves are NPCs, the pools are objects
// Not carried: the bleed of a bite and its trail, the player's own pushes and shots at a jug on their way.
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";
import { mapSquare, thresholds, soloZebakHitpoints, configure } from "./rules.js";
import { roarWindupTick, roarSpecialRecovery, roarTicks, specialThrow } from "./timing.js";

const forms = { normal: 11730, enraged: 11732 };
const npcKinds = { 11735: "jug", 11736: "jug", 11737: "rock", 11738: "wave", 11739: "wave", 11742: "cloud", 11743: "cloud" };
const movingJug = 11736, bloodyWave = 11739, thinnedCloud = 11743;
const isPool = (id) => id >= 45570 && id <= 45576;
const varbits = { hp: 6099, maxHp: 6100, raid: 14380, path: 14376 };
const started = /^Challenge started: Zebak/;
const pots = { 2176: "magic", 2177: "magic", 2178: "range", 2179: "range" };
const thrown = { 2172: "rock", 2173: "jug", 1555: "acid", 2194: "acid" }; // special-layouts.js: 1555 spreads
const spreadingPool = 1555, scatteredPool = 2194;
const throwing = [9624, 9626], bites = [9620, 9622], roar = 9628;
const bloodHands = 377, leftHand = [21, 34]; // native.js: castBloodSpell
const ownHitsplatTypes = [12, 16, 43]; // RuneLite's HitsplatID: BLOCK_ME, DAMAGE_ME and DAMAGE_MAX_ME
const protects = { magic: "PROTECT_FROM_MAGIC", range: "PROTECT_FROM_MISSILES" };
const firstSpitAfter = 10; // OBS (24 of 24): from "Challenge started"
const bloodSpellAfter = 3; // native.js: castBloodSpell
const jugPushTiles = 8; // OBS (11 of 11 that met nothing on their way)
const crest = { columns: [19, 39], shores: { 21: 1, 43: -1 }, rows: 24 }; // phases.js: crestColumns, crestShore
const waterLanes = { 45: 1, 20: -1 }; // phases.js: swim
const wavesOver = 54; // phases.js: waveTicks
const spitsAgainAfterWaves = 33; // native.js: processNpcTick

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

export function zebakKindOf({ me, npcs }) {
  const inRoom = Boolean(me?.tile) && Math.floor(me.tile.x / 64) === mapSquare.x && Math.floor(me.tile.y / 64) === mapSquare.y;
  return inRoom && (npcs ?? []).some(({ id }) => id === forms.normal || id === forms.enraged) ? "zebak" : null;
}

/**
 * Everything the recording has of the fight that is on at `tick`, what comes after it too: some of what was so by then
 * shows only later. A recording may have two (a fight lost and begun again).
 * (tools/check-recording-takeover.mjs reads the game's turns with it.)
 */
export function readZebakFight(recording, tick, toLocal) {
  const starts = recording.lines.filter(({ e, text }) => e === "chat" && started.test(text)).map(({ t }) => t);
  const from = starts.filter((t) => t <= tick).at(-1) ?? -Infinity;
  const until = starts.find((t) => t > Math.max(tick, from, starts[0] ?? 0)) ?? Infinity;
  const fight = { startedAt: starts.find((t) => t >= from) ?? null, enragedAt: null, deadAt: null, spits: [], animations: [], specials: [], casts: [], roars: [], pools: [], npcs: [], hits: new Map(), ticks: new Map(), scattered: [], raid: null, path: null };
  const standing = new Map(), pools = new Map();
  let hp = null, maxHp = null;
  const special = (t) => fight.specials.find((each) => each.thrownAt === t) ?? fight.specials[fight.specials.push({ thrownAt: t, throws: [] }) - 1];
  for (const line of recording.lines) {
    const { t, e, who } = line;
    if (t >= until) break;
    if (e === "var") {
      if (line.varbit === varbits.hp) hp = line.value;
      if (line.varbit === varbits.maxHp) maxHp = line.value;
      if (line.varbit === varbits.raid) fight.raid = line.value;
      if (line.varbit === varbits.path) fight.path = line.value;
      continue;
    }
    if (t < from) continue;
    const isHim = who?.k === "npc" && Object.values(forms).includes(who.id);
    if (e === "proj") {
      const to = line.target && toLocal(line.target);
      if (pots[line.id] && fight.spits.at(-1)?.t !== t) fight.spits.push({ t, style: pots[line.id], lands: t + 2 * Math.round((line.endCycle - line.c) / 30) });
      else if (thrown[line.id] && to && line.startHeight > 0) special(t).throws.push({ kind: thrown[line.id], position: to, spotAnimId: line.id, spread: line.id === spreadingPool });
      else if (line.id === scatteredPool && to) fight.scattered.push({ from: toLocal(line.start), to, t });
    } else if (e === "gfx" && line.id === bloodHands && same(toLocal(line), leftHand)) {
      fight.casts.push({ t, clouds: null });
    } else if (e === "anim" && isHim) {
      if (line.a === roar) fight.roars.push(t);
      if (throwing.includes(line.a)) fight.animations.push(t);
      if (bites.includes(line.a)) fight.spits.push({ t, style: "bite", lands: t });
    } else if (e === "npc_changed" && who?.id === forms.enraged) {
      fight.enragedAt ??= t;
    } else if (e === "death" && isHim) {
      fight.deadAt ??= t;
    } else if (e === "npc_spawn" && npcKinds[who?.id]) {
      const npc = { kind: npcKinds[who.id], index: who.i, at: t, goneAt: null, brokenAt: null, isBloody: who.id === bloodyWave, isThinned: who.id === thinnedCloud, lost: [], track: new Map() };
      standing.set(who.i, npc);
      fight.npcs.push(npc);
      npc.track.set(t, { tile: toLocal(line.tile), id: who.id });
    } else if (e === "npc_changed" && standing.has(who?.i) && who.id === bloodyWave) {
      standing.get(who.i).bloodyAt = t;
    } else if ((e === "npc_gone" || e === "death") && standing.has(who?.i)) {
      const npc = standing.get(who.i);
      if (e === "death") npc.brokenAt ??= t;
      else {
        npc.goneAt = t;
        standing.delete(who.i);
      }
    } else if (e === "obj" && isPool(line.id)) {
      const pool = { tile: toLocal(line), at: t, goneAt: null };
      if (!pools.has(String(pool.tile))) fight.pools.push(pool), pools.set(String(pool.tile), pool);
    } else if (e === "obj_gone" && isPool(line.id)) {
      const pool = pools.get(String(toLocal(line)));
      if (pool) pool.goneAt = t;
      pools.delete(String(pool?.tile));
    } else if (e === "hit") {
      if (who?.k === "me" && ownHitsplatTypes.includes(line.type)) (fight.hits.get(t) ?? fight.hits.set(t, []).get(t)).push(line.amount);
      if (standing.has(who?.i)) standing.get(who.i).lost.push({ t, amount: line.type === healHitsplatType ? -line.amount : line.amount });
    } else if (e === "tick") {
      if (!(line.npcs ?? []).some((npc) => Object.values(forms).includes(npc.who?.id))) continue;
      fight.ticks.set(t, { player: toLocal(line.me.tile), prayers: line.me.prayers ?? [], share: maxHp > 0 && hp > 0 && t >= (fight.startedAt ?? 0) ? Math.min(1, hp / maxHp) : null, maxHp });
      for (const npc of line.npcs) standing.get(npc.who?.i)?.track.set(t, { tile: toLocal(npc.tile), id: npc.who.id });
    }
  }
  fight.specials = fight.specials.filter(({ throws }) => throws.some(({ kind }) => kind !== "acid"));
  fight.specials.forEach((each, i) => {
    each.kind = each.throws.some(({ kind }) => kind === "rock") ? "roar" : "waves";
    each.start = (fight.animations.filter((t) => t === each.thrownAt - 1 || t === each.thrownAt).at(-1) ?? each.thrownAt) - 1;
    each.iteration = fight.specials.slice(0, i).filter(({ kind }) => kind === each.kind).length;
    each.landsAt = each.thrownAt + specialThrow.solidLandingTick - 1;
    each.roarAt = each.kind === "roar" ? fight.roars.find((t) => t > each.start && t < (fight.specials[i + 1]?.start ?? Infinity)) ?? null : null;
  });
  const clouds = fight.npcs.filter(({ kind }) => kind === "cloud");
  for (const cast of fight.casts) {
    const due = cast.t + bloodSpellAfter;
    if (clouds.some(({ at }) => at === due)) cast.clouds = true;
    else if (due <= recording.lastTick) cast.clouds = false;
  }
  return fight;
}

// The invocations of the raid, by what he did in the whole recording of the fight.
function readMechanics(fight) {
  const blood = fight.casts.length > 0;
  const clouds = fight.npcs.some(({ isThinned }) => isThinned);
  const sources = fight.specials.flatMap(({ throws, landsAt }) => throws.filter(({ spread }) => spread).map(({ position }) => ({ position, landsAt })));
  const upset = fight.pools.some(({ tile, at }) => {
    const near = sources.filter(({ landsAt }) => at > landsAt && at <= landsAt + 3).map(({ position }) => far(position, tile));
    return near.length > 0 && Math.min(...near) === 2;
  });
  // Quiet Prayers: a spit prayed against still hits.
  const prayed = fight.spits.filter(({ style, lands }) => protects[style] && fight.ticks.get(lands)?.prayers.includes(protects[style]) && fight.ticks.get(lands - 1)?.prayers.includes(protects[style]) && fight.hits.get(lands)?.length === 1);
  const quiet = prayed.length > 0 && prayed.filter(({ lands }) => fight.hits.get(lands)[0] > 0).length * 2 > prayed.length;
  const flags = { blood, clouds, upset, quiet };
  const path = Math.min(6, fight.path ?? 0);
  const { raid } = configure({ ...flags, path });
  return { ...flags, path, other: Math.max(0, Math.floor(((fight.raid ?? 0) - raid) / 5) * 5) };
}

// The crests: the waves that rose on one tick, { at, direction, gap, waves }.
function readCrests(fight, gapWidth) {
  const crests = [];
  for (const wave of fight.npcs.filter(({ kind }) => kind === "wave")) {
    const { tile: [, y] } = wave.track.get(wave.at);
    const crestOf = crests.find(({ at }) => at === wave.at) ?? crests[crests.push({ at: wave.at, direction: crest.shores[y] ?? 1, waves: [] }) - 1];
    crestOf.waves.push(wave);
  }
  for (const each of crests) {
    const columns = each.waves.map((wave) => wave.track.get(wave.at).tile[0]);
    each.gap = crest.columns[0];
    while (columns.includes(each.gap)) each.gap++;
    each.gapWidth = gapWidth;
  }
  return crests;
}
const passesAt = ({ at, direction, gap, gapWidth }, [x, y]) => {
  const rows = (y - (direction > 0 ? 21 : 43)) * direction;
  return rows > 0 && rows <= crest.rows && !(x >= gap && x < gap + gapWidth) ? at + rows : null;
};

const at = (npc, tick) => npc.track.get(tick) ?? [...npc.track].filter(([t]) => t <= tick).at(-1)[1];

// A pushed jug's step and the tiles it still has to go.
function pushOf(jug, tick) {
  if (at(jug, tick).id !== movingJug) return null;
  let first = tick;
  while (jug.track.get(first - 1)?.id === movingJug) first--;
  const stepAfter = (t) => jug.track.get(t) && jug.track.get(t + 1) && [0, 1].map((axis) => jug.track.get(t + 1).tile[axis] - jug.track.get(t).tile[axis]);
  let step = null, moved = 0, left = 0;
  for (let t = first; t < tick; t++) {
    const each = stepAfter(t);
    if (each?.some(Boolean)) (step = each), moved++;
  }
  // (It is a moving jug from the tick it is pushed, and takes its first step on the next.)
  if (first > jug.at && stepAfter(first - 1)?.some(Boolean)) (step ??= stepAfter(first - 1)), moved++;
  let t = tick;
  for (; jug.track.get(t + 1)?.id === movingJug; t++) if (stepAfter(t)?.some(Boolean)) (step ??= stepAfter(t)), left++;
  const isSeenToStop = jug.track.has(t + 1);
  return step && { step, remaining: isSeenToStop ? left : Math.max(left + 1, jugPushTiles - moved) };
}

// A cloud, with what its touches so far have it do (phases.js: clouds, resolveCloudContact).
function cloudOf(cloud, tick, fight, own) {
  const max = cloud.isThinned ? 30 : 25; // phases.js: summonClouds
  const state = { tile: at(cloud, tick).tile, at: own(cloud.at), maxHp: max, aggro: far(cloud.track.get(cloud.at).tile, fight.ticks.get(cloud.at)?.player ?? [0, 0]) <= 15 };
  let rests = -Infinity, due = null, hp = max;
  for (let t = cloud.at; t <= tick; t++) {
    for (const { amount } of cloud.lost.filter((each) => each.t === t)) hp = Math.max(0, Math.min(max, hp - amount));
    if (hp === 0) return { ...state, hp, diedAt: own(t) };
    const seen = fight.ticks.get(t);
    const [x, y] = at(cloud, t).tile;
    const size = cloud.isThinned ? 1 : 2; // phases.js: spawn
    if (!seen || !state.aggro || t - cloud.at < 3 || t <= rests) continue;
    if (seen.player[0] < x || seen.player[0] >= x + size || seen.player[1] < y || seen.player[1] >= y + size) continue;
    [due, rests] = [t + 1, t + 2];
  }
  return { ...state, hp, contactDue: due === null ? null : own(due), restsUntil: due === null ? null : own(rests) };
}

/** The fight at `tick` for the run: { takeover, notes } (ZebakEncounter.restore takes `takeover`). */
export function readZebakTakeover({ tick }, { recording, toLocal }) {
  const fight = readZebakFight(recording, tick, toLocal);
  if (fight.deadAt !== null && fight.deadAt <= tick) throw new RecordingError("boss-dead", { tick });
  if (!fight.ticks.has(tick)) throw new RecordingError("boss-not-seen", { tick });
  const own = (t) => t - tick;
  const upTo = (list, of = ({ t }) => t) => list.filter((each) => of(each) <= tick);
  const notes = [];
  const mechanics = readMechanics(fight);
  const settings = configure(mechanics);
  if (settings.blood) notes.push("arterial-spray");
  const now = fight.ticks.get(tick);
  const enraged = fight.enragedAt !== null && fight.enragedAt <= tick;

  // --- his turns ---
  const specials = upTo(fight.specials, ({ start }) => start);
  const spits = upTo(fight.spits);
  const spitsEnraged = enraged ? spits.filter(({ t }) => t >= fight.enragedAt) : [];
  let attackAt = fight.startedAt === null ? null : fight.startedAt + firstSpitAfter;
  const lastSpit = spits.at(-1), lastSpecial = specials.at(-1);
  if (lastSpit) attackAt = lastSpit.t + (spitsEnraged.length > 1 ? settings.enragePeriod : settings.period);
  // OBS (path levels 2 to 4): in the waves he spits every period from the 16th tick to the 28th, and again on the 33rd.
  if (lastSpecial?.kind === "waves" && !enraged && lastSpit.t > lastSpecial.start + 23 && lastSpit.t < lastSpecial.start + spitsAgainAfterWaves) attackAt = lastSpecial.start + spitsAgainAfterWaves;
  if (lastSpecial && !(lastSpit?.t > lastSpecial.start)) attackAt = lastSpecial.start + (lastSpecial.kind === "roar" ? roarSpecialRecovery : settings.period);
  if (enraged && spitsEnraged.length === 0) attackAt = Math.min(attackAt, fight.enragedAt + settings.period);

  // --- his specials ---
  const turned = (kind) => (kind === "roar" ? "waves" : "roar");
  const lowest = Math.min(1, ...[...fight.ticks].filter(([t]) => t <= tick).map(([, { share }]) => share ?? 1));
  let next = lastSpecial ? turned(lastSpecial.kind) : fight.specials[0]?.kind ?? null;
  if (next === null) notes.push("first-special-drawn");
  const queue = [];
  let crossed = specials.length;
  // OBS (12 of 68 specials started from 85.01 to 85.99, 70.01 to 70.99, ... of a hundred): a threshold counts in whole hundredths.
  while (next !== null && crossed < thresholds.length && Math.floor(lowest * 100 + 1e-9) <= thresholds[crossed]) {
    if (!enraged) queue.push(next);
    next = turned(next);
    crossed++;
  }
  // OBS (50 of 50 specials that followed another): never sooner than two spits after the one before, three at path level 4,
  // however long his hitpoints have called for it. The simulator starts it at once.
  const spitsBetween = settings.path >= 4 ? 3 : 2;
  const lastOver = !lastSpecial ? null : lastSpecial.kind === "roar" ? (lastSpecial.roarAt ?? lastSpecial.start + roarWindupTick(settings.period, lastSpecial.iteration > 0)) + roarTicks.over : lastSpecial.start + spitsAgainAfterWaves;
  let active = null;
  if (lastSpecial && !enraged) {
    const { kind, start, iteration, landsAt, roarAt, throws } = lastSpecial;
    const secondRoar = kind === "roar" && iteration > 0;
    // The run roars on the recording's tick: its special starts as long before it as the simulator has it.
    const begins = roarAt === null ? start : roarAt - roarWindupTick(settings.period, secondRoar);
    const over = kind === "roar" ? begins + roarWindupTick(settings.period, secondRoar) + roarTicks.over : start + wavesOver;
    if (tick < over) {
      active = {
        kind, start: own(begins), direction: iteration % 2 ? -1 : 1, secondRoar, throwDelay: landsAt - begins - specialThrow.solidLandingTick,
        // OBS: the rocks land a tick or two before the rest.
        throws: landsAt > tick ? throws.filter(({ kind: thrownKind, position }) => thrownKind !== "rock" || !fight.npcs.some((npc) => npc.kind === "rock" && npc.at <= tick && npc.at > start && same(npc.track.get(npc.at).tile, position))) : null,
        acidSpread: fight.scattered.filter(({ t, to }) => t <= tick && t >= landsAt && fight.pools.some((pool) => same(pool.tile, to) && pool.at > tick && pool.at <= t + 3))
          .map(({ from, to }) => ({ from, to, travelTicks: fight.pools.find((pool) => same(pool.tile, to) && pool.at > tick).at - landsAt })),
      };
    }
  }

  // --- his blood spells ---
  // Which of the three is next (native.js: the clouds, then two barrages), by a cast of clouds before or after it.
  const cast = upTo(fight.casts).length;
  const seenClouds = fight.casts.findIndex(({ clouds }) => clouds);
  const spellOf = (i) => (seenClouds >= 0 ? (i - seenClouds + 3 * fight.casts.length) % 3 : i % 3);
  if (settings.blood && seenClouds < 0) notes.push("blood-spell-order");
  const lastCast = fight.casts[cast - 1], nextCast = fight.casts[cast];
  const bloodEvery = lastCast && fight.enragedAt !== null && lastCast.t >= fight.enragedAt ? 8 : 6; // native.js: castBloodSpell
  // Where the count stands: the next cast comes with the spit or special it came with. (OBS: the game's gaps between
  // casts fit no count through the specials.)
  const isDuringSpecial = (t) => fight.specials.some(({ kind, start, roarAt }) => t > start && t < (kind === "roar" ? (roarAt ?? start + 34) + roarTicks.over : start + wavesOver) && t < (fight.enragedAt ?? Infinity));
  const turns = [...fight.spits.filter(({ t }) => !isDuringSpecial(t)).map(({ t }) => t), ...fight.specials.map(({ start }) => start)];
  const between = (a, b) => turns.filter((t) => t > a && t <= b).length;
  const autoCount = nextCast ? Math.max(0, bloodEvery - Math.max(1, between(tick, nextCast.t))) : Math.min(bloodEvery - 1, between(lastCast?.t ?? -Infinity, tick));
  const spells = upTo(fight.casts).map((each, i) => ({ t: own(each.t + bloodSpellAfter), clouds: each.clouds ?? spellOf(i) === 0 })).filter(({ t }) => t > 0);

  // --- on its way to the player ---
  const flights = [];
  for (const { t, style, lands } of spits) {
    if (lands <= tick) continue;
    const hits = fight.hits.get(lands);
    const isPrayed = [lands - 1, lands].some((each) => fight.ticks.get(each)?.prayers.includes(protects[style]));
    // What it hit, where the recording tells: alone on its tick, and not prayed against. Else the run rolls it.
    flights.push({ at: own(t), style, lands: own(lands), damage: hits?.length === 1 && !isPrayed ? hits[0] : null });
  }

  // --- the arena ---
  const crests = readCrests(fight, settings.gap);
  const there = fight.npcs.filter((npc) => npc.at <= tick && (npc.goneAt === null || npc.goneAt > tick));
  const of = (kind) => there.filter((npc) => npc.kind === kind);
  const lostBy = ({ lost }) => lost.filter(({ t }) => t <= tick).reduce((sum, { amount }) => sum + amount, 0);
  const acid = fight.pools.filter((pool) => pool.at <= tick && (pool.goneAt === null || pool.goneAt > tick)).map((pool) => {
    const passes = crests.map((each) => passesAt(each, pool.tile)).filter((t) => t !== null && t > pool.at);
    // A pool that a crest has washed over goes with the crest it went with, or outlasts those it outlasted.
    const left = passes.filter((t) => t > tick && t <= (pool.goneAt ?? recording.lastTick));
    return { tile: pool.tile, crests: passes.some((t) => t <= tick) ? left.length + (left.length > 0 && left.at(-1) === pool.goneAt ? 0 : 1) : null };
  });
  const lane = waterLanes[now.player[1]];
  let entered = tick;
  while (lane && fight.ticks.get(entered - 1)?.player[1] === now.player[1]) entered--;
  const before = fight.ticks.get(tick - 1)?.player, after = fight.ticks.get(tick + 1)?.player;
  const rows = before ? now.player[1] - before[1] : 0;

  return {
    takeover: {
      mechanics, hp: Math.max(1, Math.ceil((now.share ?? 1) * soloZebakHitpoints(settings.raid, settings.path))),
      attackAt: attackAt === null ? null : own(attackAt), enraged, firstEnragedAttack: enraged && spitsEnraged.length === 0,
      specials: { next, crossed, queue, count: Object.fromEntries(["roar", "waves"].map((kind) => [kind, specials.filter((each) => each.kind === kind).length])), active,
        notBefore: lastOver === null ? null : own(lastOver + spitsBetween * settings.period - 3) },
      blood: { next: spellOf(cast), count: autoCount, every: bloodEvery, spells },
      flights, acid,
      rocks: of("rock").map((rock) => ({ tile: at(rock, tick).tile, hp: 150 - lostBy(rock) })),
      jugs: of("jug").map((jug) => ({ tile: at(jug, tick).tile, isBroken: jug.brokenAt !== null && jug.brokenAt <= tick, ...pushOf(jug, tick) })),
      clouds: of("cloud").map((cloud) => cloudOf(cloud, tick, fight, own)),
      crests: crests.filter(({ waves }) => waves.some((wave) => there.includes(wave))).map(({ at: rose, direction, gap, waves }) => ({
        at: own(rose), direction, gap, waves: waves.filter((wave) => there.includes(wave)).map((wave) => ({ tile: at(wave, tick).tile, isBloody: wave.isBloody || wave.bloodyAt <= tick })),
      })),
      // The splatters by the shore that have turned a wave (phases.js: shoreBlood).
      usedBlood: fight.npcs.filter((npc) => npc.bloodyAt <= tick).map((wave) => wave.track.get(wave.bloodyAt)?.tile).filter(Boolean),
      // (Out of it on the next tick: they had begun to climb.)
      water: lane ? { direction: lane, entered: own(entered), ...(after && after[1] !== now.player[1] ? { climbTick: 1 } : {}) } : null,
      // Moved further than a run goes: a wave threw them there.
      thrown: Math.abs(rows) > 2 && !lane ? [now.player[0], now.player[1] - Math.sign(rows)] : null, rows,
      // The tile of their last step: a run goes diagonally first.
      cameFrom: !before || same(before, now.player) || far(before, now.player) > 2 ? null : far(before, now.player) === 1 ? before : before.map((value, axis) => value + Math.sign(now.player[axis] - value)),
    },
    notes,
  };
}
