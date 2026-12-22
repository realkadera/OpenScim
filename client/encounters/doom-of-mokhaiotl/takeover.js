// The Doom of Mokhaiotl read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that
// takes it over there (engine/recordingTakeover.js). encounter.js restores it (DoomEncounter.restore) and hands this
// module its numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the room's (local tiles of its map square). The rooms are instances, and an Outside recording gives their
// templates': delve 1 on map square 20,149, delves 2 to 5 on 53,100 and from delve 6 on 55,100, the same room with
// the same local tiles (OBS: his start, the rocks and the earth on the same local tiles) as the simulator's 53,100.
//
// What the recording shows, and is read back (OBS, the lines of an Outside recording of a run of delves 1 to 10,
// outside.wiki, 12/2026):
//   the delve       the game's "Delve level: N" as each one starts (delve 1's before a recording that starts with it);
//                   "8+ (N)" past delve 8, which the simulator has not
//   his turns       each a sequence: an orb (12406, its projectile at the player 3378 melee, 3379 magic, 3380 ranged),
//                   a rock thrown (12407, the rock 3384 ranged or 3385 magic, two at delve 8), the tongue (12416),
//                   the melee charge (12408 two ticks after a throw), the demonic shield raised (12408 otherwise),
//                   the charge cut short (12410, the punish) or fired (12411); the earth's turn shows only as the
//                   volatile earth coming up the tick after
//   his forms       14707, 14708 shielded, 14709 burrowed; the shield broken into a burrow (12420)
//   the rocks       the pieces of a thrown rock (3388 to 3395) as it bursts, the rocks standing (the object 57286),
//                   the shadows of the rocks falling as he burrows (2529)
//   orbs in the air every projectile at the player, its landing from its end cycle
//   the acid        its pools (the object 57283) and the blobs on their way (3445)
//   the room        the larvae (14710 to 14713, the giant 14788 and 14789), each with its tile, the hits on it and its
//                   prayer (the overhead: sprite 440, 0 melee, 1 ranged, 2 magic); the volatile earth (14714) and the
//                   earthen shield (14715); the eyes where he will stop burrowed (3416)
//   his hitpoints   the hitsplats on him, his heals (6) as larvae reach him; the shield's own, those while shielded
//   the larva charge  a heal for each larva that reached him, over the whole run (it carries over between delves)
//
// Nothing under way is lost: his orbs in the air land on their ticks (rolled by the run as they are carried, the
// prayer against them the player's then), a rock in the air bursts and stands, the acid on its way pools, the
// shockwaves land, the shield fires or ends, a burrow's eyes, zooms, slams and surfacing come when they were coming,
// the tongue and the beam already loosed hit. From then on his choices are the simulator's.
// Not read back: the punish of a melee hit a tick before the takeover, the holy water of a punishing kill; his turn
// for the earth on the very tick taken over (nothing of it shows till the earth comes up, the tick after: the run's
// turn comes a tick late).
//
// Checked against the one public run on outside.wiki (12/2026, delves 1 to 10; read at every tick of delves 1 to 8):
// his next turn on the game's tick 715 of 715 where he is at his attacks and no melee charge is still to be drawn,
// the earth's turn 24 of 24; the shockwaves' sequences on the simulator's ticks 28 of 28; his orbs in the air
// landing on a hit on the player 157 of 161 (the rest after his death); a rock standing on the tile read 36 of 37
// (one on his death's tick); the shield's points left before it broke 261 of 261; a larva's next step 966 of 971
// (the rest its steps into him); his hitpoints within his bar 819 of 819 (and 23 bars of 0 after his shield).
// SIMULATOR FINDINGS, not changed here: delve 6's third eye came on 38 and he surfaced on 49 (the table's 37 and
// 46): from delve 6 the next eye came 10 ticks after his zoom arrived and the surfacing 6 after (9 of 9), the table
// being his usual zooms'; 12419 played as he arrived (9 of 9), not with the second orb; at delve 8 a zoom that went
// nowhere still threw an orb as it set off (twice); delve 7's shield broke on a larva's burst of 16 with 6 points
// left, the other 10 going on to him (the simulator's burst takes 100 of the shield).
import { RecordingError } from "../../engine/gameRecording.js";

