// The Corrupted Hunllef read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that
// takes it over there (engine/recordingTakeover.js). encounter.js restores it (CorruptedHunllefEncounter.restore) and
// hands this module its numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the map square's (toLocal); the Gauntlet is an instance, and an Outside recording gives its template's.
//
// What the recording shows, and is read back (OBS, the lines of an Outside recording of a Corrupted Gauntlet,
// outside.wiki, 12/2026):
//   the fight       from the player's first tick in the boss's room (the preparation before it is not his fight)
//   his attacks     each a sequence (8419; 8418 his tornadoes) and a projectile at the player (ranged 1712, magic
//                   1708, the prayer-disabling 1714), and his switch of style after every fourth (8754 to magic, 8755
//                   to ranged)
//   his prayer      his form (9035 melee, 9036 ranged, 9037 magic protected), and the player's attacks since it
//                   changed: the player's projectiles at him (the staff's 1723, the bow's 249), the halberd's swings
//   the tornadoes   each one (9039) as it comes and goes, and where it is
//   the floor       its tiles as they warn (the object 36047) and burn (36048)
//   his hitpoints   the hitsplats on him
//
// Nothing under way is lost: his shots in the air land on their ticks (rolled by the run as they are carried, the
// prayer against them the player's then), a prayer-disabling one disables, his switch of style and his tornadoes
// come when they were coming, the tornadoes out go on, and the floor's pattern warns and burns as the game's did.
// From then on his choices are the simulator's: his next tornado, his next floor pattern and its timing.
//
// The game's timing where the simulator's differs (OBS, the one public fight, 12/2026), for what is under way:
//   - his first attack 5 ticks after the player comes into the room, his first floor pattern 9 after;
//   - his switch of style 2 ticks after his fourth attack (16 of 16; the simulator: 1);
//   - his tornadoes come 3 ticks after his summoning (5 of 5; the simulator: 2) and go 21 ticks after (5 of 5; 20);
//   - the floor: each pattern warns while the tiles of the next burn, back to back, warning 7 ticks (the first 8),
//     then 5, then 3 by his hitpoints' third, and burning 14, then 10, then 6, each ending on the first tick its
//     length for his hitpoints then has run (26 patterns; the simulator: a pattern every 30 ticks, warning 5, 4 or 3
//     and burning 6);
//   - his tornadoes 60, 55, 50 and 70 ticks apart (the simulator: 56 at the least).
import { RecordingError } from "../../engine/gameRecording.js";

const isOf = (who, ids) => who?.k === "npc" && ids.includes(who.id);

