import { scaleToaDamage } from "../client/toa/zebak/rules.js";
import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { attack, equip, offensive, protect, special, use } from "../tools/determinism/scenarios/common.mjs";
import { beams, center, drones, droneCenters, safe, supported, trough, markers } from "../client/encounters/wardens/floor.js";
import { dodge } from "./wardens-movement.mjs";
import { drawPlatform } from "../client/encounters/wardens/platform.js";
import { startAt } from "./wardens-starts.mjs";

await loadEnvironment();
const { enrageEffects, pillarEffects, siphon, wardensAudio } =
  await import("../client/encounters/wardens/effects.js");
const { cue } = await import("../client/encounters/wardens/actors.js");
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const { charge, plinth, shield, impacts, queue, enrage, slam, phantoms, fallingPillar, shockwave } =
  await import("../client/encounters/wardens/attacks.js");
const { layouts, displaceFromSkulls, finalFloor } = await import("../client/encounters/wardens/floor.js");
// TABLE base levels and WIKI scaling. No additional levels from toggles.
const scaled = new WardensEncounter();
scaled.configureRunStart({ wardenLevel: "500", acceleration: true });
assert.equal(scaled.createNpcs()[0].vitals.maxHp, 780);
assert.equal(scaled.shieldNpc().vitals.maxHp, 420);
assert.equal(scaled.core.maxHp, 6750);
assert.equal(scaled.restored().vitals.maxHp, 2640);
assert.equal(scaled.restored().formulaStats.toaRaidLevel, 500);
assert.equal(scaled.restored().formulaStats.levels.defence, 150);
queue(scaled, { tick: 0 }, 1, "Ba-Ba impact", [10, 20]);
assert.deepEqual(scaled.pending[0].baseDamage, [25, 50]);
for (const group of layouts) {
  const ids = new Set(group.map(String));
  assert.equal(ids.size, group.length);
  for (const tile of group) {
    const landing = displaceFromSkulls(tile, group);
    assert.ok(finalFloor.some((p) => String(p) === String(tile)));
    assert.ok(finalFloor.some((p) => String(p) === String(landing)));
    assert.ok(!ids.has(String(landing)));
  }
}
// The practice script runs across the front. Holding the same start
// tile instead must register a hit and never give reflected damage.
const skip = scenarios.find((s) => s.name === "wardens/skip");
for (const cross of [true, false]) {
  let end, begin, hp, wave, burst, recovered;
  const hold = (t, api) => {
    if (api.engine.getEncounterSnapshot().state.waves < 4) return skip.script(t, api);
    api.moveTo(26, 41);
  };
  await runScenario(
    { ...skip, script: cross ? skip.script : hold },
    {
      onTick(t, e) {
        end = e.getEncounterSnapshot().state;
        if (end.waves < 4) return;
        begin ??= t;
        // The boss cannot be hurt until it recovers from the channel. Hits
        // already in flight as it began have landed by the time the skulls do.
        if (t >= begin + 6) hp ??= e.worldState.getNpc("restored").vitals.hp;
        if (hp && (!burst || t < burst + 5)) assert.equal(e.worldState.getNpc("restored").vitals.hp, hp);
        if (t === begin) {
          assert.equal(end.activeSkulls.length, 0);
          assert.equal(end.spawnAt, begin + 6);
          assert.deepEqual(end.skullTiles, []);
          assert.ok(e.worldState.getNpc("Zebak") && e.worldState.getNpc("Ba-Ba"));
          assert.deepEqual(e.worldState.getNpc("restored").overheadPrayers, ["melee", "range", "magic"]);
        }
        if (t === begin + 2) assert.deepEqual(end.skullTiles, layouts[3]);
        if (t < begin + 6) assert.ok(!e.worldState.getNpc("skull-4-0"));
        if (t === begin + 6) assert.equal(end.activeSkulls.length, layouts[3].length);
        // OBS uPPI1QZxPR73oSvGR9_CAQ: the slam graphics on every standing
        // tile but the skulls', 30 cycles after the burst plus six a tile.
        if (end.waveHistory.at(-1).result === "Shockwave" && !wave) {
          wave = e
            .getLastTickEvents()
            .flatMap((event) => event.graphics ?? [])
            .filter((g) => g.spotAnimId >= 2220 && g.spotAnimId <= 2223);
          assert.equal(wave.length, 147 - layouts[3].length);
          for (const { target, delayCycles } of wave) {
            const [x, y] = target.position;
            assert.equal(delayCycles, 30 + 6 * Math.max(Math.abs(x - 32), y - 37));
            assert.ok(!layouts[3].some((p) => String(p) === String(target.position)));
          }
          burst = t;
          assert.equal(e.encounter.attackAt, t + 9);
        }
        // The Warden stays in its channel form for five ticks.
        if (burst && t <= burst + 5)
          assert.equal(e.worldState.getNpc("restored").untargetable, t < burst + 5, "burst +" + (t - burst));
        if (burst && t === burst + 5) recovered = true;
      },
    },
  );
  assert.ok(recovered, "the Warden recovered from the shockwave");
  assert.ok(begin, "the fight reached the fourth wave");
  assert.ok(wave, "the shockwave drew its graphics");
  assert.equal(end.skipped, 1);
  assert.equal(end.dodged, Number(cross));
  assert.equal(end.waveHistory.at(-1).result, cross ? "Skipped" : "Hit");
}
// OBS cWzt-Ete93nYAkePYl1PvA. A blocker stands on the east feed
// through tick 31, then steps off. Check launch and impact separately.
const charging = new WardensEncounter();
charging.configureRunStart({ ancientHaste: true, wardenLevel: "500" });
const blocker = { position: [35, 34], size: 1 };
const ctx = { world: { getPlayer: () => blocker, getNpc: () => undefined }, tickEvents: { emit() {} }, spawnNpc() {}, despawnNpc() {} };
// WIKI and sNjEZ09ZRR4. Check both skip directions, all four
// missed-skull counts and buying just one tick by walking or waiting.
for (const sign of [-1, 1]) {
  for (const wave of layouts) {
    for (const steps of [0, 1, 2]) {
      const f = new WardensEncounter();
      const player = { position: [32 + sign * 6, 42] };
      const world = { getPlayer: () => player };
      shockwave(f, { tick: 0 }, wave.length);
      assert.equal(new Set(f.pending.flatMap((h) => h.tiles.map(String))).size, finalFloor.length);
      assert.equal(impacts(f, { tick: 1, world }).length, 0);
      player.position[0] -= sign * steps;
      const hits = impacts(f, { tick: f.waveEnd, world });
      assert.equal(hits.length, steps === 2 ? 0 : 1);
      if (hits.length) assert.equal(hits[0].baseDamage, wave.length * 30);
    }
  }
}
const releases = [];
const plinths = [];
for (let tick = 1; tick <= 71; tick++) {
  if (tick === 32) blocker.position = [35, 35];
  charging.tick = tick;
  charge(charging, { ...ctx, tick });
  for (const side of ["west", "east"]) if (charging.feed[side].releaseAt === tick) releases.push([side, tick]);
  plinths.push(plinth(charging, "west"));
}
// OBS the plinth climbs a stage per twentieth of the meter, drops to
// 45606 for drones and shows 45626 until the meter restarts after a
// charged shot. Drones strike four ticks after they appear.
assert.equal(plinths[0], 45606);
assert.equal(Math.max(...plinths.slice(0, 27)), 45625);
assert.equal(plinths[27], 45606); // west fills at 28 and releases drones at 31
assert.ok(plinths.slice(27, 31).every((id) => id === 45606));
assert.deepEqual(plinths.slice(51, 55), [45626, 45626, 45626, 45626]);
assert.notEqual(plinths[55], 45626);
assert.equal(charging.feed.west.dronesAt, 35);
assert.deepEqual(releases, [
  ["west", 31],
  ["east", 46],
  ["west", 55],
  ["east", 71],
]);
assert.deepEqual(
  charging.pending.filter((h) => h.source === "Energy absorption").map((h) => h.due),
  Array.from({ length: 15 }, (_, i) => 3 + 2 * i),
);
assert.deepEqual(
  charging.pending.filter((h) => h.source.includes("charged shot")).map((h) => h.due),
  [69, 85],
);
// OBS each side turns through its three lanes, one per two-tick period.
{
  const lanes = { west: [], east: [] };
  const turning = new WardensEncounter();
  for (let tick = 1; tick <= 30; tick++) {
    charge(turning, { ...ctx, tick });
    for (const side of ["west", "east"])
      for (const p of turning.feed[side].packets) if (p.start === tick) lanes[side].push(p.lane);
  }
  for (const side of ["west", "east"]) {
    assert.equal(lanes[side].length, 15);
    assert.equal(new Set(lanes[side].slice(0, 3)).size, 3);
    lanes[side].forEach((lane, i) => i >= 3 && assert.equal(lane, lanes[side][i - 3]));
  }
}
assert.equal(droneCenters("west").length, 30);
assert.equal(droneCenters("east").length, 32);
// WIKI solo charged shots and sidb's stair markers in region 15184.
assert.deepEqual(
  charging.pending.filter((h) => h.source.endsWith(" charged shot")).map((h) => [h.source, h.baseDamage[1]]),
  [
    ["Elidinis charged shot", 45],
    ["Tumeken charged shot", 30],
  ],
);
for (const x of [31, 33]) {
  assert.ok(charging.getArenaConfig().walkableTiles.has(x + ",46"));
  for (const side of ["east", "west"]) assert.ok(!drones(side).some(([a, b]) => a === x && b === 46));
}
// OBS cd96OVMmCrNFZgFdwVULBQ and IkFDNM835zIRvN5Ctdqq1Q. The blocker
// steps off the east mouth on the last intercepted tick in each trio.
for (const [leave, east] of [
  [42, 60],
  [38, 58],
]) {
  const standard = new WardensEncounter();
  blocker.position = [34, 34];
  const starts = [];
  for (let tick = 1; tick <= 75; tick++) {
    charge(standard, { ...ctx, tick });
    if (tick === leave) blocker.position = [34, 36];
    for (const line of Object.values(standard.feed)) if (line.releaseAt === tick + 3) starts.push(tick);
  }
  assert.deepEqual(starts, [38, east, 72]);
  assert.equal(standard.feed.east.blocks, leave / 2);
  assert.equal(standard.pending.find((h) => h.source.includes("charged shot")).due, 89);
}
// OBS nC5KYKvTjgglNMFMhjRfQQ and xxu3uGr2SMplZGVEySOUUw.
// Replay the blocker's completed steps, after each hazard check.
for (const [x, leave, first, last] of [
  [35, 41, 3, 41],
  [34, 43, 4, 42],
]) {
  const f = new WardensEncounter();
  f.configureRunStart({ ancientHaste: true });
  blocker.position = [34, 36];
  const drones = [];
  for (let tick = 1; tick <= 74; tick++) {
    charge(f, { ...ctx, tick });
    if (tick === 2) blocker.position = [x, 34];
    if (tick === leave) blocker.position = [35, 36];
    if (f.feed.east.releaseAt === tick) drones.push(tick);
  }
  assert.deepEqual(
    f.pending.filter((h) => h.source === "Energy absorption").map((h) => h.due),
    Array.from({ length: 20 }, (_, i) => first + 2 * i),
  );
  assert.equal(f.feed.east.blocks, 20);
  assert.equal(first + 2 * (f.feed.east.blocks - 1), last);
  assert.deepEqual(drones, x === 35 ? [48, 73] : [46, 73]);
}
// OBS 2210 flight and 9728 ordering. Isolate the pillar from shield damage.
for (const acceleration of [false, true]) {
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "shield", wardenRoute: "east", acceleration });
  const npc = f.shieldNpc();
  assert.deepEqual(npc.overheadPrayers, ["melee", "magic"]);
  assert.equal(npc.combat.attackRange, 1);
  assert.equal(f.style, "range");
  const context = {
    ...ctx,
    world: { getPlayer: () => blocker, getNpc: (id) => (id === "shield" ? npc : undefined) },
  };
  // WIKI Tumeken closes to melee and hits without a projectile delay.
  blocker.position = [38, 34];
  f.attackAt = 1;
  shield(f, { ...context, tick: 1 });
  assert.equal(impacts(f, { ...context, tick: 1 })[0].attackType, "melee");
  // OBS 0BroP9WsrWeD8xn5aRj1Lg +312..314. Distinguish the animation
  // tile, the locked tile and the tile occupied at release.
  f.core.hp = 0.5 * f.core.maxHp;
  f.specialAt = 2;
  assert.ok(f.getArenaConfig().walkableTiles.has("25,46"));
  blocker.position = [26, 41];
  const cast = f.attackAt;
  assert.equal(cast - 1, acceleration ? 6 : 7);
  shield(f, { ...context, tick: cast });
  shield(f, { ...context, tick: cast + 1 });
  blocker.position[0] = 28; // completed movement at cast +1
  shield(f, { ...context, tick: cast + 2 });
  blocker.position[0] = 30; // move again after release
  const impact = cast + 2 + (acceleration ? 3 : 4);
  assert.equal(f.pending[0].due, impact);
  assert.deepEqual(f.pending[0].tiles, [[28, 41]]);
  if (!acceleration) blocker.position[0] = 28;
  assert.equal(impacts(f, { ...context, tick: impact }).length, 0); // OBS binds without a hit
  assert.equal(f.boundUntil > impact, !acceleration);
  if (!acceleration) assert.equal(f.boundUntil, impact + 8); // OBS
  f.attackAt = Infinity;
  f.patternIndex = 0;
  for (const [index, period] of [38, 62, 46].entries()) {
    const tick = f.beamAt;
    const flashes = [];
    shield(f, { ...context, tick, tickEvents: { emit: (e) => flashes.push(...(e.graphics ?? [])) } });
    // OBS four bursts of three, on the perimeter around the pillar.
    assert.equal(flashes.length, 12);
    for (const [i, g] of flashes.entries()) {
      const [x, y] = g.target.position;
      assert.equal(Math.max(Math.abs(x - 32), Math.abs(y - 34)), 2);
      assert.equal(g.spotAnimId, [2199, 2200, 2198][index]);
      assert.equal(g.delayCycles, 30 * Math.floor(i / 3));
    }
    assert.equal(f.beamAt - tick, period + (acceleration ? 0 : 8));
    assert.equal(f.patternIndex, (index + 1) % 3);
  }
}
// OBS one special count runs through the downs: four to eight casts to the
// first special and after a divine (89 of 89), four after a bind (40 of 40).
{
  const gaps = { divine: new Set(), bind: new Set() };
  for (let i = 0; i < 12; i++) {
    const f = new WardensEncounter();
    f.reset({ encounterSeed: i + 1 });
    f.configureRunStart({ wardenStart: "shield", wardenRoute: "west", acceleration: true });
    const npc = f.shieldNpc();
    const far = { position: [26, 41], size: 1 };
    const c = { ...ctx, world: { getPlayer: () => far, getNpc: () => npc }, spawnNpc() {}, despawnNpc() {}, setProtectionPrayer() {} };
    let last = "divine", since = 0;
    for (let n = 1; n <= 40; n++) {
      // Go down after every seventh cast; the core falls below 60% halfway.
      if (n % 7 === 0) {
        f.downs++;
        f.startShield({ ...c, tick: 1000 * n });
      }
      f.core.hp = Math.ceil(f.core.maxHp * (n <= 20 ? 0.7 : 0.3));
      f.attackAt = 1000 * n + 1;
      f.beamAt = Infinity;
      shield(f, { ...c, tick: 1000 * n + 1 });
      since++;
      const { divine, bind } = f.shot;
      f.shot = null;
      if (!divine && !bind) continue;
      gaps[last].add(since);
      last = divine ? "divine" : "bind";
      since = 0;
    }
  }
  assert.deepEqual([...gaps.divine].sort(), [4, 5, 6, 7, 8]);
  assert.deepEqual([...gaps.bind], [4]);
}
// OBS hits by raid level: lightning and slams are 7-11 and 12-18 scaled,
// protected casts reach a base of 4, divines 15-23, beams 10-15.
for (const [wardenLevel, light, floor] of [["0", [7, 11], [12, 18]], ["150", [11, 17], [19, 28]], ["300", [15, 24], [26, 39]]]) {
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "final", wardenLevel });
  queue(f, { tick: 0 }, 1, "Red lightning", [7, 11]);
  queue(f, { tick: 0 }, 1, "Floor slam", [12, 18]);
  assert.deepEqual(f.pending.map((h) => h.baseDamage), [light, floor]);
}
{
  const f = new WardensEncounter();
  f.reset({ encounterSeed: 5 });
  f.configureRunStart({ wardenStart: "shield", wardenRoute: "west", wardenLevel: "300" });
  const npc = f.shieldNpc();
  const far = { position: [26, 41], size: 1 };
  const c = { ...ctx, world: { getPlayer: () => far, getNpc: () => npc }, setProtectionPrayer() {} };
  f.beamAt = Infinity;
  f.specialAt = 400;
  for (let n = 1; n <= 400; n++) {
    f.attackAt = 10 * n;
    shield(f, { ...c, tick: 10 * n });
    shield(f, { ...c, tick: 10 * n + 2 });
  }
  const casts = f.pending.filter((h) => h.source.startsWith("Warden "));
  const missed = casts.filter((h) => h.baseDamage === 0).length;
  assert.ok(missed > 25 && missed < 75, "misses " + missed); // about one in eight
  const hit = casts.find((h) => h.baseDamage !== 0);
  assert.deepEqual(hit.baseDamage, [0, 48]);
  assert.equal(Math.floor(48 * hit.prayerReduction.value), 8);
  assert.deepEqual(f.pending.find((h) => h.source.startsWith("Divine")).baseDamage, [33, 50]);
}
// OBS xxu3uGr2SMplZGVEySOUUw. Beam at +152, then +190.
// A sector warned at +194 lands at +197 across the +196 break.
{
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "shield", acceleration: true });
  const npc = f.shieldNpc(),
    clips = [];
  const c = {
    ...ctx,
    world: { getPlayer: () => blocker, getNpc: () => npc },
    spawnNpc() {},
    despawnNpc() {},
    tickEvents: { emit: (e) => clips.push(...(e.graphics ?? [])) },
  };
  f.patternIndex = 0;
  f.attackAt = Infinity;
  f.beamAt = 152;
  function run(tick) {
    clips.length = 0;
    if (f.phase === "shield") shield(f, { ...c, tick });
    pillarEffects(f, { ...c, tick });
    impacts(f, { ...c, tick });
  }
  for (let tick = 152; tick <= 200; tick++) {
    run(tick);
    const axis = clips.filter((g) => g.spotAnimId === 2234);
    if (tick === 160 || tick === 166) {
      assert.equal(axis.length, tick === 160 ? 22 : 20);
      for (const g of axis) {
        const [x, y] = g.target.position;
        assert.ok(tick === 160 ? x === 32 : y === 34);
        assert.equal(g.delayCycles, 2 * Math.max(Math.abs(x - 32), Math.abs(y - 34)));
      }
    }
    if (tick === 161 || tick === 167) {
      const fan = clips.filter((g) => g.spotAnimId === 2235);
      assert.equal(fan.length, tick === 161 ? 274 : 272);
      assert.ok(fan.every((g) => g.delayCycles >= 0 && g.delayCycles <= 330 && g.delayCycles % 30 === 0));
    }
    if (tick === 194) assert.equal(clips.filter((g) => g.spotAnimId === 2236).length, 108);
    if (tick === 196) {
      f.openCore({ ...c, tick }, npc);
      // OBS the interrupted windmill cools a tick later and recharges at the rise.
      assert.ok(f.pillarClips.some(([at, clip]) => at === 197 && clip === "cool"));
      assert.equal(f.chargeOnRise, true);
    }
    if (tick === 197) assert.deepEqual([axis.length, clips.length], [108, 108]);
    if (tick > 197) assert.equal(clips.length, 0);
  }
  f.startShield({ ...c, tick: 228 });
  assert.equal(f.chargeOnRise, false);
  assert.equal(f.beamAt, 248);
  assert.equal(f.patternIndex, 2);
  f.pillarClips = [];
  f.beamAt = 332;
  f.openCore({ ...c, tick: 323 }, npc);
  assert.equal(f.chargeOnRise, false);
  f.startShield({ ...c, tick: 363 });
  assert.equal(f.beamAt, 368);
  // OBS the primed skull flashes on +430 without launching 2225.
  f.patternIndex = 2;
  f.beamAt = 430;
  f.openCore({ ...c, tick: 429 }, npc);
  clips.length = 0;
  for (let tick = 430; tick <= 435; tick++) fallingPillar(f, { ...c, tick });
  assert.equal(f.patternIndex, 0);
  assert.equal(f.skullAt, null);
  assert.equal(clips.filter((g) => g.spotAnimId === 2198).length, 12);
}
// OBS Outside Y3k7Kc7xmn5NN4hLyC94WQ and 0BroP9WsrWeD8xn5aRj1Lg.
// Ba-Ba locks a tile at launch. The next enrage throw precedes impact.
for (const returnToTile of [false, true]) {
  const f = new WardensEncounter();
  startAt(f, "enrage", { wardenRoute: "west" });
  f.spellAt = Infinity; // Isolate the falling rocks from Zebak.
  const player = { ...blocker, position: [32, 41] };
  const context = { ...ctx, world: { ...ctx.world, getPlayer: () => player } };
  for (let tick = 1; tick <= 12; tick++) {
    if (tick === 6) player.position = [33, 41];
    if (tick === 7 && returnToTile) player.position = [32, 41];
    if (tick === 8) player.position = [33, 41];
    const c = { ...context, tick };
    phantoms(f, c);
    if (tick === 6) assert.deepEqual(f.pending.map((h) => h.due), [7, 12]);
    const hit = (tick === 7 && returnToTile) || tick === 12;
    const landed = impacts(f, c);
    assert.deepEqual(landed.map((h) => h.source), hit ? ["Ba-Ba impact"] : []);
    // OBS base 12.5-17.5 under every prayer; typeless, so protection is ignored.
    for (const h of landed) assert.equal(h.attackType, "typeless");
    for (const h of landed) assert.deepEqual(h.baseDamage, [12, 18].map((v) => scaleToaDamage(v, f.raid)));
  }
}
// WIKI Tumeken P2 leads to Akkha and Kephri. Test both invocations
// against the same roll and the same target, away from the edges.
for (const enabled of [false, true]) {
  const f = new WardensEncounter();
  startAt(f, "enrage", { wardenRoute: "east", stayVigilant: enabled, aerialAssault: enabled });
  f.random = () => 0.75;
  const player = { ...blocker, position: [32, 41] };
  const context = { ...ctx, world: { ...ctx.world, getPlayer: () => player } };
  phantoms(f, { ...context, tick: 1 });
  assert.equal(f.pending[0].attackType, "range");
  assert.equal(f.pending[0].due, 3);
  assert.equal(f.pending.length, 1);
  phantoms(f, { ...context, tick: 3 });
  assert.equal(impacts(f, { ...context, tick: 3 })[0].prayerReduction.type, "reduce");
  // Move during the rise and again during descent. Only the first move
  // changes the destination. OBS aHnN_Ac3JE7nuu4O2jBrGA in Kephri's room.
  player.position = [34, 43];
  phantoms(f, { ...context, tick: 4 });
  const [impact] = f.pending;
  assert.deepEqual(impact.center, [34, 43]);
  assert.equal(impact.attackType, "magic");
  assert.equal(impact.due, 7);
  assert.equal(impact.baseDamage[1], enabled ? 34 : 28);
  assert.equal(impact.source, "Kephri impact");
  assert.equal(impact.tiles.length, enabled ? 9 : 1);
  player.position = [33, 42];
  phantoms(f, { ...context, tick: 6 });
  assert.equal(impacts(f, { ...context, tick: 7 }).length, Number(enabled));
  assert.equal(f.pending[0].attackType, enabled ? "magic" : "range");
}
const { getCombatAchievements } = await import("../client/combatAchievements/tracker.js");