const keyOf = ([x, y]) => x + "," + y;
const landing = (line) => line.t + Math.max(1, Math.ceil(((line.endCycle ?? line.c) - line.c) / 30));

// "Delve level: 3", "Delve level: 8+ (9)"; not "Delve level: 3 duration: ...".
export function delveOfMessage(text) {
  const match = /^Delve level: (\d+)(\+ \((\d+)\))?$/.exec(String(text ?? "").replace(/@[a-z_]+@/g, "").trim());
  return match ? Number(match[3] ?? match[1]) : null;
}

// A tile of the recording in its room's local tiles: the square it is on, of the Doom's; else the engine's.
function localOf(rules, toLocal) {
  return (point) => {
    if (!point) return null;
    const square = rules.squares.find(({ x, y }) => point.x >= x * 64 && point.x < x * 64 + 64 && point.y >= y * 64 && point.y < y * 64 + 64);
    return square ? [point.x - square.x * 64, point.y - square.y * 64] : toLocal({ x: point.x, y: point.y });
  };
}

/** The kind a recording is a fight of at its observed tick: delve 1's room or the room below, by the player's square. */
export function doomKindOf(observation, asked, rules) {
  const tile = observation.me?.tile;
  if (!tile) return null;
  const square = { x: Math.floor(tile.x / 64), y: Math.floor(tile.y / 64) };
  const first = square.x === rules.firstSquare.x && square.y === rules.firstSquare.y;
  const deep = rules.deepSquares.some(({ x, y }) => square.x === x && square.y === y);
  const kind = first ? rules.kinds.first : deep ? rules.kinds.deep : null;
  return kind && (asked === undefined || asked === kind) ? kind : null;
}

const newDelve = (delve, at) => ({
  delve, at, boss: null, spawnAt: null, form: null, shieldUp: false, tile: null, facing: 0, dead: null,
  anims: [], changes: [], hits: [], corners: new Map(), bar: null,
  larvae: new Map(), earth: new Map(), earthenShield: null,
  throws: new Map(), debris: new Map(), orbs: [], acidBlobs: [], eyes: [], fallingRocks: new Map(), meHits: [],
});

