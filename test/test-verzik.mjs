// Verzik Vitur (client/encounters/verzik/), asserted on the determinism harness's scenarios
// (tools/determinism/scenarios/verzik.mjs) against the one recorded kill (OBS: Entry Mode, 2026-11-30, for the ticks
// and the order of things) and the wiki (Normal Mode's numbers): phase 1's blast every 14 ticks, the pillar that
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
        projectiles: visuals.flatMap((event) => (event.projectiles ?? []).map((p) => ({ id: p.spotAnimId, to: p.target.kind === "actor" ? p.target.actorId : p.target.position }))),
        graphics: visuals.flatMap((event) => (event.graphics ?? []).map((g) => g.spotAnimId)),
        sounds: visuals.flatMap((event) => (event.verzikSounds ?? []).map((sound) => sound.id)),
        drain: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.debuffs?.defenceDrain ?? 0])),
        said: events.filter((event) => event.type === "overhead_text").map((event) => event.overheadText),
        messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map((segment) => segment.text).join("")),
        splats: events.filter((event) => event.type === "hitsplat_spawned").map((event) => ({ on: event.targetId, amount: event.amount, heal: event.hitsplatType === "heal" })),
        npcs: engine.worldState.getNpcs().map((npc) => npc.id),
        hp: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.vitals.hp])),
        position: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, [...npc.position]])),
        facing: Object.fromEntries(engine.worldState.getNpcs().map((npc) => [npc.id, npc.facing])),
        player: [...engine.player().position],
        weapon: engine.player().equipment.weapon,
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

// --- Phase 1 with the Dawnbringer -----------------------------------------------------------------------------
{
  const ticks = await ticksOf("p1-dawnbringer");
  // OBS: her sequence 2 ticks before each blast, the first 20 ticks into the fight, then every 14; the hit a tick on.
  const blasts = projectileTicks(ticks, 1580);
  assert.deepEqual(blasts.slice(0, 4), [20, 34, 48, 62]);
  assert.deepEqual(clipTicks(ticks, P1 + ":attack").slice(0, 3), [18, 32, 46]);
  assert.deepEqual(ticks[20].sounds, [3887], "OBS: the sound of the blast landing, sent with it");
  // WIKI: up to 137, halved by Protect from Magic (he has it on from tick 1): no hit over 68.
  for (const tick of blasts.slice(0, 4)) assert.ok(hitsOn(ticks[tick + 1], "player").every((amount) => amount <= 68), "a prayed blast");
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
  assert.equal(clipTicks(ticks, P2 + ":attack")[0], broken + 20);
}

// --- Phase 1 behind a pillar ----------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p1-pillar");
  assert.deepEqual(ticks[10].player, [26, 29], "OBS: the tile a player hid on");
  // OBS: her blast goes to the pillar that hides him (the north-west one), and he takes nothing.
  const blasts = projectileTicks(ticks, 1580);
  assert.deepEqual(ticks[blasts[0]].projectiles.map((p) => p.to), ["verzik-pillar-2"]);
  assert.deepEqual(hitsOn(ticks[blasts[0] + 1], "player"), []);
  // The pillar takes it 4 ticks on (OBS: 110 cycles), and falls when its 185 hitpoints are gone.
  assert.equal(hitsOn(ticks[blasts[0] + 4], "verzik-pillar-2").length, 1);
  const fallen = ticksWith(ticks, (tick) => tick.state.pillars.length === 5)[0];
  assert.ok(fallen > blasts[0], "it falls");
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
  assert.equal(hitsOn(ticks[next + 1], "player").length, 1);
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
  const onHer = ticks.flatMap((tick) => (tick ? hitsOn(tick, P1) : []));
  // WIKI (Mod Ash): a melee hitsplat is capped at 10, each of the scythe's three.
  assert.ok(onHer.length >= 20 && Math.max(...onHer) === 10, "the cap: " + Math.max(...onHer));
}