// WIKI opposite side for one arm, middle for both. Traps and lane geometry
// are expressed in CACHE local coordinates of the practice platform.
for (const [i, side] of ["east", "both", "west"].entries()) {
  assert.deepEqual(
    [31, 32, 33].map((x) => safe(x, side)),
    [0, 1, 2].map((j) => j === i),
  );
}
for (const [x, lanes] of [
  [34, [34]],
  [35, [34]],
  [36, [33, 34, 35]],
  [37, [32, 34, 36]],
  [42, [32, 34, 36]],
]) {
  assert.deepEqual(
    trough("east")
      .filter((p) => p[0] === x)
      .map((p) => p[1]),
    lanes,
  );
  assert.deepEqual(
    trough("west")
      .filter((p) => p[0] === 64 - x)
      .map((p) => p[1]),
    lanes,
  );
}
assert.deepEqual(beams("converge", 1), [
  [31, 22],
  [33, 22],
  [32, 23],
  [32, 45],
  [31, 46],
  [33, 46],
]);
assert.deepEqual(beams("converge", 13), [
  [21, 33],
  [43, 33],
  [22, 34],
  [42, 34],
  [21, 35],
  [43, 35],
]);
// OBS 2235 and 2236, full footprints including the perimeter.
for (const [start, count] of [
  [0, 274],
  [12, 272],
]) {
  const tiles = Array.from({ length: 12 }, (_, i) => beams("converge", start + i)).flat();
  assert.equal(tiles.length, count);
  assert.equal(new Set(tiles.map((p) => p.join(","))).size, count);
}
assert.deepEqual(
  Array.from({ length: 5 }, (_, i) => beams("windmill", i).length),
  [108, 108, 118, 156, 118],
);
assert.ok(drones("east").every(([x, y]) => !drones("west").some(([a, b]) => x === a && y === b)));
assert.equal(beams("skull", 0, center).length, 41); // WIKI 7x7 less eight safe tiles
assert.deepEqual(
  Array.from(
    { length: 5 },
    (_, i) => beams("windmill", i).filter(([x, y]) => y === 46 && Math.abs(x - 32) === 1).length,
  ),
  [1, 1, 0, 0, 0],
);

