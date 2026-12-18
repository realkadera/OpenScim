// The Grotesque Guardians' rules, in two scripted fights (tools/determinism/scenarios/grotesque-guardians.mjs): the
// order of the phases and the ticks between them, as recorded (client/encounters/grotesque-guardians/encounter.js).
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { attack, equip, item } from "../tools/determinism/scenarios/common.mjs";
import { scenarios } from "../tools/determinism/scenarios/grotesque-guardians.mjs";

async function ticksOf(name) {
  const ticks = [];
  const result = await runScenario(scenarios.find((scenario) => scenario.name === "grotesque-guardians/" + name), {
    onTick(tick, engine) {
      const state = engine.getEncounterSnapshot().state;
      const dusk = engine.worldState.getNpc("dusk"), dawn = engine.worldState.getNpc("dawn");
      ticks[tick] = {
        stage: state.stage, incoming: state.incoming.map((entry) => ({ ...entry })), vortices: state.vortices.map((tile) => tile.join()), spheres: state.spheres.length,
        prison: state.prison && { ...state.prison, flames: state.prison.flames.map((tile) => tile.join()) },
        dusk: dusk && { hp: dusk.vitals.hp, type: dusk.npcTypeId, size: dusk.size, untargetable: !!dusk.untargetable }, dawn: dawn && { hp: dawn.vitals.hp, type: dawn.npcTypeId },
        player: engine.player().position.join(), outcome: engine.getEncounterSnapshot().outcome?.phase ?? engine.encounter.getOutcome().phase,
        anims: engine.getLastTickEvents().filter((event) => event.type === "player_special_animation").map((event) => event.sequenceId),
        pulled: engine.getLastTickEvents().some((event) => event.type === "player_special_animation" && event.sequenceId === 1157),
        hammer: engine.getLastTickEvents().some((event) => event.type === "player_special_animation" && event.sequenceId === 401),
        hits: engine.damageHistory.filter((hit) => hit.tick === tick).map((hit) => ({ source: hit.source, amount: hit.effectiveDamage ?? hit.damage })),
      };
    },
  });
  return { ticks, result };
}
const first = (ticks, test) => ticks.findIndex((tick) => tick && test(tick));

