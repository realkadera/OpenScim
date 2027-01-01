// Dreadnoth's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, read 2026-11-29). Its
//   Dreadnoth weapons, most to least effective at 0 Defence, are the Obligator and the
//   Scythe of Vitur (not before his enrage: they put the player beside him), then the
//   Ascension crossbows: worn here, with the Obligator for the enrage, when "his
//   normal melee is not used". Its Dreadnoth inventory row is a bind (the Scorching
//   bow's special) and something for the Jellies: the Venator bow, whose shots bounce
//   among them. The Tonalztics of Ralos for his Defence (the page's example). The
//   other slots are the first column of the raid's Ranged and Melee tables.
// - recorded: what the recorder wore and carried into the room (OBS (REC):
//   outside.wiki/sendtherapy/fight/EjrQqf4kX6DKr-twvD2a9w, ticks 585 to 600), the
//   Tonalztics of Ralos worn for its opening special.
// - budget: the page's fourth weapon, the Toxic blowpipe, with the Armadyl armour.
//
// What differs from the guide, and why:
// - Black chinchompas (the page's other Jelly weapon) are left out: a setup gives no
//   stack of them.
// - The quiver of the recording is the plain one, not its "(l)": the same stats.
// - Food and potions: the page lists none for Dreadnoth; those of the raid's example
//   setups (anglerfish, Saradomin brews, super restores).
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;

const meleeSwitch = [
  34715, // Obligator: WIKI, his first weapon (in the enrage)
  28256, // Sanguine torva platebody
  28258, // Sanguine torva platelegs
  29804, // Amulet of rancour (s)
  21295, // Infernal cape
  28307, // Ultor ring
];

export const dreadnothLoadouts = {
  max: {
    name: "Max (Ascension crossbows, Obligator)",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 33639, // Necklace of rupture
      weapon: 34681, // Ascension crossbows: WIKI, his third weapon, the first that keeps the player off him
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      ...meleeSwitch,
      29591, // Scorching bow: WIKI, its special binds him
      27610, // Venator bow: for the Jellies
      28922, // Tonalztics of Ralos: WIKI, his Defence
      23733, // Divine ranging potion(4)
      23685, // Divine super combat potion(4)
      superRestore, superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew,
      ...Array(8).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 34696 }, // Diamond ascension bolts (e)
      quiverAmmo: { id: 33595 }, // Seeking dragon arrow: WIKI, for the bows
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  recorded: {
    name: "Recorded (Tonalztics, Blazing blowpipe, Obligator)",
    equipment: {
      head: 27226, // Masori mask
      cape: 28951, // Dizana's quiver (the recording's (l) one)
      amulet: 33639, // Necklace of rupture
      weapon: 28922, // Tonalztics of Ralos
      body: 27229, // Masori body
      legs: 27232, // Masori chaps
      hands: 7462, // Barrows gloves
      boots: 31095, // Avernic treads (pr)(et)
      ring: 25975, // Lightbearer
    },
    inventory: [
      34715, // Obligator
      30750, // Oathplate helm
      26770, // Berserker ring (i)
      25818, // Book of the Dead
      29801, // Amulet of rancour
      30753, // Oathplate chest
      6570, // Fire cape
      27610, // Venator bow
      28688, // Blazing blowpipe
      anglerfish,
      29591, // Scorching bow
      29577, // Burning claws
      anglerfish,
      3028, // Super restore(2)
      superRestore, superRestore,
      31650, 31650, // Armadyl brew(4)
      superRestore, superRestore,
      31650,
      2444, // Ranging potion(4)
      23685, // Divine super combat potion(4)
      12697, // Super combat potion(3)
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 33595 }, // Seeking dragon arrow
      blowpipe: { id: 11230 }, // Dragon darts (inferred: the recording does not show them)
      runePouch: { kind: "divine", slots: [{ id: 557 }, { id: 9075 }, { id: 563 }, null] }, // OBS (REC): earth, astral and law
      selectedSpell: null,
      spellbook: "standard",
    },
  },
  budget: {
    name: "Budget (Toxic blowpipe)",
    equipment: {
      head: 11826, // Armadyl helmet
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 12926, // Toxic blowpipe: WIKI, his fourth weapon
      body: 11828, // Armadyl chestplate
      legs: 11830, // Armadyl chainskirt
      hands: 7462, // Barrows gloves
      boots: 13237, // Pegasian boots
      ring: 28310, // Venator ring
    },
    inventory: [
      2444, // Ranging potion(4)
      superRestore, superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(17).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      blowpipe: { id: 11230 }, // Dragon darts
      runePouch: { kind: "standard", slots: [null, null, null] },
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
