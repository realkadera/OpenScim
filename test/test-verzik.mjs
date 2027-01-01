// Verzik Vitur (client/encounters/verzik/), asserted on the determinism harness's scenarios
// (tools/determinism/scenarios/verzik.mjs) against the recorded kills (OBS: client/encounters/verzik/ids.js names
// them; for the ticks and the order of things) and the wiki (Normal Mode's numbers): phase 1's blast every 14 ticks, the pillar that
// hides a player and falls, the shield's cap and the Dawnbringer; phase 2's urns, lightning, nylocas, Athanatos,
// reds and blood spell; phase 3's attacks, its four specials in order, the enrage and the tornado; and two players.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/verzik.mjs";

await loadEnvironment();
const P1 = "verzik-p1";
const P2 = "verzik-p2";
const P3 = "verzik-p3";

async function ticksOf(name, each) {
  const ticks = [];
  await runScenario(scenarios.find((scenario) => scenario.name === "verzik/" + name), {
    onTick(tick, engine) {
      each?.(tick, engine);
      const events = engine.getLastTickEvents();
      const visuals = events.filter((event) => event.type === "inferno_visual");
      ticks[tick] = {
        clips: visuals.flatMap((event) => (event.animations ?? []).map((a) => a.actorId + ":" + a.clipId)),
        projectiles: visuals.flatMap((event) => (event.projectiles ?? []).map((p) => ({ id: p.spotAnimId, to: p.target.kind === "actor" ? p.target.actorId : p.target.position, cycles: p.endDelayCycles }))),
        graphics: visuals.flatMap((event) => (event.graphics ?? []).map((g) => g.spotAnimId)),
        sounds: visuals.flatMap((event) => (event.verzikSounds ?? []).map((sound) => sound.id)),
        drain: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.debuffs?.defenceDrain ?? 0])),
        said: events.filter((event) => event.type === "overhead_text").map((event) => event.overheadText),
        messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
        splats: events.filter((event) => event.type === "hitsplat_spawned").map((event) => ({ on: event.targetId, amount: event.amount, heal: event.hitsplatType === "heal", type: event.hitsplatType })),
        npcs: engine.worldState.getNpcs().map((npc) => npc.id),
        hp: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.vitals.hp])),
        position: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, [...npc.position]])),
        facing: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.facing])),
        player: [...engine.player().position],
        previous: [...engine.player().previousPosition],
        moving: engine.player().isMoving === true,
        bars: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.healthBarWhenUntargetable === true])),
        weapon: engine.player().equipment.weapon,
        specialUsed: events.some((event) => event.type === "attack_started" && event.sourceId === engine.player().id && event.usingSpecialAttack === true),
        state: engine.getEncounterSnapshot().state,
        outcome: engine.getEncounterOutcome().phase,
      };
    },
  });
  return ticks;
}
const ticksWith = (ticks, test) => ticks.flatMap((tick, n) => (tick && test(tick) ? [n] : []));
const clipTicks = (ticks, clip) => ticksWith(ticks, (tick) => tick.clips.includes(clip));
const projectileTicks = (ticks, id) => ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === id));
const gaps = (list) => list.slice(1).map((tick, n) => tick - list[n]);
const hitsOn = (tick, id) => tick.splats.filter((splat) => splat.on === id && !splat.heal).map((splat) => splat.amount);
const healsOn = (tick, id) => tick.splats.filter((splat) => splat.on === id && splat.heal).map((splat) => splat.amount);
// OBS: the ticks one of phase 2's projectiles flies to a tile, by its distance from her middle (32, 26).
const flight = ([x, y]) => Math.max(2, Math.floor((Math.max(Math.abs(x - 32), Math.abs(y - 26)) * 2) / 3));

