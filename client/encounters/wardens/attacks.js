import { isNpcInAttackRange } from "../shared/npcAttack.js";
import {
  beams,
  circle,
  distance,
  drones,
  finalFloor,
  key,
  safe,
  slamDelay,
  supported,
  rowWidth,
} from "./floor.js";
import { actor, cue, ids, name, say, spit } from "./actors.js";
import { usesDivine } from "./combatRules.js";
import { floorSlam, effect, graphic, pillarFlashes } from "./effects.js";
import { scaleToaDamage } from "../../toa/zebak/rules.js";

// Scheduling and damage ranges below are inferred for solo unless marked.
// The projectile style is fixed at launch. The engine checks prayer at impact.
export function queue(f, ctx, delay, source, baseDamage, tiles = [], attackType = "typeless", extra = {}) {
  // WIKI fixed energy interception and solo shot caps. Everything else
  // follows the Tombs damage curve, including its +150% cap.
  const scale = (value) => scaleToaDamage(value, f.raid);
  const damage =
    source === "Energy absorption" || source.endsWith(" charged shot")
      ? baseDamage
      : Array.isArray(baseDamage)
        ? baseDamage.map(scale)
        : scale(baseDamage);
  f.pending.push({ due: ctx.tick + delay, source, baseDamage: damage, tiles, attackType, ...extra });
}
export function impacts(f, ctx) {
  const hits = [];
  for (const hit of f.pending) {
    if (hit.due !== ctx.tick) continue;
    const playerPosition = ctx.world.getPlayer().position;
    if ((hit.tiles.length || hit.center) && !hit.tiles.some((tile) => key(playerPosition) === key(tile))) continue;
    // Inferred one damage roll per detonation, even when running outwards.
    if (hit.source === "Siphon shockwave") {
      if (f.waveHit) continue;
      f.waveHit = true;
    }
    // OBS 73 pre-strike tile matches across 11 clears. All three
    // repeats within a burst had no second hit (e.g. 4094/4096 in
    // 1aBHM8OCUbpTnu9ffYNXmA). Do not suppress another hazard.
    if (hit.lightningBurst !== undefined) {
      if (f.lastLightningHit === hit.lightningBurst) continue;
      f.lastLightningHit = hit.lightningBurst;
    }
    // OBS stone 9713-9715 holds the player 8 ticks (3 of 3 raids); the
    // first step came at +8 after clicks at +1, +6 and +7 (f80owdSvb7).
    // OBS no hit at all when 2210 landed on the player (3 of 3).
    if (hit.bind) {
      f.boundUntil = ctx.tick + 8;
      continue;
    }
    // OBS each charged shot took a fifth of its damage in prayer on the
    // hit tick: 5 for 26-29 (7 of 9, the others 6), 9 for the solo 42.
    // The shot never rolls and ignores prayer, so its damage is known here.
    if (hit.source.endsWith(" charged shot")) drainPrayer(ctx, Math.floor(hit.baseDamage[1] / 5));
    hits.push({
      source: hit.source,
      baseDamage: hit.baseDamage,
      attackType: hit.attackType,
      playerPosition: [...playerPosition],
      ...(hit.prayerReduction ? { prayerReduction: hit.prayerReduction } : {}),
      ...(hit.penetrate ? { disablesProtectionPrayersForTicks: 3 } : {}),
    });
  }
  f.pending = f.pending.filter((h) => h.due > ctx.tick);
  return hits;
}

// Empties prayer points as the game does: prayers switch off at zero.
function drainPrayer(ctx, amount) {
  const player = ctx.world.getPlayer();
  const points = player.prayerState?.points;
  if (!points || !amount) return;
  const left = Math.max(0, points - amount);
  player.prayerState = { ...player.prayerState, points: left };
  if (left === 0) ctx.deactivateAllPrayers?.();
}

