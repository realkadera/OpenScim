// Xarth's setups (the descriptor's `loadouts`, encounters/registry.js).
//
// - max: the wiki's (WIKI: The_Fractured_Archive/Strategies, "Recommended equipment for Xarth
//   (Reduced Defence)", read 2026-11-29): the Obligator first, in the raid's melee gear. The
//   page's Xarth inventory rows: a spell to bind the corpses (here Ice Barrage, the Kodai wand
//   and the Ancestral robe top as the page's hybrid setup has them, on the Ancient spellbook)
//   and the Venator bow, which hits Xarth too through a corpse frozen beside him. The Tonalztics
//   of Ralos for his Defence (the page's "2 Tonalztics of Ralos" special hits).
// - recorded: what the recorder wore and carried into the room (OBS (REC):
//   outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ, its ticks 929 and 930): the Scorching
//   bow and Masori for his first phase, the Obligator and Oathplate for the second, the
//   Venator bow for the corpses.
// - budget: the page's lower rows, the Armadyl crossbow and the Toxic blowpipe (its corpse
//   weapon: their -20 light ranged defence), on the standard spellbook with Water Surge to douse
//   the corpses (the page: water spells bind them 8 ticks).
//
// What differs from the guide, and why:
// - The quiver, cape and rune pouch are the plain items, not the recording's "(l)" ones: the same
//   stats in the client.
// - Two-handed melee: the Obligator leaves the shield slot empty.
const superRestore = 3024;
const brew = 6685; // Saradomin brew(4)
const anglerfish = 13441;
const blood = 565;
const death = 560;
const water = 555;
const air = 556;
const wrath = 21880;

export const xarthLoadouts = {
  max: {
    name: "Max (Obligator, Ice Barrage)",
    equipment: {
      head: 26382, // Torva full helm
      cape: 21295, // Infernal cape
      amulet: 29804, // Amulet of rancour (s)
      weapon: 34715, // Obligator: WIKI, the first weapon for Xarth
      body: 28256, // Sanguine torva platebody
      legs: 28258, // Sanguine torva platelegs
      hands: 22981, // Ferocious gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    inventory: [
      27610, // Venator bow: WIKI, Xarth through a corpse frozen beside him
      21006, // Kodai wand: WIKI, the magic switch for the binds
      21021, // Ancestral robe top: WIKI ("if Ancients, virtus robe top"; the Ancestral one the client has)
      28922, // Tonalztics of Ralos: WIKI, his Defence to its floor
      23685, // Divine super combat potion(4)
      23733, // Divine ranging potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew,
      ...Array(14).fill(anglerfish),
      27281, // Divine rune pouch
    ],
    supplies: {
      equippedAmmo: null,
      quiverAmmo: { id: 11212 }, // Dragon arrow, for the Venator bow
      runePouch: { kind: "divine", slots: [{ id: blood }, { id: death }, { id: water }, null] }, // Ice Barrage
      selectedSpell: null,
      spellbook: "ancient",
    },
  },
  recorded: {
    name: "Recorded (Scorching bow, Obligator)",
    equipment: {
      head: 27226, // Masori mask
      cape: 28951, // Dizana's quiver (the recording's blessed one)
      amulet: 33639, // Necklace of rupture
      weapon: 29591, // Scorching bow
      body: 27229, // Masori body
      legs: 27232, // Masori chaps
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max) (the recording's (pr)(et) ones)
      ring: 25975, // Lightbearer
    },
    inventory: [
      34715, // Obligator
      30753, // Oathplate chest
      26770, // Berserker ring (i)
      21015, // Dinh's bulwark
      30750, // Oathplate helm
      6570, // Fire cape
      29801, // Amulet of rancour
      28922, // Tonalztics of Ralos
      27610, // Venator bow
      28688, // Blazing blowpipe, for the corpses
      superRestore, superRestore,
      brew, brew,
      superRestore, superRestore,
      31650, // Armadyl brew(4)
      25818, // Book of the Dead
      superRestore, superRestore,
      31650,
      2444, // Ranging potion(4)
      23685, // Divine super combat potion(4)
      12695, // Super combat potion(4)
      27281, // Divine rune pouch (the recording's (l) one)
    ],
    supplies: {
      equippedAmmo: { id: 11212 }, // Dragon arrow (the recording's Seeking dragon arrows, 33595)
      runePouch: { kind: "divine", slots: [null, null, null, null] },
      blowpipe: { id: 11230 }, // Dragon darts (inferred: the recording does not show its darts)
      selectedSpell: null,
      spellbook: "arceuus", // OBS (REC): the Arceuus spellbook (spellbook 2), its thralls and Death Charge
    },
  },
  budget: {
    name: "Budget (Armadyl crossbow, Water Surge)",
    equipment: {
      head: 11826, // Armadyl helmet
      cape: 22109, // Ava's assembler
      amulet: 19547, // Necklace of anguish
      weapon: 11785, // Armadyl crossbow: WIKI, a lower row of the page
      body: 11828, // Armadyl chestplate
      shield: 22002, // Dragonfire ward, with a crossbow
      legs: 11830, // Armadyl chainskirt
      hands: 7462, // Barrows gloves
      boots: 31097, // Avernic treads (max)
      ring: 28310, // Venator ring
    },
    inventory: [
      12926, // Toxic blowpipe: WIKI, the corpses' -20 light ranged defence
      12002, // Occult necklace, for the spell
      2444, // Ranging potion(4)
      superRestore, superRestore, superRestore, superRestore,
      brew, brew, brew, brew,
      ...Array(16).fill(anglerfish),
      12791, // Rune pouch
    ],
    supplies: {
      equippedAmmo: { id: 21944 }, // Ruby dragon bolts (e)
      runePouch: { kind: "standard", slots: [{ id: water }, { id: air }, { id: wrath }] }, // Water Surge
      blowpipe: { id: 11230 }, // Dragon darts (inferred: the page names none)
      selectedSpell: null,
      spellbook: "standard",
    },
  },
};