// --- Phase 1 with the Dawnbringer -----------------------------------------------------------------------------
{
  const ticks = await ticksOf("p1-dawnbringer");
  // OBS (21 of 21): the message with each Pulsate, on the tick of the cast, and with nothing else.
  const struck = ticksWith(ticks, (tick) => tick.messages.includes("The spell strikes to the heart of Verzik Vitur's shield!"));
  assert.ok(struck.length >= 3 && struck.every((tick) => ticks[tick].weapon === 22516 && ticks[tick].specialUsed), JSON.stringify(struck));
  assert.deepEqual(struck, ticksWith(ticks, (tick) => tick.specialUsed && tick.weapon === 22516));
  // The Dawnbringer has its own graphic on her: no shield flash while it is wielded.
  assert.ok(!ticks.some((tick) => tick && tick.weapon === 22516 && tick.graphics.includes(506)));
  // OBS: a player's hit that is the most the attack could deal is the max-hit cyan hitsplat (type 44). WIKI: the
  // staff's own attack is up to 15 at Magic 99, its special up to 150.
  const cyan = ticks.flatMap((tick) => (tick ? tick.splats.filter((splat) => splat.on === P1 && splat.amount > 0) : []));
  const maxHits = cyan.filter((splat) => splat.type === "shieldMax").map((splat) => splat.amount);
  assert.ok(maxHits.every((amount) => amount === 15 || amount === 150), JSON.stringify(maxHits));
  assert.ok(cyan.every((splat) => splat.type === "shieldMax" || (splat.amount !== 15 && splat.amount !== 150)));
  // OBS: her sequence 2 ticks before each blast, the first 20 ticks into the fight, then every 14.
  const blasts = projectileTicks(ticks, 1580);
  assert.deepEqual(blasts.slice(0, 4), [20, 34, 48, 62]);
  assert.deepEqual(clipTicks(ticks, P1 + ":attack").slice(0, 3), [18, 32, 46]);
  assert.deepEqual(ticks[20].sounds, [3887], "OBS: the sound of the blast landing, sent with it");
  // WIKI: up to 137, halved by Protect from Magic (he has it on from tick 1): no hit over 68.
  for (const tick of blasts.slice(0, 4)) {
    // Inferred from the recorded flight times: 11 tiles from (32,36) at launch.
    assert.deepEqual(ticks[tick].player, [32, 25]);
    assert.equal(ticks[tick].projectiles.find((p) => p.id === 1580).cycles, 185);
    const hits = hitsOn(ticks[tick + 6], "player");
    assert.equal(hits.length, 1);
    assert.ok(hits[0] <= 68, "a prayed blast");
  }
  // WIKI, OBS: the Dawnbringer's special deals 75 to 150 to her shield and never misses; its own attack up to 15 at Magic 99.
  // (The hit that breaks her shield is cut to what was left of it: left out.)
  const onHer = ticks.flatMap((tick) => (tick && tick.hp[P1] > 0 ? hitsOn(tick, P1) : []));
  const specials = onHer.filter((amount) => amount >= 75);
  assert.ok(specials.length >= 10 && specials.every((amount) => amount <= 150), "the specials: " + specials);
  assert.ok(onHer.filter((amount) => amount < 75).every((amount) => amount <= 15), "the staff's own attacks");
  // OBS: from the tick her shield breaks: her leaving form 4 ticks on, "You think you can defeat me?" a tick after,
  // the Dawnbringer gone 7 ticks on, phase 2 in the middle 17 ticks on, and its first attack 3 ticks after.
  const broken = ticksWith(ticks, (tick) => tick.state.phase === "leaving")[0];
  assert.ok(!ticks[broken + 3].npcs.includes("verzik-leaving") && ticks[broken + 4].npcs.includes("verzik-leaving"));
  assert.deepEqual(ticks[broken + 5].said, ["You think you can defeat me?"]);
  assert.deepEqual(ticks[broken + 7].messages, ["The weapon falls apart in your hand as Verzik's shield is destroyed."]);
  assert.equal(ticks[broken + 6].weapon, 22516);
  assert.notEqual(ticks[broken + 8].weapon, 22516, "the Dawnbringer falls apart");
  assert.equal(ticks[broken + 16].state.phase, "leaving");
  assert.equal(ticks[broken + 17].state.phase, "p2");
  assert.deepEqual(ticks[broken + 17].position[P2], [31, 25]);
  assert.equal(ticks[broken + 17].hp[P2], 2625, "WIKI: 3500, 75% with one to three players");
  // The pillars all fall as she leaves.
  assert.equal(ticks[broken + 3].state.pillars.length, 6);
  assert.equal(ticks[broken + 4].state.pillars.length, 0);
  assert.equal(ticksWith(ticks, (tick) => tick.clips.some((clip) => clip === P2 + ":attack" || clip === P2 + ":slam"))[0], broken + 20);
}

// OBS: Outside frog_ntoad _CKSOnJGxD8-mIagtxnfow and vaerric Wn6fybKKdTByz_shIQruCg.
// At the throne and farther south, check the first hitsplat as well as the visual.
for (const [position, cycles, delay] of [[[30, 34], 50, 1], [[28, 31], 95, 3], [[29, 30], 110, 3], [[27, 29], 125, 4]]) {
  const ticks = await ticksOf("p1-pillar", (tick, engine) => {
    if (tick === 19) engine.player().position = [...position];
  });
  assert.equal(ticks[20].projectiles.find((p) => p.id === 1580 && p.to === "player")?.cycles, cycles, String(position));
  assert.equal(ticks.findIndex((tick) => tick && hitsOn(tick, "player").length), 20 + delay);
}

// --- Phase 1 behind a pillar ----------------------------------------------------------------------------------
// Both players use one pillar. The engine adds the second player after the pillars spawn.
// Inferred duo HP from the Normal bars. Each volley hits the shared pillar just once.
{
  const scenario = scenarios.find((s) => s.name === "verzik/p1-pillar");
  let remaining = 383;
  let hits = 0;
  const result = await runScenario({ ...scenario, ticks: 40, players: [{ id: "player:1", start: [26, 29] }] }, {
    onTick(tick, engine) {
      if (!tick) return;
      for (const event of engine.getLastTickEvents()) {
        if (event.type !== "hitsplat_spawned" || event.targetId !== "verzik-pillar-2") continue;
        remaining -= event.amount;
        hits++;
      }
      const pillars = engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("verzik-pillar-"));
      assert.equal(pillars.length, 6);
      for (const npc of pillars) {
        assert.equal(npc.vitals.maxHp, 383);
        assert.equal(npc.vitals.hp, npc.id === "verzik-pillar-2" ? remaining : 383);
      }
    },
  });
  assert.equal(hits, 2); // OBS: first two P1 launches at 20 and 34, impacts four ticks later.
  assert.equal(result.replayMatches, true);
}