// OBS Outside cWzt-Ete93nYAkePYl1PvA and Y3k7Kc7xmn5NN4hLyC94WQ.
// Energy starts three tiles from centre and runs a tile per tick. The
// paths branch at the fourth tile.
// The inferred meter's full value. OBS each statue's bar climbs 100 over
// it, a unit a tick (see charge).
export const meterThreshold = (f) => (f.config.ancientHaste ? 42 : 63);
// OBS the plinth under each statue steps through 45606 to 45625 as its bar
// fills, one object per twentieth of the meter, and drops to 45606 when the
// statue releases; before a charged shot it shows 45626 instead until the
// meter restarts (all 23 recordings).
export function plinth(f, side) {
  const line = f.feed[side];
  if (f.phase !== "obelisk" || f.brokenAt !== null) return 45605;
  if (line.charged && f.tick < line.resume) return 45626;
  return 45606 + Math.min(19, Math.floor((20 * line.power) / meterThreshold(f)));
}

export function charge(f, c) {
  const pos = c.world.getPlayer().position;
  // OBS cd96OVMmCrNFZgFdwVULBQ and IkFDNM835zIRvN5Ctdqq1Q. Both
  // speeds emit every two ticks. The inferred meter fills at different rates.
  const period = 2;
  const threshold = meterThreshold(f);
  for (const side of ["west", "east"]) {
    const sign = side === "west" ? -1 : 1;
    const line = f.feed[side];
    if (c.tick === 2 && side === "west") cue(c, "obelisk", "charge"); // OBS 9721
    if (c.tick >= 2 && (c.tick - 2) % period === 0) {
      // OBS each side turns through all three lanes, one per period,
      // counting periods without a packet too: 846 of 846 pairs in 12
      // raids. Both turns and every first lane occur, so the seed picks.
      line.cycle ??= { first: Math.floor(f.random() * 3), turn: f.random() < 0.5 ? 1 : 2 };
      const lane = ((line.cycle.first + line.cycle.turn * ((c.tick - 2) / period)) % 3) - 1;
      line.launched++;
      line.packets.push({ start: c.tick, lane, id: "packet-" + side + "-" + line.launched });
    }
    // Inferred meter fit: one unit per tick and two per arriving packet.
    // Unblocked fast side fires at +28 then every 24 ticks. Blocking
    // the mouth through +31 delays it to +43 and +68 in the duo replay.
    if (c.tick >= 4 && c.tick >= line.resume) line.power++;
    line.packets = line.packets.filter((packet) => {
      const age = c.tick - packet.start;
      // OBS packets wait at x21 or x43 for their last tick.
      // OBS nC5KYKvTjgglNMFMhjRfQQ and xxu3uGr2SMplZGVEySOUUw.
      // Hazards run before movement. Check the packet's previous tile
      // before advancing it. A new packet starts at the inner mouth.
      const from = packet.tile ?? [32 + 2 * sign, 34];
      if (key(from) === key(pos)) {
        line.blocks++;
        queue(f, c, 0, "Energy absorption", 3);
        c.despawnNpc(packet.id);
        return false;
      }
      packet.from = from;
      packet.tile = [32 + sign * Math.min(11, 3 + age), 34 + packet.lane * Math.min(2, age)];
      // OBS each packet is NPC 11769 on 7571, first seen on its first
      // tile, and plays 9735 on its last: all 23 recordings. It steps in
      // its own turn (actors.js), after this check, as the game's does.
      // OBS they face their lane outward from the first tick (512 west,
      // 1536 east, every packet in 12 raids).
      if (!age) {
        const n = actor(packet.id, ids.packet, packet.tile, { size: 1, decor: true });
        n.facing = n.lockedFacing = sign < 0 ? 512 : 1536; // kept on diagonal steps too
        c.spawnNpc(n);
      }
      if (age === 9) cue(c, packet.id, "arrive");
      if (age < 10) return true;
      c.despawnNpc(packet.id);
      if (c.tick >= line.resume) line.power += 2;
      return false;
    });
    // OBS each statue's bar (hp [n, 100] in all 23 recordings) is this
    // meter: a unit a tick, two more per arriving packet, full on the tick
    // it releases and held full until the meter restarts.
    const statue = c.world.getNpc(side);
    if (statue)
      statue.chargeBar =
        c.tick < 4
          ? undefined
          : c.tick < line.resume
            ? { fromTick: 0, toTick: 0 }
            : { fromTick: c.tick - line.power, toTick: c.tick - line.power + threshold };
    if (line.releaseAt === c.tick) {
      if (line.charged) {
        // OBS 2238 is the west shot, 2237 east. Both fly 420 cycles.
        cue(c, side, null, side === "west" ? 2238 : 2237, 14);
        // WIKI solo caps are 45 for Elidinis and 30 for Tumeken, bases 18
        // and 12 at the level cap. OBS the shot never rolls: group hits were
        // floor(12 x level scale) in 7 of 8 raids (raid level, varbit 14380,
        // 280-370; one a point high), the solo HZBO hit 42.
        const cap = side === "west" ? 45 : 30;
        const max = Math.min(cap, scaleToaDamage(side === "west" ? 18 : 12, f.raid));
        queue(f, c, 14, name(side) + " charged shot", [max, max]);
      } else {
        // OBS objects appear three ticks after 9667 and animate four
        // ticks later. Damage frame inferred from the first animation.
        // OBS group hits of floor(3 x level scale), 6 at 280-300 and 7 at
        // 355, one to three per strike (four strikes). Solo inferred the same,
        // as one or two hits.
        queue(f, c, 4, name(side) + " drones", [3, 6], drones(side)); // scaled in queue
        line.dronesAt = c.tick + 4;
      }
    }
    if (line.power < threshold || c.tick < line.next) continue;
    line.power = 0;
    line.resume = c.tick + 4;
    line.next = c.tick + (f.config.ancientHaste ? 24 : 34); // OBS west 38 to 72
    line.charged = line.shot;
    line.shot = !line.shot;
    line.releaseAt = c.tick + 3;
    cue(c, side, "release");
    // OBS 2215 on the statue before a charged shot (30 of 33), 2214
    // before drones (46 of 46).
    if (statue) {
      const target = { kind: "actor", actorId: side, size: statue.size, position: [...statue.position] };
      effect(c, { graphics: [{ spotAnimId: line.charged ? 2215 : 2214, target, height: 0, delayCycles: 0 }] });
    }
    if (f.config.wardenHints) say(c, side, line.charged ? "Charged shot!" : "Drones!");
  }
}

