// The Spellbook tab of a fight on the Lunar spellbook lists the whole book, and Vengeance clicked there is cast
// (client/engine/vengeance.js): the engine's timers show it waiting for the next hit, and a second click on its
// cooldown does nothing.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  // Every icon the tab asks for is in the pack.
  const missing = [];
  page.on("response", (response) => {
    if (response.status() === 404 && response.url().includes("lunar_spell")) missing.push(response.url());
  });
  await page.route("**/engine/SimulationEngine.js*", async (route) => {
    const response = await route.fetch();
    const marker = "this.encounter = options.encounter;";
    const body = await response.text();
    assert.ok(body.includes(marker));
    await route.fulfill({ response, body: body.replace(marker, marker + "window.engine=this;") });
  });
  await page.goto(process.env.TEST_ORIGIN + "/zebak/");
  await page.waitForFunction(() => window.engine?.objTypeLoader && engine.worldState.actors.has("zebak"));
  // The Lunar book, Magic 99, and Vengeance's runes (astral, earth, death).
  await page.evaluate(() => {
    const player = engine.player();
    player.combatSupplies.spellbook = "lunar";
    player.stats.magic = { current: 99, max: 99 };
    player.inventory[20] = { id: 9075, quantity: 1000 };
    player.inventory[21] = { id: 557, quantity: 1000 };
    player.inventory[22] = { id: 560, quantity: 1000 };
    window.casts = 0;
    const emit = engine.tickEvents.emit.bind(engine.tickEvents);
    engine.tickEvents.emit = (event) => {
      if (event.type === "vengeance_cast") casts++;
      return emit(event);
    };
  });
  await page.waitForTimeout(1500);
  await page.locator('[aria-label="Spellbook (F6)"]').click();
  await page.waitForSelector('button[data-spell="vengeance"]');
  const spells = await page.evaluate(() => [...document.querySelectorAll("button[data-spell]")].map((button) => button.dataset.spell));
  assert.equal(spells.length, 46);
  for (const spell of ["home_teleport", "vengeance", "vengeance_other", "heal_group", "spellbook_swap"]) assert.ok(spells.includes(spell), spell);

  await page.locator('button[data-spell="vengeance"]').click();
  await page.waitForFunction(() => engine.player().combatTimers.vengeanceActive === true, null, { timeout: 10000 });
  const cooldown = await page.evaluate(() => engine.player().combatTimers.vengeanceCooldownTicks);
  assert.ok(cooldown > 40 && cooldown <= 50, `cooldown ${cooldown}`);
  // A second click on its cooldown is refused.
  await page.locator('button[data-spell="vengeance"]').click();
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => casts), 1);
  assert.deepEqual(missing, []);
} finally {
  await browser.close();
}
