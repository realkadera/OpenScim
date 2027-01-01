// WIKI Tombs of Amascut/Strategies, Wardens equipment. CACHE item ids.
// Keep all three styles accessible even after a different P1 block.
// Inferred solo supplies. WIKI doses: one salt, one adrenaline, two
// Ambrosias and four Nectars. Retain restores for long attempts.
const supplies = { equippedAmmo: { id: 11212 }, selectedSpell: null, spellbook: "standard" };
function bag(items) {
  return [
    ...items,
    27343,
    27339,
    27347,
    27347,
    ...Array(4).fill(3024),
    ...Array(4).fill(27315),
    ...Array(16 - items.length).fill(13441),
  ];
}
export const loadouts = {
  shadow: {
    name: "Shadow, twisted bow and rapier",
    equipment: {
      weapon: 27275,
      head: 21018,
      body: 21021,
      legs: 21024,
      hands: 19544,
      cape: 21791,
      amulet: 12002,
      boots: 31097,
      ring: 28313,
    },
    inventory: bag([20997, 22324, 5698, 21003, 27238, 27241, 19547, 28951, 29801, 21295, 22981, 28307, 22322]),
    supplies,
  },
  bow: {
    name: "Bow of Faerdhinen, trident and tentacle",
    equipment: {
      weapon: 25865,
      head: 23971,
      body: 23975,
      legs: 23979,
      hands: 7462,
      cape: 22109,
      amulet: 19547,
      boots: 13235,
      ring: 11773,
    },
    inventory: bag([12899, 12006, 5698, 11804, 4712, 4714, 12002, 21791, 6585, 6570, 12954]),
    supplies,
  },
  // WIKI budget ranged and magic options. CACHE item ids. Bring a
  // tentacle for sustained core hits and a dagger for specials.
  budget: {
    name: "Budget – rune crossbow, trident and tentacle",
    equipment: {
      head: 10828,
      cape: 10499,
      amulet: 1712,
      weapon: 9185,
      body: 2503,
      legs: 2497,
      hands: 7462,
      boots: 4131,
      ring: 11773,
    },
    inventory: bag([11907, 4089, 4091, 4093, 12002, 21791, 12006, 5698, 12954, 6570, 6585]),
    supplies: { ...supplies, equippedAmmo: { id: 9243 } }, // Diamond bolts (e)
  },
};