function cast(f, c, source, style, divine = false, animate = true) {
  const projectile = divine
    ? { melee: 2204, range: 2206, magic: 2208 }[style]
    : { range: 2241, magic: source === "shield" ? 2224 : 2208 }[style]; // CACHE
  const delay = divine ? 4 : style === "melee" ? 0 : 3;
  const label = divine ? "Divine projectile" : source === "shield" ? "Warden" : source;
  if (f.config.wardenHints) say(c, source, (divine ? "Divine " : "") + style.toUpperCase());
  cue(c, source, animate && source === "shield" ? (divine ? "magic" : style) : null, projectile, delay);
  // WIKI 22 base maximum for the active Warden's ordinary cast. OBS 468
  // through the right prayer: 0 to a base of 4 (6 at raid level 150, 8 at
  // 300, 9 at 355), the prayer checked as they land. A fifth of them dealt
  // nothing, twice the share of any other value, so about one in eight
  // misses. Unprotected ones ran from 0 to 40.
  // OBS seven unprotected divines dealt a base of 15 to 23 (24 at raid
  // level 150, 41 at 205, 50 at 300); protected ones never did (56 of 56).
  const ordinary = !divine && source === "shield";
  const damage = divine ? [15, 23] : ordinary ? (f.random() < 0.12 ? 0 : [0, 22]) : [6, 26];
  const leak = ordinary && style !== "melee" ? { prayerReduction: { type: "reduce", value: 4 / 22 } } : {};
  queue(f, c, delay, label + " " + style, damage, [], style, leak);
}
// OBS 2199 -> 2200 -> 2198 across downs, with a variable opener.
function startPillar(f, c) {
  const cycle = ["converge", "windmill", "skull"];
  if (f.patternIndex === null) f.patternIndex = Math.floor(f.random() * cycle.length);
  const type = cycle[f.patternIndex];
  // Inferred practice mode repeats one pattern at its normal interval.
  f.patternIndex = (f.patternIndex + 1) % cycle.length;
  cue(c, "pillar", "beam");
  pillarFlashes(f, c, type);
  return type;
}