// What the recording says of the run up to `tick`, in one pass over its lines: the delve under way (`delve`) and what
// lasts over the run (the rocks and the acid on the floor, the larva charge, where the player stands each tick).
// (tools/check-recording-takeover.mjs reads it too.)
export function readDoomRun(recording, tick, rules, toLocal) {
  const { ids, seqs, projectiles, graphics, locs } = rules;
  const local = localOf(rules, toLocal);
  const larvaIds = [ids.larva, ids.rangedLarva, ids.magicLarva, ids.meleeLarva, ids.giantRangedLarva, ids.giantMagicLarva];
  const run = { delve: null, rocks: new Set(), acid: new Set(), heals: 0, me: new Map(), firstDelve: null };
  let d = null;
  const orbStyle = Object.fromEntries(Object.entries(projectiles.orb).map(([style, id]) => [id, style]));
  const launchStyle = Object.fromEntries(Object.entries(projectiles.rockLaunch).map(([style, id]) => [id, style]));
  const bossOf = (who) => who?.k === "npc" && ids.forms.includes(who.id) && d && who.i === d.boss;
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    if (line.e === "chat") {
      const delve = delveOfMessage(line.text);
      if (delve !== null) {
        d = newDelve(delve, t);
        run.delve = d;
        run.firstDelve ??= delve;
      }
      continue;
    }
    if (line.e === "tick") {
      if (line.me?.tile) run.me.set(t, local(line.me.tile));
      if (!d) continue;
      for (const npc of line.npcs ?? []) {
        const i = npc.who?.i;
        if (bossOf(npc.who)) {
          // OBS: where he is drawn is the middle of his 5 tiles.
          d.tile = local({ x: npc.x - (rules.bossSize >> 1), y: npc.y - (rules.bossSize >> 1) });
          d.facing = npc.o ?? 0;
          d.corners.set(t, d.tile);
          if (npc.hp) d.bar = { t, form: npc.who.id, now: npc.hp[0], width: npc.hp[1] };
        } else if (d.larvae.has(i) && npc.tile) {
          const larva = d.larvae.get(i);
          const tile = local(npc.tile);
          if (keyOf(tile) !== keyOf(larva.tile)) larva.movedAt = t;
          larva.tile = tile;
        } else if (d.earthenShield?.i === i) {
          // A 3x3: drawn at its middle.
          const corner = local({ x: npc.x - 1, y: npc.y - 1 });
          if (keyOf(corner) !== keyOf(d.earthenShield.tile)) d.earthenShield.movedAt = t;
          d.earthenShield.tile = corner;
        }
      }
      continue;
    }
    if ((line.e === "obj" || line.e === "obj_gone") && (line.id === locs.rock || line.id === locs.acid)) {
      const set = line.id === locs.rock ? run.rocks : run.acid;
      const key = keyOf(local(line));
      if (line.e === "obj") set.add(key);
      else set.delete(key);
      continue;
    }
    if (line.e === "hit" && who?.k === "npc" && ids.forms.includes(who.id) && line.type === rules.healHitsplat) run.heals++;
    if (line.e === "npc_spawn" && who?.k === "npc" && ids.forms.includes(who.id)) {
      // Delve 1's message comes before a recording that starts with it: a boss in its own room is delve 1's.
      if (!d) {
        const inFirst = line.tile && Math.floor(line.tile.x / 64) === rules.firstSquare.x && Math.floor(line.tile.y / 64) === rules.firstSquare.y;
        d = newDelve(inFirst ? 1 : null, t);
        run.delve = d;
        run.firstDelve ??= d.delve;
      }
      if (d.boss === null || d.dead !== null) {
        if (d.dead !== null) {
          // A boss again without a delve's message: the delve after is not known.
          d = newDelve(null, t);
          run.delve = d;
        }
        d.boss = who.i;
        d.spawnAt = t;
        d.form = who.id;
      }
      continue;
    }
    if (!d) continue;
    if (line.e === "npc_changed" && bossOf(who)) {
      d.changes.push({ t, from: line.from, to: who.id });
      d.form = who.id;
      // His shield is up while he is shielded, until it breaks (12420: he stays 14708 the 5 ticks to his burrow).
      d.shieldUp = who.id === ids.shielded;
    } else if (line.e === "death" && bossOf(who)) {
      d.dead ??= t;
    } else if (line.e === "anim" && bossOf(who) && line.a >= 0) {
      d.anims.push({ t, a: line.a });
      if (line.a === seqs.shieldBreak) d.shieldUp = false;
    } else if (line.e === "hit" && bossOf(who)) {
      d.hits.push({ t, type: line.type, amount: line.amount ?? 0, shield: d.shieldUp });
    } else if (line.e === "hit" && who?.k === "me") {
      d.meHits.push({ t, amount: line.amount ?? 0 });
    } else if (line.e === "npc_spawn" && who?.k === "npc" && larvaIds.includes(who.id)) {
      const head = line.head?.[0];
      d.larvae.set(who.i, {
        id: who.id, born: t, gone: null, dead: null, tile: local(line.tile ?? line), movedAt: t - 1, hits: 0,
        prayer: head && head[0] === rules.headIconSprite ? (rules.headIcons[head[1]] ?? null) : null, bossAt: d.tile,
      });
    } else if (line.e === "hit" && who?.k === "npc" && d.larvae.has(who.i)) {
      d.larvae.get(who.i).hits += line.amount ?? 0;
    } else if ((line.e === "death" || line.e === "npc_gone") && who?.k === "npc" && d.larvae.has(who.i)) {
      const larva = d.larvae.get(who.i);
      if (line.e === "death") larva.dead ??= t;
      else larva.gone ??= t;
    } else if (line.e === "npc_spawn" && who?.id === ids.volatileEarth) {
      d.earth.set(who.i, { born: t, gone: null, dead: null, tile: local(line.tile ?? line) });
    } else if ((line.e === "death" || line.e === "npc_gone") && who?.id === ids.volatileEarth && d.earth.has(who.i)) {
      const earth = d.earth.get(who.i);
      if (line.e === "death") earth.dead ??= t;
      else earth.gone ??= t;
    } else if (line.e === "npc_spawn" && who?.id === ids.earthenShield) {
      d.earthenShield = { i: who.i, born: t, gone: null, tile: local({ x: line.x - 1, y: line.y - 1 }), movedAt: t };
    } else if (line.e === "npc_gone" && who?.id === ids.earthenShield && d.earthenShield?.i === who.i) {
      d.earthenShield.gone ??= t;
    } else if (line.e === "proj" && line.to?.k === "me" && orbStyle[line.id]) {
      // OBS: his own leave from his middle; a rock's from its pieces.
      const from = line.start ? local(line.start) : null;
      const middle = d.tile && [d.tile[0] + (rules.bossSize >> 1), d.tile[1] + (rules.bossSize >> 1)];
      const fromHim = from && middle && from[0] === middle[0] && from[1] === middle[1];
      d.orbs.push({ t, style: orbStyle[line.id], landsAt: landing(line), rock: !fromHim });
    } else if (line.e === "proj" && launchStyle[line.id]) {
      const list = d.throws.get(t) ?? [];
      list.push({ style: launchStyle[line.id], end: line.endCycle - line.startCycle, at: local(line.target) });
      d.throws.set(t, list);
    } else if (line.e === "proj" && projectiles.debris.includes(line.id) && line.target) {
      const list = d.debris.get(t) ?? [];
      list.push(local(line.target));
      d.debris.set(t, list);
    } else if (line.e === "proj" && line.id === projectiles.acid && line.target) {
      d.acidBlobs.push({ t, tile: local(line.target), landsAt: landing(line), centre: d.tile && [d.tile[0] + (rules.bossSize >> 1), d.tile[1] + (rules.bossSize >> 1)] });
    } else if (line.e === "gfx" && line.id === graphics.eye) {
      d.eyes.push({ t, tile: local(line) });
    } else if (line.e === "gfx" && line.id === graphics.fallingRock) {
      const list = d.fallingRocks.get(t) ?? [];
      list.push(local(line));
      d.fallingRocks.set(t, list);
    }
  }
  // A turn whose sequence did not show (OBS: a throw as he surfaces, his emerging still playing): its rock or orb.
  if (d) {
    const has = (t, a) => d.anims.some((anim) => anim.t === t && anim.a === a);
    for (const t of d.throws.keys()) if (!has(t, seqs.rockThrow)) d.anims.push({ t, a: seqs.rockThrow });
    for (const { t, rock } of d.orbs) if (!rock && !has(t, seqs.orb) && !has(t, seqs.burrowAttack) && !has(t, seqs.burrowMove)) d.anims.push({ t, a: seqs.orb });
    d.anims.sort((a, b) => a.t - b.t);
  }
  return run;
}

