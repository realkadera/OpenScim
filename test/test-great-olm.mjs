// The Great Olm loads on its route and is drawn from the trimmed cache (its
// chamber's map square and those around it, its parts' locs and their
// sequences): the head and claws are drawn as the game's locs in the wall,
// acid as acid pools and the flame wall as flames; it dies into the victory
// screen. The mechanics are tested without a browser (test-great-olm-rules.mjs)
// and digested by the harness (tools/determinism/scenarios/great-olm.mjs).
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
  for (const [path, marker, probe] of [
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'great_olm') window.engine = this;"],
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene = scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch({ timeout: 120000 });
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  // Module loading and scene initialization each exceeded four minutes
  // during concurrent replays. Keep these waits separate from gameplay.
  const startupTimeout = 600_000;
  await Promise.all([
    page.waitForResponse("**/engine/SimulationEngine.js*", { timeout: startupTimeout }),
    page.waitForResponse("**/encounters/shared/buildScene.js*", { timeout: startupTimeout }),
    page.goto(origin + "/great-olm/", { waitUntil: "commit", timeout: 120000 }),
  ]);
  await page.waitForFunction(() => window.engine && window.scene, null, { polling: 500, timeout: startupTimeout });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 });
  assert.equal(new URL(page.url()).pathname, "/great-olm/");

  // The guide's first setup (loadouts.js): the Twisted bow with dragon arrows.
  const setup = await page.evaluate(() => ({ weapon: engine.player().equipment.weapon, ammo: engine.player().combatSupplies.equippedAmmo.id }));
  assert.deepEqual(setup, { weapon: 20997, ammo: 11212 });

  // CACHE: after the magic hand dies, lightning uses the solo claw
  // sequence. A missing frame group stops the entire render loop.
  const lightning = await page.evaluate(() => {
    const loader = scene.groundItemLoaderSource.getLocModelLoader();
    return [1, 3].map(rotation => loader.loadAnimatedLocMeshFrames(29884, 10, rotation, 7368)?.frames.length);
  });
  assert.ok(lightning.every(count => count > 0), "solo lightning renders on both walls");

  // CACHE: dropped raid potions from four doses to one, then the empty gourd.
  const missing = await page.evaluate(() => {
    const cache = scene.groundItemLoaderSource;
    return [20996, 20995, 20994, 20993, 20800].filter(id => {
      const item = cache.getObjTypeLoader().load(id);
      return !cache.getModelLoader().getModel(item.inventoryModel);
    });
  });
  assert.deepEqual(missing, [], "all raid potion doses and the empty gourd have ground models");

  // Risen, its parts are the game's locs in one wall; acid and the flame wall are drawn where they lie.
  const drawn = await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true, greatOlmCycle: true, greatOlmVision: true });
    const draw = () => {
      const encounter = engine.getEncounterSnapshot();
      return scene.sceneObjectController.update({ state: { encounter, tick: engine.worldState.tick }, interpolatedTick: engine.worldState.tick });
    };
    const locsOf = (objects) => [...new Set(objects.map((object) => object.data.locId))].sort((a, b) => a - b);
    // The player passes the barrier (a click on it) and walks in; it rises 7 ticks after, its parts up 7 ticks later.
    for (let tick = 0; tick < 28; tick++) engine.advanceTick(engine.player().position[1] < 34 ? [32, 33] : [31, 43]);
    const risen = locsOf(draw());
    engine.injectAction({ type: "encounterCommand", command: { encounter: "great_olm", type: "power", power: "acidSpray" } });
    let pools = null;
    let flames = null;
    for (let tick = 0; tick < 40 && (pools === null || flames === null); tick++) {
      if (tick === 8) engine.injectAction({ type: "encounterCommand", command: { encounter: "great_olm", type: "power", power: "flameWall" } });
      engine.advanceTick([...engine.player().position]);
      const state = engine.getEncounterSnapshot().state;
      const objects = draw();
      if (pools === null && state.pools.length > 0) pools = { pools: state.pools.length, drawn: objects.filter((object) => object.data.locId === 30032).length };
      if (flames === null && state.wall && engine.worldState.tick >= state.wall.flamesAt) flames = objects.filter((object) => object.data.locId === 26209).length;
    }
    return { risen, pools, flames };
  });
  assert.deepEqual(drawn.risen, [29879, 29881, 29882, 29884, 29885, 29887, 29888], "the barrier, the head and claws in one wall, the other wall's three sockets");
  assert.ok(drawn.pools && drawn.pools.drawn === drawn.pools.pools, JSON.stringify(drawn.pools));
  assert.equal(drawn.flames, 20, "two walls of 10 flames");

  // The scene owns the practice panel and removes it when the aid is disabled.
  await page.waitForFunction(() => /in [0-9]+t/.test(document.querySelector(".olm-cycle")?.textContent), null, { timeout: 120000 });
  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, greatOlmCycle: false, greatOlmVision: false }));
  await page.locator(".olm-cycle").waitFor({ state: "detached", timeout: 120000 });

  // The standard retry opens a new fight with movement available.
  await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: false });
    engine.player().vitals.hp = 1;
    engine.encounter.hurt("Crystal burst", 25);
  });
  const death = page.getByRole("dialog", { name: "Death Screen" });
  await death.waitFor({ timeout: 120000 });
  await death.getByRole("button", { name: /Restart fight/i }).click();
  await death.waitFor({ state: "hidden" });
  await page.waitForFunction(() => engine.player().alive && engine.player().position[1] === 23);
  const retry = await page.evaluate(() => {
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    for (let tick = 0; tick < 28; tick++) engine.advanceTick(engine.player().position[1] < 34 ? [32, 33] : [31, 43]);
    return [engine.getFailedCondition(), engine.getEncounterSnapshot().state.phase, engine.player().position];
  });
  assert.deepEqual(retry, [null, "active", [31, 43]]);

  // Killed; the application's own loop ends the fight.
  await page.evaluate(() => engine.setBossHp(0));
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("THE GREAT OLM COLLAPSES"), null, { timeout: 120000 });
  assert.deepEqual(errors, []);
  console.log("The Great Olm loaded on /great-olm/, drew its parts in the wall, acid and the flame wall, and was won");
} finally {
  await browser.close();
}
