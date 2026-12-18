import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";
import { startAt } from "./wardens-starts.mjs";

await loadEnvironment();
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const { charge, enrage, impacts, phantoms, queue, shield } = await import("../client/encounters/wardens/attacks.js");
const { layouts, markers } = await import("../client/encounters/wardens/floor.js");

// Exercise each room toggle independently of raid level and route.
const toggles = ["ancientHaste", "acceleration", "penetration", "stayVigilant", "aerialAssault"];
const speeds = { standard: 7, overclocked: 6, double: 4, insanity: 3 }; // WIKI slam periods
for (const [wardenSpeed, period] of Object.entries(speeds)) {
  for (const wardenRoute of ["east", "west"]) {
    for (let mask = 0; mask < 2 ** toggles.length; mask++) {
      const flags = Object.fromEntries(toggles.map((key, i) => [key, !!(mask & (1 << i))]));
      const options = { ...flags, wardenSpeed, wardenRoute };
      const f = new WardensEncounter();
      f.reset({ encounterSeed: 17 });
      f.configureRunStart(options);
      const player = { position: [32, 41], size: 1 };
      const world = { getPlayer: () => player, getNpc: () => undefined };
      const ctx = (tick) => ({ tick, world, tickEvents: { emit() {} }, spawnNpc() {}, despawnNpc() {} });

      // OBS unobstructed west release. A faster pillar does not accelerate P1.
      for (let t = 1; t <= 38; t++) charge(f, ctx(t));
      assert.equal(f.feed.west.releaseAt, flags.ancientHaste ? 31 : 41);

      f.configureRunStart({ ...options, wardenStart: "shield" });
      const npc = f.shieldNpc();
      world.getNpc = (id) => id === "shield" ? npc : undefined;
      // OBS P2 windmill. A real hit, not a warning, triggers Penetration.
      f.attackAt = f.beamAt = 1;
      f.patternIndex = 1;
      shield(f, ctx(1));
      assert.equal(f.attackAt - 1, flags.acceleration ? 6 : 7);
      assert.equal(f.attackAt - 1, npc.combat.attackSpeed);
      assert.equal(f.beamAt - 1, flags.acceleration ? 62 : 70);
      const sector = f.pending.find((h) => h.source === "Obelisk windmill");
      player.position = sector.tiles[0];
      const [hit] = impacts(f, ctx(sector.due));
      assert.equal(hit.disablesProtectionPrayersForTicks, flags.penetration ? 3 : undefined);
      assert.deepEqual(hit.baseDamage, flags.penetration ? [18, 34] : [8, 20]);

      // WIKI only Insanity retains the interrupted slam direction.
      startAt(f, "wave3", options);
      const boss = f.restored();
      f.slamIndex = 2;
      f.beginWave(ctx(1), boss);
      assert.equal(f.interval, period);
      const total = f.waveHistory[0].total;
      assert.equal(f.deadline - f.spawnAt, period === 3 ? 2 * total + 3 : total + 15);
      f.endWave(ctx(20));
      assert.equal(f.slamIndex, period === 3 ? 2 : 0);

      startAt(f, "enrage", options);
      player.position = [32, 41];
      enrage(f, ctx(2));
      assert.equal(f.collapseAt, 2 + (period === 3 ? 12 : 18)); // Inferred Insanity row speed
      f.pending = [];
      f.random = () => 0.75; // Fixed style roll to isolate Stay Vigilant.
      for (let t = 1; t <= 6; t++) {
        phantoms(f, ctx(t));
        if (t < 6) impacts(f, ctx(t));
      }
      const kephri = f.pending.find((h) => h.source === "Kephri impact");
      if (wardenRoute === "east") {
        assert.equal(kephri.tiles.length, flags.aerialAssault ? 9 : 1);
        assert.equal(f.akkhaStyle, flags.stayVigilant ? "magic" : "range");
      } else {
        assert.equal(kephri, undefined);
        assert.equal(f.pending.filter((h) => h.source === "Ba-Ba impact").length, 2);
      }
    }
  }
}