// The three indexed Outside clears each have 15 ticks between the restoration
// message and first restored definition. The core can take two or three downs.
for (const scenario of scenarios.slice(0, 2)) {
  const phases = [],
    waves = new Set(),
    channelChecked = new Set(),
    forms = new Set();
  let restoration, firstFinal, edge, downs, broken, landing, defeated;
  const steps = [];
  const projections = new Map();
  const result = await runScenario(scenario, {
    onTick(t, e) {
      const s = e.getEncounterSnapshot().state;
      // OBS both duos. Restore scenery disappears in three stages.
      const end = e.encounter.outcome;
      if (end.phase === "resolving" || end.phase === "victory") {
        const age = s.tick - end.decisiveTick;
        const present = (id) => !!e.worldState.getNpc(id);
        assert.equal(present(s.side === "west" ? "Zebak" : "Akkha"), age < 3);
        assert.equal(present(s.side === "west" ? "Ba-Ba" : "Kephri"), age < 3);
        assert.equal(present("ruin-0"), age < 22);
        assert.equal(present("phantom-enraged"), age < 25);
      }
      // OBS west approach. Mirror on the opposite side.
      if ((s.phase === "waking" || s.phase === "shield") && steps.length < 5) {
        const n = e.worldState.getNpc("shield") ?? e.worldState.getNpc(s.side);
        if (steps.length || n.position[0] !== (s.side === "west" ? 16 : 44)) steps.push(n.position[0]);
      }
      if (s.phase === "falling" && phases.at(-1) !== "falling") broken = t;
      if (s.phase === "core" && phases.at(-1) !== "core") {
        landing = t;
        assert.equal(landing - broken, 7);
        if (s.downs === 1) assert.equal(s.deadline - landing, 23);
      }
      if (s.phase === "rising" && phases.at(-1) === "core" && s.downs === 1) assert.equal(t - landing, 23);
      if (s.phase === "shield" && e.player().attackTarget === "shield" && !projections.has(s.style)) {
        const shot = e.getAdjustedTheoreticalDps();
        assert.ok(Math.abs(shot.accuracy - 1) < 1e-10);
        projections.set(s.style, [shot.profileMaxHit, shot.maxHit, shot.expectedRolledDamagePerAttack]);
      }
      if (s.phase === "core") {
        const core = e.worldState.getNpc("core");
        assert.ok(e.encounter.getArenaConfig().walkableTiles.has(core.position.join(",")));
      }
      if (phases.at(-1) !== s.phase) phases.push(s.phase);
      if (s.phase === "defeated") defeated ??= t;
      if (s.phase === "restoring") restoration ??= t;
      if (s.phase === "final") firstFinal ??= t;
      if (s.phase === "siphons") waves.add(s.waves);
      // OBS each channel begins one tick before the next slam would: six or
      // five ticks after the last at Standard, two on Insanity.
      if (s.phase === "siphons" && phases.at(-2) !== "siphons" && phases.at(-1) === "siphons" && !channelChecked.has(s.waves)) {
        channelChecked.add(s.waves);
        const after = e.encounter.interval === 3 ? [2] : [6, 5];
        assert.ok(after.includes(t - e.encounter.lastSlamAt), "wave " + s.waves + " +" + (t - e.encounter.lastSlamAt));
      }
      if (s.phase === "core") downs = s.downs;
      if (s.phase === "enrage") edge = s.edge;
      for (const n of e.worldState.getNpcs()) forms.add(n.npcTypeId);
    },
  });
  assert.equal(result.outcome, "victory", scenario.name + " " + phases.join(" "));
  assert.equal(channelChecked.size, 4);
  assert.deepEqual(steps, scenario.mechanics.wardenRoute === "east" ? [43, 42, 41, 40, 39] : [17, 18, 19, 20, 21]);
  // OBS median two ticks from the last core splat to the message.
  assert.equal(restoration - defeated, 1);
  assert.equal(firstFinal - restoration, 15);
  assert.ok(downs > 0);
  // WIKI damage bands with the fixture's Shadow and twisted bow in mage gear.
  assert.deepEqual(projections.get("magic"), [68, 40, 33.5]);
  // In the reverse fixture the bow opens P2 at tick 73. The west
  // route first equips it after the first down at tick 117.
  assert.deepEqual(
    projections.get("range"),
    scenario.mechanics.wardenRoute === "east" ? [56, 27, 21.5] : [54, 26, 20.5],
  );
  assert.deepEqual([...waves], [1, 2, 3, 4]);
  assert.ok(edge >= 37 && edge <= 45);
  const expected =
    scenario.mechanics.wardenRoute === "east"
      ? [11756, 11770, 11761, 11777, 11776, 11759, 11767, 11768, 11766]
      : [11753, 11771, 11762, 11774, 11775, 11760, 11767, 11768, 11765]; // OBS Elidinis, inferred counterpart
  for (const id of expected) assert.ok(forms.has(id), "missing form " + id);
}

