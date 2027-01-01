// Duke Sucellus read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that takes
// him over there (engine/recordingTakeover.js). encounter.js restores it (DukeSucellusEncounter.restore) and hands
// this module its numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the asylum's: local tiles of map square 47,100 (an Outside recording gives the instance's template's,
// on that square).
//
// What the recording shows, and is read back (OBS, the lines of an Outside recording of a post-quest kill,
// outside.wiki, 12/2026):
//   his waking      "Duke is waking up." as the last of the poison shows on him (the simulator's rouse is the tick
//                   before), his change from 12167 (asleep) to 12191 the tick after, with his wake (10179)
//   his actions     each a sequence: his melee (10176: the icicles at once, the slam 2 ticks on), his magic (10177,
//                   its projectile 2434 landing 4 ticks on), the Freezing Gaze (10180), his gas (10178 with each spit,
//                   the projectile 2436 to its vent; a second spit 3 ticks after the first below half his hitpoints)
//   the gaze        "You manage to avoid Duke Sucellus' gaze." at its check, 4 ticks after it starts
//   his hitpoints   the hitsplats on him awake; which version he is, his health bar against them
//   the bile        (awakened) its projectile (1354) or its message, on the tick of a gas sequence that is no spit of
//                   his gas; its pools are locs (30032), and where a recording has none of them they are laid along
//                   the player's way (noted: "bile-pools-from-path")
//   the orb         (awakened) an NPC (11708) on the row in front of him: where it came from and how far it is, from
//                   its tiles; the warning before it, its graphic (382) on the tile it comes from
//   his death       the death line on him: 12191, or 12192 (the form he dies as) when his change to it lands on the
//                   same tick
// From these, replayed as the simulator plays them: the order of his actions (his standard attacks since his last
// gaze and since his last gas, how many more before the next gas), his next action's tick, a slam to come, a gaze
// under way and whether it found the player, the spits still to come, and the gas on the floor and on its way. Nothing
// under way is lost: his magic in the air lands on its tick, rolled by the run. From then on his choices are the
// simulator's.
//
// Not read back: a recording that joins a kill under way (no waking in it) has nothing of his actions before its
// first tick, so until his first action shows his next one is guessed as if he had just woken (off on the first 2
// ticks of the one such kill seen), and his counts until his first gaze.
//
// The awakened bile and orb: no awakened kill has been recorded yet, so their lines are read as encounter.js has
// their ids and timings (Roe's), and the tests are on made-up recordings. Whether bile follows a volley is settled
// before it shows: between the two it is read from the recording's lines after the tick taken over, the one thing
// looked up ahead; where the recording ends first, the run draws it ("bile-drawn"). What else the recording leaves
// open is in the notes: "bile-trail-guessed", "orb-direction-guessed", "orb-not-seen".
//
// Checked (12/2026) on the recorded kills: the reader at every tick of the public one (next action and its kind
// 178/178, gazes 20/20, spits 12/12, gas rising 18/18 and ending 145/145, slams 25/25, hitpoints within the bar
// 171/171); and tools/check-recording-takeover.mjs, a run taken over at every tick of three kills (one public, one
// joined under way, one the player died in) against the next 20 ticks: next action 402/404 (the 2 above), its kind
// 402/402, slams 115/115, gazes 11/11, gas ending 230/230, further spits 18/18. The simulator played him as the game
// did every time.
import { RecordingError } from "../../engine/gameRecording.js";

const keyOf = ([x, y]) => x + "," + y;
const textOf = (line) => String(line.text ?? "").replace(/@[a-z_]+@/g, "").trim();
// OBS: his health bar against his hitpoints: 1 + floor((width - 1) x hp / max), 0 when he has none left.
const barOf = (hp, max, width) => (hp <= 0 ? 0 : 1 + Math.floor(((width - 1) * hp) / max));

/**
 * The kind a recording is a fight of: none but on the player's map square, the asylum's; the awakened one's once its
 * bile or its orb has shown in the ticks before; the version whose hitpoints
 * his health bar follows (each tick's bar against what the hitsplats took off him by then), else `asked`, else the
 * post-quest one.
 */