// His turns over the delve up to T, as the simulator keeps them (encounter.js, bossTurn and the shield, burrow and
// shockwave it calls): what he does next and when, what counts towards the shockwave and the shield.
export function replayDoomTurns(d, T, rules, delve) {
  const { seqs } = rules;
  const s = {
    phase: "attacks", nextAt: d.spawnAt + rules.firstAttack, orbsSinceRock: null, attacksMade: 0, turnsSinceWave: 0,
    attacksSinceWave: null, shieldUsed: false, charge: null, raiseAt: null, shield: null, burrowAt: null,
    lastThrow: null, waves: [], wave: null, freeTurnAt: null, cancelAt: null, beamAt: null, surfacedAt: null, turns: [],
  };
  const waveEnd = (at) => at + rules.wave.lands + (delve.shockwaves - 1) * rules.wave.between + 1;
  // The volatile earth's batches: each starts as earth comes up again.
  const batches = [];
  for (const earth of [...d.earth.values()].sort((a, b) => a.born - b.born)) {
    if (!batches.length || earth.born - batches.at(-1).at > 5) batches.push({ at: earth.born });
  }
  const events = [];
  for (const change of d.changes) events.push({ t: change.t, order: 0, kind: "change", change });
  for (const batch of batches) {
    if (!delve.burrows) events.push({ t: batch.at - 1, order: 1, kind: "waveTurn" });
    events.push({ t: batch.at, order: 0, kind: "waveStart", batch });
    events.push({ t: waveEnd(batch.at), order: -1, kind: "waveEnd", batch });
  }
  for (const { t, a } of d.anims) events.push({ t, order: 1, kind: "anim", a });
  events.sort((a, b) => a.t - b.t || a.order - b.order);
  const countTurn = () => {
    if (!s.wave) s.turnsSinceWave++;
  };
  for (const event of events) {
    const t = event.t;
    if (t > T) break;
    if (event.kind === "waveTurn") {
      s.turnsSinceWave = 0;
      s.nextAt = t + delve.attackSpeed;
      s.turns.push({ t, kind: "earth" });
    } else if (event.kind === "waveStart") {
      s.wave = { at: t, end: waveEnd(t) };
      s.waves.push(s.wave);
    } else if (event.kind === "waveEnd") {
      if (s.wave?.at === event.batch.at) s.wave = null;
      s.turnsSinceWave = 0;
      if (delve.burrows) s.attacksSinceWave = 0;
      s.nextAt = Math.max(s.nextAt, t);
    } else if (event.kind === "change") {
      const { from, to } = event.change;
      if (to === rules.ids.shielded) {
        s.phase = "shield";
        s.shield = { raisedAt: t, cancelledAt: null, firesAt: t + rules.shieldChargeTicks };
      } else if (to === rules.ids.doom && from === rules.ids.shielded) {
        // The shield gone at delves 3-4: an attack this tick is the free one.
        s.phase = "attacks";
        s.shield = null;
        s.orbsSinceRock = null;
        s.freeTurnAt = t;
        s.nextAt = t + delve.attackSpeed;
      } else if (to === rules.ids.doom && from === rules.ids.burrowed) {
        s.phase = "attacks";
        s.burrowAt = null;
        s.orbsSinceRock = null;
        s.nextAt = t + rules.burrow.surfacedAttack;
        s.surfacedAt = t;
      }
    } else if (event.kind === "anim") {
      const a = event.a;
      if (a === seqs.orb || a === seqs.rockThrow || a === seqs.tongue) {
        if (s.phase !== "attacks") continue;
        if (s.freeTurnAt === t) s.freeTurnAt = null;
        else countTurn();
        s.attacksMade++;
        if (s.attacksSinceWave !== null) s.attacksSinceWave++;
        if (a === seqs.orb) {
          s.orbsSinceRock = (s.orbsSinceRock ?? 0) + 1;
          s.nextAt = t + delve.attackSpeed;
          s.turns.push({ t, kind: "orb" });
        } else if (a === seqs.rockThrow) {
          s.orbsSinceRock = 0;
          s.nextAt = t + delve.afterRockTicks;
          s.lastThrow = t;
          s.turns.push({ t, kind: "rock" });
        } else {
          s.nextAt = t + rules.tongueTicks;
          s.turns.push({ t, kind: "tongue" });
        }
      } else if (a === seqs.beamCharge) {
        if (s.phase === "attacks" && s.lastThrow === t - rules.chargeDelay) s.charge = { at: t, firesAt: t + rules.chargeTicks };
        else if (s.phase === "attacks") {
          countTurn();
          s.shieldUsed = true;
          s.attacksSinceWave = null;
          s.phase = "raising";
          s.raiseAt = t;
          s.turns.push({ t, kind: "shield" });
        }
      } else if (a === seqs.beamCancel) {
        if (s.charge) {
          s.charge = null;
          s.nextAt = t + delve.punishDelayTicks - 1;
          s.cancelAt = t;
        } else if (s.phase === "shield" && s.shield) {
          s.shield.cancelledAt = t;
          s.shield.firesAt = t + rules.shieldChargeTicks;
        }
      } else if (a === seqs.beamFire) {
        s.beamAt = t;
        if (s.charge) {
          s.charge = null;
          s.nextAt = t + delve.attackSpeed;
        }
      } else if (a === seqs.shieldBreak) {
        s.phase = "burrow";
        s.burrowAt = t;
        s.shield = null;
        s.orbsSinceRock = null;
      }
    }
  }
  return s;
}

