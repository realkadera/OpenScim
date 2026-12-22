// The setup the whole fight under Forfeit Breath starts with carries stamina and extreme energy potions: run energy at 0
// loses it (client/encounters/yama/encounter.js, fullVariants). The fight without a contract keeps its own setup.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const extendedStamina = 31638, extremeEnergy = 31614;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const carried = async (path, kind) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    await page.route("**/engine/SimulationEngine.js*", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      const marker = "this.encounter = options.encounter;";
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, `${marker}if (options.encounter.kind === '${kind}') window.engine = this;`) });
    });
    await page.goto(process.env.TEST_ORIGIN + path);
    await page.waitForFunction(() => window.engine?.player().inventory.some((item) => item), null, { timeout: 60000 });
    const ids = await page.evaluate(() => window.engine.player().inventory.map((item) => item?.id));
    await page.close();
    return ids;
  };
  const contract = await carried("/yama-full/forfeit_breath/", "yama_full_forfeit_breath");
  assert.ok(contract.includes(extendedStamina), `no stamina potion: ${contract}`);
  assert.equal(contract.filter((id) => id === extremeEnergy).length, 3);
  assert.ok(!(await carried("/yama-full/", "yama_full")).includes(extendedStamina));
} finally {
  await browser.close();
}
