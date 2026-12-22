// Ocellus's fight read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that takes
// it over there (engine/recordingTakeover.js). What is read is not each part of his state at that tick but the last
// point where all of it is known, and what the game drew since; the run catches up from there by the encounter's own
// rules (rehearsal.js has the shape of what this returns).
//
// What the recording shows of him (OBS, 24 recorded raids of teams of 2 to 6; the ids are ids.js's):
//   where he is      his tile on every tick; the two counters of the game's bar over the screen (varbits 6099 and 6100)
//                    his hitpoints and their most, which are the team's: the run has the solo's, the same share of them
//   his first phase  he sets off with a sequence (14806); a quadrant's first crack shows on the tick he starts to gather,
//                    and each crack's graphics are its tiles; the centre's first two cracks tell the way he faces
//   the Blade        the border's portals that open tell a set's quadrant and its gaps, which tell the pattern
//   his third phase  the graphics of a sweep and of Insolence tell where each went; his specials by sequence or line
//   his fourth       the fragment's graphic, and the Void Blast's on him
//   his void bombs   NPCs of their own
//   the healing      a block's charges are spent with a heal hitsplat on the player
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";
import { npcTypeIds, seqIds, voidSeqs, curseSpots, spotAnims, voidSpots, voidLocs, portalLocs, censers, censerCorners, censerSeqs, censerTicks, empowerTicks, voidBombs, voidVine, mapSquare, quadrants, sameTile, isFloor, floorBounds } from "./ids.js";
import { gapPatterns, borderPortal } from "./bladePhase.js";
import { islandOf, sweepTiles, insolenceTiles, islands } from "./voidGeometry.js";

const forms = [16671, npcTypeIds.dormant, npcTypeIds.phase1, npcTypeIds.phase2, npcTypeIds.phase3];
// CACHE: the boss bar's hitpoints and their most.
const bossHpVarbit = 6099, bossMaxHpVarbit = 6100;
const meterVarbit = 16570; // OBS (REC): encounter.js, releases
const lines = { start: /^Now\.\.\. ascension/, broken: /^You\.\.\. will disappear/, untether: /^Untether/, insolence: /^Insolence/, end: /^End\.\.\.$/ };
const attackHitsplatTypes = [12, 16, 43]; // RuneLite's HitsplatID: BLOCK_ME, DAMAGE_ME and DAMAGE_MAX_ME
const overhead = /^(PROTECT|DEFLECT|SMITE|REDEMPTION|RETRIBUTION|SOUL_SPLIT|WRATH)/;
const directions = [[0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]];
const facings = [[0, -1], [-1, 0], [0, 1], [1, 0]];
const crackShapes = ["row", "rowInner", "column", "columnInner", "diagonal", "diagonalInner", "diagonalOuter"];
const swings = [2, 7, 12]; // voidPhase.js: insolenceSwings, whose bands show 3 ticks later
const bladeTicks = { telegraph: 4, turns: [[15, 20, 25, 30, 35], [52, 57, 62, 67, 72], [89, 94, 99, 104, 109]], discharges: [41, 78, 109] }; // bladePhase.js: script
const appearAfter = { third: 6, obliteration: 17 }; // voidPhase.js: script.appear, obliteration.appear
const bombHitpoints = 44; // bombs.js, voidPhase.js: a bomb's and a vine's
const shotRestTicks = 6; // OBS (6 of 6): his next attack after a void shot; voidPhase.js has the 3 of any other
const quadrantGoneAfter = 13; // voidPhase.js: obliteration.objects

export function ocellusKindOf({ me, npcs }, rules) {
  const inRoom = Boolean(me?.tile) && Math.floor(me.tile.x / 64) === mapSquare.x && Math.floor(me.tile.y / 64) === mapSquare.y;
  return inRoom && (npcs ?? []).some(({ id }) => forms.includes(id)) ? rules.kind : null;
}