{
  const ticks = await ticksOf("p1-pillar");
  assert.deepEqual(ticks[10].player, [26, 29], "OBS: the tile a player hid on");
  // OBS: a pillar's hitpoints bar shows once it is hit, though it cannot be attacked.
  assert.equal(ticks[10].bars["verzik-pillar-2"], true);
  // OBS: her blast goes to the pillar that hides him (the north-west one), and he takes nothing.
  const blasts = projectileTicks(ticks, 1580);
  assert.deepEqual(ticks[blasts[0]].projectiles.map((p) => p.to), ["verzik-pillar-2"]);
  // OBS (22 of 22): the blast's graphic on the pillar it hits, with the projectile.
  const atPillar = blasts.filter((tick) => ticks[tick].projectiles.some((p) => String(p.to).startsWith("verzik-pillar")));
  assert.ok(atPillar.length > 0 && blasts.every((tick) => atPillar.includes(tick) === ticks[tick].graphics.includes(1582)));
  assert.deepEqual(hitsOn(ticks[blasts[0] + 1], "player"), []);
  // The pillar takes it 4 ticks on (OBS: 110 cycles).
  assert.equal(hitsOn(ticks[blasts[0] + 4], "verzik-pillar-2").length, 1);
  // OBS: 40 to 60 each (31 hits).
  assert.ok(ticks.flatMap((tick) => (tick ? hitsOn(tick, "verzik-pillar-2") : [])).every((amount) => amount >= 40 && amount <= 60), "what a pillar takes");
  const fallen = ticksWith(ticks, (tick) => tick.state.pillars.length === 5)[0];
  assert.ok(fallen > blasts[0], "it falls");
  // OBS: Blert 28351297-6c72-49f2-b53d-5bac49536fd6 survives nine hits in solo.
  // Inferred 449 HP. Check the actual lethal hit in this seeded run.
  const damage = ticks.slice(0, fallen).flatMap((tick) => tick ? hitsOn(tick, "verzik-pillar-2") : [])
    .reduce((total, hit) => total + hit, 0);
  assert.ok(damage < 449 && damage + hitsOn(ticks[fallen], "verzik-pillar-2")[0] >= 449);
  assert.ok(ticks[fallen].npcs.includes("verzik-pillar-2-falling") && !ticks[fallen].npcs.includes("verzik-pillar-2"));
  // WIKI: up to 70 to whoever stands by it, as it comes down (OBS: 4 ticks on); gone 2 ticks after.
  const crush = hitsOn(ticks[fallen + 4], "player");
  assert.ok(crush.length === 1 && crush[0] <= 70, "the collapse: " + crush);
  // WIKI: it pushes him a few tiles away and stuns him: south from 26,29, away from the pillar's middle, up to 3
  // tiles: 2 here, as the next pillar stands on the third.
  assert.deepEqual(ticks[fallen + 4].player, [26, 27]);
  assert.ok(ticks[fallen + 4].state.held.includes("player"));
  assert.ok(!ticks[fallen + 6].npcs.includes("verzik-pillar-2-falling"));
  // With the pillar gone her next blast is his.
  const next = blasts.find((tick) => tick > fallen);
  assert.deepEqual(ticks[next].projectiles.map((p) => p.to), ["player"]);
  const delay = Math.floor(ticks[next].projectiles[0].cycles / 30);
  assert.equal(hitsOn(ticks[next + delay], "player").length, 1);
}

// --- Phase 1: no shot at her from behind a pillar -----------------------------------------------------------------
{
  const shots = [];
  const ticks = await ticksOf("p1-pillar-bow", (tick, engine) => {
    for (const event of engine.getLastTickEvents()) if (event.type === "attack_started" && event.sourceId === "player") shots.push([tick, [...engine.player().position]]);
  });
  // He stands on the hiding tile and is told to attack her on tick 10: nothing leaves from there.
  assert.deepEqual(ticks[9].player, [26, 29]);
  assert.ok(shots.length >= 2, "he does shoot, once he sees her");
  assert.ok(shots.every(([, tile]) => !(tile[0] === 26 && tile[1] === 29)), "no shot from behind the pillar: " + JSON.stringify(shots[0]));
  assert.deepEqual(shots[0], [10, [28, 29]], "he steps out to where he sees her, and shoots from there");
}

// --- Phase 1's shield ------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p1-shield");
  // OBS (346 of 346): her shield flashes with every attack on her that is not the Dawnbringer's, and she flinches
  // as one starts while she plays nothing else.
  // OBS: damage to her shield is drawn with the cyan hitsplat, a hit of 0 with the ordinary block.
  const onShield = ticks.flatMap((tick) => (tick ? tick.splats.filter((splat) => splat.on === P1) : []));
  assert.ok(onShield.some((splat) => splat.amount > 0) && onShield.every((splat) => (splat.amount > 0 ? ["shield", "shieldMax"].includes(splat.type) : splat.type === "block")), JSON.stringify(onShield.slice(0, 6)));
  // The scythe's third hit is up to 9 here, under the cap: a 9 is that hit at its most, and the max-hit hitsplat.
  const maxOnShield = onShield.filter((splat) => splat.type === "shieldMax").map((splat) => splat.amount);
  assert.ok(maxOnShield.length > 0 && maxOnShield.every((amount) => amount === 9), JSON.stringify(maxOnShield));
  const flashes = ticksWith(ticks, (tick) => tick.graphics.includes(506));
  assert.ok(flashes.length >= 8, "a flash an attack: " + flashes.length);
  const flinches = clipTicks(ticks, P1 + ":flinch");
  assert.ok(flinches.length >= 2 && flinches.every((tick) => flashes.includes(tick)), "she flinches with an attack: " + flinches);
  assert.ok(flinches.every((tick) => !clipTicks(ticks, P1 + ":attack").some((cast) => tick >= cast && tick < cast + 6)), "not while she charges");
  const onHer = ticks.flatMap((tick) => (tick ? hitsOn(tick, P1) : []));
  // WIKI (Mod Ash): a melee hitsplat is capped at 10, each of the scythe's three.
  assert.ok(onHer.length >= 20 && Math.max(...onHer) === 10, "the cap: " + Math.max(...onHer));
}

