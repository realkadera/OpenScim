// Xarth loads on his route and is drawn from the trimmed cache (his chamber's map
// square and its neighbours, him, the breaking pillars and the corpses); the
// map's own pillars are left out and drawn by the encounter, as the game's
// objects, until a blast breaks one, when its scorched ground is drawn instead; the
// fire of his second phase is drawn where it burns, and the burning piles of corpses
// at the room's edges; his shot is heard; a corpse a water spell douses is
// drawn in its new form; a blast is heard; he dies into the victory screen. The
// mechanics themselves are digested by the determinism harness
// (tools/determinism/scenarios/xarth.mjs) and fought out in test/test-xarth-rules.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const shots = process.env.XARTH_SHOTS; // a folder to save screenshots in, when looking at it by eye
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  // A model, an animation or a map square missing from the trimmed cache is logged, not thrown.
  page.on("console", (message) => message.text().includes("Empty container") && errors.push(message.text()));
  // The sounds it plays, by id (as test-phosanis-nightmare-attacks.mjs hears them).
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
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'xarth') window.engine = this;"],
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

  await page.goto(origin + "/xarth/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/xarth/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Obligator.
  assert.equal(await page.evaluate(() => engine.player().equipment.weapon), 34715);

  // The pillars: the map's own left out (none of its Rubble is drawn by the map), the encounter's three drawn as the game's objects.
  const drawnPillars = () => page.evaluate(() => {
    const encounter = engine.getEncounterSnapshot();
    return scene.sceneObjectController.update({ state: { encounter }, interpolatedTick: engine.worldState.tick }).map((object) => object.data.locId);
  });
  assert.deepEqual((await drawnPillars()).sort(), [62711, 62712, 62712]); // CACHE: the map square's Rubble

  // The first blast, the player standing in the open where he came in: it is heard (OBS: 10579), and breaks a pillar,
  // whose scorched ground is drawn in its place.
  await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    for (let tick = 0; tick < 40 && engine.getEncounterSnapshot().state.blasts === 0; tick++) engine.advanceTick(engine.getState().playerPosition);
  });
  // Breaking (OBS: 3 ticks), it is the breaking NPC alone; then the scorched ground.
  assert.deepEqual(await page.evaluate(() => engine.getEncounterSnapshot().state.pillars.map((pillar) => pillar.state).sort()), ["breaking", "intact", "intact"]);
  if (shots) await page.screenshot({ path: `${shots}/xarth-after-blast.png` });
  await page.evaluate(() => { for (let tick = 0; tick < 3; tick++) engine.advanceTick(engine.getState().playerPosition); });
  assert.deepEqual((await drawnPillars()).filter((id) => [29733, 62711, 62712].includes(id)).length, 3);
  assert.ok((await drawnPillars()).includes(29733)); // OBS: its scorched ground
  await page.waitForFunction(() => playedSounds.includes(10579), null, { timeout: 30000 });

  // The application's own loop runs on to the second phase: the fire is drawn where it burns, and a corpse rises and walks.
  await page.evaluate(() => {
    for (let tick = 0; tick < 120 && engine.getEncounterSnapshot().state.phase !== "two"; tick++) engine.advanceTick(engine.getState().playerPosition);
  });
  assert.equal(await page.evaluate(() => engine.getEncounterSnapshot().state.phase), "two");
  assert.ok((await drawnPillars()).filter((id) => id === 62713).length >= 7); // OBS: the fire, 62713
  // OBS: the eight burning piles of corpses at the room's edges (62748 to 62762), each with its animation.
  assert.deepEqual((await drawnPillars()).filter((id) => id >= 62748 && id <= 62762).sort(), [62748, 62750, 62752, 62754, 62756, 62758, 62760, 62762]);
  // His shot is heard: its frames' sounds (CACHE: 12688), and the sound to its target as it lands (OBS: 12687).
  await page.waitForFunction(() => playedSounds.includes(12688) && playedSounds.includes(12687), null, { timeout: 30000 });
  await page.waitForFunction(() => engine.getEncounterSnapshot().state.corpses.length > 0, null, { timeout: 60000 });
  // A water spell on it: doused, and drawn in its new form (CACHE: 16688).
  await page.evaluate(() => {
    const corpse = engine.getEncounterSnapshot().state.corpses[0];
    engine.player().inventory.splice(0, 3, { id: 555, quantity: 1000 }, { id: 556, quantity: 1000 }, { id: 21880, quantity: 1000 });
    engine.player().combatSupplies.spellbook = "standard"; // the engine refuses a spell of another book (#284)
    engine.injectAction({ type: "manualCast", targetId: corpse, spellName: "Water Surge" });
  });
  await page.waitForFunction(() => {
    const id = engine.getEncounterSnapshot().state.corpses[0];
    const drawn = id && [...scene.npcInstanceManager.instanceRegistry.values()].find((instance) => instance.npcTypeId === 16688);
    return Boolean(drawn);
  }, null, { timeout: 30000, polling: 100 });
  if (shots) await page.screenshot({ path: `${shots}/xarth-second-phase.png` });

  // Killed, he dies (14995), into the victory screen.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => {
    const dying = scene.npcInstanceManager.dyingInstances?.get("primary-npc")?.instance;
    return dying?.animController?.primaryTrack?.clip?.seqId === 14995;
  }, null, { timeout: 30000, polling: 50 });
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("XARTH DEFEATED"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("xarth: ok");
} finally {
  await browser.close();
}