// Compare the plain rapier script with the WIKI melee switch and dagger
// specials. The indexed expert clears took two or three downs (OBS).
function hitCore(api, find) {
  const p = api.player();
  if (p.offensivePrayer !== "Piety") offensive(api, "Piety");
  const spec = p.specialAttack.energy >= 25;
  for (const [id, slot] of [
    [spec ? 5698 : 22324, "weapon"],
    [29801, "amulet"],
    [21295, "cape"],
    [22981, "hands"],
    [28307, "ring"],
    [22322, "shield"],
  ]) {
    if (find(id) >= 0) equip(api, find(id), slot);
  }
  if (spec && !p.isSpecialAttackActive) special(api);
  if (p.attackTarget !== "core") attack(api, "core");
}
let exposures = 0;
const geared = await runScenario({
  ...scenarios[0],
  script(tick, api) {
    const s = api.engine.getEncounterSnapshot().state;
    const p = api.player();
    if (s.phase !== "core") {
      scenarios[0].script(tick, api);
      if (p.offensivePrayer === "Piety") offensive(api, "Piety");
      return;
    }
    exposures = s.downs;
    const find = (id) => p.inventory.findIndex((item) => item?.id === id);
    // CACHE loadout IDs. WIKI dagger specials cost 25% without adrenaline.
    if (s.downs === 1 && find(12695) >= 0) use(api, find(12695));
    hitCore(api, find);
  },
});
assert.equal(geared.outcome, "victory");
assert.equal(exposures, 2);
// Standard ladder, raid level zero. No infinite health, invocations,
// phase commands, boss health edits or direct writes to player state.
for (const [index, wardenRoute] of ["west", "east"].entries()) {
  const result = await runScenario({
    ...scenarios[index],
    mechanics: { wardenRoute, infiniteHealth: false },
    script(tick, api) {
      const p = api.player();
      const s = api.engine.getEncounterSnapshot().state;
      api.moveTo(...p.position);
      const find = (id) => p.inventory.findIndex((item) => item?.id === id);
      const pray = (prayer) => {
        if (p.activePrayer !== prayer) protect(api, prayer);
      };
      if (wardenRoute === "east" && s.waves >= 2) {
        // WIKI protect before launch. Count the attacks already seen.
        const shots = api.engine.damageHistory.filter((h) => h.source?.startsWith("Akkha ")).length;
        pray(Math.floor(shots / 3) % 2 ? "ProtectMagic" : "ProtectRange");
      } else if (s.incoming && s.incoming.attackType !== "typeless") {
        pray({ magic: "ProtectMagic", range: "ProtectRange", melee: "ProtectMelee" }[s.incoming.attackType]);
      } else if (s.phase === "shield" && wardenRoute === "east") pray("ProtectMelee");
      // CACHE food and potions from loadouts.shadow.
      if (p.vitals.hp < 61) {
        const food = find(13441) >= 0 ? find(13441) : find(6685);
        if (food >= 0) use(api, food);
      }
      if (p.prayerState.points < 15 && find(3024) >= 0) use(api, find(3024));
      if (s.phase === "core") {
        hitCore(api, find);
        return;
      }
      if (p.offensivePrayer === "Piety") offensive(api, "Piety");
      if ((s.phase === "final" || s.phase === "enrage") && dodge(api, s)) return;
      scenarios[0].script(tick, api);
    },
  });
  assert.equal(result.outcome, "victory", wardenRoute + " with finite health");
}