// --- Phase 2 ----------------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p2");
  assert.equal(ticks[0].hp[P2], 2625);
  // Her shield is phase 1's: from phase 2 on, damage to her is the ordinary hitsplat.
  assert.ok(ticks.every((tick) => !tick || tick.splats.every((splat) => splat.type !== "shield" && splat.type !== "shieldMax")));
  // OBS: her first attack 3 ticks in, then every 4; a slam has its own sequence.
  const attacks = ticksWith(ticks, (tick) => tick.clips.includes(P2 + ":attack") || tick.clips.includes(P2 + ":slam"));
  assert.equal(attacks[0], 3);
  assert.ok(gaps(attacks.slice(0, 12)).every((gap) => gap === 4), "every 4 ticks: " + attacks.slice(0, 12));
  // OBS: the first wave with one of her first attacks (here the third): the nylocas, one a player, a lone player's
  // at 31, 32; and the purple projectile to a player's tile, which lands as the Nylocas Athanatos three times as
  // long after as her other projectiles take (9 ticks to a tile 5 from her middle).
  const wave = projectileTicks(ticks, 1586)[0];
  assert.equal(wave, 11);
  assert.deepEqual(ticks[wave].projectiles.map((p) => p.id), [1586]);
  assert.deepEqual(ticks[wave].sounds, [1514, 205], "OBS: her attack's sound and the purple cast's");
  const nylocas = ticks[wave].npcs.filter((id) => id.startsWith("verzik-nylocas"));
  assert.equal(nylocas.length, 1);
  assert.deepEqual(ticks[wave].position[nylocas[0]], [31, 32]);
  const landed = wave + 3 * flight(ticks[wave - 1].player);
  assert.equal(landed, wave + 9);
  assert.deepEqual(ticks[landed].sounds.slice(0, 2), [360, 684], "OBS: the purple landing and the Athanatos rising");
  assert.ok(!ticks[landed - 1].npcs.some((id) => id.startsWith("verzik-athanatos")) && ticks[landed].npcs.some((id) => id.startsWith("verzik-athanatos")));
  // OBS: the nylocas takes its first step 3 ticks after it comes in, and bursts 2 ticks after its last step, the one
  // it takes as it comes within 2 tiles of its player; on him, if he is still within 3 tiles.
  assert.deepEqual(ticks[wave + 2].position[nylocas[0]], [31, 32]);
  assert.notDeepEqual(ticks[wave + 3].position[nylocas[0]], [31, 32]);
  const popped = clipTicks(ticks, nylocas[0] + ":explode")[0];
  const apart = ([x, y], [px, py]) => Math.max(x - px, px - (x + 1), y - py, py - (y + 1));
  const where = (n) => String(ticks[n]?.position[nylocas[0]]);
  const lastStep = ticksWith(ticks, (tick) => tick.position[nylocas[0]]).filter((n) => where(n) !== where(n - 1)).at(-1);
  assert.equal(popped, lastStep + 2);
  assert.ok(apart(ticks[lastStep - 1].position[nylocas[0]], ticks[lastStep - 1].player) <= 2, "armed within 2 tiles of him");
  assert.equal(hitsOn(ticks[popped], "player").length, apart(ticks[popped].position[nylocas[0]], ticks[popped - 1].player) <= 3 ? 1 : 0);
  // OBS: four volleys of urns, then the ball of lightning, over and over.
  const urns = projectileTicks(ticks, 1583);
  const balls = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1585 && p.to === "player"));
  assert.ok(urns.length >= 4 && balls.length >= 1);
  assert.equal(urns.filter((tick) => tick < balls[0]).length, 4);
  for (const tick of urns.slice(0, 4)) {
    // An urn to his tile, its burst there 2 ticks on at up to 4 tiles from her middle, 3 at 5 (OBS).
    const tile = ticks[tick - 1].player;
    assert.deepEqual(ticks[tick].projectiles.filter((p) => p.id === 1583).map((p) => p.to), [tile]);
    assert.ok(ticks[tick + flight(tile)].graphics.includes(1584));
    assert.ok(ticks[tick].sounds.includes(1514) && ticks[tick + flight(tile)].sounds.includes(1021), "OBS: the urn's burst is heard");
  }
  assert.deepEqual([flight([32, 24]), flight([32, 21]), flight([32, 19]), flight([32, 18])], [2, 3, 4, 5]);
  // OBS (Blert, solo): a lone player's ball deals 10 to 14.
  assert.ok(hitsOn(ticks[balls[0] + flight(ticks[balls[0] - 1].player)], "player").some((amount) => amount >= 10 && amount <= 14));
  // OBS: alone and beside her as she attacks, he is slammed: her slam's own sequence and no projectile, and the tick
  // after it the hit, a graphic on him and the throw. WIKI: 3 tiles, and stunned: from beside her (32, 24) to 32, 21.
  const slams = clipTicks(ticks, P2 + ":slam");
  // OBS: he stands from the tick of her sequence.
  assert.equal(ticksWith(ticks, (tick) => tick.state.held.includes("player"))[0], slams[0]);
  const slammed = slams[0] + 1;
  assert.deepEqual(ticks[slams[0]].projectiles, []);
  assert.deepEqual(ticks[slams[0]].sounds, [1514, 1021]);
  assert.deepEqual(ticks[slammed - 1].player, [32, 24]);
  assert.deepEqual(ticks[slammed].player, [32, 21]);
  assert.ok(ticks[slammed].graphics.includes(245) && hitsOn(ticks[slammed], "player").length === 1);
  assert.deepEqual(ticks[slammed].sounds, [3201, 3997]);
  for (const tick of attacks.filter((at) => at < 60)) {
    const [x, y] = ticks[tick - 1].player;
    const besideHer = Math.max(31 - x, x - 33, 25 - y, y - 27) === 1;
    assert.equal(slams.includes(tick), besideHer, "a slam on tick " + tick + " whenever he stood beside her");
  }
  // OBS: it turns to her as it lands (she is north of it here: 1024 is north), with its rising sequence.
  const crab = ticks[landed].npcs.find((id) => id.startsWith("verzik-athanatos"));
  assert.ok(ticks[landed].clips.includes(crab + ":spawn"));
  assert.ok(Math.abs(ticks[landed].facing[crab] - 1024) <= 128, "it faces her: " + ticks[landed].facing[crab]);
  // OBS: its first projectile to her 2 ticks after it lands, healing her 9 to 11.
  assert.ok(ticks[landed + 2].projectiles.some((p) => p.id === 1587) && !ticks[landed + 1].projectiles.some((p) => p.id === 1587));
  // WIKI: hit with a poisoned weapon, the Athanatos bursts. OBS: a graphic on it as that hit lands; its next
  // projectile on its 4-tick turn is its last, with a graphic on its tile and 65 to 75 on her; its death sequence
  // the tick after, and gone 3 ticks after the projectile.
  const poisoned = ticksWith(ticks, (tick) => tick.graphics.includes(1590))[0];
  const burst = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1588))[0];
  assert.ok(poisoned >= landed && burst > poisoned && burst - poisoned <= 4 && (burst - landed - 2) % 4 === 0, "poisoned " + poisoned + ", burst " + burst);
  assert.ok(ticks[burst].graphics.includes(184));
  assert.ok(hitsOn(ticks[burst], P2).some((amount) => amount >= 65 && amount <= 75), "what she takes: " + hitsOn(ticks[burst], P2));
  // OBS: that hit is drawn with the poison hitsplat (type 65 in the recordings).
  assert.ok(ticks[burst].splats.some((splat) => splat.on === P2 && splat.amount >= 65 && splat.type === "poison"), JSON.stringify(ticks[burst].splats));
  assert.deepEqual(clipTicks(ticks, crab + ":death"), [burst + 1]);
  assert.ok(ticks[burst + 2].npcs.includes(crab) && !ticks[burst + 3].npcs.includes(crab));
  // WIKI: at 35% the Nylocas Matomenos come, one with a single player; OBS: no attack for 12 ticks.
  const reds = clipTicks(ticks, P2 + ":reds");
  assert.ok(reds[0] >= 60 && reds[0] <= 64, "the reds at her first attack under 35%: " + reds[0]);
  const red = ticks[reds[0]].npcs.filter((id) => id.startsWith("verzik-matomenos"));
  assert.equal(red.length, 1);
  assert.deepEqual(ticks[reds[0]].position[red[0]], [27, 26], "OBS: a lone player's comes west of her");
  assert.equal(attacks.find((tick) => tick > reds[0]), reds[0] + 12);
  // OBS: for 10 ticks a hit on her heals her instead.
  const early = ticks.slice(reds[0] + 1, reds[0] + 11); // (a hit that lands on the tick itself, before her turn, is before them)
  assert.ok(early.every((tick) => hitsOn(tick, P2).every((amount) => amount === 0)));
  // OBS: after the reds the blood spell (1591) among her other attacks. Left alive, the Matomenos is absorbed 40
  // ticks on and heals her by what it had left; the reds again 44 ticks on (Normal Mode), her last attack before
  // them 8 ticks earlier.
  assert.ok(projectileTicks(ticks, 1591).length >= 3);
  assert.deepEqual(clipTicks(ticks, red[0] + ":death"), [reds[0] + 40]);
  assert.deepEqual(healsOn(ticks[reds[0] + 40], P2), [150]); // OBS: 75% of its 200 with up to three players
  assert.equal(reds[1], reds[0] + 44);
  assert.ok(attacks.includes(reds[1] - 8) && !attacks.includes(reds[1] - 4));
  // OBS: from her death: the changing form 2 ticks on, phase 3 and "Behold my true nature!" 6 ticks on.
  const died = ticksWith(ticks, (tick) => tick.state.phase === "rising")[0];
  assert.ok(ticks[died + 2].npcs.includes("verzik-rising") && !ticks[died + 2].npcs.includes(P2));
  assert.equal(ticks[died + 6].state.phase, "p3");
  assert.deepEqual(ticks[died + 6].said, ["Behold my true nature!"]);
  assert.deepEqual(ticks[died + 6].position[P3], [29, 23]);
  assert.equal(ticks[died + 6].hp[P3], 2625);
  // OBS: her first attack 12 ticks after her death.
  assert.equal(ticksWith(ticks, (tick) => tick.clips.some((clip) => /^verzik-p3:(magic|ranged|melee)$/.test(clip)))[0], died + 12);
}

