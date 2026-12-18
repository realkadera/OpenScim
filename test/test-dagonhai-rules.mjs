// The Dagon'hai's rules (client/encounters/dagonhai/), each fought out in the
// engine on the trimmed cache: the beat (the lines of the start, the Elder's throws
// every 5 ticks from 5, his channels from 20, the tomes from 33, the monks' channels
// from 45, every 50); a throw lands 5 ticks later, nothing through the right prayer;
// a spell of the channel's element interrupts it ("Argh!", stunned 12 ticks, 15%
// more, his max hit, sure to hit from +75 Magic attack); another element does not;
// a channel that runs out charges the cauldron a quarter, four complete the ritual;
// the tome's line (fitted to the recorded ones) and what blocking it does, and not;
// the shield shared by the three, broken and restored with the rifts in a corner;
// a rift closed by standing beside it, its imps, their max hits and the power their
// deaths give; the cauldron's push; the fifth break, the weak forms and the kill;
// the setups (loadouts.js). Plain Node with the harness's module hooks and the
// trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { dagonhaiDefinition, tomeLineTiles, elderId, staffMonkId, bookMonkId, cauldronId, breakShieldCommand } = await import("../client/encounters/dagonhai/encounter.js");

// --- the setups ----------------------------------------------------------------
const loadouts = dagonhaiDefinition.descriptor.loadouts;
assert.deepEqual(Object.keys(loadouts), ["max", "budget"]);
for (const [key, { inventory }] of Object.entries(loadouts)) assert.ok(inventory.length <= 28, key);
assert.equal(loadouts.max.inventory.length, 28);
assert.equal(loadouts.max.equipment.weapon, 20997); // WIKI: the Twisted bow
assert.ok(loadouts.max.inventory.includes(27610)); // WIKI: the Venator bow, its first weapon
assert.equal(loadouts.budget.equipment.weapon, 12926); // WIKI: the Toxic blowpipe, its fourth
for (const { supplies } of Object.values(loadouts)) {
  assert.equal(supplies.spellbook, "standard"); // WIKI: "a player must be on the Standard spellbook"
  assert.deepEqual(supplies.runePouch.slots.filter(Boolean).map(({ id }) => id), [4695, 4699, 21880]); // mist, lava, wrath
}

await prepareArena("dagonhai");
const seededRandom = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
const magicSet = { weapon: 30634, head: 21018, body: 21021, legs: 21024, amulet: 12002, hands: 19544, cape: 21791 }; // past +75 Magic attack
const runes = { runePouch: { kind: "divine", slots: [{ id: 4695 }, { id: 4699 }, { id: 21880 }, null] }, spellbook: "standard" };
const fight = ({ seed = 2, equipment = { weapon: 20997 }, inventory = [27281], supplies = { equippedAmmo: { id: 33595 }, ...runes }, mechanics = {} } = {}) => {
  const random = Math.random;
  Math.random = seededRandom(seed);
  try {
    return engineModule.createSimulationEngine({
      encounterConfig: { kind: "dagonhai", mechanics: { infiniteHealth: true, ...mechanics } },
      objTypeLoader,
      combatSeed: seed,
      inventory: inventory.map((id) => ({ id })),
      equipment,
      combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...supplies },
    });
  } finally {
    Math.random = random;
  }
};
const state = (engine) => engine.getEncounterSnapshot().state;
const npc = (engine, id) => engine.worldState.actors.get(id);
const encounter = (engine) => engine.encounter;
const tick = (engine, tile) => engine.advanceTick(tile ?? engine.getState().playerPosition);
const run = (engine, ticks, each = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    each(engine);
    tick(engine);
  }
};
const said = (engine) => engine.getLastTickEvents().filter((event) => event.type === "overhead_text").map((event) => [event.anchor.actorId ?? "player", event.overheadText]);
const messages = (engine) => engine.getLastTickEvents().filter((event) => event.type === "game_message").map((event) => event.segments[0].text);
const hitsFrom = (engine, source) => engine.damageHistory.filter((entry) => entry.source === source && entry.targetId === "player");
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const surges = { fire: "Fire Surge", water: "Water Surge", air: "Wind Surge", earth: "Earth Surge" };
const cast = (engine, targetId, spellName) => engine.injectAction({ type: "manualCast", targetId, spellName });
// The same prayer again turns it off: only a change.
const pray = (engine, prayer) => engine.player().activePrayer !== prayer && engine.injectAction({ type: "protectionPrayer", prayer });
// Every line said, with its tick, until `until` ticks have run.
const lines = (engine, until) => {
  const out = [];
  while (engine.worldState.tick < until) {
    tick(engine);
    for (const [actor, text] of said(engine)) out.push([engine.worldState.tick, actor, text]);
  }
  return out;
};