for (const [lastLightning, count] of [
  ["off", 0],
  ["light", 3],
  ["normal", 6],
  ["heavy", 8],
]) {
  const row = new WardensEncounter();
  row.configureRunStart({ wardenStart: "lastRow", lastLightning, lastPhantoms: "off" });
  assert.deepEqual(row.getDefaultPlayerStart(row.config), [32, 37]);
  assert.equal(row.getArenaConfig().walkableTiles.size, 9);
  assert.deepEqual(
    row.createNpcs().map((n) => n.id),
    ["restored", "phantom-enraged"],
  );
  for (let tick = 1; tick <= 3; tick++) {
    row.tick = tick;
    enrage(row, { tick });
  }
  assert.equal(new Set(row.recent).size, count);
  assert.equal(row.getSnapshot().state.collapseAt, null);
}
const fight = new WardensEncounter();
startAt(fight, "enrage");
// OBS Outside Y3k7Kc7xmn5NN4hLyC94WQ. The cache decorations and
// collision agree at both edges of each row, right up to the boss.
const arena = fight.getArenaConfig().walkableTiles;
assert.equal(arena.size, 147);
for (const [i, width] of [9, 11, 13, 15, 17, 19, 21, 21, 21].entries()) {
  for (let x = 21; x <= 43; x++) assert.equal(arena.has(x + "," + (37 + i)), Math.abs(x - 32) < width / 2);
}
assert.deepEqual(fight.restored().position, [30, 32]);
assert.deepEqual(fight.phantom(0).position, [39, 33]);
assert.deepEqual(fight.phantom(1).position, [21, 33]);
// OBS 9675 east covers 78 tiles. The side and rear of the platform
// receive their graphics later even when one coordinate is close.
for (const [wardenSpeed, period] of Object.entries({ standard: 7, overclocked: 6, double: 4, insanity: 3 })) {
  const speed = new WardensEncounter();
  speed.configureRunStart({ wardenStart: "final", wardenSpeed });
  slam(speed, { ...ctx, tick: 10 });
  assert.equal(speed.attackAt, 10 + period);
}

const testSlam = new WardensEncounter();
testSlam.configureRunStart({ wardenStart: "final", wardenRoute: "west", wardenSpeed: "double" });
// OBS ziron_zillr zkE0MrHbS1ldcDyN2_U3dQ, Standard: the slower clips,
// graphics from 90 cycles, a hit at +3, and six ticks below half health.
{
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "final", wardenSpeed: "standard" });
  assert.equal(f.attackAt, 6);
  const boss = f.restored();
  const events = [];
  const world = { getPlayer: () => blocker, getNpc: () => boss };
  const at = (tick) => slam(f, { ...ctx, world, tick, tickEvents: { emit: (event) => events.push(event) } });
  at(10);
  assert.ok(events.some((e) => e.animations?.some((a) => a.clipId === "eastSlow")));
  assert.equal(
    events.flatMap((e) => e.graphics ?? []).find((g) => String(g.target.position) === "38,39").delayCycles,
    126,
  );
  assert.equal(Math.min(...f.pending.map((h) => h.due)), 13);
  assert.equal(f.attackAt, 17);
  boss.vitals.hp = Math.floor(boss.vitals.maxHp / 2) - 1;
  at(17);
  assert.equal(f.attackAt, 23);
}
// OBS a channel begins one tick before the next slam at every speed.
for (const [wardenSpeed, gap] of Object.entries({ standard: 6, overclocked: 5, double: 3, insanity: 2 })) {
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "final", wardenSpeed });
  const boss = f.restored();
  const world = { getPlayer: () => blocker, getNpc: () => boss };
  slam(f, { ...ctx, world, tick: 10 });
  boss.vitals.hp = Math.floor(boss.vitals.maxHp * 0.79);
  for (let t = 11; t < 17; t++) assert.equal(f.waveReady({ world, tick: t }), t === 10 + gap, wardenSpeed + " +" + (t - 10));
}
assert.equal(testSlam.attackAt, 6);
const visuals = [];
const tickEvents = { emit: (event) => visuals.push(event) };
slam(testSlam, { ...ctx, tickEvents, tick: 10 });
assert.ok(!visuals.some((e) => e.type === "overhead_text"));
const impacts3d = visuals.flatMap((e) => e.graphics ?? []);
assert.equal(impacts3d.length, 78);
assert.ok(impacts3d.every((g) => g.spotAnimId >= 2220 && g.spotAnimId <= 2223));
assert.equal(impacts3d.find((g) => String(g.target.position) === "38,39").delayCycles, 96);
assert.equal(markers(testSlam.getSnapshot().state).length, 0);
assert.equal(testSlam.attackAt, 14);
// OBS 1447 to first phantom animations in the three group waves.
for (const [wave, spit, bomb, wardenSpeed] of [
  [2, 8, null, "double"],
  [3, 4, 8, "double"],
  [4, 5, 5, "double"],
  [2, 7, null, "insanity"],
  [3, 3, 7, "insanity"],
  [4, 1, 3, "insanity"],
]) {
  const drill = new WardensEncounter();
  startAt(drill, "wave" + wave, { wardenRoute: "west", wardenSpeed });
  drill.beginWave({ ...ctx, tick: 1, spawnNpc() {}, teleportPlayer() {} }, drill.restored());
  assert.equal(drill.siphonAt, 3);
  drill.launchWave({ ...ctx, tick: 3, spawnNpc() {} });
  assert.equal(drill.spellAt, 3 + spit);
  if (bomb !== null) assert.equal(drill.bombAt, 3 + bomb);
}
const dueAt = (x, y) => testSlam.pending.find((h) => h.tiles.some(([a, b]) => a === x && b === y))?.due;
assert.equal(testSlam.pending.flatMap((h) => h.tiles).length, 78);
assert.equal(dueAt(32, 37), 12);
// OBS damage on the whole tick at or before the graphic.
assert.equal(dueAt(33, 38), 12);
assert.equal(dueAt(38, 39), 13);
assert.equal(dueAt(32, 45), 13);
assert.equal(dueAt(31, 37), undefined);
testSlam.config.wardenHints = true;
testSlam.config.wardenMarkers = true;
slam(testSlam, { ...ctx, tickEvents, tick: 14 });
assert.ok(visuals.some((e) => e.type === "overhead_text" && e.overheadText === "Move east"));
assert.ok(markers(testSlam.getSnapshot().state).some((m) => m.color === "#37F597"));