// --- Phase 3 ----------------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p3");
  const autos = ticksWith(ticks, (tick) => tick.clips.some((clip) => /^verzik-p3:(magic|ranged|melee)$/.test(clip)) && !tick.messages.some((text) => text.startsWith("Verzik Vitur fires")));
  // OBS: an attack every 7 ticks; the nylocas come with the fifth and take no slot.
  assert.deepEqual(autos.slice(0, 9), [6, 13, 20, 27, 34, 41, 48, 55, 62]);
  assert.equal(ticks[33].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 0);
  assert.equal(ticks[34].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 1);
  // WIKI: a magic or ranged projectile, up to 33. OBS: the ranged one is 1593 with her sequence 8125 (the clip
  // "ranged"), the magic one 1594 with 8124. A swing requires adjacency before and after her step.
  const ranged = projectileTicks(ticks, 1593);
  const magic = projectileTicks(ticks, 1594);
  assert.ok(magic.length >= 3 && ranged.length >= 3, magic.length + " magic, " + ranged.length + " ranged");
  assert.ok(ranged.every((tick) => ticks[tick].clips.includes(P3 + ":ranged")) && magic.every((tick) => ticks[tick].clips.includes(P3 + ":magic")));
  const swings = clipTicks(ticks, P3 + ":melee").length;
  assert.ok(swings >= autos.length * 0.25 && swings <= autos.length * 0.7, swings + " swings in " + autos.length);
  assert.ok(!ticks[autos[0]].clips.includes(P3 + ":melee"), "OBS: her first attack of the phase is never a swing");
  // OBS: the webs after four more: immune, she walks to the middle a tile a tick and plays her sequence the tick
  // after she is there. This approach skips the opening volley. She attacks again 40 ticks on.
  const websAt = ticksWith(ticks, (tick) => tick.state.special === "webs")[0];
  assert.equal(websAt, 69);
  // OBS: "currently immune" to a player still attacking her as she leaves for the middle.
  assert.ok(ticks[websAt].messages.includes("Verzik Vitur is currently immune!"), JSON.stringify(ticks[websAt].messages));
  const there = ticksWith(ticks, (tick, n) => tick.position[P3]?.[0] === 29 && tick.position[P3][1] === 21).find((tick) => tick >= websAt);
  const cast = clipTicks(ticks, P3 + ":webs")[0];
  assert.equal(cast, there + 1);
  const thrown = projectileTicks(ticks, 1601).filter((tick) => tick < cast + 40);
  assert.deepEqual([thrown[0], thrown.at(-1), thrown.length], [cast + 4, cast + 30, 27]);
  assert.ok(thrown.every((tick) => ticks[tick].projectiles.filter((p) => p.id === 1601).length === 3), "three a tick");
  // OBS: each web within 3 tiles west or south and 2 east or north of his tile.
  for (const tick of thrown) for (const { to } of ticks[tick].projectiles) {
    const [x, y] = ticks[tick - 1].player;
    assert.ok(to[0] >= x - 3 && to[0] <= x + 2 && to[1] >= y - 3 && to[1] <= y + 2, "a web at " + to + " with him at " + [x, y]);
  }
  assert.ok(ticks[cast + 8].state.webs.length > 0, "webs on the floor");
  assert.equal(autos.find((tick) => tick > websAt), cast + 40);
  // OBS: the yellow pools, one a player; the blast 14 ticks on (OBS, WIKI: 50 to 80 off a pool); her next attack 21 on.
  const yellowsAt = clipTicks(ticks, P3 + ":yellows")[0];
  assert.equal(yellowsAt, autos.filter((tick) => tick < yellowsAt).at(-1) + 7);
  assert.equal(ticks[yellowsAt].state.pools.length, 1);
  assert.ok(ticks[yellowsAt].graphics.includes(1595));
  const blast = hitsOn(ticks[yellowsAt + 14], "player");
  assert.ok(blast.length === 1 && blast[0] >= 50 && blast[0] <= 80, "the power blast: " + blast);
  assert.equal(autos.find((tick) => tick > yellowsAt), yellowsAt + 21);
  // OBS: the green ball, 8 ticks in flight; WIKI: 75% of the Hitpoints level, 74 at 99; her next attack 12 on.
  const ballAt = ticksWith(ticks, (tick) => tick.messages.includes("Verzik Vitur fires a powerful projectile in your direction..."))[0];
  assert.deepEqual(ticks[ballAt].projectiles.map((p) => p.id), [1598]);
  assert.ok(hitsOn(ticks[ballAt + 8], "player").includes(74));
  assert.equal(autos.find((tick) => tick > ballAt), ballAt + 12);
  // OBS: Outside vaerric dSlFhpBrEMMwa8LBD3RP2g, 2617–2657, nine again after green ball.
  const secondWebs = clipTicks(ticks, P3 + ":webs")[1];
  assert.equal(autos.filter((tick) => tick > ballAt && tick < secondWebs).length, 9);
  // The four in order, and round again.
  const order = ticks.map((tick) => tick?.state.special).filter((name, n, all) => name && name !== all[n - 1]);
  assert.deepEqual(order.slice(0, 4), ["webs", "yellows", "greenBall", "webs"]);
  // WIKI: at 20% she enrages: a tornado after each player, and an attack every 5 ticks.
  const enrage = ticksWith(ticks, (tick) => tick.said.includes("I'm not finished with you just yet!"))[0];
  assert.equal(enrage, 300);
  assert.equal(ticks[enrage].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 1);
  // OBS (Blert): the shout once her webs are thrown and she can move again, 37 ticks from the cast here: her next
  // attack 5 ticks on, not the webs' 40, then attacks 5 ticks apart.
  assert.equal(ticks[enrage].state.special, "webs");
  assert.equal(enrage, secondWebs + 37);
  const enraged = autos.filter((tick) => tick > enrage);
  assert.deepEqual(enraged.slice(0, 2), [enrage + 5, enrage + 10]);
  // WIKI: a tornado that reaches him takes half his hitpoints (49 of 99) and heals her three times that.
  const sapped = ticksWith(ticks, (tick) => tick.messages.includes("Verzik Vitur saps your health and powers up!"))[0];
  assert.ok(hitsOn(ticks[sapped], "player").includes(49));
  assert.ok(healsOn(ticks[sapped], P3).includes(147));
  // WIKI: another comes 16 ticks later.
  assert.equal(ticks[sapped + 15].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 0);
  const respawns = ticks[sapped + 16].npcs.filter((id) => id.startsWith("verzik-tornado"));
  assert.equal(respawns.length, 1);
  // OBS: initial tornadoes move at +1, respawns at +2.
  const initial = ticks[enrage].npcs.find((id) => id.startsWith("verzik-tornado"));
  assert.notDeepEqual(ticks[enrage + 1].position[initial], ticks[enrage].position[initial]);
  const [respawn] = respawns;
  assert.deepEqual(ticks[sapped + 17].position[respawn], ticks[sapped + 16].position[respawn]);
  assert.ok(ticks[sapped + 18].position[respawn]);
  assert.notDeepEqual(ticks[sapped + 18].position[respawn], ticks[sapped + 17].position[respawn]);
  // Her death: the fight is won 8 ticks on (OBS).
  const died = ticksWith(ticks, (tick) => tick.state.phase === "dead")[0];
  assert.equal(ticks[died].outcome, "resolving");
  assert.equal(ticks.findIndex((tick) => tick?.outcome === "victory"), died + 8);
}

