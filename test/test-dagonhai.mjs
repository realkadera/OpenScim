// The Dagon'hai load on their route and are drawn from the trimmed cache (their
// room's map square, the three, the cauldron); the Elder's channel is heard as it
// runs; stunned, he holds the stand of his weak form; the shield broken, the rifts
// are drawn in their corner; the fifth break turns the three into their weak forms,
// and their deaths play into the victory screen. The mechanics themselves are
// digested by the determinism harness (tools/determinism/scenarios/dagonhai.mjs) and
// fought out in test/test-dagonhai-rules.mjs.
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
  // The sounds it plays, by id (as test-ezekiel.mjs hears them).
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
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'dagonhai') window.engine = this;"],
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

  await page.goto(origin + "/dagonhai/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/dagonhai/");
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Twisted bow and the Masori mask (f).
  const setup = await page.evaluate(() => {
    const { equipment } = engine.player();
    return { weapon: equipment.weapon, head: equipment.head };
  });
  assert.deepEqual(setup, { weapon: 20997, head: 27235 });
  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true }));

  // The three and the cauldron, drawn as their types (16643, 16645, 16647, 16649).
  const typeOf = (id) => page.evaluate((actorId) => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(actorId))?.npcTypeId, id);
  await page.waitForFunction(() => ["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk", "dagonhai-cauldron"]
    .every((id) => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(id))), null, { timeout: 60000, polling: 100 });
  assert.deepEqual(await Promise.all(["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk", "dagonhai-cauldron"].map(typeOf)), [16643, 16645, 16647, 16649]);

  // The cauldron's bar is the ritual's charge, on every tick as the game draws it: empty at the start, the overlay's
  // own health bar for it swapped for it (presentation.js).
  await page.waitForFunction(() => scene.uiOverlayRenderer?.dagonhaiCauldronBar === true, null, { timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => engine.worldState.actors.get("dagonhai-cauldron").shieldBar), { ratio: 0 });

  // The Elder's throws are heard (OBS: 4030 the Water Surge, 4025 the rock); the monks kneel at their stations, the
  // kneel held (OBS: 14622 and 14630, looped).
  await page.waitForFunction(() => playedSounds.includes(4030) || playedSounds.includes(4025), null, { timeout: 60000 });
  const track = (id) => page.evaluate((actorId) => {
    const controller = scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(actorId))?.animController;
    return controller?.primaryTrack?.clip?.seqId ?? null;
  }, id);
  await page.waitForFunction(() => {
    const seqOf = (id) => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(id))?.animController?.primaryTrack?.clip?.seqId;
    return seqOf("dagonhai-staff-monk") === 14622 && seqOf("dagonhai-book-monk") === 14630;
  }, null, { timeout: 60000, polling: 100 });
  await page.waitForTimeout(3000); // past the kneel's own length: still held
  assert.deepEqual([await track("dagonhai-staff-monk"), await track("dagonhai-book-monk")], [14622, 14630]);

  // The Elder's channel: earth, water and air are heard each tick (OBS: 12317, 12319, 12320); the test makes it water.
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.channels.length > 0, null, { timeout: 60000, polling: 50 });
  await page.evaluate(() => { for (const channel of engine.encounter.channels.values()) channel.element = "water"; });
  await page.waitForFunction(() => playedSounds.includes(12319), null, { timeout: 10000 });
  // Interrupted (the encounter's own, as a counter-spell lands: test-dagonhai-rules.mjs), he holds his stunned stand
  // (OBS: 14584).
  await page.evaluate(() => {
    const encounter = engine.encounter;
    const elder = engine.worldState.actors.get("dagonhai-elder");
    encounter.interrupt({ tick: engine.worldState.tick, tickEvents: engine.tickEvents, world: engine.worldState }, elder);
  });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("dagonhai-elder"))?.animController?.baseTrack?.clip?.seqId === 14584, null, { timeout: 10000, polling: 50 });

  // The first tome: "What have we here?" heard (OBS: 2889).
  await page.waitForFunction(() => playedSounds.includes(2889), null, { timeout: 60000 });
  // A monk stunned holds his weak form's stand (OBS: 14585 the staff monk's).
  await page.evaluate(() => {
    const monk = engine.worldState.actors.get("dagonhai-staff-monk");
    engine.encounter.interrupt({ tick: engine.worldState.tick, tickEvents: engine.tickEvents, world: engine.worldState }, monk);
  });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId("dagonhai-staff-monk"))?.animController?.baseTrack?.clip?.seqId === 14585, null, { timeout: 10000, polling: 50 });

  // The shield broken: the rifts drawn (16651), and its sound heard (OBS: 6657).
  await page.evaluate(() => engine.injectAction({ type: "encounterCommand", command: { encounter: "dagonhai", type: "dagonhai-break-shield" } }));
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.breaks === 1, null, { timeout: 60000, polling: 250 });
  await page.waitForFunction(() => playedSounds.includes(6657), null, { timeout: 10000 });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.rifts.every(({ id }) => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(id))?.npcTypeId === 16651), null, { timeout: 30000, polling: 100 });

  // Four more: the three in their weak forms (16644, 16646, 16648).
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => engine.injectAction({ type: "encounterCommand", command: { encounter: "dagonhai", type: "dagonhai-break-shield" } }));
    await page.waitForFunction((breaks) => engine.getEncounterSnapshot().state.breaks >= breaks, k + 2, { timeout: 30000, polling: 50 });
  }
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.phase === "broken", null, { timeout: 10000 });
  await page.waitForFunction(() => ["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk"]
    .map((id) => scene.npcInstanceManager.instanceRegistry.get(scene.getNpcRenderInstanceId(id))?.npcTypeId).join() === "16644,16646,16648", null, { timeout: 30000, polling: 100 });

  // Killed, each dies in its death animation (OBS: 14652, 14653, 14654), into the victory screen.
  await page.evaluate(() => { for (const id of ["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk"]) engine.worldState.actors.get(id).vitals.hp = 1; });
  const deaths = new Set();
  for (const id of ["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk"]) {
    await page.evaluate((target) => engine.injectAction({ type: "attackTarget", targetId: target }), id);
    await page.waitForFunction((target) => !engine.worldState.actors.get(target)?.alive, id, { timeout: 30000, polling: 50 });
  }
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances;
    return dying && [...dying.values()].some((entry) => [14652, 14653, 14654].includes(entry.instance?.animController?.primaryTrack?.clip?.seqId));
  }, null, { timeout: 30000, polling: 50 }).then(() => deaths.add("seen"));
  assert.ok(deaths.has("seen"));
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("THE DAGON'HAI DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("dagonhai: ok");
} finally {
  await browser.close();
}
