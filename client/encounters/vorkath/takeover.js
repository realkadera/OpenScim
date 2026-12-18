// Vorkath read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that takes her over
// there (engine/recordingTakeover.js). encounter.js restores it (VorkathEncounter.restore) and hands this module its
// numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the crater's: local tiles of map square 35,63 (an Outside recording gives the instance's template's, on
// that square).
//
// What the recording shows, and is read back (OBS, the lines of Outside recordings of post-quest kills, outside.wiki,
// 12/2026):
//   her rising      her change from 8059 (asleep) to 8058 with her rise (7950) as the player pokes her, and to 8061
//                   7 ticks on
//   her turns       each a sequence: her melee (7951), a breath (7952) told by its projectile (ranged 1477, magic
//                   1479, dragonfire 393, venom 1470, the prayer breath 1471, the icy breath 395), the fireball (7960,
//                   its projectile 1481 a tick on, to the tile it lands on 4 ticks after), the acid (7957, a
//                   projectile 1483 to each pool's tile). Her throw of the spawn (7960 again, with its projectile 1484)
//                   is not a turn
//   the acid        each shot of the rapid fire (projectile 1482 to its tile, landing the tick after)
//   the spawn       "You have been frozen!" as the icy breath lands, the spawn (8063) where it lands 4 ticks on, its
//                   hitpoints (its hitsplats, kept within its health bar), its explosion (7890) or its death
//   her hitpoints   the hitsplats on her, less the acid's heals
//   her death       the death line on her
// From these, replayed as the simulator plays them: her standard attacks since her last special and which special
// comes next, her next turn's tick, the acid under way (its pools, the shots fired), the spawn under way (the freeze,
// the spawn on its way, up, or killed and soon gone), and her attacks in the air: a breath, a shot, a fireball or a
// shot of the rapid fire lands on its tick, rolled by the run. From then on her choices are the simulator's.
//
// Not read back: a recording that joins a kill under way (no rise in it) has nothing of her turns before its first
// tick, so her count to the next special is counted from the first turn it shows until her first special; and which
// special she opens with is the simulator's draw until the recording shows one.
//
// Checked (12/2026) with tools/check-recording-takeover.mjs on the 27 public recordings (outside.wiki, one player's
// kills), a run taken over at every tick against the next 20: her next turn 3,018 of 3,147 and its kind 2,913 of
// 2,913, her attacks in the air landing 886 of 886, the rapid fire 836 of 836, the freeze 72 of 72, the spawn landing
// 216 of 216. Every turn that differs is her first after a spawn the player killed: the game's comes 4 to 6 ticks
// after the kill (16, 4 and 13 of 33 kills), the simulator's 5 (encounter.js, spawnDeathTicks); after a spawn that
// exploded, the tick after, as the simulator has it (2 of 2).
import { RecordingError } from "../../engine/gameRecording.js";

// OBS: a health bar against hitpoints: 1 + floor((width - 1) x hp / max), 0 when none are left.
const barRange = (now, width, max) => {
  const low = Math.ceil(((now - 1) * max) / (width - 1));
  const high = now === width ? max : Math.ceil((now * max) / (width - 1)) - 1;
  return [low, high];
};
const healType = 6; // RuneLite's HitsplatID.HEAL

/** The kind a recording is a fight of: hers when the player is on her crater's map square and she is in sight. */
export function vorkathKindOf(observation, rules) {
  const tile = observation.me?.tile;
  if (!tile || Math.floor(tile.x / 64) !== rules.mapSquare.x || Math.floor(tile.y / 64) !== rules.mapSquare.y) return null;
  const forms = [rules.ids.vorkath, rules.ids.asleep, rules.ids.waking];
  if (!Object.values(observation.npcHistory).some((history) => forms.includes(history.id))) return null;
  return "vorkath";
}

const newKill = () => ({
  boss: null, riseAt: null, joinedAt: null, dead: null,
  hits: [], turns: [], bar: null,
  shots: [], rapid: [], fireballs: [], acidTiles: new Map(), frozen: [], throws: [],
  spawns: [],
});