// --- Two players ------------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("duo");
  // One nylocas or two (this seed's first wave is two), an urn at each player; a volley's urns land together (OBS).
  const wave = projectileTicks(ticks, 1586)[0];
  assert.equal(ticks[wave].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 2);
  const urns = projectileTicks(ticks, 1583);
  assert.equal(ticks[urns[0]].projectiles.filter((p) => p.id === 1583).length, 2);
  const both = ticks[urns[0]].projectiles.filter((p) => p.id === 1583).map((p) => flight(p.to));
  assert.deepEqual(both, [5, 5], "each stands 8 tiles from her middle");
  assert.equal(ticks[urns[0] + 5].graphics.filter((id) => id === 1584).length, 2);
  // WIKI: the lightning goes from the player it lands on to the other; she is between them, east and west of her,
  // and takes it: 15 to 20.
  // OBS: three tiles to the edge of her footprint takes two ticks.
  const toHer = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1585 && Array.isArray(p.to)));
  assert.ok(toHer.length >= 1);
  const bolt = ticks[toHer[0]].projectiles.find((p) => p.id === 1585);
  assert.ok([31, 33].includes(bolt.to[0]) && bolt.to[1] === 26);
  assert.equal(bolt.cycles, 60);
  assert.ok(ticks[toHer[0] + 2].splats.some((splat) => splat.on === P2 && !splat.heal && splat.amount >= 15 && splat.amount <= 20));
  // WIKI: two Nylocas Matomenos.
  const reds = clipTicks(ticks, P2 + ":reds")[0];
  assert.equal(ticks[reds].npcs.filter((id) => id.startsWith("verzik-matomenos")).length, 2);
  // Phase 3: her projectiles go to both, the pools are one each, the tornadoes too.
  const orb = projectileTicks(ticks, 1593)[0];
  assert.deepEqual(ticks[orb].projectiles.map((p) => p.to).sort(), ["player", "player:1"]);
  const yellowsAt = clipTicks(ticks, P3 + ":yellows")[0];
  assert.equal(ticks[yellowsAt].state.pools.length, 2);
  const enrage = ticksWith(ticks, (tick) => tick.said.includes("I'm not finished with you just yet!"))[0];
  assert.equal(ticks[enrage].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 2);
  assert.ok(ticks.some((tick) => tick?.splats.some((splat) => splat.on === "player:1" && !splat.heal && splat.amount > 0)), "the second player is hit too");
  assert.equal(ticks.at(-1).outcome, "victory");
}

