// The Grotesque Guardians' default loadouts (the descriptor's `loadouts`, encounters/registry.js), from the wiki's
// strategy guide (Grotesque Guardians/Strategies, read 10 December 2026). Dawn flies, so she is shot; Dusk's armour
// stops ranged and magic, so he is fought with melee. As the guide's inventories have it, each loadout is its melee
// table worn with its "Ranged switches" carried.
// - The first is each table's first row: the Scythe of Vitur with Torva, and the venator bow with Masori (f) and the
//   necklace of rupture; the guide's first body is "Oathplate chest / Torva platebody", and Torva is kept as the
//   legs' first. Dragon claws are its first special attack weapon.
// - The second is the guide's second inventory (its icons: granite hammer, amulet of fury, dragon defender) with the
//   tables' lower rows: Bandos, the amulet of torture, the toxic blowpipe.
// - Supplies, the guide's list: a divine super combat and a divine ranging potion, super restores, and "4+ pieces of
//   food" (anglerfish here: the guide names none). Left out, as the client has none of them: the surge potion, the
//   Slayer ring, the thralls' runes and book, and the rock hammer of the last blow (encounter.js).
const anglerfish = 13441;
const food = (n) => Array.from({ length: n }, () => anglerfish);
const potions = [23685, 23733, 3024, 3024, 3024]; // Divine super combat (4), divine ranging potion (4), three super restores (4)

export const grotesqueGuardiansLoadouts = {
  scythe_venator: {
    name: "Scythe of Vitur and venator bow",
    equipment: {
      head: 11865, // Slayer helmet (i)
      cape: 21295, // Infernal cape
      amulet: 29801, // Amulet of rancour
      weapon: 22325, // Scythe of Vitur
      body: 26384, // Torva platebody
      legs: 26386, // Torva platelegs
      hands: 22981, // Ferocious gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    inventory: [
      27610, 33639, 28951, 27238, // Venator bow, necklace of rupture, Dizana's quiver, Masori body (f)
      27241, 26235, 28310, 13652, // Masori chaps (f), Zaryte vambraces, Venator ring, dragon claws
      ...potions,
      ...food(15),
    ],
    supplies: {
      equippedAmmo: { id: 33595 }, // Seeking dragon arrow
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  granite_hammer_blowpipe: {
    name: "Granite hammer and toxic blowpipe",
    equipment: {
      head: 11865, // Slayer helmet (i)
      cape: 6570, // Fire cape
      amulet: 19553, // Amulet of torture
      weapon: 21742, // Granite hammer
      body: 11832, // Bandos chestplate
      shield: 12954, // Dragon defender
      legs: 11834, // Bandos tassets
      hands: 7462, // Barrows gloves
      boots: 13239, // Primordial boots
      ring: 11773, // Berserker ring (i)
    },
    inventory: [
      12926, 19547, 22109, // Toxic blowpipe, necklace of anguish, Ava's assembler
      ...potions,
      ...food(20),
    ],
    supplies: {
      equippedAmmo: { id: 22947 }, // Rada's blessing 4
      blowpipe: { id: 11230 }, // Dragon darts
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