export function dukeKindOf(observation, asked, rules) {
  const tile = observation.me?.tile;
  if (!tile || Math.floor(tile.x / 64) !== rules.mapSquare.x || Math.floor(tile.y / 64) !== rules.mapSquare.y) return null;
  // The bile and the orb are the awakened version's alone, whatever his bar says.
  const isAwakened = observation.trail.some(({ npcs }) => npcs.some(({ id }) => id === rules.ids.orb))
    || observation.events.some((line) => line.e === "proj" && line.id === rules.projectiles.bile);
  if (isAwakened) return Object.keys(rules.kinds).find((kind) => rules.kinds[kind].orb);
  const entry = Object.entries(observation.npcHistory).filter(([, history]) => history.id === rules.ids.boss).at(-1);
  const score = Object.fromEntries(Object.keys(rules.kinds).map((kind) => [kind, 0]));
  if (entry) {
    const [index, history] = entry;
    for (const { t, npcs } of observation.trail) {
      const bar = npcs.find((npc) => npc.index === Number(index))?.healthBar;
      const lost = history.hits.reduce((sum, [tick, amount]) => (tick <= t ? sum + amount : sum), 0);
      if (!bar || lost <= 0) continue;
      for (const [kind, version] of Object.entries(rules.kinds)) if (barOf(version.maxHp - lost, version.maxHp, bar[1]) === bar[0]) score[kind]++;
    }
  }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] > ranked[1][1]) return ranked[0][0];
  return asked && asked in rules.kinds ? asked : rules.defaultKind;
}

const newKill = () => ({
  boss: null, wakingAt: null, wakeAt: null, dead: null,
  hits: [], anims: [], spits: [], magic: [], avoided: [], bar: null,
  biles: new Set(), poolLines: [], passes: [], warnings: [], hurt: new Set(),
});

// What the recording says of the kill under way at `tick`, in one pass over its lines (a recording can hold several:
// each starts with his waking). (tools/check-recording-takeover.mjs reads it too.)
export function readDukeFight(recording, tick, rules, toLocal) {
  const local = (point) => (point ? toLocal({ x: point.x, y: point.y }) : null);
  const me = new Map();
  let kill = newKill();
  const isBoss = (who) => who?.k === "npc" && who.id === rules.ids.boss && (kill.boss === null || who.i === kill.boss);
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    if (line.e === "tick") {
      if (line.me?.tile) me.set(t, local(line.me.tile));
      const npc = kill.boss === null ? null : (line.npcs ?? []).find((each) => each.who?.i === kill.boss && each.who?.id === rules.ids.boss);
      if (npc?.hp) kill.bar = { t, now: npc.hp[0], width: npc.hp[1] };
      const orb = (line.npcs ?? []).find((each) => each.who?.id === rules.ids.orb);
      if (orb) {
        const pass = kill.passes.at(-1);
        const x = local(orb.tile ?? orb)[0];
        if (pass && pass.index === orb.who.i && pass.tiles.at(-1).t === t - 1) pass.tiles.push({ t, x });
        else kill.passes.push({ index: orb.who.i, tiles: [{ t, x }] });
      }
      continue;
    }
    if (line.e === "chat") {
      const text = textOf(line);
      if (text === rules.messages.waking) {
        if (kill.wakingAt !== null) kill = newKill();
        kill.wakingAt = t;
      } else if (text === rules.messages.avoided) kill.avoided.push(t);
      else if (text === rules.messages.bile) kill.biles.add(t);
    } else if (line.e === "npc_changed" && who?.k === "npc" && who.id === rules.ids.boss && line.from === rules.ids.asleep) {
      if (kill.wakeAt !== null) kill = newKill();
      kill.boss = who.i;
      kill.wakeAt = t;
    } else if (line.e === "npc_spawn" && who?.id === rules.ids.boss && kill.boss === null) {
      // Awake when the recording first has him: a fight it joined under way.
      kill.boss = who.i;
      kill.wakeAt = t;
      kill.joined = true;
    } else if (line.e === "death" && (isBoss(who) || (who?.id === rules.ids.dying && who.i === kill.boss))) {
      kill.dead ??= t;
    } else if (line.e === "hit" && isBoss(who)) {
      kill.hits.push({ t, amount: line.amount ?? 0, type: line.type });
    } else if (line.e === "anim" && isBoss(who) && line.a >= 0) {
      kill.anims.push({ t, a: line.a });
    } else if (line.e === "proj" && line.id === rules.projectiles.gas) {
      kill.spits.push({ t, vent: local(line.target ?? line.to) });
    } else if (line.e === "proj" && line.id === rules.projectiles.magic) {
      kill.magic.push({ t, landsAt: t + rules.magicTicks });
    } else if (line.e === "proj" && line.id === rules.projectiles.bile) {
      kill.biles.add(t);
    } else if ((line.e === "obj" || line.e === "obj_gone") && line.id === rules.ids.biles) {
      kill.poolLines.push({ t, tile: local(line), gone: line.e === "obj_gone" });
    } else if (line.e === "gfx" && line.id === rules.orb.warning) {
      kill.warnings.push({ t, x: local(line)[0] });
    } else if (line.e === "hit" && who?.k === "me") {
      kill.hurt.add(t);
    }
  }
  return { kill, me };
}