// OBS 1446, 2197 and 2228. Test every intermediate collision mask,
// displacement on losing support, and continued last-row warnings.
const runner = { position: [32, 45], facing: 0 };
let pushed = 0;
const collapseCtx = {
  world: { getPlayer: () => runner },
  teleportPlayer(p) {
    pushed++;
    runner.position = p;
  },
};
let previous = 147;
for (let tick = 1; tick <= 150; tick++) {
  fight.tick = tick;
  const changed = enrage(fight, { ...collapseCtx, tick });
  const live = fight.getArenaConfig().walkableTiles;
  assert.equal(changed, previous !== live.size);
  if (tick === 2) assert.equal(live.has("32,45"), false);
  if (tick >= 2 && tick <= 4) assert.ok(live.size > 126 && live.size < previous);
  if (tick === 5) assert.equal(live.size, 126);
  assert.ok(live.has(runner.position.join(",")));
  previous = live.size;
  const step = (tick - 1) % 6;
  if (step < 3) {
    const hit = fight.pending.find((h) => h.source === "Red lightning" && h.due === tick + 3);
    assert.ok(
      hit.tiles.every(
        ([x, y]) => live.has([x, y].join(",")) || (fight.fall?.y === y && fight.fall.at[x] === tick),
      ),
    );
    if (tick <= 3) assert.equal(hit.tiles.length, [9, 7, 6][step]);
    assert.equal(new Set(fight.recent).size, fight.recent.length);
  }
  impacts(fight, { ...collapseCtx, tick });
}
assert.equal(pushed, 8);
assert.equal(fight.edge, 37);
const tiles = fight.getArenaConfig().walkableTiles;
assert.equal(tiles.size, 9);
assert.ok([...tiles].every((tile) => tile.endsWith(",37")));
// OBS 2228 replaces a tile as soon as it leaves collision. A single
// crackle plays on each impact tick, regardless of how many tiles strike.
const storm = new WardensEncounter();
startAt(storm, "enrage");
for (let tick = 1; tick <= 6; tick++) {
  storm.tick = tick;
  const context = { ...ctx, tick, tickEvents };
  enrage(storm, context);
  enrageEffects(storm, context);
  impacts(storm, context);
}
const debris = visuals.flatMap((e) => e.projectiles ?? []).filter((p) => p.spotAnimId === 2228);
assert.equal(debris.length, 21);
assert.equal(new Set(debris.map((p) => p.sourcePosition.join(","))).size, 21);
assert.ok(debris.every((p) => p.endDelayCycles === 90 && String(p.target.position) === "32,10"));
assert.equal(visuals.filter((e) => e.wardenSound === "strike").length, 3);
const impactsWithSound = visuals.filter((e) => e.wardenSound === "strike");
assert.deepEqual(impactsWithSound.map((e) => e.strikeStep), [0, 1, 2]);
const volumes = impactsWithSound.map((e) => wardensAudio.rules.inferno_visual.resolve(e).volume);
assert.ok(volumes[0] > volumes[1] && volumes[1] > volumes[2]);
assert.ok(impactsWithSound.every((e) => e.graphics.every((g) => g.spotAnimId === 2197)));
// OBS the strike still renders when the warned tile has just fallen.
{
  const events = [];
  enrageEffects(
    { edge: 44, pending: [{ source: "Red lightning", due: 4, tiles: [[32, 45]] }] },
    { tick: 4, tickEvents: { emit: (e) => events.push(e) } },
  );
  assert.equal(events[0].graphics[0].spotAnimId, 2197);
  assert.deepEqual(events[0].graphics[0].target.position, [32, 45]);
}
const audio = wardensAudio.rules.inferno_visual;
assert.deepEqual(audio.resolve({ wardenSound: "unknown" }), { kind: "pass" });
for (const name of ["core", "landing", "pulse", "clear", "strike", "crack", "collapse", "awaken", "defeat"]) {
  const cue = audio.resolve({ wardenSound: name, soundTiles: [[32, 41]] });
  assert.equal(cue.kind, "play");
  assert.ok(cue.volume > 0 && cue.volume <= 1);
  assert.ok(cue.sound.length);
  assert.ok(cue.sound.every((s) => audio.preloadIds.includes(s.id) && s.delayCycles >= 0));
}
assert.equal(audio.resolve({}).kind, "pass");
// A six-skull wave should not play six copies at full volume.
const nearest = layouts[3].at(-1);
const audioCtx = { tickEvents, world: { getPlayer: () => ({ position: nearest }) } };
siphon(audioCtx, layouts[3], "pulse");
const pulseMix = audio.resolve(visuals.at(-1));
assert.equal(pulseMix.sound.length, 1);
assert.deepEqual(pulseMix.sound[0].position, nearest);
assert.equal(pulseMix.sound[0].channel, "area");
assert.equal(pulseMix.sound[0].id, 6230);
assert.equal(visuals.at(-1).projectiles.length, layouts[3].length);
const collapse = audio.resolve(visuals.find((e) => e.wardenSound === "collapse"));
assert.deepEqual(
  collapse.sound.map((s) => s.delayCycles),
  [0, 30, 60, 90],
);
assert.ok(collapse.sound.every((s) => s.channel === "area" && String(s.position) === "32,45"));
siphon({ tickEvents }, layouts[0], "launch");
assert.ok(visuals.at(-1).projectiles.every((p) => p.startDelayCycles === 30 && p.endDelayCycles === 120));
siphon({ tickEvents }, layouts[0], "clear");
assert.equal(visuals.at(-1).projectiles[0].endDelayCycles, 58);
assert.equal(audio.resolve(visuals.at(-1)).sound[0].id, 6087);
const fromShield = { tickEvents, world: { getPlayer: () => blocker, getNpc: () => testSlam.shieldNpc() } };
cue(fromShield, "shield", null, 2241, 3);
const shot = visuals.at(-1).projectiles[0];
assert.deepEqual([shot.startHeight, shot.endHeight, shot.startOffset, shot.endDelayCycles], [400, 100, 128, 90]);
const tomb = {},
  troughMesh = {},
  playerMesh = {};