// Everything the recording has of the fight that is on at `tick`, what comes after it too: some of what the game had
// drawn by then shows only later. A recording may have two fights (a raid begun again): the one of the Ocellus there.
// (tools/check-recording-takeover.mjs reads the game's turns with it.)
export function readOcellusFight(recording, tick, toLocal) {
  const fight = { index: null, startedAt: null, broken: null, blade: null, third: null, end: null, dead: null, travels: [], charges: [], teleports: [], specials: [], sweeps: [], shots: [], obliterations: [], blasts: [], ticks: new Map(), graphics: new Map(), portals: new Map(), hits: new Map(), heals: new Set(), bladeHits: [], projectiles: [], bombs: [], vines: [], ground: [], meter: [], censers: { corners: {}, usedAt: {} }, empowered: null, playerAttacks: [] };
  const bombOf = new Map();
  const kindOfBomb = Object.fromEntries(Object.entries(voidBombs).map(([kind, { npcTypeId }]) => [npcTypeId, kind]));
  let hp = null, maxHp = null, isOver = false;
  const at = (map, t) => map.get(t) ?? map.set(t, []).get(t);
  const cornerOf = (tile) => Object.keys(censerCorners).find((name) => sameTile(censerCorners[name], tile));
  const fresh = (index) => {
    const { censers: standing } = fight;
    Object.assign(fight, { index, startedAt: null, broken: null, blade: null, third: null, end: null, dead: null, empowered: null, censers: standing.isUsed ? { corners: {}, usedAt: {} } : standing });
    for (const list of ["travels", "charges", "teleports", "specials", "sweeps", "shots", "obliterations", "blasts", "bladeHits", "projectiles", "bombs", "vines", "ground", "meter", "playerAttacks"]) fight[list] = [];
    for (const map of ["ticks", "graphics", "portals", "hits"]) fight[map] = new Map();
  };
  for (const line of recording.lines) {
    const { t, e, who } = line;
    if (isOver) break;
    const isHim = who?.k === "npc" && who.i === fight.index;
    if (e === "npc_spawn" && forms.includes(who?.id) && who.i !== fight.index) {
      if (t > tick) isOver = true;
      else fresh(who.i);
    } else if (e === "npc_spawn" && (kindOfBomb[who?.id] || who?.id === voidVine.npcTypeId)) {
      const bomb = { kind: kindOfBomb[who.id] ?? null, tile: toLocal(line.tile), at: t, goneAt: null, lost: [] };
      bombOf.set(who.i, bomb);
      (bomb.kind ? fight.bombs : fight.vines).push(bomb);
    } else if ((e === "npc_gone" || e === "death") && bombOf.has(who?.i)) {
      bombOf.get(who.i).goneAt ??= t;
    } else if (e === "say" && isHim) {
      if (lines.start.test(line.text)) fight.startedAt = t;
      if (lines.broken.test(line.text)) fight.broken = t;
      if (lines.end.test(line.text)) fight.end = t;
      if (lines.untether.test(line.text)) fight.specials.push({ t, name: "untether" });
      if (lines.insolence.test(line.text)) fight.specials.push({ t, name: "insolence" });
    } else if (e === "anim" && isHim) {
      if (line.a === seqIds.travel) fight.travels.push(t);
      if (line.a === seqIds.charge && fight.broken === null) fight.charges.push(t);
      if (line.a === seqIds.teleport && fight.broken === null) fight.teleports.push(t);
      if (line.a === seqIds.phase2Start) fight.blade = t;
      if (line.a === seqIds.phase3Start) fight.third = t;
      if (line.a === voidSeqs.spin) fight.specials.push({ t, name: "spin" });
      if (line.a === voidSeqs.sweep) fight.sweeps.push(t);
      if (line.a === voidSeqs.voidShot) fight.shots.push(t);
      if (line.a === voidSeqs.obliterate) fight.obliterations.push(t);
    } else if (e === "anim" && who?.k === "me" && line.a > 0) {
      fight.playerAttacks.push(t);
    } else if (e === "death" && isHim) {
      fight.dead ??= t;
    } else if (e === "spot" && isHim) {
      const style = [curseSpots.blastMelee, curseSpots.blastMagic, curseSpots.blastRanged].findIndex((id) => line.spot.some((spot) => spot.id === id && spot.start >= line.c - 30));
      if (style >= 0 && !(t - fight.blasts.at(-1)?.t < 5)) fight.blasts.push({ t, style });
    } else if (e === "gfx") {
      at(fight.graphics, t).push({ id: line.id, tile: toLocal(line) });
    } else if (e === "obj" && line.id === portalLocs.open) {
      at(fight.portals, t).push(toLocal(line));
    } else if (e === "obj" && [voidLocs.debris, voidLocs.crack, voidLocs.crackEnd].includes(line.id)) {
      fight.ground.push({ locId: line.id, tile: toLocal(line), t });
    } else if (e === "obj" || e === "obj_anim") {
      const god = Object.keys(censers).find((name) => [censers[name].locId, censers[name].spentId].includes(line.id));
      const corner = god && cornerOf(toLocal(line));
      if (!corner) continue;
      fight.censers.corners[corner] = god;
      if (line.id === censers[god].spentId) fight.censers.usedAt[corner] ??= t - censerTicks.spent;
      if (e === "obj_anim" && line.anim === censerSeqs.used) fight.censers.usedAt[corner] ??= t;
      if (fight.censers.usedAt[corner] !== undefined) Object.defineProperty(fight.censers, "isUsed", { value: true });
    } else if (e === "chat" && /empowers you!$/.test(line.text)) {
      const god = Object.values(censers).find(({ name, empowers }) => empowers && line.text.includes(name));
      if (god && t <= tick) fight.empowered = { kind: god.empowers, t };
    } else if (e === "var" && line.varbit === bossHpVarbit) {
      hp = line.value;
    } else if (e === "var" && line.varbit === bossMaxHpVarbit) {
      maxHp = line.value;
    } else if (e === "var" && line.varbit === meterVarbit) {
      fight.meter.push({ t, value: line.value });
    } else if (e === "hit") {
      if (who?.k === "me" && attackHitsplatTypes.includes(line.type)) at(fight.hits, t).push(line.amount);
      if (who?.k === "me" && line.type === healHitsplatType) fight.heals.add(t);
      if (who?.k === "npc" && who.id === npcTypeIds.blade) fight.bladeHits.push({ t, amount: line.amount });
      if (bombOf.has(who?.i)) bombOf.get(who.i).lost.push({ t, amount: line.amount });
    } else if (e === "proj" && line.to?.k === "me" && [spotAnims.magicProjectile, spotAnims.rangedProjectile, voidSpots.voidShot].includes(line.id)) {
      fight.projectiles.push(line);
    } else if (e === "tick") {
      const him = (line.npcs ?? []).find((npc) => npc.who?.i === fight.index);
      if (him && fight.dead === null) {
        fight.ticks.set(t, {
          player: toLocal(line.me.tile), playerHp: line.me.hpNow, isPraying: (line.me.prayers ?? []).some((name) => overhead.test(name)),
          boss: toLocal(him.tile), share: maxHp > 0 && hp !== null ? Math.min(1, hp / maxHp) : null, maxHp,
        });
      }
    }
  }
  return fight;
}