// His actions to `T` as the simulator plays them (encounter.js, nextAction and processNpcTick): the order's counts,
// his next action's tick, and each action with what it set going.
export function replayDukeActions(kill, T, rules, version) {
  const hpBefore = (t) => version.maxHp - kill.hits.filter((hit) => hit.t < t).reduce((sum, { amount }) => sum + amount, 0);
  const s = {
    autos: 0, gasAutos: 0, gasEvery: rules.firstGasAutos, seenGaze: false, justGazed: false,
    nextAt: kill.wakeAt + rules.wakeTicks, actions: [],
  };
  let spitsDue = [];
  for (const { t, a } of kill.anims) {
    if (t > T) break;
    // A further spit of his gas, not an action of its own.
    if (a === rules.seqs.gas && spitsDue.includes(t)) continue;
    const hp = hpBefore(t);
    const speed = hp <= version.enrageHp ? rules.enragedAttackTicks : rules.attackTicks;
    // The bile, with the gas's sequence: no action of its own either, but his next comes later for it.
    if (a === rules.seqs.gas && kill.biles.has(t)) {
      const gas = s.actions.findLast(({ kind }) => kind === "gas");
      if (gas?.bileAt === t) s.nextAt += rules.bile.ticks;
      // Its volley was before the recording: his next action as after a volley as long as his hitpoints give.
      else s.nextAt = t - rules.spitOffsets[version.spits(hp) - 1] + speed + (version.spits(hp) - 1) * rules.furtherSpitTicks;
      continue;
    }
    if (a === rules.seqs.gaze) {
      s.autos = 0;
      s.seenGaze = true;
      s.justGazed = true;
      s.nextAt = t + rules.gazeTicks;
      s.actions.push({ t, kind: "gaze" });
    } else if (a === rules.seqs.gas) {
      const count = version.spits(hp);
      s.gasAutos = 0;
      s.gasEvery = rules.gasInterval(hp, version);
      s.nextAt = t + speed + (count - 1) * rules.furtherSpitTicks;
      spitsDue = Array.from({ length: count - 1 }, (_, n) => t + rules.spitOffsets[n + 1]);
      // When the bile comes, if it follows this volley.
      const bileAt = version.bile && count > 1 && hp <= version.maxHp * rules.bile.share ? t + rules.spitOffsets[count - 1] + rules.bile.ticks : null;
      s.actions.push({ t, kind: "gas", count, bileAt, life: hp <= version.enrageHp ? rules.enragedGasLifeTicks : rules.gasLifeTicks });
    } else if (a === rules.seqs.melee || a === rules.seqs.magic) {
      s.justGazed = false;
      s.autos++;
      if (s.seenGaze) s.gasAutos++;
      s.nextAt = t + speed;
      s.actions.push({ t, kind: a === rules.seqs.melee ? "melee" : "magic" });
    }
  }
  return s;
}