// What the recording says of the kill under way at `tick`, in one pass over its lines (a recording can hold several:
// each starts with her rise). (tools/check-recording-takeover.mjs reads it too.)
export function readVorkathFight(recording, tick, rules, toLocal) {
  const local = (point) => (point ? toLocal({ x: point.x, y: point.y }) : null);
  const forms = new Set([rules.ids.vorkath, rules.ids.asleep, rules.ids.waking]);
  const breathKind = {
    [rules.spots.rangedShot]: "ranged", [rules.spots.magicShot]: "magic", [rules.spots.dragonfire]: "dragonfire",
    [rules.spots.venomBreath]: "venom", [rules.spots.prayerBreath]: "prayer", [rules.spots.ice]: "ice",
  };
  const me = new Map();
  let kill = newKill();
  let spawn = null;
  const isBoss = (who) => who?.k === "npc" && forms.has(who.id) && (kill.boss === null || who.i === kill.boss);
  const turnAt = (t) => {
    let turn = kill.turns.find((each) => each.t === t);
    if (!turn) kill.turns.push((turn = { t, kind: null }));
    return turn;
  };
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = line.who;
    if (line.e === "tick") {
      if (line.me?.tile) me.set(t, local(line.me.tile));
      for (const npc of line.npcs ?? []) {
        // Awake when the recording first has her: a kill it joined under way.
        if (kill.boss === null && npc.who?.id === rules.ids.vorkath) {
          kill.boss = npc.who.i;
          kill.joinedAt = t;
        }
        if (kill.boss !== null && npc.who?.i === kill.boss && npc.hp) kill.bar = { t, now: npc.hp[0], width: npc.hp[1] };
        if (spawn && npc.who?.i === spawn.index) {
          spawn.tile = local(npc.tile ?? npc);
          spawn.tileAt = t;
          if (npc.hp) spawn.bar = { t, now: npc.hp[0], width: npc.hp[1] };
        }
      }
      continue;
    }
    if (line.e === "npc_changed" && who?.k === "npc" && who.id === rules.ids.waking && line.from === rules.ids.asleep) {
      if (kill.riseAt !== null || kill.joinedAt !== null) kill = newKill();
      kill.boss = who.i;
      kill.riseAt = t;
    } else if (line.e === "npc_spawn" && who?.id === rules.ids.vorkath && kill.boss === null) {
      // Awake when the recording first has her: a kill it joined under way.
      kill.boss = who.i;
      kill.joinedAt = t;
    } else if (line.e === "npc_spawn" && who?.id === rules.ids.asleep && kill.boss === null) {
      kill.boss = who.i;
    } else if (line.e === "death" && isBoss(who)) {
      kill.dead ??= t;
    } else if (line.e === "hit" && isBoss(who)) {
      kill.hits.push({ t, amount: line.type === healType ? -(line.amount ?? 0) : (line.amount ?? 0) });
    } else if (line.e === "anim" && isBoss(who) && who.id === rules.ids.vorkath) {
      if (kill.boss === null) kill.boss = who.i;
      if (kill.riseAt === null && kill.joinedAt === null) kill.joinedAt = t;
      if (line.a === rules.seqs.melee) turnAt(t).kind = "melee";
      else if (line.a === rules.seqs.acid) turnAt(t).kind = "acid";
      else if (line.a === rules.seqs.breath) turnAt(t).kind ??= "breath";
      else if (line.a === rules.seqs.high) turnAt(t).kind ??= "high";
    } else if (line.e === "proj" && line.id in breathKind && line.to?.k === "me") {
      // A shot or a breath at the player: its kind, and the tick its hit comes (the last that starts before it lands).
      const kind = breathKind[line.id];
      turnAt(t).kind = kind;
      kill.shots.push({ t, kind, landsAt: t + Math.max(1, Math.floor((line.endCycle - line.c) / 30)) });
    } else if (line.e === "proj" && line.id === rules.spots.fireball) {
      kill.fireballs.push({ t, tile: local(line.target) });
    } else if (line.e === "proj" && line.id === rules.spots.acid) {
      if (!kill.acidTiles.has(t)) kill.acidTiles.set(t, []);
      kill.acidTiles.get(t).push(local(line.target));
    } else if (line.e === "proj" && line.id === rules.spots.rapid) {
      kill.rapid.push({ t, tile: local(line.target) });
    } else if (line.e === "proj" && line.id === rules.spots.spawnThrown) {
      kill.throws.push({ t, tile: local(line.target) });
    } else if (line.e === "chat" && String(line.text ?? "").replace(/@[a-z_]+@/g, "").trim() === rules.messages.frozen) {
      kill.frozen.push(t);
    } else if (line.e === "npc_spawn" && who?.id === rules.ids.spawn) {
      spawn = { index: who.i, at: t, tile: local(line.tile ?? line), tileAt: t, hits: 0, bar: null, dead: null, exploded: null, gone: null };
      kill.spawns.push(spawn);
    } else if (spawn && who?.k === "npc" && who.i === spawn.index) {
      if (line.e === "hit" && line.type !== healType) spawn.hits += line.amount ?? 0;
      else if (line.e === "death") spawn.dead ??= t;
      else if (line.e === "anim" && line.a === rules.seqs.spawnExplode) spawn.exploded ??= t;
      else if (line.e === "npc_gone") spawn.gone ??= t;
    }
  }
  // A throw of the spawn (7960 with the spawn's projectile on its tick) is not a turn; a 7960 otherwise is the fireball.
  kill.turns = kill.turns
    .filter((turn) => !(turn.kind === "high" && kill.throws.some((each) => each.t === turn.t)))
    .map((turn) => (turn.kind === "high" ? { ...turn, kind: "fireball" } : turn))
    .sort((a, b) => a.t - b.t);
  return { kill, me };
}

