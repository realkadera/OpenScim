// The Royal Titans' default loadouts (the descriptor's `loadouts`, encounters/registry.js): the four setups of the
// wiki's strategy guide that have a table (Royal Titans/Strategies, read 3 December 2026), "Low Level" and "High
// Level" for melee and ranged, each slot the guide's first pick the client has.
//
// Where a setup differs from the guide's first picks:
// - The slayer helmet (i) is left out (the guide: only on a fire or ice giant task, and then against one titan): the
//   next pick.
// - Melee, low level: the dual macuahuitl with the Blood Moon set it is the first pick with.
// - Melee, high level: the Obligator, and the Inquisitor's set the guide names as best with it; no defender (two-handed).
// - Ranged, high level: the ascension crossbows are not in the client; the toxic blowpipe, the guide's next, with
//   dragon darts. The guide's table names no ring: the melee table's Ultor ring.
// - Every inventory has the guide's first magic weapon, the Twinflame staff, for walls and elementals, and a rune
//   pouch with the death and air runes its blast spells take (the staff gives the water and fire runes); a weapon of
//   the other style where the guide brings one; the guide's potions and food the client can use (super combat
//   potions for its super attack and strength; karambwans for its sharks, not edible here). No magic armour switch,
//   teleport or Dramen staff.
const item = {
  twinflameStaff: 30634,
  runePouch: 12791,
  prayerPotion: 2434,
  superCombat: 12695,
  divineSuperCombat: 23685,
  ranging: 2444,
  divineRanging: 23733,
  karambwan: 3144,
  superRestore: 3024,
  brew: 6685,
  eclipseAtlatl: 29000,
  atlatlDart: 28991,
  dualMacuahuitl: 28997,
  abyssalTentacle: 12006,
  zaryteCrossbow: 26374,
  obligator: 34715,
};
const many = (id, count) => Array(count).fill(id);
const runePouch = { kind: "standard", slots: [{ id: 560 }, { id: 556 }, null] }; // Death and air runes
const supplies = (equippedAmmo, extra = {}) => ({ equippedAmmo, quiverAmmo: null, runePouch, blowpipe: null, selectedSpell: null, spellbook: "standard", ...extra });
const fill = (...first) => [...first, ...many(item.karambwan, 28 - first.length)];

export const royalTitansLoadouts = {
  low_melee: {
    name: "Melee (low level)",
    equipment: {
      head: 29028, // Blood Moon helm
      cape: 6570, // Fire cape
      amulet: 6585, // Amulet of fury
      weapon: item.dualMacuahuitl,
      body: 29022, // Blood Moon chestplate
      legs: 29025, // Blood Moon tassets
      hands: 7462, // Barrows gloves
      boots: 29806, // Aranea boots
      ring: 11773, // Berserker ring (i)
    },
    // The atlatl for the titans away from the strip: its darts are worn.
    inventory: fill(item.twinflameStaff, item.eclipseAtlatl, item.runePouch, item.superCombat, item.ranging, ...many(item.prayerPotion, 4)),
    supplies: supplies({ id: item.atlatlDart }),
  },
  low_ranged: {
    name: "Ranged (low level)",
    equipment: {
      head: 29010, // Eclipse Moon helm
      cape: 22109, // Ava's assembler
      amulet: 6585, // Amulet of fury
      weapon: item.eclipseAtlatl,
      body: 29004, // Eclipse Moon chestplate
      shield: 31081, // Antler guard
      legs: 29007, // Eclipse Moon tassets
      hands: 7462, // Barrows gloves
      boots: 29806, // Aranea boots
      ring: 11773, // Berserker ring (i)
    },
    // The abyssal tentacle (the melee table's second weapon) for the titans beside the strip.
    inventory: fill(item.twinflameStaff, item.abyssalTentacle, item.runePouch, item.superCombat, item.ranging, ...many(item.prayerPotion, 4)),
    supplies: supplies({ id: item.atlatlDart }),
  },
  high_melee: {
    name: "Melee (high level)",
    equipment: {
      head: 24419, // Inquisitor's great helm
      cape: 21295, // Infernal cape
      amulet: 29801, // Amulet of rancour
      weapon: item.obligator,
      body: 24420, // Inquisitor's hauberk
      legs: 24421, // Inquisitor's plateskirt
      hands: 22981, // Ferocious gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    // The Zaryte crossbow, the guide's first special, with ruby dragon bolts (e) worn.
    inventory: [
      item.twinflameStaff, item.zaryteCrossbow, item.runePouch, item.divineSuperCombat, item.divineRanging,
      ...many(item.prayerPotion, 6), ...many(item.superRestore, 3), ...many(item.brew, 4), ...many(item.karambwan, 10),
    ],
    supplies: supplies({ id: 21944 }), // Ruby dragon bolts (e)
  },
  high_ranged: {
    name: "Ranged (high level)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 12926, // Toxic blowpipe
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    // The Obligator (the melee table's first weapon) for the titans beside the strip.
    inventory: [
      item.twinflameStaff, item.obligator, item.runePouch, item.divineRanging, item.divineSuperCombat,
      ...many(item.prayerPotion, 6), ...many(item.superRestore, 3), ...many(item.brew, 4), ...many(item.karambwan, 10),
    ],
    supplies: supplies({ id: 22947 }, { blowpipe: { id: 11230 } }), // Rada's blessing 4; dragon darts
  },
};