/** The run's takeover of Duke Sucellus at observation.tick: { notes, takeover, placePlayer }. */
export function readDukeTakeover(observation, { kind, toLocal, recording }, rules) {
  const T = observation.tick;
  const rel = (t) => t - T;
  const version = rules.kinds[kind];
  const { kill, me } = readDukeFight(recording, T, rules, toLocal);
  const playerTile = me.get(T) ?? null;
  const { room } = rules;
  const inRoom = (tile) => tile && tile[0] >= room.minX && tile[0] <= room.maxX && tile[1] >= room.minY && tile[1] <= room.maxY;
  // In his asylum, where the recording has the player; else (gathering for the poison) the simulator's start.
  const placePlayer = () => (inRoom(playerTile) ? [...playerTile] : [...rules.playerStart]);
  const notes = [];
  if (kill.wakingAt === null && kill.wakeAt === null) return { notes: ["duke-asleep"], takeover: { begun: false }, placePlayer };
  if (kill.dead !== null) throw new RecordingError("boss-dead", { tick: kill.dead });
  if (kill.joined) notes.push("fight-joined-under-way");
  // Waking: the last of the poison shown, his waking the tick after.
  const wakeAt = kill.wakeAt ?? kill.wakingAt + rules.wakeDelayTicks - rules.poisonTicks;
  const s = replayDukeActions({ ...kill, wakeAt }, T, rules, version);

  // His hitpoints: the hitsplats on him, kept within his bar's range.
  let hp = version.maxHp - kill.hits.reduce((sum, { amount }) => sum + amount, 0);
  hp = Math.min(version.maxHp, Math.max(1, hp));
  const bar = kill.bar;
  if (bar && bar.t === T && bar.now > 0) {
    const low = Math.ceil(((bar.now - 1) * version.maxHp) / (bar.width - 1));
    const high = bar.now === bar.width ? version.maxHp : Math.ceil((bar.now * version.maxHp) / (bar.width - 1)) - 1;
    if (hp < low || hp > high) notes.push("boss-hitpoints-differ-from-bar");
    hp = Math.min(high, Math.max(low, hp));
  }

  // What his last actions set going: the slam, the gaze, the spits and their gas.
  const slams = s.actions.filter(({ t, kind: what }) => what === "melee" && t + rules.slamTicks > T).map(({ t }) => rel(t + rules.slamTicks));
  const gazeAction = s.actions.filter(({ kind: what }) => what === "gaze").at(-1);
  let gaze = null, sightAt = null;
  if (gazeAction && gazeAction.t + rules.gazeHitTicks > T) {
    const check = gazeAction.t + rules.gazeCheckTicks;
    gaze = { checkAt: rel(check), hitAt: rel(gazeAction.t + rules.gazeHitTicks), hit: check <= T ? !kill.avoided.includes(check) : false };
  }
  if (gazeAction && gazeAction.t + rules.sightTicks > T) sightAt = rel(gazeAction.t);
  const spits = [];
  const clouds = new Map();
  for (const { t, kind: what, count, life } of s.actions) {
    if (what !== "gas") continue;
    for (let n = 0; n < count; n++) {
      const at = t + rules.spitOffsets[n];
      const endAt = t + rules.gasHolderTicks + life + n;
      if (at > T) {
        spits.push({ at: rel(at), endAt: rel(endAt) });
        continue;
      }
      // Its vent, the projectile's end (or, with none, the vent nearest the player then, as the simulator aims).
      const vent = kill.spits.find((spit) => spit.t === at)?.vent ?? nearestVent(me.get(at) ?? playerTile, rules.vents);
      if (!vent) continue;
      const riseAt = at + rules.gasHolderTicks;
      const cloud = clouds.get(keyOf(vent));
      // A vent still in gas as it is spat at again goes on puffing as it did (encounter.js, spit).
      if (cloud && cloud.endAt > rel(at)) cloud.endAt = Math.max(cloud.endAt, rel(endAt));
      else {
        clouds.delete(keyOf(vent));
        clouds.set(keyOf(vent), { vent, riseAt: rel(riseAt), hurtFrom: rel(riseAt + rules.gasWarnTicks + 1), endAt: rel(endAt) });
      }
    }
  }
  const shots = kill.magic.filter(({ t, landsAt }) => t <= T && landsAt > T).map(({ landsAt }) => ({ landsAt: rel(landsAt) }));

  const takeover = {
    begun: true,
    wakeAt: rel(wakeAt),
    hp,
    nextAt: rel(s.nextAt),
    autos: s.autos,
    gasAutos: s.gasAutos,
    gasEvery: s.gasEvery,
    seenGaze: s.seenGaze,
    justGazed: s.justGazed,
    slams,
    gaze,
    sightAt,
    spits,
    clouds: [...clouds.values()].filter((cloud) => cloud.endAt > 0),
    shots,
  };
  if (version.bile) Object.assign(takeover, readBile(recording, kill, me, s, T, rules, notes));
  if (version.orb) takeover.orb = readOrb(kill, me, hp, T, rules, version, notes);
  return { notes, takeover, placePlayer };
}

// The tiles the player crossed on a tick, the last their own: two apart, they ran through the one between. A knight's
// move apart it could be either of two (`guessed`: the diagonal step first).
function tilesCrossed(from, to) {
  if (!from) return { tiles: [to], guessed: false };
  const dx = to[0] - from[0], dy = to[1] - from[1];
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) return { tiles: [to], guessed: false };
  return { tiles: [[from[0] + Math.sign(dx), from[1] + Math.sign(dy)], to], guessed: Math.abs(dx) === 1 || Math.abs(dy) === 1 };
}