// OBS xxu3uGr2SMplZGVEySOUUw +429 break, +430 flashes, +432 skull
// animation, +433 cooldown. The primed attack consumes its slot without
// firing. Earlier windmill examples cWzt-Ete93nYAkePYl1PvA and
// D_NXF4SgHCWCqT0aI_-2DQ flash two ticks after a down.
export function fallingPillar(f, c) {
  if (c.tick === f.beamAt && c.tick <= f.deadline - 5) {
    const type = startPillar(f, c);
    f.pillarClips = [
      [c.tick + (type === "skull" ? 2 : 1), type],
      [c.tick + (type === "skull" ? 3 : 4), "cool"],
    ];
    // OBS 24 ticks from rise to next cast for both interrupted windmills.
    // Standard speed and the other patterns inferred.
    f.beamRemaining = f.config.acceleration ? 24 : 28;
    f.chargeOnRise = true; // OBS 9724 at the rise in both (D_NX, uim)
  }
  for (const [tick, clip] of f.pillarClips) if (tick === c.tick) cue(c, "pillar", clip);
}

export function shield(f, c) {
  const npc = c.world.getNpc("shield");
  if (!npc?.alive) return;
  const player = c.world.getPlayer();
  // OBS animation 9660/9661 precedes projectile creation by two ticks.
  // 2241 and 2224 travel three ticks, divine projectiles travel four.
  if (f.shot?.due === c.tick) {
    const { style, divine, bind } = f.shot;
    f.shot = null;
    if (bind) {
      // OBS 0BroP9WsrWeD8xn5aRj1Lg +313 and nC5KYKvTjgglNMFMhjRfQQ
      // +357. Before movement on release we see the last completed tick.
      const tile = [...player.position];
      if (f.config.wardenHints) say(c, "shield", "Imprisonment!");
      // OBS 2210 lasts 120 cycles at standard speed, 90 with Acceleration.
      const flight = f.config.acceleration ? 3 : 4;
      cue(c, "shield", null, 2210, flight, tile);
      effect(c, { graphics: [graphic(1447, tile)] });
      queue(f, c, flight, "Imprisonment", 0, [tile], "typeless", { bind: true });
    } else {
      // OBS a divine switches off the protection prayer on its launch
      // tick in all 33 cases across 13 raids; other prayers stay on.
      // Players turned it back on 1-4 ticks later (2 in 22 of 33).
      if (divine) c.setProtectionPrayer(null);
      cast(f, c, "shield", style, divine, false);
    }
  }
  if (c.tick >= f.attackAt) {
    const close = isNpcInAttackRange(npc, player, 1);
    // OBS one count runs through the whole phase, downs included: four to
    // eight casts to the first special and after each divine (89 of 89 in
    // 23 raids, evenly spread), four after each bind (40 of 40).
    const next = () => 4 + Math.floor(f.random() * 5);
    f.specialAt ??= next();
    const special = ++f.casts >= f.specialAt;
    const divine = special && usesDivine(f.core);
    const bind = special && !divine;
    if (special) f.specialAt += divine ? next() : 4;
    if (close && !special) cast(f, c, "shield", "melee");
    else {
      let style;
      if (divine) style = ["magic", "range", "melee"][Math.floor(f.random() * 3)];
      else if (bind) style = "magic";
      else {
        // OBS ordinary casts switch style in 71 of 190 consecutive pairs
        // across 12 raids (solo 6 of 17). The first style is seeded.
        if (f.castStyle === null) f.castStyle = f.random() < 0.5 ? "magic" : "range";
        else if (f.random() < 0.37) f.castStyle = f.castStyle === "magic" ? "range" : "magic";
        style = f.castStyle;
      }
      cue(c, "shield", special ? "magic" : style);
      f.shot = { due: c.tick + 2, style, divine, bind };
    }
    f.attackAt = c.tick + (f.config.acceleration ? 6 : 7); // OBS six ticks fast, seven standard
  }
  // OBS repeated fast cycles have build and peak at -16 and -8. Standard
  // -22 and -10 in all four standard cycles (0BroP, cd96, IkFD twice).
  if (f.beamAt - c.tick === (f.config.acceleration ? 16 : 22)) cue(c, "pillar", "build");
  if (f.beamAt - c.tick === (f.config.acceleration ? 8 : 10)) cue(c, "pillar", "peak");
  for (const [tick, clip] of f.pillarClips) if (c.tick === tick) cue(c, "pillar", clip);
  if (c.tick >= f.beamAt) {
    const type = startPillar(f, c);
    // OBS 9727/9732/9733, then 9729 and 9724. Skull duration varies.
    const coolAt = c.tick + { skull: 21, converge: 13, windmill: 37 }[type];
    f.pillarClips = [
      [c.tick + (type === "skull" ? 2 : 1), type],
      [coolAt, "cool"],
      [coolAt + 3, "charge"],
    ];
    if (f.config.wardenHints)
      say(
        c,
        "pillar",
        type === "skull" ? "Lightning skull" : type === "converge" ? "Converging beam" : "Windmill",
      );
    // OBS ten 2225 launches at two-tick intervals, each with four ticks of flight.
    if (type === "skull") {
      f.skullAt = c.tick + 3;
      f.lastSkull = null;
    }
    const count = type === "converge" ? 24 : type === "windmill" ? 12 : 0;
    for (let i = 0; i < count; i++) {
      const tiles = beams(type, i, player.position);
      // OBS 2235 axes start six ticks apart. 2236 precedes 2234 by three.
      const delay = type === "windmill" ? 7 + 3 * i : (i < 12 ? 9 : 15) + (i % 12);
      if (!tiles.length) continue;
      // OBS nine hits of base 10 to 15. Five switched the prayers off as they
      // landed (Penetration) and hit no harder.
      queue(f, c, delay, "Obelisk " + type, [10, 15], tiles, "typeless", {
        ...(type === "converge"
          ? { fanAt: c.tick + (i < 12 ? 9 : 15), axis: i < 12 ? "vertical" : "horizontal" }
          : {}),
        penetrate: f.config.penetration,
      });
    }
    // OBS accelerated gaps between uninterrupted 9728 animations. The
    // standard eight extra ticks match the three standard downs that
    // left a charge running (0BroP twice, cd96).
    const interval = { converge: 38, skull: 46, windmill: 62 }[type];
    f.beamAt = c.tick + interval + (f.config.acceleration ? 0 : 8);
  }
  if (c.tick === f.skullAt) {
    // OBS 131 skulls in 12 raids, not aimed at players: 4 to 10 tiles from
    // the pillar's centre, and never within five of the volley's previous
    // skull (0 of 117 pairs; a uniform draw puts 17 there). Uniform within
    // those limits is inferred and matches the 8.5% that share a quadrant.
    let tile;
    do tile = [22 + Math.floor(f.random() * 21), 24 + Math.floor(f.random() * 21)];
    while (distance(tile, [32, 34]) < 4 || (f.lastSkull && distance(tile, f.lastSkull) < 6));
    f.lastSkull = tile;
    cue(c, "pillar", null, 2225, 4, tile);
    effect(c, { graphics: [graphic(1447, tile)] });
    queue(
      f,
      c,
      4,
      "Obelisk skull",
      // OBS skulls do not roll: 26 on all three hits at raid level 300
      // (two raids), floor(12 x scale). One hit at 200 was 18, where this
      // gives 21. Penetration only switches prayers off, as for the beams.
      [12, 12],
      beams("skull", 0, tile),
      "typeless",
      { penetrate: f.config.penetration },
    );
    f.skullAt = ++f.skullCount === 10 ? null : c.tick + 2;
    if (!f.skullAt) f.skullCount = 0;
  }
  // WIKI idle shields regenerate. Inferred delay, period and amount.
  const idle = c.tick - f.lastShieldHit;
  if (idle >= 12 && idle % 4 === 0) npc.vitals.hp = Math.min(npc.vitals.hp + 2, npc.vitals.maxHp);
}