const scene = {
  platform: {
    // Every floor tile north of the last row has a void in each form.
    voids: new Map(
      [37, 38, 39, 40, 41, 42, 43, 44, 45].flatMap((y) =>
        Array.from({ length: 21 }, (_, i) =>
          [0, 1].map((form) => [[22 + i, y, form].join(), [{ meshId: ["void", 22 + i, y, form].join("-") }]]),
        ).flat(),
      ),
    ),
    // A row gone whole is one model, here drawn as the same voids: each tile
    // in its first form, or in its second where the row south of it is gone too.
    voidRows: new Map(
      [38, 39, 40, 41, 42, 43, 44, 45].flatMap((y) =>
        [false, true].map((southGone) => [
          [y, southGone].join(),
          {
            renderLocs(q) {
              for (const [x] of finalFloor.filter((p) => p[1] === y)) {
                const form = southGone && finalFloor.some((p) => p[0] === x && p[1] === y - 1 && y - 1 > 37) ? 1 : 0;
                q.commands.push({ meshId: ["void", x, y, form].join("-") });
              }
            },
          },
        ]),
      ),
    ),
    ruins: {
      renderLocs(q) {
        q.commands.push({ meshId: "wardens-ruins" });
      },
    },
    room: {
      renderLocs(q) {
        q.commands.push({ meshId: "wardens-15696" });
      },
    },
    rows: Array.from({ length: 9 }, (_, i) => ({
      cachedLocMeshes: [{ meshId: "wardens-row-" + (37 + i) }],
      tiles: new Map([
        [30, [{ meshId: "tile30" }]],
        [31, [{ meshId: "tile31" }]],
      ]),
      renderLocs(q) {
        q.commands.push(...this.cachedLocMeshes);
      },
    })),
  },
  terrainHeights: { 32: { 37: 0 } },
  cachedTerrainMeshes: [tomb],
  locRenderer: { cachedLocMeshes: [], animatedLocFrameMeshes: new Map([[0, [[troughMesh]]]]) },
  YH: () => 0,
};
function draw(time, edge = 37, camera) {
  const rock = { meshId: "spotanim-2250-frame-3-opaque" };
  const streak = { meshId: "spotanim-2250-frame-3-transparent" };
  const warning = { meshId: "spotanim-1446-frame-0-transparent" };
  const queue = { commands: [tomb, troughMesh, playerMesh, rock, streak, warning] };
  const s = {
    phase: "enrage",
    tick: Math.floor(time),
    edge,
    fall: edge <= 38 ? { y: 38, at: { 30: 128, 31: 129 } } : null,
    warnings: [],
    strikes: [
      {
        source: "Red lightning",
        due: 128,
        tiles: [
          [30, 38],
          [31, 37],
        ],
      },
    ],
  };
  drawPlatform(scene, queue, s, time, camera);
  assert.ok(queue.commands.includes(rock) && queue.commands.includes(warning));
  assert.ok(!queue.commands.includes(streak));
  assert.equal(queue.commands.filter((c) => c.meshId === "wardens-ruins").length, 1);
  // A void for each lost tile, never one under a standing tile.
  const voids = queue.commands.filter((c) => c.meshId?.startsWith("void-"));
  const lost = finalFloor.filter((p) => p[1] > 37 && !supported(p, s));
  assert.equal(voids.length, lost.length);
  for (const c of voids) {
    const [x, y, form] = c.meshId.split("-").slice(1).map(Number);
    assert.ok(!supported([x, y], s));
    const southLost = y - 1 > 37 && finalFloor.some((p) => p[0] === x && p[1] === y - 1) && !supported([x, y - 1], s);
    assert.equal(form, southLost ? 1 : 0, "void form at " + [x, y]);
  }
  assert.ok(queue.commands.includes(playerMesh));
  assert.ok(!queue.commands.includes(tomb) && !queue.commands.includes(troughMesh));
  return queue.commands;
}
// Synthetic camera. Cull only entire offscreen animation bounds.
{
  const room = scene.platform.room;
  const original = room.renderLocs;
  const debris = [0, 1.4, 2, -3].map((x) => ({ modelMatrix: [...Array(12), x, 0, 0] }));
  room.boundsByCommand = new Map(debris.map((c) => [c, 0.5]));
  room.renderLocs = (q) => {
    original(q);
    q.commands.push(...debris);
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const testView = (offset) =>
    draw(0, 45, {
      getProjectionMatrix: () => identity,
      getViewMatrix: () => [...identity.slice(0, 12), offset, 0, 0, 1],
    }).filter((c) => debris.includes(c));
  assert.deepEqual(testView(0), debris.slice(0, 2));
  assert.deepEqual(testView(3), debris.slice(3));
  assert.deepEqual(
    draw(0, 45).filter((c) => debris.includes(c)),
    debris,
  );
  room.renderLocs = original;
  delete room.boundsByCommand;
}
const dropping = draw(128.5, 38);
assert.ok(!dropping.some((c) => c.meshId === "tile30"));
// OBS a fallen tile shows its first form until the tile south of it falls.
assert.ok(dropping.some((c) => c.meshId === "void-30-38-0"));
assert.ok(dropping.some((c) => c.meshId === "void-30-39-1"));
assert.ok(dropping.some((c) => c.meshId === "void-31-39-0"));
assert.ok(!dropping.some((c) => c.meshId?.startsWith("void-31-38-")));
// Lightning shows only the game's 2197; nothing is drawn beneath it.
assert.ok(!dropping.some((c) => c.meshId === "wardens-impact"));
assert.ok(dropping.some((c) => c.meshId === "tile31"));
assert.ok(!draw(132).some((c) => c.meshId === "tile31"));
assert.equal(draw(0, 45).filter((c) => c.meshId?.startsWith("wardens-row-")).length, 9);
// The last row, and rows gone by the fall: each void in its form, whole rows or not.
for (const edge of [37, 39, 41, 44]) draw(140, edge);
const rules = fight.getEngineRules();
const skull = { id: "skull-1-1" };
for (const style of ["magic", "range", "melee"]) {
  assert.equal(rules.playerDamageOnNpc(12, { target: skull, attack: { style } }), style === "melee" ? 1 : 0);
}
// The shockwave's graphics are the slam's: the platform draws none itself.
const front = {
  source: "Siphon shockwave",
  due: 10,
  tiles: [
    [28, 41],
    [36, 41],
  ],
};
const snapshot = { phase: "final", tick: 10, edge: 45, fall: null, warnings: [], strikes: [front], waveEnd: 11 };
const impactQueue = { commands: [tomb] };
drawPlatform(scene, impactQueue, snapshot, 10.1);
assert.ok(!impactQueue.commands.some((c) => c.meshId?.startsWith("wardens-waves")));
const tasks = getCombatAchievements("wardens").tasks;
const two = tasks.find((task) => task.name === "Down Do Specs");
const moving = tasks.find((task) => task.name === "Better get movin'");
for (const wardenLevel of ["0", "150", "500"]) {
  const options = { wardenLevel, wardenSpeed: "insanity", aerialAssault: true, stayVigilant: true };
  const facts = { full: true, downs: 2, side: "east", options };
  assert.equal(two.check({ facts }), wardenLevel !== "0");
  assert.equal(moving.check({ facts }), wardenLevel !== "0");
  assert.equal(moving.check({ facts: { ...facts, side: "west" } }), false);
  assert.equal(moving.check({ facts: { ...facts, options: { ...options, stayVigilant: false } } }), false);
  assert.equal(two.check({ facts: { ...facts, full: false } }), false);
  assert.equal(two.check({ facts: { ...facts, downs: 3 } }), false);
}
// OBS Warden auras and falling rocks keep the recorded cadence.
{
  const { auras, debris, recoilDebris } = await import("../client/encounters/wardens/effects.js");
  const actors = {
    dormant: { size: 3, position: [40, 30] },
    restored: { size: 5, position: [30, 32] },
    "phantom-enraged": { size: 8, position: [28, 7] },
  };
  const run = (f, ticks, present = Object.keys(actors), call = auras) => {
    const out = {};
    for (const tick of ticks) {
      const ids = [];
      const context = {
        tick,
        world: { getNpc: (id) => (present.includes(id) ? actors[id] : undefined) },
        tickEvents: { emit: (e) => ids.push(...(e.graphics ?? []).map((g) => g.spotAnimId)) },
      };
      call(f, context);
      out[tick] = ids;
    }
    return out;
  };
  const base = { dormantAt: 10, defeatedAt: null, arrivalAt: null, backdropAt: null, phase: "final", edge: 45 };
  const dormant = run(base, [10, 11, 19, 20, 21], ["dormant"]);
  assert.deepEqual(dormant, { 10: [2216], 11: [], 19: [], 20: [2217], 21: [2217] });
  assert.deepEqual(run({ ...base, defeatedAt: 30 }, [31], ["dormant"])[31], []);
  const restored = run({ ...base, arrivalAt: 100 }, [100, 101, 102, 103, 104], ["restored"]);
  assert.deepEqual(Object.values(restored), [[], [2219], [], [], [2219]]);
  const enraged = { ...base, phase: "enrage", backdropAt: 200, collapseAt: 216, edge: 44 };
  const backdrop = run(enraged, [200, 201, 214, 215], ["phantom-enraged"]);
  assert.deepEqual(backdrop, { 200: [2229], 201: [], 214: [2229, 2230], 215: [] });
  assert.deepEqual(run({ ...enraged, edge: 37 }, [214], ["phantom-enraged"])[214], [2229]);
  // Rocks: seven on the obelisk's fall, then the core's collapse.
  const rocks = (f, tick) => run(f, [tick], [], debris)[tick];
  assert.equal(rocks({ brokenAt: 50, defeatedAt: null }, 51).length, 7);
  assert.equal(rocks({ brokenAt: 50, defeatedAt: null }, 50).length, 0);
  const counts = [0, 6, 9, 10, 11, 12, 13].map((age) => rocks({ brokenAt: null, defeatedAt: 300 }, 300 + age).length);
  assert.deepEqual(counts, [1, 21, 1, 1, 2, 1, 0]);
  for (const id of rocks({ brokenAt: null, defeatedAt: 300 }, 306)) assert.ok(id >= 2156 && id <= 2159);
  assert.equal(run({}, [5], ["restored"], (_, c) => recoilDebris(c))[5].length, 4);
}
// OBS lightning skulls land 4-10 tiles from the pillar's centre and never
// within five tiles of the previous skull in the volley.
for (const seed of [1, 2, 3, 4, 5]) {
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "shield", acceleration: true, seed });
  const npc = f.shieldNpc();
  const targets = [];
  const c = {
    ...ctx,
    world: { getPlayer: () => blocker, getNpc: () => npc },
    spawnNpc() {},
    despawnNpc() {},
    tickEvents: {
      emit: (e) => targets.push(...(e.projectiles ?? []).filter((p) => p.spotAnimId === 2225).map((p) => p.target.position)),
    },
  };
  f.phase = "shield";
  f.patternIndex = 2;
  f.attackAt = Infinity;
  f.beamAt = 10;
  for (let tick = 10; tick <= 40; tick++) shield(f, { ...c, tick });
  assert.equal(targets.length, 10);
  const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  for (const [i, t] of targets.entries()) {
    assert.ok(far(t, [32, 34]) >= 4 && far(t, [32, 34]) <= 10);
    if (i) assert.ok(far(t, targets[i - 1]) >= 6);
  }
}
// OBS the charged shot hits its scaled maximum; drones one or two hits of floor(3 x scale).
{
  const { queue } = await import("../client/encounters/wardens/attacks.js");
  const { scaleToaDamage } = await import("../client/toa/zebak/rules.js");
  for (const raid of [0, 300, 500]) {
    const f = { raid, pending: [] };
    const max = Math.min(45, scaleToaDamage(18, raid));
    queue(f, { tick: 0 }, 14, "Elidinis charged shot", [max, max]);
    queue(f, { tick: 0 }, 4, "Elidinis drones", [3, 6]);
    assert.deepEqual(f.pending[0].baseDamage, [max, max]);
    assert.deepEqual(f.pending[1].baseDamage, [scaleToaDamage(3, raid), scaleToaDamage(6, raid)]);
  }
  assert.equal(scaleToaDamage(3, 300), 6);
  assert.equal(scaleToaDamage(3, 355), 7);
}
// OBS skulls hit a fixed floor(12 x scale); Imprisonment binds without a hit.
{
  const { queue, impacts } = await import("../client/encounters/wardens/attacks.js");
  const { scaleToaDamage } = await import("../client/toa/zebak/rules.js");
  const f = { raid: 300, pending: [], config: {} };
  const player = { position: [30, 30] };
  const ctx = { tick: 4, world: { getPlayer: () => player } };
  queue(f, { tick: 0 }, 4, "Obelisk skull", [12, 12], [[30, 30]], "typeless");
  queue(f, { tick: 0 }, 4, "Imprisonment", 0, [[30, 30]], "typeless", { bind: true });
  const hits = impacts(f, ctx);
  assert.deepEqual(hits.map((h) => [h.source, h.baseDamage]), [["Obelisk skull", [26, 26]]]);
  assert.equal(scaleToaDamage(12, 300), 26);
  assert.equal(f.boundUntil, 12);
}
// OBS a charged shot drains a fifth of its damage in prayer; at zero prayers switch off.
{
  const { queue, impacts } = await import("../client/encounters/wardens/attacks.js");
  const player = { position: [30, 30], prayerState: { points: 60 } };
  let off = 0;
  const ctx = { tick: 14, world: { getPlayer: () => player }, deactivateAllPrayers: () => off++ };
  const f = { raid: 300, pending: [], config: {} };
  queue(f, { tick: 0 }, 14, "Elidinis charged shot", [26, 26]);
  impacts(f, ctx);
  assert.equal(player.prayerState.points, 55);
  assert.equal(off, 0);
  player.prayerState.points = 4;
  queue(f, { tick: 0 }, 14, "Tumeken charged shot", [42, 42]);
  impacts(f, ctx);
  assert.equal(player.prayerState.points, 0);
  assert.equal(off, 1);
}
// OBS Elidinis keeps her target within four tiles of her edge.
{
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "shield", wardenRoute: "west" });
  assert.equal(f.shieldNpc().combat.attackRange, 4);
  const g = new WardensEncounter();
  g.configureRunStart({ wardenStart: "shield", wardenRoute: "east" });
  assert.equal(g.shieldNpc().combat.attackRange, 1);
}
// OBS phase one walks the same open rectangle as phase two, less the obelisk.
{
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "obelisk", wardenRoute: "west" });
  f.phase = "obelisk";
  const w = f.getArenaConfig().walkableTiles;
  for (const k of ["21,40", "32,46", "21,22", "43,46"]) assert.ok(w.has(k), k);
  for (const k of ["32,34", "20,40", "32,47"]) assert.ok(!w.has(k), k);
  assert.equal(w.size, 23 * 25 - 9);
}
// OBS a charge running at a down continues in two-tick steps: odd counts
// lose four ticks, even counts six (HZBO +139, vaerric +169 and +252, nC5K +288).
for (const [left, after] of [
  [5, 1],
  [9, 5],
  [16, 10],
  [18, 12],
]) {
  const f = new WardensEncounter();
  f.configureRunStart({ wardenStart: "shield", acceleration: true });
  const npc = f.shieldNpc();
  f.tick = 100;
  f.beamAt = 100 + left;
  f.openCore(
    {
      tick: 100,
      world: { getNpc: () => undefined, getPlayer: () => ({ position: [30, 40] }) },
      spawnNpc() {},
      despawnNpc() {},
      tickEvents: { emit() {} },
    },
    npc,
  );
  assert.equal(f.beamRemaining, after, "left " + left);
}