const tilesOf = (fight, t, ids) => (fight.graphics.get(t) ?? []).filter(({ id }) => ids.includes(id)).map(({ tile }) => tile);
const overlap = (tiles, others) => tiles.filter((tile) => others.some((other) => sameTile(tile, other))).length;
// Of `options`, the one whose tiles come nearest to those shown.
function closest(options, tilesFrom, shown) {
  let best = null;
  for (const option of options) {
    const tiles = tilesFrom(option);
    const score = 2 * overlap(tiles, shown) - tiles.length;
    if (shown.length > 0 && (!best || score > best.score)) best = { option, score };
  }
  return best?.option;
}
const crackBodies = Array.from({ length: 24 }, (_, i) => 4236 + i); // ids.js: crackIds

// His first phase's quadrants: { t (he starts to gather), quadrant, cracks: the seven shapes, null where not shown }.
function readGathers(fight, rules) {
  const gathers = [];
  for (const travel of fight.travels) {
    const next = [...fight.travels.filter((t) => t > travel), ...fight.charges.filter((t) => t > travel), fight.broken ?? Infinity].reduce((a, b) => Math.min(a, b), Infinity);
    for (let t = travel + 1; t < next; t++) {
      const boss = fight.ticks.get(t)?.boss;
      const quadrant = boss && Object.keys(quadrants).find((name) => sameTile(quadrants[name].position, boss));
      if (!quadrant || tilesOf(fight, t, crackBodies).length === 0) continue;
      const shapes = Array.from({ length: rules.cracksPerQuadrant }, (_, i) => {
        const shown = tilesOf(fight, t + i * rules.crackEveryTicks, crackBodies);
        // The strikes of the cracks before share the tick: the shape is the one all of whose tiles show.
        return crackShapes.find((shape) => rules.quadrantCrack(quadrants[quadrant].position, quadrants[quadrant].inward, shape).tiles.every((tile) => shown.some((other) => sameTile(other, tile)))) ?? null;
      });
      gathers.push({ t, quadrant, shapes });
      break;
    }
  }
  return gathers;
}