{
  const { ticks } = await ticksOf("kill");
  // First phase: nothing harms Dusk, and Dawn leaves at 55% of her 450.
  const leaving = first(ticks, (tick) => tick.stage === "leaving");
  assert.ok(leaving > 0);
  for (let n = 0; n < leaving; n++) assert.equal(ticks[n].dusk.hp, 450, "Dusk unharmed on tick " + n);
  assert.ok(ticks[leaving].dawn.hp <= 247 && ticks[leaving - 1].dawn.hp > 0);
  assert.equal(ticks[leaving].dawn.type, 7853);
  // Second phase 5 ticks later: Dawn is gone, Dusk is 7882, and 11 ticks in up to eleven rocks are on their way, 3 of them near the player,
  // landing 6 to 9 ticks on.
  const second = first(ticks, (tick) => tick.stage === "second");
  assert.equal(second - leaving, 5);
  assert.ok(!ticks[second].dawn);
  assert.equal(ticks[second].dusk.type, 7882);
  const rocks = ticks[second + 11].incoming.filter((entry) => entry.kind === "rock");
  assert.ok(rocks.length >= 8 && rocks.length <= 11, "rocks: " + rocks.length);
  const under = ticks[second + 10].player.split(",").map(Number);
  assert.ok(rocks.filter(({ tile }) => Math.max(Math.abs(tile[0] - under[0]), Math.abs(tile[1] - under[1])) <= 3).length >= 2);
  assert.ok(rocks.every((rock) => rock.landsAt - (second + 11) >= 6 && rock.landsAt - (second + 11) <= 9));
  assert.equal(ticks[second + 10].incoming.length, 0);
  // The lightning at 55% of Dusk's: he is 6 x 6 at 26,28 and cannot be attacked, Dawn is back, and 4 ticks in there
  // are sixteen vortices, one in each column, one on the tile the player stood on the tick before.
  const lightning = first(ticks, (tick) => tick.stage === "lightning");
  assert.ok(ticks[lightning].dusk.hp <= 247);
  assert.deepEqual([ticks[lightning].dusk.type, ticks[lightning].dusk.size, ticks[lightning].dusk.untargetable], [7855, 6, true]);
  assert.equal(ticks[lightning].dawn.type, 7853);
  assert.equal(ticks[lightning + 3].vortices.length, 0);
  assert.deepEqual(ticks[lightning + 4].vortices.map((tile) => Number(tile.split(",")[0])), Array.from({ length: 16 }, (_, i) => 25 + i));
  assert.ok(ticks[lightning + 4].vortices.includes(ticks[lightning + 3].player));
  // The third phase 15 ticks after: Dawn can be attacked again, Dusk is 4 x 4 and unharmed all through it, and the
  // spheres, cast 5 ticks in, stand 2 to 6 ticks after that.
  const third = first(ticks, (tick) => tick.stage === "third");
  assert.equal(third - lightning, 15);
  assert.deepEqual([ticks[third].dawn.type, ticks[third].dusk.type, ticks[third].dusk.size], [7884, 7883, 4]);
  assert.equal(ticks[third + 6].spheres, 0);
  assert.ok(ticks.slice(third + 7, third + 12).some((tick) => tick.spheres > 0));
  const absorbing = first(ticks, (tick) => tick.stage === "absorbing");
  for (let n = third; n < absorbing; n++) assert.equal(ticks[n].dusk.hp, ticks[third].dusk.hp);
  // The player walks onto each sphere: Dawn is never healed.
  for (let n = third + 1; n < absorbing; n++) assert.ok(ticks[n].dawn.hp <= ticks[n - 1].dawn.hp, "Dawn healed on tick " + n);
  // Dawn's death: Dusk grows 9 ticks on, the flames stand 15 ticks on (15 of a 5 x 5 ring, the open tile not a
  // corner, the player in the middle), they burst 19 ticks on, and he can be attacked 24 ticks on.
  const death = first(ticks, (tick) => tick.dawn?.hp === 0);
  assert.deepEqual([ticks[death + 9].dusk.type, ticks[death + 9].dusk.size], [7887, 6]);
  const prison = ticks[death + 15].prison;
  assert.equal(prison.flames.length, 15);
  assert.equal(ticks[death + 14].prison.flames.length, 0);
  assert.equal(ticks[death + 13].player, prison.centre.join());
  // His animation as he is pulled, first on that tick.
  assert.equal(ticks.findIndex((tick) => tick?.pulled), death + 13);
  const offset = [Math.abs(prison.gap[0] - prison.centre[0]), Math.abs(prison.gap[1] - prison.centre[1])];
  assert.ok(Math.max(...offset) === 2 && Math.min(...offset) < 2, "the open tile: " + offset);
  assert.equal(prison.burstsAt, death + 19);
  assert.equal(ticks[death + 19].prison, null);
  const fourth = first(ticks, (tick) => tick.stage === "fourth");
  assert.equal(fourth - death, 24);
  assert.deepEqual([ticks[fourth].dusk.type, ticks[fourth].dusk.untargetable], [7888, false]);
  // He went out by the open tile: the prison did not hit him.
  assert.ok(!ticks.some((tick) => tick?.hits.some((hit) => hit.source === "Dusk's prison")));
  assert.ok(!ticks.some((tick) => tick?.hits.some((hit) => hit.source === "Lightning" || hit.source === "Dawn's rockfall")));
  assert.equal(ticks.at(-1).outcome, "victory");
  // The hammer's animation 2 ticks after each death.
  const duskDeath = first(ticks, (tick) => tick.stage === "dead");
  assert.deepEqual(ticks.flatMap((tick, n) => (tick?.hammer ? [n] : [])), [death + 2, duskDeath + 2]);
}
{
  const { ticks } = await ticksOf("stands");
  // A sphere left alone heals Dawn 90, 33 ticks after it stands (30 standing, 3 in flight).
  const third = first(ticks, (tick) => tick.stage === "third");
  const cast = third + 5;
  const heal = ticks.findIndex((tick, n) => n > cast && tick.dawn && ticks[n - 1].dawn && tick.dawn.hp > ticks[n - 1].dawn.hp);
  assert.equal(ticks[cast + 6].spheres, 3);
  assert.equal(heal - first(ticks, (tick) => tick.spheres > 0), 33);
  // The prison bursts on a player who stays: 35 to 65, and Dusk is healed by as much.
  const burst = ticks.findIndex((tick) => tick?.hits.some((hit) => hit.source === "Dusk's prison"));
  assert.ok(burst > 0);
  const hit = ticks[burst].hits.find((entry) => entry.source === "Dusk's prison");
  assert.ok(hit.amount >= 35 && hit.amount <= 65, String(hit.amount));
  assert.equal(ticks[burst].dusk.hp - ticks[burst - 1].dusk.hp, hit.amount);
  assert.ok(ticks.some((tick) => tick?.hits.some((entry) => entry.source === "Lightning" && entry.amount >= 5 && entry.amount <= 10)));
}
{
  // The practice's later starts: Dusk alone at full hitpoints; the lightning on the first tick; Dusk taking Dawn's
  // essence on the first tick, the prison 13 ticks on, and the kill.
  const second = (await ticksOf("start-second")).ticks;
  assert.deepEqual([second[1].stage, second[1].dusk.type, second[1].dusk.hp, Boolean(second[1].dawn)], ["second", 7882, 450, false]);
  const lightning = (await ticksOf("start-lightning")).ticks;
  assert.deepEqual([lightning[1].stage, lightning[1].dusk.type, lightning[1].dawn.type], ["lightning", 7855, 7853]);
  assert.equal(lightning[16].stage, "third");
  const fourth = (await ticksOf("start-fourth")).ticks;
  assert.equal(fourth[1].stage, "absorbing");
  assert.ok(fourth[14].prison && fourth[16].prison.flames.length === 15);
  assert.equal(fourth[25].stage, "fourth");
  assert.equal(fourth.at(-1).outcome, "victory");
}
{
  // With no prayer beside him, Dusk's slash lands for up to 15.
  const { ticks } = await ticksOf("no-prayer");
  const slashes = ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk");
  assert.ok(slashes.length > 0 && slashes.every((hit) => hit.amount <= 15) && slashes.some((hit) => hit.amount > 3), JSON.stringify(slashes));
  // The blinding attack, with the first rocks: beside him 3 ticks on, the player is blinded, thrown
  // up to 6 tiles a tick later (west from his west, else north or south), gets up 2 ticks after that, takes 21 to 35 five ticks
  // after the blinding, and walks again the tick after.
  {
    const rocks = first(ticks, (tick) => tick.incoming.some((entry) => entry.kind === "rock"));
    const blinded = ticks.findIndex((tick) => tick?.anims.includes(7208));
    assert.equal(blinded, rocks + 3);
    assert.ok(ticks[blinded + 1].anims.includes(368) && ticks[blinded + 3].anims.includes(785));
    const [bx, by] = ticks[blinded].player.split(",").map(Number), [tx, ty] = ticks[blinded + 1].player.split(",").map(Number);
    const far = Math.abs(tx - bx) + Math.abs(ty - by);
    assert.ok((tx === bx && (far === 6 || [23, 38].includes(ty))) || (ty === by && tx < bx && (far === 6 || tx === 25)), ticks[blinded].player + " to " + ticks[blinded + 1].player);
    for (let n = blinded + 1; n <= blinded + 5; n++) assert.equal(ticks[n].player, ticks[blinded + 1].player, "held on tick " + n);
    const blinding = ticks.flatMap((tick, n) => (tick?.hits ?? []).filter((hit) => hit.source === "Dusk's blinding attack").map((hit) => ({ ...hit, n })));
    assert.equal(blinding.length, 1);
    assert.ok(blinding[0].n === blinded + 5 && blinding[0].amount >= 21 && blinding[0].amount <= 35, JSON.stringify(blinding));
  }
  // Under him for a second tick in a row: trampled for 22 to 40, whatever the prayer.
  const trampled = (await ticksOf("trampled")).ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk's trample");
  assert.ok(trampled.length > 0 && trampled.every((hit) => hit.amount >= 22 && hit.amount <= 40), JSON.stringify(trampled));
  // The kill's player steps 2 tiles off him as it comes, and is not blinded; the one who stands is, through his prayer.
  assert.ok(!(await ticksOf("kill")).ticks.some((tick) => tick?.anims.includes(7208) || tick?.hits.some((hit) => hit.source === "Dusk's blinding attack")));
  const stood = (await ticksOf("stands")).ticks.flatMap((tick) => tick?.hits ?? []).filter((hit) => hit.source === "Dusk's blinding attack");
  assert.ok(stood.length === 1 && stood[0].amount >= 21 && stood[0].amount <= 35, JSON.stringify(stood));
}
{
  // A ranged attack's projectile flies 40 cycles and 5 for each tile from the guardian's south-west tile, and hits on
  // the tick that ends in, the second a tick behind; a rock hits on the tick it lands, by the tile the player stood on.
  const scenario = scenarios.find(({ name }) => name === "grotesque-guardians/stands");
  const shots = [], stood = [], rocks = [];
  let engine;
  await runScenario(scenario, {
    onTick(tick, api) {
      engine = api;
      stood[tick] = [...api.player().position];
      for (const event of api.getLastTickEvents()) {
        for (const projectile of event.projectiles ?? []) {
          if (projectile.spotAnimId === 1444 && projectile.startDelayCycles === 30) {
            const npc = api.worldState.getNpc(event.kind?.includes("dusk") ? "dusk" : event.actorId ?? "dawn") ?? api.worldState.getNpc("dusk");
            const from = npc.position, to = stood[tick - 1] ?? stood[tick];
            shots.push({ tick, flight: projectile.endDelayCycles, far: Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])) });
          }
          if (projectile.spotAnimId === 1435) rocks.push({ tile: projectile.target.position, lands: tick + Math.floor(projectile.endDelayCycles / 30) });
        }
      }
    },
  });
  assert.ok(shots.length > 5);
  for (const shot of shots) assert.equal(shot.flight, 40 + 5 * shot.far, JSON.stringify(shot));
  const rockHits = engine.damageHistory.filter((hit) => hit.source === "Dawn's rockfall");
  for (const hit of rockHits) assert.ok(rocks.some(({ tile, lands }) => lands === hit.tick && Math.max(Math.abs(tile[0] - stood[lands - 1][0]), Math.abs(tile[1] - stood[lands - 1][1])) <= 1), JSON.stringify(hit));
}
// Trapped in stone the player neither walks nor attacks for 8 ticks, and attacks on the 8th: forced here, with the
// bow on Dawn and his weapon's cooldown running.
{
  const base = scenarios.find(({ name }) => name === "grotesque-guardians/stands");
  const attacks = [];
  const stood = [];
  let trapped = null;
  await runScenario({ ...base, ticks: 40 }, {
    onTick(tick, engine) {
      stood[tick] = engine.player().position.join();
      if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === "player")) attacks.push(tick);
      if (engine.getLastTickEvents().some((event) => event.type === "game_message" && event.segments[0].text === "You have been trapped in stone!")) trapped ??= tick;
      const { encounter } = engine;
      if (tick === 12) encounter.later(1, (context) => {
        const player = context.world.getPlayer(), stoneTile = encounter.stoneTile;
        encounter.stoneTile = () => [player.position[0] + 1, player.position[1]];
        encounter.stoneBall(encounter.dawn(context.world), player, context);
        encounter.stoneTile = stoneTile;
      });
    },
  });
  assert.ok(trapped !== null, "not trapped");
  assert.equal(attacks.find((tick) => tick >= trapped), trapped + 8, trapped + ": " + attacks);
  for (let n = trapped; n < trapped + 8; n++) assert.equal(stood[n], stood[trapped], "held on tick " + n);
}
// A melee click on Dawn is no attack: the message, the target dropped, no step and no weapon time. One on Dusk behind
// his wing is: the game says he absorbs it, and it gives no experience.
{
  const base = scenarios.find(({ name }) => name === "grotesque-guardians/stands");
  const said = [], attacks = [], stood = [], drops = [];
  await runScenario({
    ...base, ticks: 45,
    script(tick, api) {
      if (tick === 1) equip(api, api.player().inventory.findIndex((entry) => entry?.id === item.scytheOfVitur), "weapon");
      if (tick === 3) attack(api, "dawn");
      if (tick === 5) attack(api, "dusk");
    },
  }, {
    onTick(tick, engine) {
      stood[tick] = engine.player().position.join();
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message") said.push([tick, event.segments[0].text]);
        if (event.type === "attack_started" && event.sourceId === "player") attacks.push([tick, event.targetId]);
        if (event.type === "xp_drop") drops.push(event);
      }
    },
  });
  const high = said.filter(([, text]) => text.startsWith("It's flying too high"));
  assert.equal(high.length, 1, JSON.stringify(said));
  assert.equal(stood[high[0][0]], stood[high[0][0] - 1], "no step towards Dawn");
  assert.ok(attacks.length >= 4 && attacks.every(([, target]) => target === "dusk"), JSON.stringify(attacks));
  assert.deepEqual(said.filter(([, text]) => text.startsWith("Dusk is defending himself")).map(([tick]) => tick), attacks.map(([tick]) => tick));
  assert.equal(drops.length, 0, JSON.stringify(drops[0]));
}
// The blinding attack's throw from each side of Dusk: up to 6 tiles west from his west, south from his south and east.
for (const [side, offset, step] of [["west", [-1, 1], [-1, 0]], ["south", [1, -1], [0, -1]], ["east", [4, 1], [0, -1]]]) {
  const stood = [];
  let blinded = null;
  const base = scenarios.find(({ name }) => name === "grotesque-guardians/trampled");
  await runScenario({
    ...base,
    script(tick, api) {
      if (tick > 14) return;
      const dusk = api.npcs().find((npc) => npc.id === "dusk");
      const tile = [dusk.position[0] + offset[0], dusk.position[1] + offset[1]];
      if (tile[0] >= 25 && api.player().position.join() !== tile.join()) api.moveTo(...tile);
      else if (tile[0] < 25 && tick < 4) api.moveTo(34, 30); // room on his west: he follows the player east first
    },
  }, {
    onTick(tick, engine) {
      stood[tick] = [...engine.player().position];
      if (engine.getLastTickEvents().some((event) => event.type === "player_special_animation" && event.sequenceId === 7208)) blinded = tick;
    },
  });
  assert.ok(blinded !== null, side + ": not blinded");
  const [from, to] = [stood[blinded], stood[blinded + 1]];
  const edge = step[0] ? from[0] - 25 : from[1] - 23;
  const far = Math.min(6, edge);
  assert.deepEqual(to, [from[0] + step[0] * far, from[1] + step[1] * far], side + ": " + from + " to " + to);
}
// What the guardians play besides their attacks (OBS, 86 recordings): a flinch on the tick the player's attack
// begins, Dawn's at any time and Dusk's in the second phase 3 ticks or more after his slash and 7 after his blinding
// attack; two animations of Dusk's through the lightning; and the stone ball's longer shadow for a long flight.
{
  const clips = [], attacks = [], shadows = [];
  let stageAt = [];
  await runScenario(scenarios.find(({ name }) => name === "grotesque-guardians/kill"), {
    onTick(tick, engine) {
      stageAt[tick] = engine.getEncounterSnapshot().state.stage;
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "attack_started" && event.sourceId === "player") attacks.push([tick, event.targetId]);
        if (event.type !== "inferno_visual") continue;
        for (const { actorId, clipId } of event.animations ?? []) clips.push([tick, actorId, clipId, engine.worldState.getNpc(actorId)?.npcTypeId]);
        for (const graphic of event.graphics ?? []) if (graphic.spotAnimId === 1446 || graphic.spotAnimId === 1447) shadows.push([graphic.spotAnimId, event.projectiles[0].endDelayCycles]);
      }
    },
  });
  const of = (actorId, clipId) => clips.filter((clip) => clip[1] === actorId && clip[2] === clipId);
  const lastBefore = (actorId, tick) => clips.filter((clip) => clip[1] === actorId && clip[2] !== "flinch" && clip[0] <= tick).at(-1);
  // Every flinch is on a tick the player's attack on that guardian begins, in a form that has one.
  for (const [tick, actorId, , type] of [...of("dawn", "flinch"), ...of("dusk", "flinch")]) {
    assert.ok(attacks.some(([at, targetId]) => at === tick && targetId === actorId), actorId + " flinched with no attack on tick " + tick);
    assert.ok(actorId === "dawn" ? type === 7852 || type === 7884 : type === 7882, actorId + " flinched as " + type);
  }
  assert.ok(of("dawn", "flinch").length > 0 && of("dusk", "flinch").length > 0);
  // Dawn: at every attack on her unless she began an animation of her own that tick.
  for (const [tick, targetId] of attacks) {
    if (targetId !== "dawn") continue;
    const own = clips.some((clip) => clip[0] === tick && clip[1] === "dawn" && clip[2] !== "flinch");
    assert.equal(of("dawn", "flinch").some((clip) => clip[0] === tick), !own, "Dawn on tick " + tick);
  }
  // Dusk: in the second phase, and only clear of his own attack.
  for (const [tick, targetId] of attacks) {
    if (targetId !== "dusk") continue;
    const last = lastBefore("dusk", tick);
    const clear = stageAt[tick] === "second" && (!last || tick - last[0] >= (last[2] === "blinding" ? 7 : 3));
    assert.equal(of("dusk", "flinch").some((clip) => clip[0] === tick), clear, "Dusk on tick " + tick);
  }
  // The lightning: 2851 as he takes its form, 7792 with the vortices 4 ticks on, 8758 9 ticks after that.
  const [struck] = of("dusk", "struck"), [bolt] = of("dusk", "lightning"), [settle] = of("dusk", "settle");
  assert.equal(struck[3], 7855);
  assert.equal(stageAt[struck[0] - 1], "second");
  assert.equal(bolt[0] - struck[0], 4);
  assert.equal(settle[0] - bolt[0], 9);
  assert.equal(settle[3], 7855);
  // The stone ball's shadow: 1447 once the ball is 65 cycles or more in the air (it leaves 30 cycles in).
  assert.ok(shadows.length > 0);
  for (const [spotAnimId, lands] of shadows) assert.equal(spotAnimId, lands - 30 >= 65 ? 1447 : 1446, "a flight of " + (lands - 30));
}
console.log("Grotesque Guardians: the four phases in order, the rockfall, the lightning, the spheres and the prison.");
