// The clan's chat in the application, on a fight's page (not the lobby),
// signed in, with a scripted WebSocket that relays every clan line back.
//
// 1. A letter pressed outside any field does not start a line.
// 2. Enter, "//hi", Enter: a clan_chat frame goes, and the relayed line
//    shows as "[OpenScim] Name: Hi" in the clan's colours.
// 3. The Clan stone shows the clan's lines only.
// 4. The Clan Chat tab lists the members, the guest among them.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { fixtureBody } from "./net-fakes.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: 1, name: "Tester" } }) }));
  await page.route("**/api/meta", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ features: { realtime: true } }) }));
  // No chat interval, so the lines below need no waiting on real time.
const welcomeFixture = fixtureBody("valid", "welcome");
const welcome = { ...welcomeFixture, limits: { ...welcomeFixture.limits, chat_interval_ms: 0 } };
  // We are member 7, Player-0420, beside the guest Guest-Lumby and Zezima.
  const clanJoined = { ...fixtureBody("valid", "clan-joined"), you: welcome.you.id };
  await page.addInitScript(
    ({ welcome, clanJoined }) => {
      const Real = window.WebSocket;
      window.apiWsFrames = [];
      window.WebSocket = class extends EventTarget {
        constructor(url, protocols) {
          if (!String(url).includes("/api/ws")) return new Real(url, protocols);
          super();
          this.url = String(url);
          this.readyState = 0;
          window.apiWs = this;
          setTimeout(() => {
            this.readyState = 1;
            this.onopen?.({});
          }, 10);
        }
        reply(msg) {
          setTimeout(() => this.onmessage?.({ data: JSON.stringify(msg) }), 5);
        }
        send(text) {
          const msg = JSON.parse(text);
          window.apiWsFrames.push(msg);
          if (msg.t === "hello") this.reply(welcome);
          if (msg.t === "clan_join") this.reply(clanJoined);
          if (msg.t === "clan_chat") this.reply({ t: "clan_chat", id: welcome.you.id, name: welcome.you.name, text: msg.text, tick: 1 });
        }
        close() {
          this.readyState = 3;
        }
      };
      window.WebSocket.OPEN = 1;
    },
    { welcome, clanJoined },
  );

  await page.goto(origin + "/vardorvis/");
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 });
  await page.waitForFunction(async () => (await import("/net/clanStore.js")).getClanSnapshot().available, null, { timeout: 30000 });
  const field = page.locator(".chatbox__field");
  await field.waitFor({ state: "attached", timeout: 10000 });
  const draft = () => page.evaluate(async () => (await import("/net/lobbyChat.js")).getLobbyChatSnapshot().draft);

  // --- 1. a letter keeps its hotkey -----------------------------------------------------------
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press("h");
  assert.equal(await draft(), "", "a letter does not start a line outside the lobby");
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("chatbox__field") === true), false);

  // --- 2. Enter, //hi, Enter ------------------------------------------------------------------
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.classList.contains("chatbox__field"), null, { timeout: 5000 });
  await page.keyboard.type("//hi");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.apiWsFrames.some((msg) => msg.t === "clan_chat"), null, { timeout: 5000 });
  const frame = await page.evaluate(() => window.apiWsFrames.find((msg) => msg.t === "clan_chat"));
  assert.equal(frame.text.toLowerCase(), "hi", "sent without the //");
  const line = page.locator(".chatbox__line--clan");
  await line.first().waitFor({ timeout: 5000 });
  assert.equal(await line.count(), 1);
  assert.match(await line.first().textContent(), /^\[OpenScim\] Player-0420: hi$/i);
  const colours = await line.first().evaluate((el) => [getComputedStyle(el.querySelector(".chatbox__said")).color, getComputedStyle(el.querySelector(".chatbox__channel")).color]);
  // WIKI (Chat Interface): opaque or transparent chatbox, whichever is shown.
  assert.ok(
    JSON.stringify(colours) === JSON.stringify(["rgb(127, 0, 0)", "rgb(0, 0, 255)"]) || JSON.stringify(colours) === JSON.stringify(["rgb(239, 80, 80)", "rgb(144, 144, 255)"]),
    "the clan's colours: " + colours,
  );

  // --- 3. the Clan stone: the clan's lines only -------------------------------------------------
  // A game line of ours first: a public line outside the lobby is not sent.
  await page.evaluate(async () => {
    const chat = await import("/net/lobbyChat.js");
    chat.setLobbyChatDraft("hello");
    chat.sendLobbyChat();
    chat.setLobbyChatDraft("");
  });
  await page.locator(".chatbox__line", { hasText: "only in the lobby" }).waitFor({ timeout: 5000 });
  await page.locator('[data-chat-tab="clan"]').click();
  await page.waitForFunction(() => document.querySelector('[data-chat-tab="clan"]')?.dataset.chatTabShown === "true", null, { timeout: 5000 });
  const shown = await page.locator(".chatbox__lines .chatbox__line").evaluateAll((els) => els.map((el) => el.classList.contains("chatbox__line--clan")));
  assert.deepEqual(shown, [true], "the Clan stone shows the clan's line alone");
  // With the Clan stone selected, a line without a prefix goes to the clan.
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.classList.contains("chatbox__field"), null, { timeout: 5000 });
  await page.keyboard.type("gz");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.apiWsFrames.some((msg) => msg.t === "clan_chat" && msg.text.toLowerCase() === "gz"), null, { timeout: 5000 });
  await page.locator('[data-chat-tab="all"]').click();

  // --- 4. the Clan Chat tab: the members --------------------------------------------------------
  await page.locator('[data-tab="clanChat"]').first().click();
  const panel = page.getByTestId("clan-panel");
  await panel.waitFor({ timeout: 5000 });
  assert.equal(await panel.locator(".clan-panel__count").textContent(), "3 / 500");
  const names = await panel.locator("li").allTextContents();
  assert.deepEqual(names, ["Guest-Lumby", "Player-0420 (you)", "Zezima"]);
  assert.deepEqual(errors, []);
  await page.close();
} finally {
  await browser.close();
}
console.log("ok");