// Her turns to `T` as the simulator plays them (encounter.js, bossTurn): her phase, her count to the next special,
// the special to come and her next turn's tick, with the specials' ticks.
export function replayVorkathTurns(kill, T, rules) {
  const s = {
    phase: "rising", nextAt: kill.riseAt + rules.firstAttackTicks, attacks: 0, nextSpecial: null, counted: kill.riseAt !== null,
    acid: null, ice: null, turns: [],
  };
  if (kill.riseAt === null) s.phase = "active";
  for (const turn of kill.turns) {
    if (turn.t > T) break;
    s.turns.push(turn);
    if (turn.kind === "acid") {
      s.attacks = 0;
      s.counted = true;
      s.nextSpecial = "spawn";
      s.phase = "acid";
      s.acid = { startedAt: turn.t, tiles: kill.acidTiles.get(turn.t) ?? [] };
      s.ice = null;
      s.nextAt = turn.t + rules.acidNextAttackTicks;
    } else if (turn.kind === "ice") {
      s.attacks = 0;
      s.counted = true;
      s.nextSpecial = "acid";
      s.phase = "spawn";
      s.ice = { t: turn.t };
      s.acid = null;
      s.nextAt = turn.t + rules.attackSpeed;
    } else {
      // A standard attack: whatever special was under way is over.
      s.phase = "active";
      s.acid = null;
      s.ice = null;
      s.attacks++;
      s.nextAt = turn.t + rules.attackSpeed;
    }
  }
  return s;
}