// --- Phase 2 ----------------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("p2");
  assert.equal(ticks[0].hp[P2], 2625);
  // OBS: her first attack 3 ticks in, then every 4.
  const attacks = clipTicks(ticks, P2 + ":attack");
  assert.equal(attacks[0], 3);
  assert.ok(gaps(attacks.slice(0, 12)).every((gap) => gap === 4), "every 4 ticks: " + attacks.slice(0, 12));
  // OBS: the first is the nylocas (one a player) and the purple projectile to a player's tile, which lands 15 ticks
  // on as the Nylocas Athanatos.
  assert.deepEqual(ticks[3].projectiles.map((p) => p.id), [1586]);
  assert.deepEqual(ticks[3].sounds, [1514, 205], "OBS: her attack's sound and the purple cast's");
  assert.deepEqual(ticks[18].sounds.slice(0, 2), [360, 684], "OBS: the purple landing and the Athanatos rising");
  assert.equal(ticks[3].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 1);
  assert.ok(!ticks[17].npcs.some((id) => id.startsWith("verzik-athanatos")) && ticks[18].npcs.some((id) => id.startsWith("verzik-athanatos")));
  // OBS: four volleys of urns, then the ball of lightning, over and over. Standing by her he is slammed for some.
  const urns = projectileTicks(ticks, 1583);
  const balls = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1585 && p.to === "player"));
  assert.ok(urns.length >= 4 && balls.length >= 1);
  for (const tick of urns.slice(0, 4)) {
    // An urn to his tile, its burst there 2 ticks on (OBS: 60 cycles).
    assert.deepEqual(ticks[tick].projectiles.filter((p) => p.id === 1583).map((p) => p.to), [ticks[tick - 1].player]);
    assert.ok(ticks[tick + 2].graphics.includes(1584));
    assert.ok(ticks[tick].sounds.includes(1514) && ticks[tick + 2].sounds.includes(1021), "OBS: the urn's burst is heard");
  }
  // WIKI: alone, the lightning has no one to bounce to: up to 48.
  assert.ok(hitsOn(ticks[balls[0] + 2], "player").some((amount) => amount <= 48));
  // WIKI: a slam knocks him back 3 tiles and stuns him: from beside her (32, 24) to 32, 21.
  const slammed = ticksWith(ticks, (tick) => tick.state.held.includes("player"))[0];
  assert.deepEqual(ticks[slammed - 1].player, [32, 24]);
  assert.deepEqual(ticks[slammed].player, [32, 21]);
  // OBS: it turns to her as it lands (she is north of it here: 1024 is north), with its rising sequence.
  const crab = ticks[18].npcs.find((id) => id.startsWith("verzik-athanatos"));
  assert.ok(ticks[18].clips.includes(crab + ":spawn"));
  assert.ok(Math.abs(ticks[18].facing[crab] - 1024) <= 128, "it faces her: " + ticks[18].facing[crab]);
  // WIKI: hit with a poisoned weapon, the Athanatos bursts. OBS: a graphic on it and one on its tile with its last
  // projectile to her, its death sequence the tick after, and gone 3 ticks after the projectile.
  const burst = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1588))[0];
  assert.ok(burst > 18 && [1590, 184].every((id) => ticks[burst].graphics.includes(id)));
  assert.deepEqual(clipTicks(ticks, crab + ":death"), [burst + 1]);
  assert.ok(ticks[burst + 2].npcs.includes(crab) && !ticks[burst + 3].npcs.includes(crab));
  // WIKI: at 35% the Nylocas Matomenos come, one with a single player; OBS: no attack for 12 ticks.
  const reds = clipTicks(ticks, P2 + ":reds");
  assert.ok(reds[0] >= 60 && reds[0] <= 64, "the reds at her first attack under 35%: " + reds[0]);
  assert.equal(ticks[reds[0]].npcs.filter((id) => id.startsWith("verzik-matomenos")).length, 1);
  assert.equal(attacks.find((tick) => tick > reds[0]), reds[0] + 12);
  // WIKI: for 3 seconds a hit on her heals her instead.
  const early = ticks.slice(reds[0], reds[0] + 5);
  assert.ok(early.every((tick) => hitsOn(tick, P2).every((amount) => amount === 0)));
  // OBS: after the reds the blood spell (1591) and urns, and no lightning; the reds again 52 ticks on.
  assert.ok(projectileTicks(ticks, 1591).length >= 3);
  assert.ok(!balls.some((tick) => tick > reds[0]));
  assert.equal(reds[1], reds[0] + 52);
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
  assert.deepEqual(autos.slice(0, 8), [6, 13, 20, 27, 34, 41, 48, 55]);
  assert.equal(ticks[33].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 0);
  assert.equal(ticks[34].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 1);
  // WIKI: a magic or ranged projectile, up to 33; he prays magic, which halves it.
  const magic = projectileTicks(ticks, 1593);
  const ranged = projectileTicks(ticks, 1594);
  assert.ok(magic.length > 3 && ranged.length > 3);
  // OBS: the webs after four more: immune, she walks to the middle, throws three a tick from 8 ticks on for 28
  // ticks, and attacks again 45 ticks after the slot.
  const websAt = ticksWith(ticks, (tick) => tick.state.special === "webs")[0];
  assert.equal(websAt, 62);
  assert.deepEqual(ticks[websAt + 5].position[P3], [29, 21]);
  assert.deepEqual(clipTicks(ticks, P3 + ":webs").slice(0, 1), [websAt + 5]);
  const thrown = projectileTicks(ticks, 1601).filter((tick) => tick < websAt + 45);
  assert.deepEqual([thrown[0], thrown.at(-1), thrown.length], [websAt + 8, websAt + 35, 28]);
  assert.ok(thrown.every((tick) => ticks[tick].projectiles.filter((p) => p.id === 1601).length === 3), "three a tick");
  assert.ok(ticks[websAt + 12].state.webs.length > 0, "webs on the floor");
  assert.equal(autos.find((tick) => tick > websAt), websAt + 45);
  // WIKI: standing still he is caught in one, and it snaps on him.
  assert.ok(ticksWith(ticks, (tick) => tick.state.held.includes("player") && tick.state.special === "webs").length > 0);
  // OBS: the yellow pools, one a player; the blast 14 ticks on (WIKI: up to 80 off a pool); her next attack 21 on.
  const yellowsAt = clipTicks(ticks, P3 + ":yellows")[0];
  assert.equal(yellowsAt, autos.filter((tick) => tick < yellowsAt).at(-1) + 7);
  assert.equal(ticks[yellowsAt].state.pools.length, 1);
  assert.ok(ticks[yellowsAt].graphics.includes(1595));
  const blast = hitsOn(ticks[yellowsAt + 14], "player");
  assert.ok(blast.length === 1 && blast[0] <= 80, "the power blast: " + blast);
  assert.equal(autos.find((tick) => tick > yellowsAt), yellowsAt + 21);
  // OBS: the green ball, 8 ticks in flight; WIKI: 75% of the Hitpoints level, 74 at 99; her next attack 12 on.
  const ballAt = ticksWith(ticks, (tick) => tick.messages.includes("Verzik Vitur fires a powerful projectile in your direction..."))[0];
  assert.deepEqual(ticks[ballAt].projectiles.map((p) => p.id), [1598]);
  assert.ok(hitsOn(ticks[ballAt + 8], "player").includes(74));
  assert.equal(autos.find((tick) => tick > ballAt), ballAt + 12);
  // The four in order, and round again.
  const order = ticks.map((tick) => tick?.state.special).filter((name, n, all) => name && name !== all[n - 1]);
  assert.deepEqual(order.slice(0, 4), ["webs", "yellows", "greenBall", "webs"]);
  // WIKI: at 20% she enrages: a tornado after each player, and an attack every 5 ticks.
  const enrage = ticksWith(ticks, (tick) => tick.said.includes("I'm not finished with you just yet!"))[0];
  assert.equal(enrage, 300);
  assert.equal(ticks[enrage].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 1);
  const enraged = autos.filter((tick) => tick > enrage);
  assert.ok(gaps(enraged.slice(0, 3)).every((gap) => gap === 5), "every 5 ticks: " + enraged.slice(0, 4));
  // WIKI: a tornado that reaches him takes half his hitpoints (49 of 99) and heals her three times that.
  const sapped = ticksWith(ticks, (tick) => tick.messages.includes("Verzik Vitur saps your health and powers up!"))[0];
  assert.ok(hitsOn(ticks[sapped], "player").includes(49));
  assert.ok(healsOn(ticks[sapped], P3).includes(147));
  // WIKI: another comes 16 ticks later.
  assert.equal(ticks[sapped + 15].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 0);
  assert.equal(ticks[sapped + 16].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 1);
  // Her death: the fight is won 8 ticks on (OBS).
  const died = ticksWith(ticks, (tick) => tick.state.phase === "dead")[0];
  assert.equal(ticks[died].outcome, "resolving");
  assert.equal(ticks.findIndex((tick) => tick?.outcome === "victory"), died + 8);
}