/** The kind a recording is a fight of: the Corrupted Hunllef's once he has been in sight. */
export function hunllefKindOf(observation, asked, rules) {
  const seen = Object.values(observation.npcHistory ?? {}).some((history) => rules.ids.boss.includes(history.id));
  return seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. (tools/check-recording-takeover.mjs
// reads his attacks with it too.)
export function readHunllefFight(recording, tick, rules, toLocal) {
  const { ids, seqs, projectiles, room } = rules;
  const local = (point) => toLocal({ x: point.x, y: point.y });
  const inRoom = ([x, y]) => x >= room.minX && x <= room.maxX && y >= room.minY && y <= room.maxY;
  const fight = {
    start: null, // the player's first tick in the room
    index: null,
    form: null,
    changes: [], // { t, id }
    attacks: [], // { t, kind: "range" | "magic" | "disable" | "tornado" }
    switches: [], // { t, to }
    mine: [], // { t, style }: the player's attacks on him
    hits: [], // { t, amount }
    tile: null,
    facing: 0,
    dead: null,
    tornadoes: new Map(), // NPC index -> { born, gone, tile }
    floor: new Map(), // "x,y" -> { state: "warning" | "damage", since }
    patterns: [], // { t, state }: each tick tiles began to warn or to burn
  };
  const pendingAnims = new Map(); // tick -> the boss's sequence, matched to its projectile
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    if (line.e === "tick") {
      const me = line.me?.tile ? local(line.me.tile) : null;
      for (const npc of line.npcs ?? []) {
        if (isOf(npc.who, ids.boss) && (fight.index === null || npc.who.i === fight.index)) {
          fight.index = npc.who.i;
          // OBS: where it is drawn is the middle of its 5 tiles.
          fight.tile = local({ x: npc.x - rules.half, y: npc.y - rules.half });
          fight.facing = npc.o ?? 0;
          fight.form ??= npc.who.id;
        } else if (isOf(npc.who, [ids.tornado]) && fight.tornadoes.has(npc.who.i)) {
          fight.tornadoes.get(npc.who.i).tile = local({ x: npc.x, y: npc.y });
        }
      }
      if (fight.start === null && me && inRoom(me) && fight.index !== null) fight.start = t;
      continue;
    }
    if (line.e === "npc_spawn" && isOf(who, ids.boss)) {
      fight.index ??= who.i;
      fight.form = who.id;
    } else if (line.e === "npc_changed" && isOf(who, ids.boss) && who.i === fight.index) {
      fight.form = who.id;
      fight.changes.push({ t, id: who.id });
      if (who.id === ids.dying) fight.dead ??= t;
    } else if (line.e === "death" && isOf(who, ids.boss) && who.i === fight.index) {
      fight.dead ??= t;
    } else if (line.e === "anim" && isOf(who, ids.boss) && who.i === fight.index && line.a >= 0) {
      if (line.a === seqs.tornado) fight.attacks.push({ t, kind: "tornado" });
      else if (line.a === seqs.attack) pendingAnims.set(t, true);
      else if (line.a === seqs.toMagic) fight.switches.push({ t, to: "magic" });
      else if (line.a === seqs.toRange) fight.switches.push({ t, to: "range" });
    } else if (line.e === "proj" && line.to?.k === "me") {
      const kind = line.id === projectiles.range ? "range" : line.id === projectiles.magic ? "magic" : line.id === projectiles.disable ? "disable" : null;
      if (kind) {
        fight.attacks.push({ t, kind });
        pendingAnims.delete(t);
      }
    } else if (line.e === "proj" && isOf(line.to, ids.boss)) {
      const style = Object.entries(rules.playerProjectiles).find(([, list]) => list.includes(line.id))?.[0];
      if (style) fight.mine.push({ t, style });
    } else if (line.e === "anim" && who?.k === "me" && rules.playerMelee.includes(line.a)) {
      fight.mine.push({ t, style: "melee" });
    } else if (line.e === "hit" && isOf(who, ids.boss) && who.i === fight.index) {
      fight.hits.push({ t, amount: line.amount });
    } else if (line.e === "npc_spawn" && isOf(who, [ids.tornado])) {
      fight.tornadoes.set(who.i, { born: t, gone: null, tile: line.tile ? local(line.tile) : null });
    } else if (line.e === "npc_gone" && isOf(who, [ids.tornado]) && fight.tornadoes.has(who.i)) {
      fight.tornadoes.get(who.i).gone = t;
    } else if ((line.e === "obj" || line.e === "obj_gone") && (line.id === rules.locs.warning || line.id === rules.locs.damage)) {
      const tile = local(line);
      if (!inRoom(tile)) continue;
      const key = tile[0] - rules.arena.minX + "," + (tile[1] - rules.arena.minY);
      const state = line.id === rules.locs.warning ? "warning" : "damage";
      if (line.e === "obj_gone") {
        if (fight.floor.get(key)?.state === state) fight.floor.delete(key);
      } else if (fight.floor.get(key)?.state !== state) {
        // A scene's reload sends the floor again: a tile already so is not new.
        fight.floor.set(key, { state, since: t });
        if (fight.patterns.at(-1)?.t !== t || fight.patterns.at(-1)?.state !== state) fight.patterns.push({ t, state });
      }
    }
  }
  // An attack whose projectile did not show (OBS: none in the fight) is of the style he was on.
  for (const [t] of pendingAnims) fight.attacks.push({ t, kind: null });
  fight.attacks.sort((a, b) => a.t - b.t);
  return fight;
}

/** The run's takeover of the Corrupted Hunllef at observation.tick: { at, notes, takeover, placePlayer }. */
export function readHunllefTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const rel = (t) => t - T;
  const fight = readHunllefFight(recording, T, rules, toLocal);
  const clamp = ([x, y]) => [Math.min(rules.arena.maxX, Math.max(rules.arena.minX, x)), Math.min(rules.arena.maxY, Math.max(rules.arena.minY, y))];
  if (fight.start === null) {
    // Still preparing, or not yet in his room: the run's own fight, the player where the simulator starts him.
    return { at: T, notes: ["fight-not-begun"], takeover: { begun: false }, placePlayer: () => [...rules.playerStart] };
  }
  if (fight.dead !== null) throw new RecordingError("boss-dead", { tick: fight.dead });
  if (!fight.tile) throw new RecordingError("boss-not-in-sight", { tick: T });
  const notes = [];
  const dealt = fight.hits.filter(({ t }) => t >= fight.start).reduce((sum, { amount }) => sum + amount, 0);
  const hp = Math.max(1, rules.hitpoints - dealt);
  // The floor's and the tornadoes' third of his hitpoints (floorPatterns.js).
  const phaseOf = (left) => {
    const third = rules.phaseShares.findIndex((share) => left / rules.hitpoints > share);
    return third < 0 ? rules.phaseShares.length : third;
  };

  // His prayer, and the player's attacks of the other styles since it changed.
  const protection = rules.styleOfForm[fight.form] ?? "melee";
  const changedAt = fight.changes.filter(({ t }) => t <= T).at(-1)?.t ?? fight.start;
  const offProtectionHits = fight.mine.filter(({ t, style }) => t >= changedAt && t >= fight.start && style !== protection).length % rules.offProtectionSwitch;

  // His style: ranged first (WIKI), then each switch; his attacks since it.
  const attacks = fight.attacks.filter(({ t }) => t >= fight.start);
  const lastSwitch = fight.switches.filter(({ t }) => t >= fight.start).at(-1) ?? null;
  const attackStyle = lastSwitch?.to ?? "range";
  const since = attacks.filter(({ t }) => t > (lastSwitch?.t ?? -Infinity));
  let countedAttacks = since.length;
  let switchAt = null;
  if (countedAttacks >= rules.attacksPerStyle) {
    // His fourth done, the switch still to come (OBS: 2 ticks after it).
    countedAttacks -= rules.attacksPerStyle;
    switchAt = Math.max(1, rel(since[rules.attacksPerStyle - 1].t + rules.switchAfter));
  }
  const magicDisableUsed = attackStyle === "magic" && since.some(({ kind }) => kind === "disable");
  const last = attacks.at(-1) ?? null;
  const nextAttackAt = last ? rel(last.t + rules.attackInterval) : Math.max(1, rel(fight.start + rules.firstAttack));
  // His shots in the air: they land 2 ticks after they leave him.
  const shots = attacks
    .filter(({ t, kind }) => kind !== "tornado" && t + rules.hitDelay > T)
    .map(({ t, kind }) => ({ style: (kind ?? attackStyle) === "range" ? "range" : "magic", disable: kind === "disable", landsAt: rel(t + rules.hitDelay) }));
  if (shots.some(({ disable }) => disable)) notes.push("disable-in-air");

  // His tornadoes: those out, and those summoned and still to come.
  const tornadoes = [...fight.tornadoes.values()]
    .filter(({ born, gone, tile }) => tile && born <= T && (gone === null || gone > T))
    .map(({ born, tile }) => ({ tile, expiresAt: Math.max(1, rel(born + rules.tornadoLife)) }));
  const summons = attacks.filter(({ kind }) => kind === "tornado");
  const lastSummon = summons.at(-1) ?? null;
  const summonAt = lastSummon && lastSummon.t + rules.tornadoSpawnAfter > T ? rel(lastSummon.t + rules.tornadoSpawnAfter) : null;
  // The simulator's own rule for his next: its interval after his last, or after the fight's start as its run's.
  const nextTornadoAt = lastSummon ? rel(lastSummon.t + rules.tornadoInterval) : rel(fight.start + rules.firstTornado);

  // The floor: the tiles warning or burning, and when each turns (the game's lengths for his hitpoints now).
  const phase = phaseOf(hp);
  const floor = [];
  let damageAt = null;
  let clearAt = null;
  const warning = [...fight.floor.values()].filter(({ state }) => state === "warning");
  const burning = [...fight.floor.values()].filter(({ state }) => state === "damage");
  const firstPattern = fight.patterns.find(({ state }) => state === "warning")?.t;
  if (burning.length) {
    const from = Math.min(...burning.map(({ since }) => since));
    clearAt = Math.max(1, rel(from + rules.floorDamage[phase]));
  }
  if (warning.length) {
    const from = Math.min(...warning.map(({ since }) => since));
    const length = from === firstPattern ? rules.floorFirstWarning : rules.floorWarning[phase];
    damageAt = Math.max(1, rel(from + length));
  }
  for (const [key, { state }] of fight.floor) {
    const [x, y] = key.split(",").map(Number);
    if (state === "damage") floor.push({ x, y, state, damageAt: 0, clearAt });
    else floor.push({ x, y, state, damageAt, clearAt: damageAt + rules.floorDamage[phase] });
  }
  // OBS: back to back, the next pattern warning as the last stops burning; before the first, 9 ticks into the fight.
  const nextPatternAt = clearAt ?? (damageAt !== null ? damageAt + rules.floorDamage[phase] : Math.max(1, rel(fight.start + rules.firstPattern)));
  const lastPattern = fight.patterns.length ? { patternId: "recorded", phase, startTick: rel(fight.patterns.filter(({ state }) => state === "warning").at(-1)?.t ?? fight.patterns.at(-1).t) } : null;

  const takeover = {
    begun: true,
    startedAt: rel(fight.start),
    hp,
    boss: { tile: fight.tile, facing: fight.facing, npcTypeId: fight.form },
    protection,
    offProtectionHits,
    attackStyle,
    countedAttacks,
    switchAt,
    magicDisableUsed,
    nextAttackAt,
    shots,
    tornadoes,
    summonAt,
    nextTornadoAt,
    floor,
    nextPatternAt,
    lastPattern,
  };
  return { notes, takeover, placePlayer: clamp };
}