/** The run's takeover of Vorkath at observation.tick: { notes, takeover, placePlayer }. */
export function readVorkathTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const rel = (t) => t - T;
  const { kill, me } = readVorkathFight(recording, T, rules, toLocal);
  const playerTile = me.get(T) ?? null;
  const onSquare = (tile) => tile && tile[0] >= 0 && tile[0] < 64 && tile[1] >= 0 && tile[1] < 64;
  const placePlayer = () => (onSquare(playerTile) ? [...playerTile] : [...rules.playerStart]);
  const notes = [];
  if (kill.riseAt === null && kill.joinedAt === null) return { notes: ["vorkath-asleep"], takeover: { begun: false }, placePlayer };
  if (kill.dead !== null) throw new RecordingError("boss-dead", { tick: kill.dead });
  if (kill.riseAt === null) notes.push("fight-joined-under-way");
  const s = replayVorkathTurns(kill, T, rules);
  if (!s.counted) notes.push("attacks-before-special-guessed");
  if (s.nextSpecial === null) notes.push("first-special-drawn");

  // Her hitpoints: the hitsplats on her less the acid's heals, kept within her health bar's range.
  const maxHp = 750; // TABLE (encounter.js reads it so too)
  let hp = maxHp - kill.hits.reduce((sum, { amount }) => sum + amount, 0);
  hp = Math.min(maxHp, Math.max(1, hp));
  if (kill.bar && kill.bar.t === T && kill.bar.now > 0) {
    const [low, high] = barRange(kill.bar.now, kill.bar.width, maxHp);
    if (hp < low || hp > high) notes.push("boss-hitpoints-differ-from-bar");
    hp = Math.min(high, Math.max(low, hp));
  }

  const takeover = {
    begun: true,
    phase: s.phase,
    riseAt: kill.riseAt === null ? -rules.riseImmuneTicks : rel(kill.riseAt),
    hp,
    nextAt: rel(s.nextAt),
    attacks: Math.min(s.attacks, rules.standardsBeforeSpecial),
    nextSpecial: s.nextSpecial,
    pools: [],
    poolsAt: 0,
    acid: null,
    rapid: [],
    fireballThrowAt: null,
    fireballs: [],
    breaths: [],
    shots: [],
    frozenUntil: -1,
    freezeAt: null,
    spawnLanding: null,
    spawn: null,
    spawnGoneAt: null,
  };
  if (s.phase === "rising" && T >= kill.riseAt + rules.riseImmuneTicks) takeover.phase = "active";

  // The acid under way: its pools (on the floor 3 ticks after she starts it), the shots fired. It ends with the last
  // shot, or 33 ticks in.
  if (s.acid) {
    const { startedAt, tiles } = s.acid;
    const shots = kill.rapid.filter(({ t }) => t > startedAt && t <= T).length;
    const ended = shots >= rules.acidRapidShots || T - startedAt >= rules.acidForceEndTicks;
    if (ended) takeover.phase = "active";
    else {
      takeover.acid = { startedAt: rel(startedAt), shots, tiles };
      if (T >= startedAt + rules.acidPoolLandTicks) takeover.pools = tiles;
      else takeover.poolsAt = rel(startedAt + rules.acidPoolLandTicks);
      takeover.rapid = kill.rapid.filter(({ t }) => t === T).map(({ tile }) => ({ tile, landsAt: 1 }));
    }
  }

  // The spawn under way: the icy breath on its way, the player frozen and the spawn thrown, the spawn up, or killed.
  if (s.ice) {
    const ice = kill.shots.find((shot) => shot.t === s.ice.t && shot.kind === "ice");
    const frozenAt = kill.frozen.find((t) => t > s.ice.t) ?? null;
    const freezeAt = frozenAt ?? ice?.landsAt ?? s.ice.t + 2;
    const thrown = kill.throws.find(({ t }) => t >= s.ice.t);
    const spawn = kill.spawns.find((each) => each.at > s.ice.t) ?? null;
    if (T < freezeAt) takeover.freezeAt = rel(freezeAt);
    else {
      takeover.frozenUntil = rel(freezeAt + rules.freezeTicks);
      const landsAt = spawn?.at ?? freezeAt + rules.spawnThrowTicks;
      if (!spawn) {
        if (thrown) takeover.spawnLanding = { tile: thrown.tile, landsAt: rel(landsAt) };
        else takeover.phase = "active"; // nothing thrown: the sim ends the special at once
      } else if (spawn.exploded !== null) {
        // It explodes: the blast the tick after, and she goes on.
        if (spawn.exploded + 1 > T) takeover.spawn = spawnTaken(spawn, rules, rel, { explodesAt: rel(spawn.exploded + 1) });
        else takeover.phase = "active";
      } else if (spawn.dead !== null) {
        // Killed: the player unfrozen 3 ticks on, it gone and she on 5 ticks on (encounter.js, onNpcDefeated).
        takeover.frozenUntil = rel(spawn.dead + rules.spawnUnfreezeTicks);
        if (spawn.dead + rules.spawnDeathTicks > T) takeover.spawnGoneAt = rel(spawn.dead + rules.spawnDeathTicks);
        else {
          takeover.phase = "active";
          takeover.nextAt = Math.max(takeover.nextAt, rel(spawn.dead + rules.spawnDeathTicks));
        }
      } else if (spawn.gone !== null) takeover.phase = "active";
      else takeover.spawn = spawnTaken(spawn, rules, rel, {});
    }
  }
  if (takeover.phase === "active" && takeover.frozenUntil <= 0) takeover.frozenUntil = -1;

  // Her attacks in the air: a breath or a shot landing after T, a fireball reared for or thrown.
  for (const shot of kill.shots) {
    if (shot.t > T || shot.landsAt <= T || shot.kind === "ice") continue;
    if (shot.kind === "ranged" || shot.kind === "magic") takeover.shots.push({ kind: shot.kind, landsAt: rel(shot.landsAt) });
    else takeover.breaths.push({ kind: shot.kind, landsAt: rel(shot.landsAt) });
  }
  const lastFireball = s.turns.filter((turn) => turn.kind === "fireball").at(-1);
  if (lastFireball && lastFireball.t === T) takeover.fireballThrowAt = rel(T + rules.fireballThrowTicks);
  for (const { t, tile } of kill.fireballs) {
    const landsAt = t + rules.fireballLandTicks;
    if (t <= T && landsAt > T) takeover.fireballs.push({ tile, landsAt: rel(landsAt) });
  }
  return { notes, takeover, placePlayer };
}

function spawnTaken(spawn, rules, rel, extra) {
  let hp = Math.max(1, rules.spawnHitpoints - spawn.hits);
  if (spawn.bar && spawn.bar.now > 0) {
    const [low, high] = barRange(spawn.bar.now, spawn.bar.width, rules.spawnHitpoints);
    hp = Math.min(high, Math.max(low, hp));
  }
  return { tile: spawn.tile, hp, bornAt: rel(spawn.at), exploding: extra.explodesAt !== undefined, ...extra };
}