// --- Two players ------------------------------------------------------------------------------------------------
{
  const ticks = await ticksOf("duo");
  // One nylocas a player, an urn at each.
  assert.equal(ticks[3].npcs.filter((id) => id.startsWith("verzik-nylocas")).length, 2);
  const urns = projectileTicks(ticks, 1583);
  assert.equal(ticks[urns[0]].projectiles.filter((p) => p.id === 1583).length, 2);
  // WIKI: the lightning goes from the player it lands on to the other; she is between them, east and west of her,
  // and takes it: 15 to 20.
  const toHer = ticksWith(ticks, (tick) => tick.projectiles.some((p) => p.id === 1585 && p.to === P2));
  assert.ok(toHer.length >= 1);
  assert.ok(ticks[toHer[0] + 1].splats.some((splat) => splat.on === P2 && !splat.heal && splat.amount >= 15 && splat.amount <= 20));
  // WIKI: two Nylocas Matomenos.
  const reds = clipTicks(ticks, P2 + ":reds")[0];
  assert.equal(ticks[reds].npcs.filter((id) => id.startsWith("verzik-matomenos")).length, 2);
  // Phase 3: her projectiles go to both, the pools are one each, the tornadoes too.
  const magic = projectileTicks(ticks, 1593)[0];
  assert.deepEqual(ticks[magic].projectiles.map((p) => p.to).sort(), ["player", "player:1"]);
  const yellowsAt = clipTicks(ticks, P3 + ":yellows")[0];
  assert.equal(ticks[yellowsAt].state.pools.length, 2);
  const enrage = ticksWith(ticks, (tick) => tick.said.includes("I'm not finished with you just yet!"))[0];
  assert.equal(ticks[enrage].npcs.filter((id) => id.startsWith("verzik-tornado")).length, 2);
  assert.ok(ticks.some((tick) => tick?.splats.some((splat) => splat.on === "player:1" && !splat.heal && splat.amount > 0)), "the second player is hit too");
  assert.equal(ticks.at(-1).outcome, "victory");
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
  // WIKI: her Defence cannot be lowered: the Dragon warhammer's special, used on tick 1, drains nothing.
  assert.ok(ticks.every((tick) => !tick || (tick.drain[P3] ?? 0) === 0));
}

console.log("ok: Verzik Vitur's three phases, alone and with a second player");