export const slams = ["east", "west", "both"];
export function slam(f, c) {
  if (c.tick < f.attackAt) return;
  // A practice start past a threshold begins its wave instead.
  if (f.waveReady(c)) return;
  const side = slams[f.slamIndex];
  const slow = f.interval > 4;
  cue(c, "restored", slow ? side + "Slow" : side);
  floorSlam(c, side, slow);
  if (f.config.wardenHints)
    say(c, "restored", side === "east" ? "Move west" : side === "west" ? "Move east" : "Centre");
  // OBS the hit lands on the whole tick at or before the recorded graphic,
  // against the tile held before that tick's step: 4 of 4 players who left
  // a tile in time for the later tick were hit, 0 of 59 who reached one.
  const groups = Map.groupBy(
    finalFloor.filter(([x]) => !safe(x, side)),
    (p) => Math.floor(slamDelay(p, slow)),
  );
  for (const [delay, tiles] of groups)
    // OBS 24 hits at raid levels 150-370, each exactly 12 to 18 scaled.
    queue(f, c, delay, "Floor slam", [12, 18], tiles, "typeless", { side, castAt: c.tick });
  f.slamIndex = (f.slamIndex + 1) % 3;
  // OBS ziron_zillr zkE0MrHbS1ldcDyN2_U3dQ: Standard's seven ticks became
  // six from the first slam below half health.
  const boss = c.world.getNpc("restored")?.vitals;
  f.slamGap = f.interval === 7 && boss && boss.hp < boss.maxHp / 2 ? 6 : f.interval;
  f.attackAt = c.tick + f.slamGap;
  f.lastSlamAt = c.tick;
}