// OBS (13 of 24 raids, in his second phase): players stand on a row of the room's north edge (y 53) that is no floor in the
// simulator (ids.js: floorRows).
function nearestFloor(tile) {
  if (isFloor(tile)) return tile;
  let best = null;
  for (let x = tile[0] - 3; x <= tile[0] + 3; x++) for (let y = tile[1] - 3; y <= tile[1] + 3; y++) {
    const far = Math.hypot(x - tile[0], y - tile[1]);
    if (isFloor([x, y]) && !(best?.far <= far)) best = { tile: [x, y], far };
  }
  return best?.tile ?? tile;
}

/** The fight at `tick` for the run: { takeover, notes } (rehearsal.js says what each field is). */
export function readOcellusTakeover({ tick }, { recording, toLocal }, rules) {
  const fight = readOcellusFight(recording, tick, toLocal);
  if (fight.dead !== null && fight.dead <= tick) throw new RecordingError("boss-dead", { tick });
  // One who has died in the raid waits out the fight in a corner of its map, away from the room.
  const isInRoom = ([x, y]) => x >= floorBounds.minX && x <= floorBounds.maxX && y >= floorBounds.minY && y <= floorBounds.maxY + 1;
  if (fight.ticks.has(tick) && !isInRoom(fight.ticks.get(tick).player)) throw new RecordingError("player-dead", { tick });
  if (!fight.ticks.has(tick)) throw new RecordingError("boss-not-seen", { tick });
  const own = (t) => t - tick;
  const upTo = (ticks) => ticks.filter((t) => t <= tick);
  const isPast = (t) => t !== null && t <= tick;
  const notes = [];
  const gathers = readGathers(fight, rules);
  const cues = {};
  const cue = (what, t, drawn) => {
    if (t <= tick && drawn !== undefined && drawn !== null) (cues[what] ??= {})[own(t)] = drawn;
  };

  // --- what the game drew ---
  const visited = gathers.map(({ quadrant }) => quadrant);
  const goesRound = (tour) => visited.every((quadrant, i) => quadrant === tour[(tour.indexOf(visited[0]) + i) % tour.length]) && (visited.length === 0 || tour[0] === visited[0]);
  const tour = rules.tours.find(goesRound) ?? [...new Set([...visited, ...rules.tours[0]])];
  if (fight.startedAt !== null) cue("tour", fight.startedAt, tour);
  for (const t of fight.charges) cue("charge", t, true);
  for (const { t, shapes } of gathers) {
    // One that never showed is any other of the seven that was not there a crack before.
    for (const [i, shape] of shapes.entries()) shapes[i] = shape ?? crackShapes.find((other) => !shapes.slice(Math.max(0, i - 2), i + 3).includes(other));
    cue("cracks", t, shapes);
  }
  for (const t of fight.teleports) {
    const shown = tilesOf(fight, t + 4, crackBodies);
    cue("facing", t, closest(facings, (facing) => ["left", "right"].flatMap((side) => rules.centreCrack(facing, side).tiles), [...shown, ...tilesOf(fight, t + 4 + rules.secondCentreCrack, crackBodies)]));
  }
  if (fight.broken !== null) cue("shieldBroken", fight.broken, true);
  if (fight.blade !== null) {
    let pattern = null;
    bladeTicks.turns.forEach((sets, turn) => sets.forEach((set, n) => {
      const t = fight.blade + set - bladeTicks.telegraph;
      const open = fight.portals.get(t);
      if (!open?.length) return;
      const vertical = open.filter(([x]) => x === 31), horizontal = open.filter(([, y]) => y === 41);
      const quadrant = (vertical.some(([, y]) => y < 41) ? "south" : "north") + (horizontal.some(([x]) => x < 31) ? "West" : "East");
      cue("laneQuadrant", t, quadrant);
      const gapOf = (border, tiles) => [0, 1, 2, 3, 4, 5].find((i) => !tiles.some((tile) => sameTile(tile, borderPortal(quadrant, border, i).tile)));
      const gap = [gapOf("vertical", vertical), gapOf("horizontal", horizontal)];
      const fits = gapPatterns.findIndex((each) => each[n][0] === gap[0] && each[n][1] === gap[1]);
      if (fits >= 0) pattern ??= (fits - turn + gapPatterns.length) % gapPatterns.length;
    }));
    cue("pattern", fight.blade, pattern);
  }
  for (const t of fight.graphics.keys()) {
    const pools = tilesOf(fight, t, [spotAnims.pool]);
    if (pools.length > 0) cue("pools", t, pools);
    cue("portal", t, tilesOf(fight, t, [spotAnims.orangePortalOpen])[0]);
  }
  for (const t of [...(fight.third === null ? [] : [fight.third + appearAfter.third]), ...fight.obliterations.map((o) => o + appearAfter.obliteration)]) {
    cue("island", t, fight.ticks.has(t) ? islandOf(fight.ticks.get(t).boss) : null);
  }
  const bandAim = (t, name) => {
    const boss = fight.ticks.get(t)?.boss;
    const island = boss && islandOf(boss);
    if (!island) return undefined;
    if (name === "sweep") return closest(directions, (direction) => sweepTiles(fight.ticks.get(t - 1)?.boss ?? boss, direction, island).flat(), tilesOf(fight, t + 1, [voidSpots.sweep]));
    const { minX, maxX, minY, maxY } = islands[island];
    const targets = [fight.ticks.get(t - 1)?.player].filter(Boolean);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) targets.push([x, y]);
    return closest(targets, (target) => insolenceTiles(boss, target, island).flat(), tilesOf(fight, t + 3, [voidSpots.insolence]));
  };
  for (const t of upTo(fight.sweeps)) cue("sweep", t, bandAim(t, "sweep"));
  for (const { t, name } of fight.specials) {
    cue("special", t, name);
    if (name === "insolence") for (const swing of upTo(swings.map((after) => t + after))) cue("insolence", swing, bandAim(swing, "insolence"));
  }
  for (const t of fight.obliterations) cue("obliterate", t, true);
  for (const t of fight.shots) cue("shotRest", t, shotRestTicks);
  for (const { t, style } of fight.blasts) cue("blast", t, style);
  if (fight.end !== null) for (const t of fight.graphics.keys()) cue("fragment", t, tilesOf(fight, t, [curseSpots.fragment, curseSpots.fragmentRing])[0]);

  // --- where the catching up begins ---
  const obliterations = upTo(fight.obliterations);
  const maxHp = rules.remainderHitpoints;
  let stage, from, state = {};
  if (obliterations.length > 0) {
    stage = "island";
    from = obliterations.at(-1);
    const islandAt = (t) => islandOf(fight.ticks.get(t)?.boss ?? [0, 0]);
    const specials = fight.specials.filter(({ t }) => t < from).map(({ name }) => name);
    const other = specials.filter((name) => name !== "spin").at(-1);
    state = {
      maxHp, bossTile: fight.ticks.get(from - 1)?.boss, encounter: {},
      void: {
        started: own(fight.third ?? from), quadrant: islandAt(from), nextIsSpin: specials.at(-1) !== "spin", nextOther: other === "untether" || obliterations.length > 1 ? "insolence" : "untether",
        destroyed: obliterations.slice(0, -1).map((t) => ({ name: islandAt(t), at: own(t + quadrantGoneAfter) })),
        ground: fight.ground.filter(({ t }) => t <= from).map(({ locId, tile, t }) => ({ locId, tile, at: own(t) })), // (those gone by then the phase drops)
      },
    };
  } else if (isPast(fight.third)) {
    [stage, from, state] = ["void", fight.third, { maxHp, encounter: {} }];
  } else if (isPast(fight.blade)) {
    [stage, from, state] = ["blade", fight.blade, { maxHp, encounter: {} }];
  } else if (upTo(fight.travels).length > 0) {
    stage = "travel";
    from = upTo(fight.travels).at(-1);
    const before = gathers.filter(({ t }) => t < from);
    const charges = fight.charges.filter((t) => t < from).length;
    const next = tour[(before.length === 0 ? 0 : tour.indexOf(before.at(-1).quadrant) + 1) % tour.length];
    state = { bossTile: fight.ticks.get(from - 1)?.boss, encounter: { phase: "waiting", tour, heading: next, lastQuadrant: before.at(-1)?.quadrant ?? null, thresholdsPassed: charges, centresDone: charges } };
  } else if (isPast(fight.startedAt)) {
    [stage, from, state] = ["start", fight.startedAt, { encounter: {} }];
  } else {
    if (fight.travels.length > 0 && fight.startedAt === null) throw new RecordingError("boss-not-seen", { tick });
    [stage, from] = ["start", tick + 1];
  }

  const hpAt = (t) => {
    const share = fight.ticks.get(t)?.share ?? null;
    if (share === null || stage === "start") return null;
    // The bar turns to his second form's hitpoints as that form comes.
    const most = isPast(fight.blade) && t >= fight.blade ? maxHp : rules.shieldHitpoints;
    return Math.max(1, Math.round(share * most));
  };
  const meterAt = (t) => fight.meter.filter((each) => each.t <= t).at(-1)?.value ?? 0;
  const last = fight.ticks.get(tick);
  let seen = last;
  const track = [];
  for (let t = from - 1; t <= tick; t++) {
    seen = fight.ticks.get(t) ?? seen;
    track.push([seen.player, seen.playerHp, seen.isPraying, seen.boss, hpAt(t), fight.heals.has(t), meterAt(t)]);
  }

  // --- the tick itself ---
  const hits = [];
  const landings = fight.projectiles.map((projectile) => ({ projectile, lands: projectile.t + rules.attackHitTicks(projectile) }));
  for (const { projectile, lands } of landings.filter((each) => each.projectile.t <= tick && each.lands > tick)) {
    if (lands > recording.lastTick) notes.push("attack-in-flight");
    const damage = fight.hits.get(lands)?.[0];
    if (damage !== undefined) hits.push({ tick: own(lands), damage, source: projectile.id === voidSpots.voidShot ? "Void shot" : "Ocellus" });
  }
  const lastThrow = fight.projectiles.filter(({ t, id }) => t <= tick && id !== voidSpots.voidShot).at(-1);
  const discharged = fight.blade === null ? null : [fight.blade, ...bladeTicks.discharges.map((t) => fight.blade + t)].filter(isPast).at(-1);
  const stored = discharged == null || isPast(fight.third) ? 0 : fight.bladeHits.filter(({ t }) => t > discharged && t <= tick).reduce((sum, { amount }) => sum + amount, 0);
  const standing = fight.bombs.filter((bomb) => bomb.at <= tick && (bomb.goneAt === null || bomb.goneAt > tick) && islandOf(bomb.tile));
  const hpLeft = ({ lost }) => Math.max(1, bombHitpoints - lost.filter(({ t }) => t <= tick).reduce((sum, { amount }) => sum + amount, 0));
  // OBS (24 raids): a vine takes one player of the team, and stands on their tile.
  const vine = fight.vines.find(({ tile, at, goneAt }) => at <= tick && (goneAt === null || goneAt > tick) && sameTile(tile, last.player) && sameTile(tile, fight.ticks.get(at)?.player ?? [0, 0]));
  const empowered = fight.empowered && fight.empowered.t + empowerTicks > tick && !fight.playerAttacks.some((t) => t > fight.empowered.t && t <= tick) ? { kind: fight.empowered.kind, until: own(fight.empowered.t + empowerTicks) } : null;
  return {
    takeover: {
      stage, from: own(from), startedAt: fight.startedAt === null ? own(from) : own(fight.startedAt), state, track, cues, hits,
      order: [0, 1, 2].map((done) => fight.bombs.find((bomb) => bomb.at < (fight.end ?? Infinity) && fight.obliterations.filter((t) => t < bomb.at).length === done)?.kind ?? null),
      vine: vine ? { at: own(vine.at), hp: hpLeft(vine) } : null,
      bombs: standing.map(({ kind, tile, at, lost }) => ({ kind, tile, at: own(at), island: islandOf(tile), hp: hpLeft({ lost }) })),
      end: {
        bossHp: hpAt(tick),
        lastStyle: lastThrow ? (lastThrow.id === spotAnims.magicProjectile ? "magic" : "ranged") : null,
        meter: meterAt(tick),
        stored: Math.round(stored * (maxHp / Math.max(maxHp, last.maxHp ?? maxHp))),
        censers: { corners: fight.censers.corners, usedAt: Object.fromEntries(Object.entries(fight.censers.usedAt).filter(([, t]) => t <= tick).map(([corner, t]) => [corner, own(t)])), empowered },
      },
    },
    notes: [...new Set(notes)],
    placePlayer: nearestFloor,
  };
}
