// The Great Olm's setups (client/encounters/great-olm/loadouts.js): the Chambers of Xeric guide's max gear, the
// recorder's own and a budget one. Each fills its 28 slots with items the client knows, and each one's worn weapon
// attacks the right claw once the Olm is up: the Twisted bow and the rune crossbow with their ammunition, the trident
// with its own charges.
// Plain Node with the harness's module hooks and the trimmed cache.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

const { prepareArena, engineModule, objTypeLoader } = await loadEnvironment();
const { greatOlmDefinition } = await import("../client/encounters/great-olm/encounter.js");
const { getEquipmentDefinition, getItemName } = await import("../client/data/equipment.js");
const loadouts = greatOlmDefinition.descriptor.loadouts;

assert.deepEqual(Object.keys(loadouts), ["max", "recorded", "budget"]);
for (const [key, { equipment, inventory, supplies }] of Object.entries(loadouts)) {
  assert.equal(inventory.length, 28, `${key}: 28 slots`);
  assert.ok(!inventory.includes(null), `${key}: every slot is filled`);
  for (const [slot, id] of Object.entries(equipment)) assert.ok(getEquipmentDefinition(id), `${key}: ${slot} ${id} is no item the client knows`);
  for (const id of inventory) assert.ok(getItemName(id) || getEquipmentDefinition(id), `${key}: inventory ${id} is no item the client knows`);
  assert.equal(supplies.spellbook, "standard");
}
// The guide's first column: the Twisted bow and Masori worn, the lance and the shadow to switch to.
assert.deepEqual([loadouts.max.equipment.weapon, loadouts.max.supplies.equippedAmmo.id], [20997, 11212]);
assert.ok(loadouts.max.inventory.includes(22978) && loadouts.max.inventory.includes(27275), "the lance and Tumeken's shadow");
// The raid's own potions: an overload, a prayer enhance, revitalisations and Xeric's aids in each, all drinkable.
const { getConsumableDefinition } = await import("../client/engine/consumables.js");
for (const [key, potions] of Object.entries({ max: [20996, 20972, 20960, 20984], recorded: [20996, 20972, 20960, 20984], budget: [20992, 20972, 20960, 20980] })) {
  for (const id of potions) {
    assert.ok(loadouts[key].inventory.includes(id), `${key}: no ${getItemName(id) ?? id}`);
    assert.ok(getConsumableDefinition(id), `${key}: ${id} is no consumable of the engine's`);
  }
}
// OBS: what the recorder wore into the room.
assert.equal(loadouts.recorded.equipment.weapon, 12899); // Trident of the Swamp

await prepareArena("great_olm");
const startFight = ({ equipment, inventory, supplies }) =>
  engineModule.createSimulationEngine({
    encounterConfig: { kind: "great_olm", mechanics: { infiniteHealth: true } },
    objTypeLoader,
    combatSeed: 3,
    inventory: inventory.map((id) => ({ id })),
    equipment: { ...equipment },
    combatSupplies: { ...engineModule.createEmptyCombatSupplies(), ...structuredClone(supplies) },
    attackStylePerCategory: {},
    startPosition: [31, 41],
  });
const step = (engine) => engine.advanceTick(engine.getState().playerPosition);
for (const [key, loadout] of Object.entries(loadouts)) {
  const engine = startFight(loadout);
  for (let tick = 0; tick < 18; tick++) step(engine); // it rises as he is in the room, and is up 7 ticks later
  engine.injectAction({ type: "attackTarget", targetId: "great-olm-right-claw" });
  let attacks = 0;
  for (let tick = 0; tick < 14; tick++) {
    step(engine);
    attacks += engine.getLastTickEvents().filter((event) => event.type === "attack_started" && event.targetId === "great-olm-right-claw").length;
  }
  assert.ok(attacks > 0, `${key}: no attack on the right claw`);
}
console.log("The Great Olm's setups: the guide's max, the recorder's and a budget one, 28 slots each, and each fights");
process.exit(0);