// --- Popping a nylocas -------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p2-pop");
  const crab = ticks.flatMap((tick) => tick?.npcs ?? []).find((id) => id.startsWith("verzik-nylocas"));
  const gap = (tick) => {
    const [cx, cy] = ticks[tick].position[crab];
    const [x, y] = ticks[tick].player;
    return Math.max(cx - x, x - cx - 1, cy - y, y - cy - 1);
  };
  // OBS (43 bursts): the tick after it first ends a tick within 2 tiles of him it takes one more step, and 2 ticks
  // after that step it bursts, where it stands, though he has run from it.
  const near = ticksWith(ticks, (tick) => tick.position[crab] && gap(ticks.indexOf(tick)) <= 2)[0];
  assert.ok(near > 6, "it walks to him first: " + near);
  assert.notDeepEqual(ticks[near + 1].position[crab], ticks[near].position[crab], "one more step");
  assert.deepEqual(ticks[near + 2].position[crab], ticks[near + 1].position[crab], "then it stands");
  assert.deepEqual(clipTicks(ticks, crab + ":explode"), [near + 3]);
  // He ran: 4 tiles in the 2 ticks it stood, so the burst finds him out of its reach of a tile, and takes at most
  // the 8 of one that is "three tiles away" (WIKI), or nothing.
  assert.ok(gap(near + 3) >= 3, "he is away: " + gap(near + 3));
  assert.ok(hitsOn(ticks[near + 3], "player").every((amount) => amount <= 8), "popped: " + hitsOn(ticks[near + 3], "player"));
}

