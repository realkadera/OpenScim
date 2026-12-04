// Vardorvis' default loadouts (the descriptor's `loadouts`, encounters/registry.js), from the wiki's strategy guide
// (Vardorvis/Strategies): its best of each slot. Its best weapon is the Soulreaper axe ("his 2x2 size and high
// defence inhibit the scythe"), the Scythe of vitur beside it in the same cell; the scythe's set is kept for those
// who use it. Its amulet of rancour, "strongly recommended" in the awakened fight. The inventory is the guide's; its
// haemostatic dressing (optional), Ring of shadows and house tablet, for the way there and back, are a third super
// restore and more cooked moonlight antelope here. The Book of the Dead and the rune pouch cast the Arceuus thralls
// and Death Charge.
const supplies = {
  equippedAmmo: { id: 22947 }, // Rada's blessing 4
  quiverAmmo: null,
  runePouch: { kind: "divine", slots: [{ id: 560 }, { id: 554 }, { id: 565 }, { id: 30843 }] }, // Death, fire, blood, aether
  blowpipe: null,
  selectedSpell: null,
  spellbook: "arceuus",
};
const armour = {
  head: 30750, // Oathplate helm
  cape: 21295, // Infernal cape
  amulet: 29801, // Amulet of rancour
  body: 30753, // Oathplate chest
  legs: 30756, // Oathplate legs
  hands: 22981, // Ferocious gloves
  boots: 31097, // Avernic treads (max)
  ring: 28316, // Bellator ring
};
const inventory = [
  13652, 23685, 3024, 3024, // Dragon claws, a divine super combat potion, two super restores
  3024, 6685, 25818, 27281, // A super restore, a Saradomin brew, the Book of the Dead, the divine rune pouch
  13441, 13441, 13441, 29143, // Three anglerfish, cooked moonlight antelope
  29143, 29143, 29143, 29143, // Cooked moonlight antelope
  29143, 29143, 29143, 29143,
  29143, 29143, 3144, 3144, // Two cooked moonlight antelope, cooked karambwans
  3144, 3144, 3144, 3144, // Cooked karambwans
];
export const vardorvisLoadouts = {
  max: {
    name: "Max (Soulreaper axe)",
    equipment: { ...armour, weapon: 28338 }, // Soulreaper axe
    inventory,
    supplies,
  },
  scythe: {
    name: "Max (Scythe)",
    equipment: { ...armour, weapon: 22325 }, // Scythe of vitur
    inventory,
    supplies,
  },
};