// The awakened bile at `T`: { bile: { at, landed } | null, bileDrawn: the tick it would come if the run draws it | null,
// pools: the tiles in it, trail: the tiles the player crossed on T, which it drips on next }.
function readBile(recording, kill, me, s, T, rules, notes) {
  const { clearTicks, poolsUntil } = rules.bile;
  const rel = (t) => t - T;
  const trail = me.get(T) ? tilesCrossed(me.get(T - 1), me.get(T)) : { tiles: [], guessed: false };
  const none = { bile: null, bileDrawn: null, pools: [], trail: trail.tiles };
  const due = s.actions.findLast(({ kind }) => kind === "gas")?.bileAt ?? null;
  if (due !== null && due > T) {
    // Settled with the volley, and not shown yet: the recording's own lines on its tick.
    const after = recording.lines.filter((line) => line.t > T && line.t <= due);
    const comes = after.some((line) => line.t === due && ((line.e === "proj" && line.id === rules.projectiles.bile) || (line.e === "chat" && textOf(line) === rules.messages.bile)));
    if (comes) {
      s.nextAt += rules.bile.ticks;
      return { ...none, nextAt: rel(s.nextAt), bile: { at: rel(due), landed: false } };
    }
    const ends = recording.lastTick < due || after.some((line) => line.e === "death");
    if (!ends) return none;
    notes.push("bile-drawn");
    return { ...none, bileDrawn: rel(due) };
  }
  const landedAt = Math.max(-Infinity, ...kill.biles);
  if (T - landedAt >= clearTicks) return none;
  const pools = new Map();
  const lines = kill.poolLines.filter(({ t }) => t >= landedAt);
  for (const { tile, gone } of lines) gone ? pools.delete(keyOf(tile)) : pools.set(keyOf(tile), tile);
  let guessed = trail.guessed && T - landedAt < poolsUntil;
  if (!lines.length && T > landedAt) {
    // No pools recorded: where the player has been, each tick's tiles from the tick after.
    for (let t = landedAt; t < T && t < landedAt + poolsUntil; t++) {
      if (!me.has(t)) continue;
      const crossed = tilesCrossed(me.get(t - 1), me.get(t));
      guessed ||= crossed.guessed;
      for (const tile of crossed.tiles) pools.set(keyOf(tile), tile);
    }
    notes.push("bile-pools-from-path");
  }
  if (guessed) notes.push("bile-trail-guessed");
  return { ...none, bile: { at: rel(landedAt), landed: true }, pools: [...pools.values()] };
}

// The Orb of Darkness at `T`: { warnAt, fromX, pass: { start, fromX, hit } | null } as encounter.js keeps it (the
// next warning and the end it is on; the pass under way), or null before the first.
function readOrb(kill, me, hp, T, rules, version, notes) {
  const { warnTicks, passTicks, row, share, xAt } = rules.orb;
  const rel = (t) => t - T;
  const otherEnd = (x) => (x === row.east ? row.west : row.east);
  const last = kill.passes.at(-1);
  let next = null, pass = null;
  if (last) {
    // A tick on the tile it comes to and another before it moves, then a tile a tick: its last tile says when it came.
    const first = last.tiles[0], now = last.tiles.at(-1);
    const step = Math.sign(now.x - first.x);
    if (step === 0 && first.x !== row.east && first.x !== row.west) notes.push("orb-direction-guessed");
    const fromX = step > 0 || (step === 0 && first.x === row.west) ? row.west : row.east;
    const start = now.x === fromX ? first.t : now.t - Math.abs(now.x - fromX) - 1;
    if (now.t === T) {
      // Once a pass, as it comes onto the tile the player ended the tick before on.
      let hit = false;
      for (let t = Math.max(start, first.t); t <= T; t++) {
        const at = me.get(t - 1);
        if (at && at[1] === row.y && at[0] === xAt(fromX, t - start) && kill.hurt.has(t)) hit = true;
      }
      pass = { start: rel(start), fromX, hit };
    }
    next = { t: start + passTicks + 1 - warnTicks, x: otherEnd(fromX) };
  }
  const warned = kill.warnings.at(-1);
  if (warned && (!next || warned.t > next.t - passTicks + warnTicks)) next = { t: warned.t, x: warned.x };
  if (next && next.t + warnTicks > T) return { warnAt: rel(next.t), fromX: next.x, pass };
  // Due and not there, or never seen though he has been hurt enough for it since before this tick: it is not dropped,
  // the run warns of the next one at once.
  const hpBefore = version.maxHp - kill.hits.filter(({ t }) => t < T).reduce((sum, { amount }) => sum + amount, 0);
  if (next || Math.max(hp, hpBefore) <= version.maxHp * share) notes.push("orb-not-seen");
  return next ? { warnAt: 1, fromX: next.x, pass } : null;
}

function nearestVent(tile, vents) {
  if (!tile) return null;
  const distance = ([x, y]) => Math.hypot(tile[0] - x, tile[1] - y);
  return [...vents].sort((a, b) => distance(a) - distance(b) || a[0] - b[0] || a[1] - b[1])[0];
}