// OBS 0BroP9WsrWeD8xn5aRj1Lg in Akkha's room. The ranged/magic
// animation precedes the projectile by two ticks. WIKI prayer is checked
// on release. The spear cue and timings are inferred for the phantom.
function releaseAkkha(f, c) {
  const style = f.akkhaStyle;
  cue(c, "Akkha", null, style === "range" ? 2255 : 2253, 1);
  const next = f.config.stayVigilant
    ? f.random() < 0.5 ? "range" : "magic"
    : Math.floor(f.phantomShots / 3) % 2 ? "magic" : "range";
  if (style !== next) cue(c, "Akkha", next === "range" ? "toRange" : "toMagic");
  f.akkhaStyle = next;
}

// OBS aHnN_Ac3JE7nuu4O2jBrGA, Kephri's room. All 50 paired 1481/2266
// flights targeted the last completed tile when the second leg began.
// WIKI the phantom uses her normal attack. Timing and damage inferred here.
function dropFireball(f, c) {
  const center = [...c.world.getPlayer().position];
  const wide = f.config.aerialAssault;
  const tiles = circle(center, wide ? 1 : 0, finalFloor).filter((p) => supported(p, f));
  effect(c, {
    graphics: tiles.map((p) => graphic(1446, p)),
    projectiles: [{
      spotAnimId: 2266,
      sourcePosition: f.fireball.apex,
      target: { kind: "tile", position: center },
      startDelayCycles: 0,
      endDelayCycles: 90,
      startHeight: 1000,
      endHeight: 38,
      slope: 115,
      startOffset: 0,
    }],
  });
  queue(f, c, 3, "Kephri impact", wide ? [12, 34] : [10, 28], tiles, "magic", { center });
  f.fireball = null;
}