// --- the beat --------------------------------------------------------------------------
// OBS (REC, 3 of 3), the fight starting at tick 1: the lines 1, 5, 9 and 10 ticks in; the Elder's throws 5, 10 and 15
// ticks in; his channel 20; the first tome 33 (the staff monk's, Zamorak's); the book monk's channel 45; the Elder's
// next 71; the second tome 83 (the book monk's, Bandos's).
{
  const engine = fight();
  const throws = [];
  const heard = [];
  while (engine.worldState.tick < 90) {
    tick(engine);
    const now = engine.worldState.tick;
    if (engine.getLastTickEvents().some((event) => event.type === "attack_started" && event.sourceId === elderId)) throws.push(now);
    for (const [actor, text] of said(engine)) heard.push([now, actor, text]);
  }
  const at = (text) => heard.filter(([, , line]) => line === text).map(([when, actor]) => [when, actor]);
  assert.deepEqual(at("We have company!"), [[2, elderId]]);
  assert.deepEqual(at("Search for the books, I'll handle this interruption."), [[6, elderId]]);
  assert.deepEqual(at("Yes, Master!"), [[10, bookMonkId]]);
  assert.deepEqual(at("Ritual time!"), [[11, staffMonkId]]);
  assert.deepEqual(throws.slice(0, 3), [6, 11, 16]);
  const channels = heard.filter(([, , line]) => /^I'll (feed the flames|guide the flow|focus the winds|strengthen the bond)!$/.test(line)).map(([when, actor]) => [when, actor]);
  assert.deepEqual(channels.slice(0, 3), [[21, elderId], [46, bookMonkId], [72, elderId]]);
  assert.deepEqual(at("What have we here?"), [[34, staffMonkId], [84, bookMonkId]]);
  assert.deepEqual(at("Zamorak fuels us!"), [[37, staffMonkId]]);
  assert.deepEqual(at("Bandosian strength, feed the flame!"), [[87, bookMonkId]]);
  // No throw while he channels.
  assert.ok(!throws.some((when) => when >= 21 && when < 39), String(throws));
}
// The Elder's channels as most often recorded, then every 51 (OBS (REC): 275 to 326); the ritual kept from its end.
{
  const engine = fight({ seed: 6 });
  const begun = [];
  while (engine.worldState.tick < 340) {
    encounter(engine).charge = 0;
    tick(engine);
    const channel = state(engine).channels.find(({ caster }) => caster === elderId);
    if (channel && begun.at(-1) !== channel.startedAt) begun.push(channel.startedAt);
  }
  assert.deepEqual(begun.map((when) => when - 1), [20, 71, 122, 172, 222, 273, 324]);
}

// --- the throws --------------------------------------------------------------------------
// OBS (REC, 110 of 110): the hit 5 ticks after the throw; nothing through the right prayer as it lands.
{
  const engine = fight({ seed: 4 });
  const thrown = [];
  run(engine, 60, (e) => {
    const attack = e.getLastTickEvents().find((event) => event.type === "zuk_attack" && event.sourceId === elderId);
    if (attack) {
      thrown.push({ tick: e.worldState.tick, impact: attack.impactTick, style: attack.attack });
      pray(e, attack.attack === "dagonhai_magic" ? "ProtectMagic" : "ProtectRange");
    }
  });
  assert.ok(thrown.length >= 5);
  for (const { tick: at, impact } of thrown) assert.equal(impact, at + 5);
  assert.ok(new Set(thrown.map(({ style }) => style)).size === 2, "both styles");
  const landed = hitsFrom(engine, "Dagon'hai Elder");
  assert.ok(landed.length >= 4);
  assert.ok(landed.every((entry) => entry.effectiveDamage === 0), String(landed.map((entry) => entry.effectiveDamage)));
  // Unprayed: up to 30 (magic) and 29 (ranged).
  const bare = fight({ seed: 4 });
  run(bare, 300);
  const hits = hitsFrom(bare, "Dagon'hai Elder").map((entry) => entry.effectiveDamage);
  assert.ok(Math.max(...hits) > 10 && Math.max(...hits) <= 60, String(hits));
}

// --- the channels -----------------------------------------------------------------------------
// The surge of its element, cast on the Elder as he begins: "Argh!" as it lands, stunned 12 ticks, his max hit; his
// throws again 12 to 16 ticks after (OBS); through the stun, 15% more on him (WIKI).
{
  const engine = fight({ seed: 6, equipment: magicSet, supplies: runes });
  run(engine, 21);
  const [channel] = state(engine).channels;
  assert.equal(channel.caster, elderId);
  assert.equal(channel.endsAt, channel.startedAt + 18);
  let argh = null;
  for (let i = 0; i < 10 && argh === null; i++) {
    if (engine.player().attackTarget !== elderId) cast(engine, elderId, surges[channel.element]);
    tick(engine);
    if (said(engine).some(([actor, text]) => actor === elderId && text === "Argh!")) argh = engine.worldState.tick;
  }
  assert.ok(argh !== null, "interrupted");
  assert.deepEqual(state(engine).channels, []);
  assert.deepEqual(state(engine).stunned, [{ caster: elderId, until: argh + 12 }]);
  assert.equal(state(engine).poses[elderId], "stunned");
  const counter = engine.damageHistory.find((entry) => entry.targetId === elderId && entry.tick === argh);
  assert.ok(counter && counter.effectiveDamage > 20, "his max hit: " + counter?.effectiveDamage);
  assert.ok(state(engine).nextThrowAt >= argh + 12 && state(engine).nextThrowAt <= argh + 16);
  // The stun's 15%: a hit of 100 on him is 115 from the shield.
  const before = state(engine).shield;
  const rules = engine.encounter.getEngineRules();
  rules.playerDamageOnNpc(100, { target: npc(engine, staffMonkId), attack: { style: "range", accuracySucceeded: true } });
  assert.equal(before - state(engine).shield, 100); // the monk is not stunned
  rules.playerDamageOnNpc(100, { target: npc(engine, elderId), attack: { style: "range", accuracySucceeded: true } });
  assert.equal(before - state(engine).shield, 215);
}
// The stun's graphic (3993) on him again every 2 ticks, 6 times (OBS); a channel's sound event each tick it runs; the
// tome's, the shield's and the landing's sound events (audio.js).
{
  const engine = fight({ seed: 6 });
  run(engine, 21);
  const heard = new Map();
  const stunGraphics = [];
  const note = (e) => {
    for (const event of e.getLastTickEvents()) {
      if (event.type.startsWith("dagonhai_")) heard.set(event.type, (heard.get(event.type) ?? 0) + 1);
      if (event.type === "inferno_visual" && event.graphics?.some((graphic) => graphic.spotAnimId === 3993)) stunGraphics.push(e.worldState.tick);
    }
  };
  tick(engine);
  note(engine);
  const stunnedAt = engine.worldState.tick;
  engine.encounter.interrupt({ tick: stunnedAt, tickEvents: engine.tickEvents, world: engine.worldState }, npc(engine, elderId));
  run(engine, 80, (e) => note(e));
  // Interrupted between ticks here: the first on the next tick, the rest on its beat.
  assert.deepEqual(stunGraphics.slice(0, 6).map((at) => at - stunnedAt), [1, 2, 4, 6, 8, 10]);
  assert.ok(heard.get("dagonhai_channel_tick") >= 10); // the book monk's channel, 18 ticks
  assert.equal(heard.get("dagonhai_tome"), 2);
  assert.ok(heard.get("dagonhai_tome_lands") >= 1);
  engine.injectAction({ type: "encounterCommand", command: breakShieldCommand });
  run(engine, 2, (e) => note(e));
  assert.equal(heard.get("dagonhai_shield"), 1);
}
// Another element's surge does not interrupt; the channel runs out 18 ticks on: "Ever closer to ultimate power!", a
// quarter of the cauldron's charge (OBS, WIKI).
{
  const engine = fight({ seed: 6, equipment: magicSet, supplies: runes });
  run(engine, 21);
  const [channel] = state(engine).channels;
  const wrong = Object.keys(surges).find((element) => element !== channel.element);
  const heard = [];
  while (engine.worldState.tick < channel.endsAt) {
    if (engine.player().attackTarget !== elderId) cast(engine, elderId, surges[wrong]);
    tick(engine);
    heard.push(...said(engine).filter(([actor]) => actor === elderId).map(([, text]) => text));
  }
  assert.ok(!heard.includes("Argh!"));
  assert.ok(heard.includes("Ever closer to ultimate power!"));
  assert.equal(state(engine).charge, 25);
}
// Under +75 Magic attack a counter can miss (WIKI): from the bare staff some do.
{
  const engine = fight({ seed: 6, equipment: { weapon: 30634 }, supplies: runes });
  const rules = engine.encounter.getEngineRules();
  run(engine, 21);
  const [channel] = state(engine).channels;
  const context = { player: engine.player(), world: engine.worldState, tick: engine.worldState.tick };
  engine.player().manualCastSpell = surges[channel.element];
  assert.equal(rules.playerAlwaysAccurate(context, { style: "magic", target: npc(engine, channel.caster) }), false);
  Object.assign(engine.player().equipmentStats, { attackMagic: 80 });
  assert.equal(rules.playerAlwaysAccurate(context, { style: "magic", target: npc(engine, channel.caster) }), true);
  assert.equal(rules.playerMinimumHit(40, context, { style: "magic", target: npc(engine, channel.caster) }), 40);
}
// --- four charges of the cauldron (channels run out) and the ritual is done: as the one recorded wipe has it, the
// three's other forms and lines, the cauldron gone, the Elder's cast, and the fight lost 10 ticks on.
{
  const engine = fight({ seed: 8 });
  run(engine, 3);
  engine.setBossHp(300);
  while (state(engine).charge < 100 && engine.worldState.tick < 200) tick(engine);
  assert.equal(state(engine).charge, 100);
  assert.equal(state(engine).ritualDone, true);
  assert.equal(state(engine).channels.length, 0);
  // OBS (REC, 1 of 1): the ritual done, the three take their other forms; the book monk's line with it, the staff monk's
  // and the Elder's a tick on, "No survivors!" 4 on, the Elder's cast 6 on; the cauldron gone 3 on; nobody attacks.
  const doneAt = engine.worldState.tick;
  const said = new Map();
  const clipsAt = new Map();
  const note = (e) => {
    const at = e.worldState.tick - doneAt;
    for (const event of e.getLastTickEvents()) {
      if (event.type === "overhead_text") said.set(event.overheadText, at);
      if (event.type === "inferno_visual") for (const { actorId, clipId } of event.animations ?? []) clipsAt.set(actorId + ":" + clipId, at);
      assert.notEqual(event.type, "zuk_attack");
    }
  };
  note(engine);
  assert.deepEqual([elderId, staffMonkId, bookMonkId].map((id) => engine.worldState.getNpc(id).npcTypeId), [16644, 16646, 16648]);
  let cauldronGone = null;
  run(engine, 12, (e) => {
    note(e);
    if (cauldronGone === null && !e.worldState.getNpc("dagonhai-cauldron")) cauldronGone = e.worldState.tick - doneAt;
    assert.equal(state(e).channels.length, 0);
  });
  assert.equal(said.get("The tome's power is ours!"), 0);
  assert.equal(said.get("Guthix's power, now Zamorak's!"), 1);
  assert.equal(said.get("Life and death, at our command!"), 1);
  assert.equal(said.get("No survivors!"), 4);
  assert.equal(clipsAt.get("dagonhai-cauldron:ritual"), 0);
  assert.equal(clipsAt.get("dagonhai-cauldron:ritualEnd"), 1);
  assert.equal(clipsAt.get(elderId + ":ritualCast"), 6);
  assert.equal(cauldronGone, 3);
  assert.equal(said.has("What have we here?") && said.get("What have we here?") > 0, false);
  // OBS (REC, 1 of 1): the raid is lost 10 ticks after the ritual is done. Here the player dies.
  const wiped = fight({ seed: 8, mechanics: { infiniteHealth: false } });
  run(wiped, 3);
  wiped.setBossHp(300);
  const guard = (e) => {
    const attack = e.getLastTickEvents().find((event) => event.type === "zuk_attack");
    if (attack) pray(e, attack.attack === "dagonhai_magic" ? "ProtectMagic" : "ProtectRange");
  };
  for (let i = 0; i < 250 && !state(wiped).ritualDone && wiped.player().alive; i++) (guard(wiped), tick(wiped));
  assert.equal(state(wiped).ritualDone, true);
  assert.equal(wiped.player().alive, true);
  let ticks = 0;
  for (; ticks < 100 && wiped.player().alive; ticks++) tick(wiped);
  assert.equal(wiped.player().alive, false);
  assert.ok(ticks >= 10 && ticks <= 12, String(ticks));
}

// --- the tomes ------------------------------------------------------------------------------
// The line, fitted to the recorded ones (OBS (REC)): the tile each recorded blocker stood on is on it.
for (const [monk, cauldron, blocker] of [[[41, 31], [31, 31], [38, 32]], [[32, 23], [34, 31], [33, 27]], [[38, 36], [34, 29], [37, 35]], [[38, 25], [31, 29], [36, 27]]]) {
  const tiles = tomeLineTiles(monk, cauldron);
  assert.ok(tiles.some((tile) => same(tile, blocker)), monk + " " + blocker);
  assert.ok(tiles.length >= 9 && tiles.length <= 20, String(tiles.length)); // OBS: 10 to 16, and a few more in the fit
}
// Zamorak's, blocked (the player on its line as it flies): "Curse you!", 24 to 26 on him, "You have been set alight!", a
// burn of 3 five times, 4 ticks apart (OBS); and fireballs about him that burst 3 to 5 ticks on.
// The later tomes come after four misses (channels run out, tomes unblocked): the cauldron's charge kept from its end
// (the ritual's end is tested above).
const unended = (engine) => (encounter(engine).charge = 0);
const blockTome = (engine, god) => {
  for (let i = 0; i < 200; i++) {
    const { tome } = state(engine);
    if (tome?.god === god && tome.tiles.length > 0) break;
    unended(engine);
    tick(engine);
  }
  const { tome } = state(engine);
  assert.equal(tome.god, god);
  // A tile of it under none of them (the cauldron would push him off).
  const under = (tile) => engine.worldState.getNpcs().some((actor) => tile[0] >= actor.position[0] && tile[0] < actor.position[0] + actor.size && tile[1] >= actor.position[1] && tile[1] < actor.position[1] + actor.size);
  const tile = tome.tiles.find((candidate) => !under(candidate));
  engine.teleportPlayer(tile);
  while (engine.worldState.tick < tome.fliesAt) tick(engine, tile);
  return tome;
};
{
  const engine = fight({ seed: 10 });
  const tome = blockTome(engine, "zamorak");
  assert.ok(said(engine).some(([actor, text]) => actor === tome.caster && text === "Curse you!"));
  assert.equal(state(engine).tome.blocked, true);
  const lit = [];
  run(engine, 24, (e) => lit.push(...messages(e)));
  assert.ok(lit.includes("You have been set alight!"));
  const hit = hitsFrom(engine, "Zamorak's tome");
  assert.equal(hit.length, 1);
  assert.ok(hit[0].effectiveDamage >= 24 && hit[0].effectiveDamage <= 26, String(hit[0].effectiveDamage));
  const burns = hitsFrom(engine, "Burn").map((entry) => entry.tick - hit[0].tick);
  assert.deepEqual(burns, [4, 8, 12, 16, 20]);
  assert.ok(hitsFrom(engine, "Burn").every((entry) => entry.effectiveDamage === 3));
  // He stood still: the fireball on his own tile burst on him.
  assert.ok(hitsFrom(engine, "Fireball").length >= 1);
}
// Bandos's blocked: 45 to 55 on him (OBS: 52); unblocked, the shockwave from the cauldron: 23 to 29 (OBS) all the same.
{
  const engine = fight({ seed: 12 });
  blockTome(engine, "bandos");
  run(engine, 3);
  const [hit] = hitsFrom(engine, "Bandos's tome");
  assert.ok(hit.effectiveDamage >= 45 && hit.effectiveDamage <= 55, String(hit.effectiveDamage));
  const away = fight({ seed: 12 });
  while (!(state(away).tome?.god === "bandos")) (unended(away), tick(away, [41, 38]));
  unended(away);
  const { fliesAt } = state(away).tome;
  const charged = [];
  run(away, 12, (e) => {
    tick(e, [41, 38]);
    for (const event of e.getLastTickEvents()) if (event.type === "hitsplat_spawned" && event.targetId === cauldronId) charged.push([e.worldState.tick, event.amount]);
  });
  const [wave] = hitsFrom(away, "Bandos's shockwave");
  assert.ok(wave && wave.effectiveDamage >= 23 && wave.effectiveDamage <= 29);
  // Unblocked, it charges the cauldron a quarter as it flies (OBS (REC, 1 of 1), WIKI).
  assert.ok(charged.some(([at, amount]) => at === fliesAt && amount === 25), JSON.stringify([fliesAt, charged]));
}
// Saradomin's blocked heals him (OBS: 17, WIKI up to 20); unblocked, the three heal 55 (WIKI).
{
  const engine = fight({ seed: 14 });
  engine.player().vitals.hp = 50;
  engine.player().stats.hitpoints.current = 50;
  blockTome(engine, "saradomin");
  run(engine, 2);
  assert.ok(engine.player().vitals.hp >= 50 + 17 && engine.player().vitals.hp <= 50 + 20 + 1, String(engine.player().vitals.hp));
  // Standing on, his tile among the blue shadows: healed 5 ticks after the landing, up to 48 in splats of 24 (OBS).
  const before = engine.player().vitals.hp;
  run(engine, 4);
  assert.equal(engine.player().vitals.hp, Math.min(99, before + 48), String(engine.player().vitals.hp));
  const away = fight({ seed: 14 });
  while (!(state(away).tome?.god === "saradomin")) (unended(away), tick(away));
  away.setBossHp(400);
  const flies = state(away).tome.fliesAt;
  while (away.worldState.tick < flies + 3) tick(away, [41, 38]);
  assert.ok(state(away).shield >= 400 + 55 - 120 && state(away).shield > 400 - 120, String(state(away).shield));
}

// --- the shield -------------------------------------------------------------------------------
// One shield of 640 for the three (WIKI, OBS): a hit on a monk is a hit on all.
{
  const engine = fight({ seed: 16 });
  run(engine, 3);
  for (const id of [elderId, staffMonkId, bookMonkId]) assert.deepEqual(npc(engine, id).vitals, { hp: 640, maxHp: 640 });
  engine.encounter.getEngineRules().playerDamageOnNpc(40, { target: npc(engine, bookMonkId), attack: { style: "range", accuracySucceeded: true } });
  for (const id of [elderId, staffMonkId]) assert.equal(npc(engine, id).vitals.hp, 600);
  assert.equal(state(engine).shield, 600);
}
// Broken: "The power of Zamorak protects us!", the shield whole, the cauldron's stability a fifth less, two rifts in the
// north-east or the south-east (OBS, WIKI); the next breaks go on clockwise, three rifts the fourth time.
{
  const engine = fight({ seed: 18 });
  run(engine, 3);
  const corners = [];
  for (let k = 0; k < 4; k++) {
    engine.injectAction({ type: "encounterCommand", command: breakShieldCommand });
    tick(engine);
    tick(engine);
    corners.push(state(engine).rifts.slice(-(k === 3 ? 3 : 2)).map(({ tile }) => tile.join()));
  }
  assert.equal(state(engine).breaks, 4);
  assert.equal(state(engine).shield, 640);
  assert.equal(state(engine).stability, 20);
  const names = { "38,39": "northEast", "42,28": "southEast", "28,24": "southWest", "25,35": "northWest" };
  const order = corners.map((tiles) => names[tiles[0]]);
  assert.ok(["northEast", "southEast"].includes(order[0]), String(order));
  const clockwise = ["northEast", "southEast", "southWest", "northWest"];
  for (let i = 1; i < 4; i++) assert.equal(clockwise.indexOf(order[i]), (clockwise.indexOf(order[0]) + i) % 4);
  assert.equal(corners[3].length, 3);
}

// --- the rifts and imps ---------------------------------------------------------------------------
// A player beside a rift closes it in 4 ticks (OBS); one left open lets out an imp 8, 11 and 14 ticks on, and is gone at
// 19 (OBS). Every hit on an imp is a max hit (WIKI); its death powers the next hit on the three by a third (WIKI).
{
  const engine = fight({ seed: 20 });
  run(engine, 3);
  engine.injectAction({ type: "encounterCommand", command: breakShieldCommand });
  tick(engine);
  const opened = engine.worldState.tick;
  const [first, second] = state(engine).rifts;
  const beside = [first.tile[0] + (first.tile[0] > 30 ? -1 : 1), first.tile[1]];
  engine.teleportPlayer(beside);
  const closedAt = [];
  run(engine, 20, (e) => {
    tick(e, beside);
    if (!state(e).rifts.some((rift) => rift.id === first.id) && closedAt.length === 0) closedAt.push(e.worldState.tick);
  });
  assert.ok(closedAt[0] - opened <= 5, String(closedAt[0] - opened));
  const imps = engine.worldState.getNpcs().filter((actor) => actor.id.startsWith("dagonhai-imp-"));
  assert.ok(imps.length >= 1, "the other rift let imps out");
  assert.ok(!state(engine).rifts.some((rift) => rift.id === second.id), "gone by 19 ticks");
  const rules = engine.encounter.getEngineRules();
  assert.equal(rules.playerMinimumHit(31, { player: engine.player() }, { style: "range", target: imps[0] }), 31);
  engine.encounter.onNpcDefeated({ npcId: imps[0].id, tick: engine.worldState.tick }, { world: engine.worldState, tickEvents: engine.tickEvents, tick: engine.worldState.tick }, "encounter-owned");
  assert.equal(state(engine).impBonus, true);
  const before = state(engine).shield;
  rules.playerDamageOnNpc(30, { target: npc(engine, elderId), attack: { style: "range", accuracySucceeded: true } });
  assert.equal(before - state(engine).shield, 40); // a third more, once
  rules.playerDamageOnNpc(30, { target: npc(engine, elderId), attack: { style: "range", accuracySucceeded: true } });
  assert.equal(before - state(engine).shield, 70);
}

// --- the cauldron -----------------------------------------------------------------------------------
// A player in its way is put out of it, "The Cauldron pushes you out the way!", and hit for 9 a tick later (OBS).
{
  const engine = fight({ seed: 22 });
  run(engine, 3);
  const cauldron = npc(engine, cauldronId);
  const inside = [cauldron.position[0] + 2, cauldron.position[1] + 1];
  engine.teleportPlayer(inside);
  const heard = [];
  run(engine, 3, (e) => {
    tick(e, inside);
    heard.push(...messages(e));
  });
  assert.ok(heard.includes("The Cauldron pushes you out the way!"));
  const [push] = hitsFrom(engine, "Cauldron");
  assert.equal(push.effectiveDamage, 9);
}

// --- the end -----------------------------------------------------------------------------------------
// The fifth break: "You incompetent fools!", the Elder and a tick on the monks in their weak forms of 7 hitpoints (CACHE 16644, 16646, 16648),
// the cauldron gone; all three killed, the victory.
{
  const engine = fight({ seed: 24 });
  run(engine, 3);
  const heard = [];
  for (let k = 0; k < 5; k++) {
    engine.injectAction({ type: "encounterCommand", command: breakShieldCommand });
    tick(engine);
    heard.push(...said(engine).map(([, text]) => text));
    tick(engine);
    heard.push(...said(engine).map(([, text]) => text));
  }
  assert.equal(state(engine).phase, "broken");
  assert.ok(heard.includes("You incompetent fools!"));
  assert.ok(heard.filter((text) => text === "AAARRGGH!").length === 2);
  assert.deepEqual([elderId, staffMonkId, bookMonkId].map((id) => npc(engine, id).npcTypeId), [16644, 16646, 16648]);
  for (const id of [elderId, staffMonkId, bookMonkId]) assert.deepEqual(npc(engine, id).vitals, { hp: 7, maxHp: 7 });
  // OBS (REC, 3 of 3): the cauldron, burst, gone 3 ticks on.
  assert.ok(engine.worldState.actors.get(cauldronId));
  run(engine, 2);
  assert.ok(!engine.worldState.actors.get(cauldronId));
  for (const id of [elderId, staffMonkId, bookMonkId]) {
    for (let i = 0; i < 30 && npc(engine, id)?.alive; i++) {
      if (engine.player().attackTarget !== id) engine.injectAction({ type: "attackTarget", targetId: id });
      tick(engine);
    }
  }
  run(engine, 8);
  assert.equal(engine.getEncounterOutcome().phase, "victory");
}

// --- the route's texts -------------------------------------------------------------------------------
{
  const { seo, displayName } = dagonhaiDefinition.descriptor;
  assert.equal(displayName, "The Dagon'hai");
  assert.equal(seo.title, "Dagon'hai Simulator");
  assert.equal(seo.noindex, true); // in beta
}
console.log("dagonhai rules: ok");