// --- The practice actions of phase 2 ---------------------------------------------------------------------------
{
  const ticks = await ticksOf("p2-practice");
  const count = (tick, name) => ticks[tick].npcs.filter((id) => id.startsWith("verzik-" + name)).length;
  // "Nylocas now": a new one on the tick of the action.
  const fresh = ticks[20].npcs.filter((id) => id.startsWith("verzik-nylocas") && !ticks[19].npcs.includes(id));
  assert.equal(fresh.length, 1);
  // "Nylocas Matomenos at her next attack": at full hitpoints.
  const reds = clipTicks(ticks, P2 + ":reds")[0];
  assert.ok(reds >= 30 && reds <= 34, "the reds: " + reds);
  assert.equal(count(reds, "matomenos"), 1);
  assert.ok(ticks[reds].hp[P2] > 2000);
}

// --- The practice actions, a frozen nylocas, her Defence ---------------------------------------------------------
{
  // The nylocas that comes with her first attack is frozen from here for 8 ticks, on tick 12, as an ice spell would.
  let frozenAt = null;
  const ticks = await ticksOf("p3-practice", (tick, engine) => {
    const nylocas = engine.worldState.getNpcs().find((npc) => npc.id.startsWith("verzik-nylocas"));
    if (tick === 12 && nylocas) {
      nylocas.debuffs = { ...nylocas.debuffs, boundFromTick: 13, boundUntilTick: 21 };
      frozenAt = [...nylocas.position];
    }
  });
  // "Nylocas at her next attack": with her first, though four attacks have not passed; her rotation stays where it was.
  assert.equal(ticks[5].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 0);
  assert.equal(ticks[6].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 1);
  assert.equal(ticks[7].state.nextSpecial, "nylocas");
  // WIKI: a frozen nylocas stands (it walked before and walks after), and Pop It is lost.
  const nylocas = ticks[6].npcs.find((id) => id.startsWith("verzik-nylocas"));
  assert.notDeepEqual(ticks[11].position[nylocas], ticks[12].position[nylocas], "it walks");
  for (let tick = 14; tick <= 20; tick++) assert.deepEqual(ticks[tick].position[nylocas], frozenAt, "frozen on tick " + tick);
  assert.equal(ticks[12].state.nylocasFrozen, false);
  assert.equal(ticks[14].state.nylocasFrozen, true);
  // "Green ball at her next attack": her first attack from tick 20 is the ball, and the rotation is still at the nylocas.
  const ballAt = ticksWith(ticks, (tick) => tick.messages.includes("Verzik Vitur fires a powerful projectile in your direction..."))[0];
  assert.ok(ballAt >= 20 && ballAt <= 27, "the ball: " + ballAt);
  assert.equal(ticks[ballAt].state.nextSpecial, "nylocas");
  // "Enrage now", at full hitpoints.
  const enrage = ticksWith(ticks, (tick) => tick.said.includes("I'm not finished with you just yet!"))[0];
  assert.ok(enrage === 60 || enrage === 61, "the enrage: " + enrage);
  assert.ok(ticks[enrage].hp[P3] > 2000);
  // OBS: outside a special, the shout resets the next attack to five ticks later.
  assert.equal(ticks[enrage].state.nextAttackAt, enrage + 5);
  // WIKI: her Defence cannot be lowered: the Dragon warhammer's special, used on tick 1, drains nothing.
  assert.ok(ticks.every((tick) => !tick || (tick.drain[P3] ?? 0) === 0));
}

// WIKI: Pop It and Perfect Verzik apply to the whole team and require damage.
// Exercise both slots through the engine's damage resolution and the tick observer.
{
  const { newRun, observeTick } = await import("../client/combatAchievements/runs.js");
  const { verzikCombatAchievements: achievements } = await import("../client/encounters/verzik/combatAchievements.js");
  const duo = scenarios.find((s) => s.name === "verzik/duo");
  const setup = {
    ...duo,
    ticks: 2,
    mechanics: { verzikStartPhase: "p1" },
    start: [32, 19],
    players: [{ ...duo.players[0], start: [30, 19] }],
    script() {},
  };
  for (const targetPlayerId of ["player", "player:1"]) {
    for (const source of ["Nylocas explosion", "Verzik Vitur's web"]) {
      let checked = false;
      await runScenario(setup, {
        onTick(tick, engine) {
          if (tick !== setup.ticks) return;
          const run = newRun("verzik", 0);
          const check = (baseDamage, pop, perfect) => {
            engine.applyEnvironmentalDamage({ source, baseDamage, targetPlayerId, attackType: "typeless" }, tick);
            observeTick(run, engine, [], achievements);
            const result = ["Pop It", "Perfect Verzik"].map((task) => achievements.judges[task].check(run));
            assert.deepEqual(result, [pop, perfect], targetPlayerId + " " + source + " " + baseDamage);
          };
          check(0, true, true);
          check(5, source !== "Nylocas explosion", false);
          check(0, source !== "Nylocas explosion", false);
          checked = true;
        },
      });
      assert.ok(checked);
    }
  }
}

console.log("ok: Verzik Vitur's three phases, alone and with a second player");