/** The run's takeover of the Doom at observation.tick: { notes, takeover, placePlayer }. */
export function readDoomTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const rel = (t) => t - T;
  const run = readDoomRun(recording, T, rules, toLocal);
  const d = run.delve;
  const playerTile = run.me.get(T) ?? null;
  const placePlayer = (start) => playerTile ?? start;
  const notes = [];
  if (!d) {
    // In delve 1's room before he first surfaces: delve 1 from its start.
    const tile = observation.me?.tile;
    const inFirst = tile && Math.floor(tile.x / 64) === rules.firstSquare.x && Math.floor(tile.y / 64) === rules.firstSquare.y;
    if (inFirst) return { notes: ["delve-not-begun"], takeover: { begun: false, delve: 1, larvaCharge: 0 }, placePlayer };
  }
  if (!d || d.delve === null) throw new RecordingError("delve-unknown", { tick: T });
  if (d.delve > rules.delves.length) throw new RecordingError("delve-past-8", { delve: d.delve });
  const delve = rules.delves[d.delve - 1];
  if (run.firstDelve !== 1) notes.push("larva-charge");
  if (d.boss === null) {
    // Into the delve, before he surfaces: the run's own delve from its start, the player where the recording has him.
    return { notes: ["delve-not-begun"], takeover: { begun: false, delve: d.delve, larvaCharge: run.heals }, placePlayer };
  }
  if (d.dead !== null) throw new RecordingError("boss-dead", { tick: d.dead });
  if (!d.tile) throw new RecordingError("boss-not-in-sight", { tick: T });
  const s = replayDoomTurns(d, T, rules, delve);
  const centre = [d.tile[0] + (rules.bossSize >> 1), d.tile[1] + (rules.bossSize >> 1)];

  // His hitpoints: the hits on him but those on his shield, and his heals.
  let hp = delve.hitpoints;
  for (const { type, amount, shield } of d.hits) {
    if (type === rules.healHitsplat) hp += amount;
    else if (!shield) hp -= amount;
  }
  hp = Math.min(delve.hitpoints, Math.max(1, hp));
  // His bar: 1 + floor(119 x hp / max), as the hitsplats have it at every tick of the public run (768) but after a
  // shield a larva's burst broke with more than it had left (16 on 6, delve 7): the other 10 went on to him, unshown
  // but for the bar, whose range wins. Not a bar of 0 while he lives (it reads 0 for a while after his shield).
  const bar = d.bar;
  if (bar && bar.t === T && bar.form === rules.ids.doom && bar.width === rules.barWidth && bar.now > 0) {
    const low = Math.ceil(((bar.now - 1) * delve.hitpoints) / (bar.width - 1));
    const high = bar.now === bar.width ? delve.hitpoints : Math.ceil((bar.now * delve.hitpoints) / (bar.width - 1)) - 1;
    hp = Math.min(high, Math.max(low, hp));
  }

  // The shield: its points, the beam it charges, the damage stored for him.
  let shield = null;
  if (s.phase === "shield" && s.shield) {
    const during = ({ t }) => t >= s.shield.raisedAt && t <= T;
    const taken = d.hits.filter((hit) => during(hit) && hit.type !== rules.healHitsplat && hit.shield);
    const points = Math.max(0, rules.shieldPoints - taken.reduce((sum, { amount }) => sum + amount, 0));
    const larvae = [...d.larvae.values()];
    const burstOnHim = taken.filter(({ type, amount }) => type === rules.othersHitsplat && amount > 0).length;
    const killed = larvae.filter(({ dead }) => dead !== null && dead >= s.shield.raisedAt && dead <= T).length;
    const lastLarva = Math.max(...larvae.filter(({ born }) => born >= s.shield.raisedAt && born <= T).map(({ born }) => born));
    shield = {
      points,
      stored: Math.min(rules.shieldStoreCap, 3 * Math.max(0, killed - burstOnHim)),
      raisedAt: rel(s.shield.raisedAt),
      firesAt: rel(s.shield.firesAt),
      cancelledAt: s.shield.cancelledAt === null ? null : rel(s.shield.cancelledAt),
      lastLarvaAt: Number.isFinite(lastLarva) ? rel(lastLarva) : null,
    };
  }

  // A burrow: from the shield breaking; what is still to come is the simulator's own timetable from then.
  let burrow = null;
  if (s.phase === "burrow" && s.burrowAt !== null) {
    const at = s.burrowAt;
    const burrowed = T >= at + rules.burrow.breakAt;
    const hitsSince = d.hits.filter(({ t, type }) => t >= at + rules.burrow.breakAt && t <= T && type !== rules.healHitsplat).map(({ t }) => t);
    const beams = d.anims.filter(({ t, a }) => a === rules.seqs.beamFire && t >= at && t <= T).map(({ t }) => t);
    const chargeFrom = burrowed ? Math.max(at + rules.burrow.breakAt, ...hitsSince, ...beams) : null;
    const eyes = d.eyes.filter(({ t }) => t >= at && t <= T);
    const eye = eyes.at(-1) ?? null;
    let zoom = null;
    if (eye) {
      const to = [eye.tile[0] - (rules.bossSize >> 1), eye.tile[1] - (rules.bossSize >> 1)];
      const setsOff = eye.t + rules.burrow.zoomDelay;
      const before = [...d.corners].filter(([t]) => t <= eye.t).at(-1)?.[1] ?? d.tile;
      const moves = keyOf(before) !== keyOf(to);
      const arrived = moves ? [...d.corners].find(([t, corner]) => t >= setsOff && t <= T && keyOf(corner) === keyOf(to))?.[0] ?? null : setsOff;
      const trample = delve.trampleDamage;
      const trampled = moves && d.meHits.some(({ t, amount }) => t >= setsOff && t <= T && amount === trample);
      // The simulator's orbs of a zoom (burrow.js): as he sets off if he moves, and 2 ticks later half the time.
      const orbs = delve.carSlams && moves && setsOff > T ? [rel(setsOff)] : [];
      const maybeOrbAt = delve.carSlams && setsOff + 2 > T ? rel(setsOff + 2) : null;
      zoom = { to, setsOff: rel(setsOff), arrivedAt: arrived === null ? null : rel(arrived), trampled, orbs, maybeOrbAt };
    }
    const falling = d.fallingRocks.get(at) ?? [];
    burrow = {
      at: rel(at), burrowed, chargeFrom: chargeFrom === null ? null : rel(chargeFrom), zoom,
      fallingRocks: T < at + rules.burrow.rocksStandAt ? falling : [],
      // The eyes so far: the rest of the burrow follows the last of them (Burrow.schedule).
      eyes: eyes.map(({ t }) => rel(t)),
    };
  }

  // The shockwave under way, and its earth and earthen shield.
  let shockwave = null;
  const wave = s.waves.filter(({ at, end }) => at <= T && end + 2 > T).at(-1) ?? null;
  if (wave) {
    const earth = [...d.earth.values()].filter(({ born, dead, gone }) => born >= wave.at && born <= T && (dead === null || dead > T) && (gone === null || gone > T));
    const deaths = [...d.earth.values()].filter(({ born, dead }) => born >= wave.at && dead !== null && dead <= T).sort((a, b) => a.dead - b.dead);
    const es = d.earthenShield && d.earthenShield.born >= wave.at && d.earthenShield.born <= T ? d.earthenShield : null;
    const destroyed = deaths.filter(({ dead }) => !es || dead <= es.born).slice(0, 2).map(({ tile }) => tile);
    shockwave = {
      at: rel(wave.at),
      active: wave.end > T,
      earth: earth.map(({ tile }) => tile),
      destroyed,
      earthenShield: es && (es.gone === null || es.gone > T) ? { tile: es.tile, movedAt: rel(es.movedAt), to: destroyed[0] ?? null, spawnedAt: rel(es.born) } : null,
      shieldSpawned: es !== null,
    };
  }

  // The rocks: standing, and those thrown still to burst or to land.
  const rocks = [...run.rocks].map((key) => key.split(",").map(Number));
  const throws = [];
  const landings = [];
  let orbsLandAt = 0;
  let firstPieces = null;
  const lastOrb = Math.ceil((delve.rockOrbFirstCycles + 30 * (delve.rockOrbs - 1)) / 30);
  for (const [t, launches] of d.throws) {
    if (t > T) continue;
    const first = Math.min(...launches.map(({ end }) => end));
    launches.sort((a, b) => a.end - b.end).forEach(({ style, end, at }, index) => {
      const burstAt = t + delve.rockBurstTicks + Math.round((end - first) / 30);
      orbsLandAt = Math.max(orbsLandAt, burstAt + 3 + lastOrb);
      if (burstAt > T) throws.push({ burstAt: rel(burstAt), style, at, index });
      else if (burstAt + 3 > T) {
        const pieces = d.debris.get(burstAt) ?? [];
        // OBS: the rock stands where the player was the tick before its pieces show (37 of 37).
        const me = run.me.get(burstAt - 1) ?? run.me.get(burstAt);
        const marked = pieces.find((tile) => me && keyOf(tile) === keyOf(me)) ?? pieces[0] ?? me;
        const ordered = marked ? [marked, ...pieces.filter((tile) => keyOf(tile) !== keyOf(marked))] : pieces;
        if (marked) landings.push({ landAt: rel(burstAt + 3), style, marked, pieces: ordered, index });
      }
      if (index === 0 && launches.length > 1 && burstAt <= T) firstPieces = d.debris.get(burstAt) ?? null;
    });
  }

  // His orbs in the air, and the acid on its way.
  const shots = d.orbs.filter(({ t, landsAt }) => t <= T && landsAt > T).map(({ style, landsAt, rock }) => ({ style, landsAt: rel(landsAt), rock }));
  const acidOnWay = d.acidBlobs.filter(({ t, landsAt }) => t <= T && landsAt > T).map(({ tile, landsAt }) => ({ tile, at: rel(landsAt) }));
  // The acid's way this delve: where his blobs go from his middle (one way a delve; delves.js, Acid).
  let sumX = 0, sumY = 0;
  for (const { tile, centre: from } of d.acidBlobs) {
    if (!from) continue;
    sumX += tile[0] - from[0];
    sumY += tile[1] - from[1];
  }
  const acidDirection = sumX === 0 && sumY === 0 ? null : Math.abs(sumY) > Math.abs(sumX) ? [0, Math.sign(sumY)] : [Math.sign(sumX), 0];

  // The larvae out.
  const larvae = [...d.larvae.values()]
    .filter(({ born, dead, gone }) => born <= T && (dead === null || dead > T) && (gone === null || gone > T))
    .map((larva) => {
      const giant = larva.id === rules.ids.giantRangedLarva || larva.id === rules.ids.giantMagicLarva;
      const style = rules.larvaStyles[larva.id] ?? null;
      const full = giant ? rules.larvaHitpoints.giant : rules.larvaHitpoints.plain;
      return {
        npcTypeId: larva.id, tile: larva.tile, hp: Math.max(1, full - larva.hits), maxHp: full, giant, style,
        prayer: style ? null : larva.prayer, movedAt: rel(larva.movedAt), spawnedAt: rel(larva.born), bossAt: larva.bossAt ?? d.tile,
      };
    });

  // What his last turn loosed that lands next tick: the tongue's lick and the beam.
  const pending = [];
  if (d.anims.some(({ t, a }) => t === T && a === rules.seqs.tongue)) pending.push("tongue");
  if (s.beamAt === T) pending.push("beam");
  if (s.cancelAt !== null && s.cancelAt >= T - 1) notes.push("punish");
  // A throw a tick or two before: his melee charge, 2 ticks after it half the time (never with a shockwave), still to
  // be drawn (the simulator's draw).
  const waveOn = s.wave !== null;
  const chargeMaybeAt = s.phase === "attacks" && !s.charge && !waveOn && s.lastThrow !== null && T - s.lastThrow < rules.chargeDelay ? rel(s.lastThrow + rules.chargeDelay) : null;

  const takeover = {
    begun: true,
    delve: d.delve,
    hp,
    boss: { tile: d.tile, facing: d.facing, burrowed: d.form === rules.ids.burrowed || (burrow?.burrowed ?? false) },
    phase: s.phase,
    nextAt: rel(s.nextAt),
    orbsSinceRock: s.orbsSinceRock,
    attacksMade: s.attacksMade,
    turnsSinceWave: s.turnsSinceWave,
    attacksSinceWave: s.attacksSinceWave,
    shieldUsed: s.shieldUsed,
    charge: s.charge ? { firesAt: rel(s.charge.firesAt) } : null,
    chargeMaybeAt,
    raiseAt: s.phase === "raising" ? rel(s.raiseAt + rules.shieldRaise) : null,
    // Surfaced from a burrow: the volatile earth comes up 6 ticks after (burrow.js), unless it has.
    earthAt: s.surfacedAt !== null && s.surfacedAt + rules.burrow.surfacedEarth > T ? rel(s.surfacedAt + rules.burrow.surfacedEarth) : null,
    shield,
    burrow,
    shockwave,
    rocks,
    throws,
    landings,
    orbsLandAt: rel(orbsLandAt),
    firstPieces,
    acid: { pools: [...run.acid].map((key) => key.split(",").map(Number)), onWay: acidOnWay, direction: acidDirection },
    larvae,
    larvaCharge: run.heals,
    shots,
    pending,
  };
  return { notes, takeover, placePlayer };
}