// OBS 3558 and 3560 in Y3k7Kc7xmn5NN4hLyC94WQ. Walking into a
// second lightning strike in the same burst cannot cause a second hit.
{
  const f = new WardensEncounter();
  startAt(f, "enrage");
  const player = { position: [32, 37] };
  const world = { getPlayer: () => player, getNpc: () => undefined };
  const seen = [];
  for (let tick = 1; tick <= 12; tick++) {
    f.tick = tick;
    const c = { tick, world };
    enrage(f, c);
    const strike = f.pending.find((h) => h.source === "Red lightning" && h.due === tick);
    if (strike) player.position = strike.tiles[0];
    if (tick === 5) queue(f, c, 0, "Ba-Ba impact", 10, [player.position]);
    for (const hit of impacts(f, c)) seen.push([tick, hit.source]);
    player.position = [32, 37];
  }
  assert.deepEqual(seen, [[4, "Red lightning"], [5, "Ba-Ba impact"], [10, "Red lightning"]]);
}

// Practice markers number each wave's landing tiles in order.
for (const [i, positions] of layouts.entries()) {
  const f = new WardensEncounter();
  startAt(f, "wave" + (i + 1), { wardenMarkers: true });
  const ctx = {
    tick: 1, world: { getPlayer: () => ({ position: [38, 42] }), getNpc: () => undefined },
    spawnNpc() {}, tickEvents: { emit() {} },
  };
  f.beginWave(ctx, f.restored());
  f.tick = f.siphonAt;
  f.launchWave({ ...ctx, tick: f.tick });
  const tiles = markers(f.getSnapshot().state);
  const first = tiles.find((p) => p.label === "1");
  assert.deepEqual([first.x, first.y], positions.at(-1));
}

// WIKI Akkha swaps every three releases. OBS earlier-room projectiles
// in 0BroP9WsrWeD8xn5aRj1Lg and aHnN_Ac3JE7nuu4O2jBrGA.
{
  const f = new WardensEncounter();
  startAt(f, "enrage", { wardenRoute: "east" });
  const npcs = f.createNpcs();
  const player = { id: "player", size: 1, position: [32, 41] };
  const world = { getNpc: (id) => npcs.find((n) => n.id === id), getPlayer: () => player };
  const releases = [], turns = [], checks = [], fire = [];
  for (let tick = 1; tick <= 33; tick++) {
    const events = [];
    const ctx = { tick, world, tickEvents: { emit: (event) => events.push(event) } };
    phantoms(f, ctx);
    for (const event of events) {
      for (const a of event.animations ?? []) {
        if (a.clipId.startsWith("to")) turns.push([tick, a.clipId]);
      }
      for (const p of event.projectiles ?? []) {
        if ([2255, 2253].includes(p.spotAnimId)) releases.push([tick, p.spotAnimId]);
        else fire.push([tick, p.spotAnimId, p.endDelayCycles]);
      }
    }
    for (const hit of impacts(f, ctx)) if (hit.source.startsWith("Akkha")) checks.push(tick);
  }
  assert.deepEqual(releases, [[3, 2255], [8, 2255], [13, 2255], [18, 2253], [23, 2253], [28, 2253], [33, 2255]]);
  assert.deepEqual(checks, releases.map(([t]) => t));
  assert.deepEqual(turns, [[13, "toMagic"], [28, "toRange"]]);
  assert.deepEqual(fire.slice(0, 4), [[1, 1481, 90], [4, 2266, 90], [6, 1481, 90], [9, 2266, 90]]);
}

// OBS the centre breaks first. Excluding its two neighbours, adjacent
// tiles never break together. A second wave of warnings cannot reuse a
// tile in the same burst. Include the last three bursts of 1aBHM8OCUbpTnu9ffYNXmA.
for (const seed of [1, 7, 18, 62]) {
  const f = new WardensEncounter();
  f.reset({ encounterSeed: seed });
  startAt(f, "enrage");
  const world = { getPlayer: () => ({ position: [32, 37] }), getNpc: () => undefined };
  for (let tick = 1; tick <= 135; tick++) {
    f.tick = tick;
    enrage(f, { tick, world });
    if (f.fall?.start === tick) {
      const at = f.fall.at;
      assert.equal(at[32], tick);
      for (const x of Object.keys(at).map(Number)) {
        if (Math.abs(x - 32) > 1) assert.notEqual(at[x], at[x - Math.sign(x - 32)]);
      }
    }
    const slot = tick - 109;
    if (slot >= 0 && slot < 18 && slot % 6 < 3) {
      const burst = [[8, 6, 9], [6, 5, 2], [7, 5, 2]][Math.floor(slot / 6)];
      const warning = f.pending.find((h) => h.source === "Red lightning" && h.due === tick + 3);
      assert.equal(warning.tiles.length, burst[slot % 6]);
    }
    assert.equal(new Set(f.recent).size, f.recent.length);
    impacts(f, { tick, world });
  }
}
