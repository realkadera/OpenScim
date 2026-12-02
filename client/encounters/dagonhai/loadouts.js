// The Dagon'hai's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-29). Its
//   Dagon'hai weapons, first to last, are the Venator bow (with the Elder beside a
//   monk, for its ricochets), the Twisted bow, the Ascension crossbows and the Toxic
//   blowpipe; the other slots are the first column of the raid's Ranged table. Its
//   inventory row for the trio is "all four elemental spell types ... to counter the
//   trio's elemental spells", on the standard spellbook, and "Mist and Lava runes
//   cover all four basic elements": the four surges, from a staff, with mist, lava
//   and wrath runes in the rune pouch.
// - budget: the page's later tiers: the Toxic blowpipe (its fourth weapon) in
//   Armadyl armour, a Mystic air staff for the counters.
//
// What differs from the guide, and why:
// - Twisted bow first: it is two-handed with the Venator bow, and the ricochet
//   wants the Elder beside a monk, which the recordings show seldom (the tanks held
//   him away from them); the Venator bow is carried for it.
// - Magic: the Table's first staves cannot cast the surges (Tumeken's shadow casts
//   its own spell; the Harmonised Nightmare staff is not in the client): the
//   Twinflame staff, its next.
// - Food and potions: the page lists none for the Dagon'hai; those of the raid's
//   example setups (anglerfish, Saradomin brews, super restores).
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;
const mist = 4695; // air and water
const lava = 4699; // earth and fire
const wrath = 21880;
const standard = { selectedSpell: null, spellbook: "standard" }; // WIKI: "a player must be on the Standard spellbook"

export const dagonhaiLoadouts = {
  max: {
    name: "Max (Twisted bow, the four surges)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 20997, // Twisted bow: WIKI, the second of its weapons
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      30634, // Twinflame staff: the four surges, to counter the channels
      27610, // Venator bow: WIKI, its first weapon, with the Elder beside a monk
      34681, // Ascension crossbows: WIKI, its third
      2444, // Ranging potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(15).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 33595 }, // Seeking dragon arrow: the Table's first
      runePouch: { kind: "divine", slots: [{ id: mist }, { id: lava }, { id: wrath }, null] }, // WIKI: mist and lava runes
      ...standard,
    },
  },
  budget: {
    name: "Budget (Toxic blowpipe)",
    equipment: {
      head: 11826, // Armadyl helmet
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 12926, // Toxic blowpipe: WIKI, its fourth weapon
      body: 11828, // Armadyl chestplate
      legs: 11830, // Armadyl chainskirt
      hands: 7462, // Barrows gloves
      boots: 13237, // Pegasian boots
      ring: 11771, // Archers ring (i)
    },
    inventory: [
      1405, // Mystic air staff: the four surges
      2444, // Ranging potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(16).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      blowpipe: { id: 11230 }, // Dragon darts (inferred: the guide names none)
      runePouch: { kind: "standard", slots: [{ id: mist }, { id: lava }, { id: wrath }] },
      ...standard,
    },
  },
};