export function phantoms(f, c) {
  if (f.lastRow && f.config.lastPhantoms === "off") return;
  if (f.fireball?.due === c.tick) dropFireball(f, c);
  if (f.pending.some((h) => h.akkha && h.due === c.tick)) releaseAkkha(f, c);
  // OBS both cast every eight ticks, five in enrage. On Insanity (one
  // raid) Zebak took seven then four, Ba-Ba six then three. The other
  // route's pair is inferred alike. Slow practice uses P3 cadence.
  const enraged = f.phase === "enrage" && !(f.lastRow && f.config.lastPhantoms === "slow");
  const quick = f.interval === 3;
  const spellPeriod = quick ? (enraged ? 4 : 7) : enraged ? 5 : 8;
  const bombPeriod = quick ? (enraged ? 3 : 6) : enraged ? 5 : 8;
  // OBS a new phantom joins on the launch, after the channel begins.
  const launched = f.waves - Number(f.phase === "siphons" && c.tick < f.siphonAt);
  if (launched >= 2 && c.tick >= f.spellAt) {
    // WIKI first phantom at second wave
    const source = f.side === "west" ? "Zebak" : "Akkha";
    if (source === "Zebak") {
      // OBS the style changed on 125 of 461 consecutive spits (27%) in
      // 12 distinct clears, 15 of 39 solo. Inferred 0.3.
      const flip = { range: "magic", magic: "range" };
      const style = !f.zebakStyle
        ? f.random() < 0.5 ? "range" : "magic"
        : f.random() < 0.3 ? flip[f.zebakStyle] : f.zebakStyle;
      f.zebakStyle = style;
      if (f.config.wardenHints) say(c, source, style.toUpperCase());
      spit(c, style);
      // OBS four ticks to split, three to arrival. The prayer is checked
      // at +7 (all 282 protected hits blocked). OBS 29 unprotected hits of
      // 6-37; the 24 with a raid level (150-370) are base 3.3-17.5: 37 at 280
      // needs a base of 18. The lower bound is inferred.
      queue(f, c, 7, source + " " + style, [3, 18], [], style);
    } else {
      // WIKI ranged opener and chip through protection. Fraction inferred.
      const style = f.akkhaStyle;
      if (f.config.wardenHints) say(c, source, style.toUpperCase());
      cue(c, source, style);
      queue(f, c, 2, source + " " + style, [6, 26], [], style, {
        akkha: true,
        prayerReduction: { type: "reduce", value: 0.1 },
      });
    }
    f.phantomShots++;
    f.spellAt = c.tick + spellPeriod;
  }
  if (launched >= 3 && c.tick >= f.bombAt) {
    // WIKI second phantom at third wave
    const source = f.side === "west" ? "Ba-Ba" : "Kephri";
    if (source === "Ba-Ba") {
      cue(c, source, "throw");
      // OBS 2250 begins twenty cycles after the throw.
      effect(c, { graphics: [graphic(2250, c.world.getPlayer().position, 20)] });
      // OBS Outside, 11 group clears. Damage clusters six ticks after
      // 2250, so two rocks can be in flight at once during enrage. OBS
      // 11 hits of 20-37 at levels 150-305 under every protection prayer,
      // base 12.5-17.5 after scaling; the 12-18 bounds are inferred.
      queue(f, c, 6, "Ba-Ba impact", [12, 18], [[...c.world.getPlayer().position]]);
    } else {
      // OBS 9577 and 1481 rise for three ticks. Inferred apex one
      // tile toward the platform from the phantom's centre.
      const apex = [24, 36];
      cue(c, source, "fireball", 1481, 3, apex);
      f.fireball = { due: c.tick + 3, apex };
    }
    f.bombAt = c.tick + bombPeriod;
  }
}

