// Dreadnoth the Jellied loads on his route and is drawn from the trimmed cache
// (his room's map square and its neighbours, him and his Jellies); his first
// setup is worn; his special's pools are drawn where they form, as the game's
// object, and heard; his Jellies rise, drawn as their type; enraged, his jump is
// played; he dies, his Jellies rise where he stood, and once they are dead the
// victory screen shows. The mechanics themselves are digested by the
// determinism harness (tools/determinism/scenarios/dreadnoth.mjs) and fought
// out in test/test-dreadnoth-rules.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  // A model, an animation or a map square missing from the trimmed cache is logged, not thrown.
  page.on("console", (message) => message.text().includes("Empty container") && errors.push(message.text()));
  // The sounds it plays, by id (as test-archive-guardian.mjs hears them).
  await page.addInitScript(() => {
    window.soundIds = new WeakMap();
    window.playedSounds = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      playedSounds.push(soundIds.get(this.buffer));
      return start.apply(this, args);
    };
  });
  for (const [path, marker, probe] of [
    ["**/application.js*", "this.bufferCache.set(h2, h8);", "soundIds.set(h8,h2);"],
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'dreadnoth') window.engine = this;"],
    // The first scene built is the fight's (a second, which draws nothing, follows it).
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene ??= scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  await page.goto(origin + "/dreadnoth/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/dreadnoth/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Ascension crossbows with their bolts.
  const setup = await page.evaluate(() => {
    const { equipment, combatSupplies } = engine.player();
    return { weapon: equipment.weapon, ammo: combatSupplies.equippedAmmo.id };
  });
  assert.deepEqual(setup, { weapon: 34681, ammo: 34696 });

  // He is drawn as his type; below 85% his special: the pools are drawn as the game's object (OBS: 62609), and heard.
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.npcTypeId === 16665, null, { timeout: 30000 });
  await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    engine.setBossHp(1780);
  });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.pools.length > 0, null, { timeout: 30000 });
  const pools = await page.evaluate(() => {
    const encounter = engine.getEncounterSnapshot();
    return scene.sceneObjectController.update({ state: { encounter }, interpolatedTick: engine.worldState.tick }).map((object) => object.data.locId);
  });
  assert.ok(pools.length > 0 && pools.every((locId) => locId === 62609), JSON.stringify(pools));
  await page.waitForFunction(() => playedSounds.includes(12387), null, { timeout: 30000 });
  // The slam and its projectiles striking the player (OBS: 12388, 12385), and his slam's own frames' sound (CACHE: 12376).
  await page.waitForFunction(() => [12388, 12385, 12376].every((id) => playedSounds.includes(id)), null, { timeout: 30000 });

  // Its Jellies rise and are drawn as their type (CACHE: 16666).
  await page.waitForFunction(() => [...scene.npcInstanceManager.instanceRegistry.values()].some((instance) => instance.npcTypeId === 16666), null, { timeout: 30000 });

  // Enraged: "*glub glub*" and his jump (14780).
  await page.evaluate(() => engine.setBossHp(500));
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.phase === "enraged", null, { timeout: 60000 });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.animController?.primaryTrack?.clip?.seqId === 14780, null, { timeout: 30000, polling: 50 });

  // Killed: his death (14782), seven Jellies where he stood; once they are dead, the victory screen.
  await page.evaluate(() => {
    window.diedAt = engine.worldState.tick;
    engine.setBossHp(0);
  });
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances?.get("primary-npc")?.instance ?? scene.npcInstanceManager.instanceRegistry.get("primary-npc");
    return dying?.animController?.primaryTrack?.clip?.seqId === 14782;
  }, null, { timeout: 30000, polling: 50 });
  // The seven that rose after his death, at 37 as they rose (the player may hit one before this looks).
  await page.waitForFunction(() => {
    const risen = engine.worldState.getNpcs().filter((npc) => npc.archetypeId === "dreadnoth-jelly" && npc.spawnTick > diedAt);
    return risen.length === 7 && risen.every((npc) => npc.vitals.maxHp === 75 && npc.vitals.hp <= 37);
  }, null, { timeout: 30000 });
  await page.evaluate(() => {
    for (const npc of engine.worldState.getNpcs()) if (npc.archetypeId === "dreadnoth-jelly" && npc.alive) npc.vitals = { ...npc.vitals, hp: 1 };
  });
  await page.waitForFunction(() => {
    const next = engine.worldState.getNpcs().find((npc) => npc.archetypeId === "dreadnoth-jelly" && npc.alive);
    if (next && engine.player().attackTarget !== next.id) engine.injectAction({ type: "attackTarget", targetId: next.id });
    return engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("DREADNOTH THE JELLIED DEFEATED");
  }, null, { timeout: 120000, polling: 200 });
  // The Jellies were hurt and died with their sounds (OBS: 12384, 12383); a dead one is drawn no longer than the game
  // keeps it (3 ticks), not the 20,068 cycles its death animation holds.
  const heard = await page.evaluate(() => [...new Set(playedSounds)]);
  assert.ok([12384, 12383].every((id) => heard.includes(id)), JSON.stringify(heard));
  await page.waitForTimeout(2500);
  const drawnJellies = await page.evaluate(() => [...scene.npcInstanceManager.instanceRegistry.values(), ...[...(scene.npcInstanceManager.dyingInstances?.values() ?? [])].map((dying) => dying.instance)].filter((instance) => instance?.npcTypeId === 16666).length);
  assert.equal(drawnJellies, 0);
  assert.deepEqual(errors, []);
  console.log("dreadnoth: ok");
} finally {
  await browser.close();
}