// OBS 56 complete 2228 rows in 11 Outside clears. Moving out from
// centre, 922 adjacent pairs never shared an offset. A launch at +2
// was usually followed by +1. Repeats two tiles apart are common.
// Inferred sampling from counts, including the 112 neighbours of centre.
const adjacentBatches = [
  [0, 82, 90, 72],
  [179, 0, 42, 49],
  [36, 164, 0, 44],
  [24, 33, 107, 0],
];
function breakingRow(f, tick) {
  const at = { 32: tick };
  for (const sign of [-1, 1]) {
    let previous;
    for (let i = 1; i < rowWidth(f.edge) / 2; i++) {
      const weights = i === 1 ? [42, 24, 28, 18] : adjacentBatches[previous];
      let roll = f.random() * weights.reduce((a, b) => a + b);
      previous = weights.findIndex((weight) => (roll -= weight) < 0);
      at[32 + sign * i] = tick + previous;
    }
  }
  return { y: f.edge, start: tick, at };
}
export function enrage(f, c) {
  const before = { edge: f.edge, fall: f.fall, tick: c.tick - 1 };
  const occupied = f.lastRow ? null : key(c.world.getPlayer().position);
  if (c.tick === f.lightningAt - 3) cue(c, "restored", "roar"); // OBS 9685
  if (c.tick === f.collapseAt && f.edge > 37) {
    f.fall = breakingRow(f, c.tick);
    // OBS three six-tick cycles between rows, two on Insanity (one raid,
    // all eight rows), with the same four debris batches.
    f.collapseAt += f.fast ? 12 : 18;
  }
  const breaking = f.fall?.y === f.edge;
  if (breaking) {
    const player = c.world.getPlayer();
    const [x, y] = player.position;
    if (y === f.edge && f.fall.at[x] === c.tick) {
      const limit = Math.floor(rowWidth(y - 1) / 2);
      c.teleportPlayer([Math.min(32 + limit, Math.max(32 - limit, x)), y - 1], player.facing);
      queue(f, c, 0, "Collapsing floor", [10, 18]);
    }
    if (c.tick === f.fall.start + 3) f.edge--;
  }
  // OBS 1446 warnings in three consecutive ticks per six-tick cycle.
  // OBS 2197 follows three ticks later, even over newly lost tiles.
  const elapsed = c.tick - f.lightningAt;
  const step = elapsed % 6;
  if (elapsed >= 0 && step < 3) {
    if (!step) f.recent = [];
    // OBS upper medians by six-tick burst across twelve distinct Outside
    // clears, HZBO722IUL1TfbDWUIzAYA the twelfth. Only 1aBHM8OCUbpTnu9ffYNXmA
    // reached the last three below.
    const counts = [
      [9, 7, 6],
      [9, 8, 7],
      [9, 8, 6],
      [17, 15, 14],
      [18, 15, 11],
      [18, 13, 11],
      [21, 16, 12],
      [16, 12, 10],
      [15, 13, 9],
      [17, 13, 9],
      [16, 11, 9],
      [17, 11, 10],
      [17, 11, 8],
      [12, 8, 6],
      [11, 8, 6],
      [12, 8, 7],
      [11, 7, 5],
      [12, 7, 4],
      [8, 6, 9],
      [6, 5, 2],
      [7, 5, 2],
    ];
    // OBS both new duos: warnings can coincide with tile removal,
    // never later. Sample before the current batch falls.
    const pool = finalFloor.filter((p) => supported(p, before) && !f.recent.includes(key(p)));
    // Inferred practice counts. Leave at least one tile clear per burst.
    const practice = f.lastRow
      ? { off: 0, light: 1, heavy: step === 2 ? 2 : 3 }[f.config.lastLightning]
      : undefined;
    // Index the density by the remaining floor. Insanity reaches the
    // next row a burst sooner. Retain the recorded first and last bursts.
    const burst = Math.floor(elapsed / 6);
    const density = f.fast ? 3 * Math.floor(burst / 2) + 2 * (burst % 2) : burst;
    const count =
      practice ??
      (f.lastRow ? undefined : counts[density]?.[step]) ??
      Math.ceil(pool.length * 0.22);
    // OBS 318 of 884 eligible player positions marked vs 145.3 expected
    // uniformly. Adjacent tiles had no such excess. Inferred weight 2.5
    // before sampling without replacement. Keep drill presets uniform.
    const tiles = [];
    let target = pool.findIndex((p) => key(p) === occupied);
    while (pool.length && tiles.length < count) {
      const roll = f.random() * (pool.length + (target < 0 ? 0 : 1.5));
      const index = roll < pool.length ? Math.floor(roll) : target;
      tiles.push(pool.splice(index, 1)[0]);
      if (index === target) target = -1;
      else if (index < target) target--;
    }
    // OBS 81 hits at raid levels 150-440: all but one (13 at 300) are
    // exactly 7 to 11 scaled, evenly spread.
    if (tiles.length) queue(f, c, 3, "Red lightning", [7, 11], tiles, "typeless", { lightningBurst: burst });
    f.recent.push(...tiles.map(key));
  }
  return breaking && Object.values(f.fall.at).includes(c.tick);
}
export function shockwave(f, c, remaining) {
  f.waveHit = false;
  // OBS two skips from x38 that ran in on the burst took no damage.
  // WIKI Energy Siphon and sNjEZ09ZRR4 (description). Click inward
  // when the skulls burst. Inferred two-tick sweep. The first check
  // precedes movement, the next catches a walk from x26/38 but not a run.
  // Inferred 30 per missed skull before raid scaling.
  const bands = Map.groupBy(finalFloor, ([x]) => Math.abs(x - 32) <= 4 ? 1 : 2);
  for (const [delay, tiles] of bands) queue(f, c, delay, "Siphon shockwave", remaining * 30, tiles);
  f.waveEnd = c.tick + 2;
}
